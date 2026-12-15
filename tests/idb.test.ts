import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { CONFIG_STORAGE_KEY, GALLERY_STORAGE_KEY, IDB_GALLERY_KEY } from '../src/constants';
import {
  getActiveWallpaperUrl,
  loadConfigAndMigrateWallpaper,
  loadWallpaperLibrary,
  sanitizeWallpaperLibrary,
  saveConfig,
  saveWallpaperLibrary,
} from '../src/storage';
import { idbGetWallpaper, idbSetWallpaper } from '../src/storage/idb';
import type { StorageBackend, WallpaperLibraryState } from '../src/types';
import { stubGlobal } from './test-globals';

const url = 'data:image/png;base64,AAAA';
const other = 'data:image/png;base64,BBBB';

function mockIdb(t: TestContext, initial?: unknown) {
  const state = {
    result: initial,
    event: 'complete' as 'complete' | 'abort' | 'error' | 'error-abort' | 'throw',
    closes: 0,
    writes: new Map<string, unknown>(),
  };
  const db = {
    onversionchange: null as (() => void) | null,
    close() { state.closes++; },
    transaction() {
      const read = { result: state.result, onsuccess: null as (() => void) | null };
      const tx = {
        oncomplete: null as (() => void) | null,
        onabort: null as (() => void) | null,
        onerror: null as (() => void) | null,
        objectStore() {
          if (state.event === 'throw') throw new Error('store unavailable');
          return {
            get: () => read,
            put(value: unknown, key: string) {
              if (state.event === 'complete') state.writes.set(key, value);
            },
          };
        },
      };
      queueMicrotask(() => {
        if (state.event === 'throw') return;
        read.onsuccess?.();
        if (state.event === 'complete') tx.oncomplete?.();
        else {
          if (state.event !== 'abort') tx.onerror?.();
          if (state.event !== 'error') tx.onabort?.();
        }
      });
      return tx;
    },
  };
  stubGlobal(t, 'indexedDB', {
    open() {
      const req = { result: db, onsuccess: null as (() => void) | null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });
  return { db, state };
}

it('waits for commit on reads and settles once on abort, quota error or sync exception', async (t) => {
  const { db, state } = mockIdb(t, url);
  for (const event of ['abort', 'error', 'error-abort', 'throw', 'complete'] as const) {
    state.event = event;
    const before = state.closes;
    assert.equal(await idbGetWallpaper(), event === 'complete' ? url : '');
    assert.equal(await idbSetWallpaper(url), event === 'complete');
    assert.equal(state.closes, before + 2);
  }
  assert.ok(db.onversionchange);
  const before = state.closes;
  db.onversionchange();
  assert.equal(state.closes, before + 1);
});

it('keeps the legacy copy through failed writes and edits, stripping only after commit', async (t) => {
  const { state } = mockIdb(t);
  stubGlobal(t, 'GM_setValue', () => { throw new Error('quota'); });
  let raw: Record<string, unknown> = { wallpaperDataUrl: url };
  const backend: StorageBackend = {
    get<T>(key: string) {
      assert.equal(key, CONFIG_STORAGE_KEY);
      return raw as T;
    },
    set(_key, value) { raw = value as Record<string, unknown>; },
  };
  state.event = 'abort';
  const { config } = loadConfigAndMigrateWallpaper(backend);
  await setImmediate();
  assert.equal(raw.wallpaperDataUrl, url);
  state.event = 'complete';
  loadConfigAndMigrateWallpaper(backend);
  saveConfig({ ...config, blurPx: 7 }, backend);
  assert.equal(raw.wallpaperDataUrl, url);
  await setImmediate();
  assert.equal(raw.blurPx, 7);
  assert.equal(Object.hasOwn(raw, 'wallpaperDataUrl'), false);

  raw = { wallpaperDataUrl: url };
  loadConfigAndMigrateWallpaper(backend);
  raw.wallpaperDataUrl = other;
  await setImmediate();
  assert.equal(raw.wallpaperDataUrl, other);
});

it('reconciles valid gallery replicas by timestamp and never overrides deliberate state', async (t) => {
  const idb = { presets: [{ id: 'a', dataUrl: url }], activeId: 'a', updatedAt: 10 };
  const { state } = mockIdb(t, idb);
  let gm: unknown = { ...idb, auroraMode: true, updatedAt: 11 };
  stubGlobal(t, 'GM_getValue', (key: string) => key === GALLERY_STORAGE_KEY ? gm : null);
  assert.equal((await loadWallpaperLibrary(url)).auroraMode, true);
  gm = { ...idb, auroraMode: true, updatedAt: 9 };
  assert.equal(getActiveWallpaperUrl(await loadWallpaperLibrary(other)), url);
  gm = { presets: [{ dataUrl: 'invalid' }], updatedAt: 12 };
  assert.equal(getActiveWallpaperUrl(await loadWallpaperLibrary(other)), url);
  gm = { presets: [], auroraMode: true, updatedAt: 13 };
  assert.equal((await loadWallpaperLibrary(other)).presets.length, 0);
  assert.equal(state.writes.size, 0);

  gm = null;
  state.result = null;
  assert.equal(getActiveWallpaperUrl(await loadWallpaperLibrary(other)), other);
  const seeded = state.writes.get(IDB_GALLERY_KEY) as WallpaperLibraryState;
  assert.ok(seeded.updatedAt);
  await saveWallpaperLibrary({ ...seeded, presets: [], activeId: null, auroraMode: true });
  const cleared = state.writes.get(IDB_GALLERY_KEY) as WallpaperLibraryState;
  assert.ok(cleared.updatedAt && cleared.updatedAt > seeded.updatedAt);
  assert.equal(cleared.presets.length, 0);
  for (const updatedAt of [-1, NaN, Infinity, {}, '12']) {
    assert.equal(sanitizeWallpaperLibrary({ updatedAt }).updatedAt, undefined);
  }
});

it('keeps a fresher GM fallback when an older IDB write finishes late', async (t) => {
  mockIdb(t);
  const lib = sanitizeWallpaperLibrary({ presets: [], auroraMode: true });
  let fallback: WallpaperLibraryState | null = null;
  stubGlobal(t, 'GM_getValue', () => fallback);
  stubGlobal(t, 'GM_deleteValue', () => { fallback = null; });
  const pending = saveWallpaperLibrary(lib);
  fallback = { ...lib, updatedAt: Date.now() + 5000 };
  await pending;
  assert.ok(fallback);
  assert.equal((await loadWallpaperLibrary()).updatedAt, fallback.updatedAt);
});
