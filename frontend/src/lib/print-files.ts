import { writable } from 'svelte/store';

export const localModels = writable<string[]>([]);
const limit = 16 * 1024 * 1024;
export function validateSTL(bytes: Uint8Array) {
  const invalid = () => {
    throw Error('Invalid STL');
  };
  if (!bytes.length || bytes.length > limit) invalid();
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > 84 && v.getUint32(80, true) * 50 + 84 === bytes.length) {
    for (let i = 84; i < bytes.length; i += 50)
      for (let j = 0; j < 48; j += 4) if (!Number.isFinite(v.getFloat32(i + j, true))) invalid();
    return;
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
  if (!/^solid\b/i.test(text) || !/endsolid\b[^\r\n]*$/i.test(text)) invalid();
  const facets = text.split(/\bendfacet\b/i);
  if (facets.length < 2) invalid();
  for (const facet of facets.slice(0, -1)) {
    const vertices = [...facet.matchAll(/\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)];
    if (
      !/\bfacet\s+normal\b/i.test(facet) ||
      vertices.length !== 3 ||
      vertices.some((m) => m.slice(1).some((n) => !Number.isFinite(Number(n))))
    )
      invalid();
  }
}
let db: Promise<IDBDatabase> | undefined;
async function models() {
  db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('marblerun.prints', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('models');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return db;
}
async function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await models()).transaction('models', mode);
  const request = op(tx.objectStore('models'));
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
export async function refreshModels() {
  const keys = await run('readonly', (s) => s.getAllKeys());
  localModels.set(keys.map(String));
}
export async function attachModel(id: string, file: File | null) {
  if (file) {
    if (!/\.stl$/i.test(file.name) || file.size > limit) throw Error('Expected STL up to 16 MiB');
    const bytes = new Uint8Array(await file.arrayBuffer());
    validateSTL(bytes);
    await run('readwrite', (s) => s.put(bytes, id));
  } else await run('readwrite', (s) => s.delete(id));
  await refreshModels();
}
export async function readModel(id: string): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await run('readonly', (s) => s.get(id));
  if (!(bytes instanceof Uint8Array)) throw Error('Missing local file');
  validateSTL(bytes);
  return new Uint8Array(bytes);
}
