/** Private storage for voice recordings. Only this server can reach it; every request goes through the access rules first. */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

export type FileStore = {
    put(path: string, content: Buffer, type: string): Promise<void>;
    get(path: string): Promise<Buffer | null>;
    remove(path: string): Promise<void>;
};

const BUCKET = 'recordings';
const client = (url: string, secretKey: string) => createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

export function supabaseFiles(url: string, secretKey: string): FileStore {
    const bucket = client(url, secretKey).storage.from(BUCKET);
    return {
        async put(path, content, contentType) {
            const { error } = await bucket.upload(path, content, { contentType });
            if (error) throw error;
        },
        async get(path) {
            const { data, error } = await bucket.download(path);
            return error ? null : Buffer.from(await data.arrayBuffer());
        },
        async remove(path) {
            const { error } = await bucket.remove([path]);
            if (error) throw error;
        }
    };
}

export async function makePrivateBucket(url: string, secretKey: string) {
    const { storage } = client(url, secretKey);
    const { data } = await storage.getBucket(BUCKET);
    if (data?.public) throw new Error(`The storage bucket "${BUCKET}" is public. Make it private in Supabase first.`);
    if (data) return;
    const { error } = await storage.createBucket(BUCKET, { public: false, fileSizeLimit: '4MB' });
    if (error) throw error;
}

/** For building on one computer. Paths are made of ids checked by the API, never of what a person typed. */
export const folderFiles = (folder: string): FileStore => ({
    async put(path, content) {
        await mkdir(dirname(join(folder, path)), { recursive: true });
        await writeFile(join(folder, path), content);
    },
    get: path => readFile(join(folder, path)).catch(() => null),
    remove: path => rm(join(folder, path), { force: true })
});

export function memoryFiles(): FileStore & { all: Map<string, Buffer> } {
    const all = new Map<string, Buffer>();
    return { all, put: async (path, content) => void all.set(path, content), get: async path => all.get(path) ?? null, remove: async path => void all.delete(path) };
}
