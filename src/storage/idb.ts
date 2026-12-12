import { IDB_NAME, IDB_STORE, IDB_WALLPAPER_KEY } from '../constants';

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

export async function idbGetWallpaper(): Promise<string> {
  try {
    const db = await openDb();
    return await new Promise<string>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_WALLPAPER_KEY);
      req.onsuccess = () => {
        resolve(typeof req.result === 'string' ? req.result : '');
      };
      req.onerror = () => resolve('');
      tx.oncomplete = () => db.close();
    });
  } catch {
    return '';
  }
}

export async function idbSetWallpaper(dataUrl: string): Promise<boolean> {
  try {
    const db = await openDb();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      if (dataUrl) {
        store.put(dataUrl, IDB_WALLPAPER_KEY);
      } else {
        store.delete(IDB_WALLPAPER_KEY);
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
