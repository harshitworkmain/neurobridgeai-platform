import express, { type NextFunction, type Request, type Response } from 'express';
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
    // The database cannot keep a character with the number zero, which some old programs put into copied text
    if (code === '22021' || code === '22P05') return new ApiError(400, 'Please take out the unseen characters');
    if (code === '23P01') return new ApiError(409, 'This professional already has a visit at that time');
    if (code === '23503') return new ApiError(400, 'Something this refers to does not exist');
    return new ApiError(500, 'Something went wrong');
}

/** A request that cannot be read at all, such as broken JSON. Without this, Express answers with a page that shows where the code is. */
function unreadable(err: { status?: number; message: string }, _req: Request, res: Response, next: NextFunction) {
    if (res.headersSent) return next(err);
    const status = err.status && err.status < 500 ? err.status : 500;
    if (status === 500) console.error('Request error', err.message);
    res.status(status).json({ error: status === 413 ? 'This is too large' : status === 500 ? 'Something went wrong' : 'This request could not be read' });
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
    api.use(unreadable);
    return api;
}
