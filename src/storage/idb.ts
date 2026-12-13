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
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function idbGetValue<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

async function idbSetValue(key: string, value: unknown): Promise<boolean> {
  try {
    const db = await openDb();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      if (value === null || value === undefined || value === '') {
        store.delete(key);
      } else {
        store.put(value, key);
      }
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    });
  } catch {
    return false;
  }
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
  const isEmpty = lib.presets.length === 0 && lib.activeId === null;
  return idbSetValue(IDB_GALLERY_KEY, isEmpty ? null : lib);
}
