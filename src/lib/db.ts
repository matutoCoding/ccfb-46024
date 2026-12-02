// IndexedDB 持久层：clays / accessories / designs / orders + meta
import type { Accessory, Clay, Order, PotDesign, StoreName } from '../types';
import { LIBRARY_ACCESSORIES, LIBRARY_CLAYS, LIBRARY_DESIGNS } from '../data/seed';

const DB_NAME = 'zisha-designer-db';
const DB_VERSION = 1;
export const STORES: StoreName[] = ['clays', 'accessories', 'designs', 'orders'];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const r = fn(t.objectStore(store));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      }),
  );
}

export const db = {
  async all<T>(store: StoreName): Promise<T[]> {
    return tx(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
  },
  async get<T>(store: StoreName, id: string): Promise<T | undefined> {
    return tx(store, 'readonly', (s) => s.get(id) as IDBRequest<T | undefined>);
  },
  async put<T>(store: StoreName, value: T): Promise<T> {
    return tx(store, 'readwrite', (s) => s.put(value) as IDBRequest<IDBValidKey>).then(() => value);
  },
  async bulkPut<T>(store: StoreName, values: T[]): Promise<void> {
    const database = await openDb();
    return new Promise((resolve, reject) => {
      const t = database.transaction(store, 'readwrite');
      const s = t.objectStore(store);
      for (const v of values) s.put(v);
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    });
  },
  async remove(store: StoreName, id: string): Promise<void> {
    await tx(store, 'readwrite', (s) => s.delete(id));
  },
  async meta<T>(key: string): Promise<T | undefined> {
    return tx('meta', 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
  },
  async setMeta(key: string, value: unknown): Promise<void> {
    await tx('meta', 'readwrite', (s) => s.put(value, key));
  },
};

/** 首次启动灌入种子数据；已初始化则跳过 */
export async function ensureSeed(): Promise<void> {
  const seeded = await db.meta<number>('seededAt');
  if (seeded) return;
  await db.bulkPut<Clay>('clays', LIBRARY_CLAYS);
  await db.bulkPut<Accessory>('accessories', LIBRARY_ACCESSORIES);
  await db.bulkPut<PotDesign>('designs', LIBRARY_DESIGNS);
  await db.setMeta('seededAt', Date.now());
}

export async function resetToSeed(): Promise<void> {
  for (const store of STORES) {
    const database = await openDb();
    await new Promise<void>((resolve, reject) => {
      const t = database.transaction(store, 'readwrite');
      t.objectStore(store).clear();
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    });
  }
  await db.bulkPut<Clay>('clays', LIBRARY_CLAYS);
  await db.bulkPut<Accessory>('accessories', LIBRARY_ACCESSORIES);
  await db.bulkPut<PotDesign>('designs', LIBRARY_DESIGNS);
  await db.setMeta('seededAt', Date.now());
}
