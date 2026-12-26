import express, { type Request, type Response } from 'express';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import * as s from '../database/schema.ts';
import { asCaller, logRead, type Caller, type Database } from '../database/session.ts';
import type { FileStore } from '../files.ts';
import type { VerifyToken } from './auth.ts';
import { ApiError, routes, type Models, type Route } from './routes.ts';

const isUuid = (value: string) => z.uuid().safeParse(value).success;

/** Database refusals become plain answers. Details stay in the server log. */
function toApiError(err: unknown): ApiError {
    if (err instanceof ApiError) return err;
    const code = ((err as Error).cause as { code?: string } | undefined)?.code ?? (err as { code?: string }).code;
    if (code === '42501') return new ApiError(403, 'You are not allowed to do this');
    if (code === '23505') return new ApiError(409, 'This already exists');
    if (code === '23503') return new ApiError(400, 'Something this refers to does not exist');
    return new ApiError(500, 'Something went wrong');
}

/** `onSaved` is told which child got something new for the models to read. */
export function createApi(db: Database, verifyToken: VerifyToken, files: FileStore, models: Models = { shelf: { models: [], refused: [], folder: '' }, speech: false }, onSaved: (childId: string) => void = () => {}) {
    const api = express.Router();
    api.use((_req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" }); next(); });
    // For a service that watches whether the platform is up. Says nothing else.
    api.get('/health', async (_req, res) => {
        const ok = await db.execute(sql`select 1`).then(() => true, () => false);
        res.status(ok ? 200 : 503).set('Cache-Control', 'no-store').json({ ok });
    });
    api.use(express.json({ limit: '4mb' }));

    const handle = (route: Route) => async (req: Request, res: Response) => {
        let caller: Caller;
        try {
            const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
            caller = await verifyToken(token ?? '');
        } catch {
            return void res.status(401).json({ error: 'Please sign in' });
        }
        try {
            const { childId = '', id = '' } = req.params as Record<string, string>;
            if ([childId, id].some(v => v && !isUuid(v))) throw new ApiError(404, 'Not found');
            let body: unknown;
            if (route.body) {
                const parsed = route.body.safeParse(req.body);
                if (!parsed.success) return void res.status(400).json({ error: 'Please check these fields', fields: z.flattenError(parsed.error).fieldErrors });
                body = parsed.data;
            }
            const result = await asCaller(db, caller, async tx => {
                if (childId) {
                    const [seen] = await tx.select({ id: s.children.id }).from(s.children).where(eq(s.children.id, childId));
                    if (!seen) throw new ApiError(404, 'Not found');
                    if (route.reads) await logRead(tx, caller, childId, route.reads);
                }
                return route.run({ tx, files, caller, childId, id, body, models });
            });
            if (route.scores && childId) onSaved(childId);
            res.set('Cache-Control', 'no-store').json(result);
        } catch (err) {
            const known = toApiError(err);
            // The query text can hold a child's details, so log only the kind of failure
            if (known.status === 500) console.error('API error', route.method, route.path, (err as Error).name, ((err as Error).cause as { code?: string })?.code ?? '');
            res.status(known.status).json({ error: known.message });
        }
    };

    for (const route of routes) api[route.method](route.path, handle(route));
    api.use((_req, res) => void res.status(404).json({ error: 'Not found' }));
    return api;
}
