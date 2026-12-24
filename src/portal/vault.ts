/**
 * Keeps unfinished work on this device in scrambled form. The key cannot be copied out of the browser,
 * so what is stored is unreadable anywhere else. If the key is lost, the stored work is dropped.
 */
let ready: Promise<CryptoKey> | null = null;

const inStore = <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((resolve, reject) => {
    const open = indexedDB.open('neurobridge', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
        const request = work(open.result.transaction('keys', mode).objectStore('keys'));
        request.onsuccess = () => { resolve(request.result); open.result.close(); };
        request.onerror = () => { reject(request.error); open.result.close(); };
    };
});
async function findKey() {
    const kept = await inStore<CryptoKey | undefined>('readonly', s => s.get('device'));
    if (kept) return kept;
    const made = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    // Two tabs may do this at once: whoever is first wins, and both use that key
    await inStore('readwrite', s => s.add(made, 'device')).catch(() => {});
    return await inStore<CryptoKey>('readonly', s => s.get('device'));
}
const key = () => ready ??= findKey().catch(error => { ready = null; throw error; });

const text = (bytes: Uint8Array) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
const bytes = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));

export async function seal(value: unknown) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const hidden = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(value)));
    return `${text(iv)}.${text(new Uint8Array(hidden))}`;
}
/** Gives null for anything that cannot be opened again. */
export async function unseal<T>(sealed: string | null): Promise<T | null> {
    if (!sealed) return null;
    try {
        const [iv, hidden] = sealed.split('.').map(bytes);
        return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await key(), hidden)));
    } catch {
        return null;
    }
}
