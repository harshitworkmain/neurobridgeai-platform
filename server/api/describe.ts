/** Writes docs/openapi.json from the same rules that check every request: npm run docs:api */
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';
import { routes } from './routes.ts';

export const file = fileURLToPath(new URL('../../docs/openapi.json', import.meta.url));

export function describe() {
    const paths: Record<string, Record<string, unknown>> = {};
    for (const r of routes) {
        const path = r.path.replace(/:(\w+)/g, '{$1}');
        const names = [...r.path.matchAll(/:(\w+)/g)].map(m => m[1]);
        (paths[path] ??= {})[r.method] = {
            tags: [r.path.startsWith('/children/:childId') ? r.path.split('/')[3] ?? 'children' : r.path.split('/')[1]],
            ...(r.reads && { description: `The family sees in its access log that someone opened: ${r.reads}.` }),
            ...(names.length && { parameters: names.map(name => ({ name, in: 'path', required: true, schema: { type: 'string', format: 'uuid' } })) }),
            ...(r.body && { requestBody: { required: true, content: { 'application/json': { schema: { ...z.toJSONSchema(r.body, { io: 'input', unrepresentable: 'any' }), $schema: undefined } } } } }),
            responses: {
                200: { description: 'Done' }, ...(r.body && { 400: { description: 'A field is missing or wrong; `fields` names it' } }), 401: { description: 'Not signed in' },
                403: { description: 'Not allowed' }, ...(names.length && { 404: { description: 'Not there, or not for this person: the answer is the same' } })
            }
        };
    }
    return `${JSON.stringify({
        openapi: '3.1.0',
        info: { title: 'Neurobridge API', version: '2', description: 'Made from server/api/routes.ts by `npm run docs:api`. Do not edit by hand. Database rules decide what each person sees.' },
        servers: [{ url: '/api/v2' }], security: [{ signIn: [] }],
        components: { securitySchemes: { signIn: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'The access token of a Supabase sign-in' } } }, paths
    }, null, 2)}\n`;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(file, describe());
