/**
 * For browser tests only: a pretend login service and the real API over an in-memory database.
 * It answers the few Supabase Auth calls the app makes. Any 12-character password works, and the second step is 123456.
 */
import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type Response } from 'express';
import { eq } from 'drizzle-orm';
import { createLocalJWKSet, decodeJwt, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApi } from '../../server/api/index.ts';
import { supabaseTokens } from '../../server/api/auth.ts';
import { openLocalDatabase } from '../../server/database/local.ts';
import { guestApi } from '../../server/guest.ts';
import { memoryFiles } from '../../server/files.ts';
import * as s from '../../server/database/schema.ts';
import { scoreNew, scoreSoon } from '../../server/models/score.ts';
import { fixtures, shelfOf } from '../support/models.ts';

const PORT = 3101;
const URL = `http://127.0.0.1:${PORT}`;
type User = { id: string; email: string; password: string; factors: { id: string; status: string }[] };
const users = new Map<string, User>();
const { publicKey, privateKey } = await generateKeyPair('ES256');
const { db } = await openLocalDatabase();

const show = (u: User) => ({
    id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString(),
    factors: u.factors.map(f => ({ ...f, factor_type: 'totp', created_at: '', updated_at: '' }))
});
const session = async (u: User, aal: string) => ({
    access_token: await new SignJWT({ role: 'authenticated', aal, amr: [], session_id: randomUUID() }).setProtectedHeader({ alg: 'ES256', kid: 'test' })
        .setSubject(u.id).setAudience('authenticated').setIssuer(`${URL}/auth/v1`).setIssuedAt().setExpirationTime('1h').sign(privateKey),
    token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `${u.id}:${aal}`, user: show(u)
});
const refuse = (res: Response, status: number, code: string) => void res.status(status).json({ code, error_code: code, msg: code });
const byId = (id?: string) => [...users.values()].find(u => u.id === id);
const signedIn = (header?: string) => { try { return byId(decodeJwt(header!.slice(7)).sub); } catch { return undefined; } };

const auth = express.Router();
auth.use(express.json());
auth.post('/signup', (req, res) => {
    const user: User = { id: randomUUID(), factors: [], ...req.body };
    users.set(user.email, user);
    res.json(show(user));
});
auth.post('/token', async (req, res) => {
    if (req.query.grant_type === 'refresh_token') {
        const [id, aal] = req.body.refresh_token.split(':');
        return void res.json(await session(byId(id)!, aal));
    }
    const user = users.get(req.body.email);
    if (!user || user.password !== req.body.password) return refuse(res, 400, 'invalid_credentials');
    res.json(await session(user, 'aal1'));
});
auth.post('/logout', (_req, res) => void res.status(204).end());
auth.use((req, res, next) => signedIn(req.headers.authorization) ? next() : refuse(res, 401, 'no_authorization'));
auth.get('/user', (req, res) => void res.json(show(signedIn(req.headers.authorization)!)));
auth.post('/factors', (req, res) => {
    const id = randomUUID();
    signedIn(req.headers.authorization)!.factors.push({ id, status: 'unverified' });
    res.json({ id, type: 'totp', totp: { qr_code: '', secret: 'TESTSECRET', uri: 'otpauth://totp/Neurobridge?secret=TESTSECRET' } });
});
auth.delete('/factors/:id', (req, res) => {
    const user = signedIn(req.headers.authorization)!;
    user.factors = user.factors.filter(f => f.id !== req.params.id);
    res.json({ id: req.params.id });
});
auth.post('/factors/:id/challenge', (_req, res) => void res.json({ id: randomUUID(), type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 }));
auth.post('/factors/:id/verify', async (req, res) => {
    const user = signedIn(req.headers.authorization)!;
    const factor = user.factors.find(f => f.id === req.params.id);
    if (!factor || req.body.code !== '123456') return refuse(res, 422, 'mfa_verification_failed');
    factor.status = 'verified';
    res.json(await session(user, 'aal2'));
});

const app = express();
app.use(cors());
app.use('/auth/v1', auth);
// Made-up models stand in for the trained ones, which are not in the repository
// The pretend speech service always points at the first sound of "cat"
const speech = async () => ({ model: 'Made up', modelId: 'made-up', cut: 0.6, words: [{ word: 'cat', sounds: [{ sound: 'K', start: 0, end: 0.1, chance: 0.9 }, { sound: 'AE', start: 0.1, end: 0.2, chance: 0.1 }] }] });
const files = memoryFiles(), scorer = { shelf: shelfOf(fixtures()), speech };
app.use('/api/v2', createApi(db, supabaseTokens(URL, createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: 'test', alg: 'ES256' }] })), files,
    { shelf: scorer.shelf, speech: false }, scoreSoon(db, files, scorer)));
app.use('/api/guest', guestApi(scorer));
// What the background job does every ten minutes
app.post('/test/score', async (_req, res) => void res.json({ written: await scoreNew(db, files, scorer) }));
// What the platform owner does with `npm run clinic:create`
app.post('/test/clinic/:code', async (req, res) => {
    const [admin] = await db.select().from(s.accounts).where(eq(s.accounts.code, req.params.code));
    const [clinic] = await db.insert(s.clinics).values({ name: 'Sunrise Clinic' }).returning();
    await db.insert(s.clinicMembers).values({ clinicId: clinic.id, accountId: admin.id, role: 'clinic_admin' });
    res.json(clinic);
});
// What the platform owner does with `npm run moderator:add`
app.post('/test/moderator/:code', async (req, res) => {
    const [person] = await db.select().from(s.accounts).where(eq(s.accounts.code, req.params.code));
    await db.insert(s.moderators).values({ accountId: person.id });
    res.end();
});
app.get('/ready', (_req, res) => void res.end());
app.listen(PORT, '127.0.0.1');
