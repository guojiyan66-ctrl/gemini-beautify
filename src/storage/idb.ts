import { IDB_GALLERY_KEY, IDB_NAME, IDB_STORE, IDB_WALLPAPER_KEY } from '../constants';
import type { WallpaperLibraryState } from '../types';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function runTransaction(
  mode: IDBTransactionMode,
  start: (store: IDBObjectStore) => void
): Promise<boolean> {
  let db: IDBDatabase | undefined;
  try {
    db = await openDb();
    const tx = db.transaction(IDB_STORE, mode);
    return await new Promise<boolean>((resolve) => {
      // The first terminal event settles the promise, even if error is followed by abort.
      tx.oncomplete = () => resolve(true);
      tx.onabort = tx.onerror = () => resolve(false);
      start(tx.objectStore(IDB_STORE));
    });
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

async function idbGetValue<T>(key: string): Promise<T | null> {
  let value: T | null = null;
  const committed = await runTransaction('readonly', (store) => {
    const req = store.get(key);
    req.onsuccess = () => {
      value = (req.result as T | undefined) ?? null;
    };
  });
  return committed ? value : null;
}

function idbSetValue(key: string, value: unknown): Promise<boolean> {
  return runTransaction('readwrite', (store) => {
    if (value === null || value === undefined || value === '') {
      store.delete(key);
    } else {
      store.put(value, key);
    }
  });
}

export async function idbGetWallpaper(): Promise<string> {
  const val = await idbGetValue<unknown>(IDB_WALLPAPER_KEY);
  return typeof val === 'string' ? val : '';
}

export async function idbSetWallpaper(dataUrl: string): Promise<boolean> {
  return idbSetValue(IDB_WALLPAPER_KEY, dataUrl || null);
}

export async function idbGetGallery(): Promise<unknown> {
  return idbGetValue<unknown>(IDB_GALLERY_KEY);
}

export async function idbSetGallery(lib: WallpaperLibraryState): Promise<boolean> {
  // An empty gallery still records a deliberate reset and its freshness.
  return idbSetValue(IDB_GALLERY_KEY, lib);
}
