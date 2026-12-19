import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, MAX_WALLPAPER_PRESETS } from '../src/constants';
import {
  bindWallpaperToTheme,
  createDefaultBackend,
  estimateDataUrlBytes,
  formatIntervalLabel,
  getActiveWallpaperUrl,
  getNextAutoSwitchTheme,
  loadConfigAndMigrateWallpaper,
  patchWallpaperThumb,
  removeWallpaperPreset,
  sanitizeAutoSwitchConfig,
  sanitizeConfig,
  saveConfig,
  sanitizeWallpaperDataUrl,
  sanitizeWallpaperLibrary,
  selectWallpaperPreset,
  syncLibraryForTheme,
  upsertWallpaperPreset,
} from '../src/storage';
import { getThemePreset } from '../src/themes';
import { stubGlobal } from './test-globals';
import type { StorageBackend } from '../src/types';

function createMemoryBackend(initial: Record<string, unknown> = {}): StorageBackend {
  const store = new Map<string, unknown>(Object.entries(initial));
  return {
    get<T>(key: string): T | null {
      return (store.has(key) ? store.get(key) : null) as T | null;
    },
    set<T>(key: string, value: T): void {
      store.set(key, value);
    },
  };
}

it('counts decoded wallpaper bytes with zero, one or two Base64 padding characters', () => {
  const prefix = 'data:image/png;base64,';
  for (const [payload, bytes] of [['', 0], ['YQ==', 1], ['YWI=', 2], ['YWJj', 3], ['YWJjZA==', 4]] as const) {
    assert.equal(estimateDataUrlBytes(prefix + payload), bytes);
  }
  const lib = sanitizeWallpaperLibrary({ presets: [{ id: 'a', dataUrl: prefix + 'YQ==' }] });
  assert.equal(lib.presets[0].bytes, 1);
});

describe('sanitizeConfig', () => {
  it('enables the wallpaper reading guard by default and accepts only booleans', () => {
    assert.equal(DEFAULT_CONFIG.wallpaperReadingGuard, true);
    for (const value of [undefined, null, 'true', 1, {}, false, true]) {
      const expected: boolean = typeof value === 'boolean' ? value : DEFAULT_CONFIG.wallpaperReadingGuard;
      assert.equal(sanitizeConfig({ wallpaperReadingGuard: value }).wallpaperReadingGuard, expected);
    }
    const backend = createMemoryBackend();
    saveConfig({ ...DEFAULT_CONFIG, wallpaperReadingGuard: false }, backend);
    assert.equal(loadConfigAndMigrateWallpaper(backend).config.wallpaperReadingGuard, false);
  });

  it('rejects prototype keys for themes, bindings and fonts', () => {
    for (const key of ['constructor', 'toString', '__proto__']) {
      const cfg = sanitizeConfig({ theme: key, fontPreset: key, autoSwitch: { order: [key, 'cyber'] } });
      assert.equal(cfg.theme, DEFAULT_CONFIG.theme);
      assert.equal(cfg.fontPreset, DEFAULT_CONFIG.fontPreset);
      assert.deepEqual(cfg.autoSwitch.order, ['cyber-grid']);
      assert.equal(getThemePreset(key).id, 'woodfish');
      const lib = sanitizeWallpaperLibrary({
        presets: [{ id: 'p', dataUrl: 'data:image/png;base64,AAAA' }],
        themeBindings: { [key]: 'p', woodfish: 'p' },
      });
      assert.deepEqual(lib.themeBindings, { woodfish: 'p' });
    }
  });

  it('only coerces nonblank numeric strings and preserves zero', () => {
    for (const bad of [null, true, false, '', '  ', [12], [], { toString: 0 }, Infinity, NaN, Symbol()]) {
      const cfg = sanitizeConfig({ blurPx: bad, autoSwitch: { intervalSec: bad } });
      assert.equal(cfg.blurPx, DEFAULT_CONFIG.blurPx);
      assert.equal(cfg.autoSwitch.intervalSec, DEFAULT_CONFIG.autoSwitch.intervalSec);
    }
    assert.equal(sanitizeConfig({ blurPx: ' 0 ' }).blurPx, 0);
    assert.equal(sanitizeAutoSwitchConfig({ intervalSec: ' 22.6 ' }).intervalSec, 23);
  });

  it('clamps out-of-range numeric values and falls back on invalid theme', () => {
    const clean = sanitizeConfig({
      theme: 'unknown_theme',
      chatWidth: 9999,
      blurPx: -5,
      fontSize: 40,
      cardOpacity: 5,
      wallpaperDim: 200,
      fontPreset: 'comic-sans',
      lineHeight: 5.5,
      paragraphGap: 1,
    });

    assert.equal(clean.theme, DEFAULT_CONFIG.theme);
    assert.equal(clean.chatWidth, 1600);
    assert.equal(clean.blurPx, 0);
    assert.equal(clean.fontSize, 20);
    assert.equal(clean.cardOpacity, 30);
    assert.equal(clean.wallpaperDim, 90);
    assert.equal(clean.zenPreset, 'off');
    assert.equal(clean.fontPreset, 'sans');
    assert.equal(clean.lineHeight, 2.2);
    assert.equal(clean.paragraphGap, 4);
    assert.equal(sanitizeConfig({ fontPreset: 'serif', lineHeight: 1.85, paragraphGap: 18 }).fontPreset, 'serif');
    assert.equal(sanitizeConfig({ fontPreset: 'mono', lineHeight: 1.0 }).lineHeight, 1.4);
  });

  it('migrates legacy boolean zenMode into zenPreset', () => {
    assert.equal(sanitizeConfig({ zenMode: true }).zenPreset, 'clean');
    assert.equal(sanitizeConfig({ zenMode: false }).zenPreset, 'off');
    assert.equal(sanitizeConfig({ zenMode: true, zenPreset: 'cinema' }).zenPreset, 'cinema');
    assert.equal(sanitizeConfig({ zenPreset: 'invalid' }).zenPreset, 'off');
  });

  it('sanitizes FX toggles and fxPalette', () => {
    const clean = sanitizeConfig({
      codeMathPolish: false,
      streamingGlow: false,
      miniToc: false,
      fabTopPct: 99,
      rainbowText: false,
      glowHalo: false,
      typingFx: false,
      mouseTrail: false,
      fxPalette: 'gold',
    });
    assert.equal(clean.codeMathPolish, false);
    assert.equal(clean.streamingGlow, false);
    assert.equal(clean.miniToc, false);
    assert.equal(clean.fabTopPct, 90);
    assert.equal(sanitizeConfig({ fabTopPct: 2 }).fabTopPct, 10);
    assert.equal(sanitizeConfig({}).codeMathPolish, true);
    assert.equal(sanitizeConfig({}).streamingGlow, true);
    assert.equal(sanitizeConfig({}).miniToc, true);
    assert.equal(sanitizeConfig({}).fabTopPct, 50);
    assert.equal(clean.rainbowText, false);
    assert.equal(clean.glowHalo, false);
    assert.equal(clean.typingFx, false);
    assert.equal(clean.mouseTrail, false);
    assert.equal(clean.fxPalette, 'gold');
    assert.equal(sanitizeConfig({ fxPalette: 'neon' }).fxPalette, 'rainbow');
  });

  it('migrates legacy and removed theme IDs to current presets', () => {
    assert.equal(sanitizeConfig({ theme: 'aurora' }).theme, 'emerald-abyss');
    assert.equal(sanitizeConfig({ theme: 'paper' }).theme, 'woodfish');
    assert.equal(sanitizeConfig({ theme: 'cyber' }).theme, 'cyber-grid');
    assert.equal(sanitizeConfig({ theme: 'ivory-silk' }).theme, 'woodfish');
    assert.equal(sanitizeConfig({ theme: 'matcha-paper' }).theme, 'emerald-abyss');
  });
});

describe('loadConfigAndMigrateWallpaper', () => {
  it('strips the embedded wallpaper immediately after a successful GM write', (t) => {
    let saved: unknown;
    stubGlobal(t, 'GM_setValue', (_key: string, value: unknown) => { saved = value; });
    const backend = createMemoryBackend({
      [CONFIG_STORAGE_KEY]: {
        enabled: true,
        theme: 'catppuccin',
        cardOpacity: 75,
        wallpaperDataUrl: 'data:image/png;base64,LEGACY',
      },
    });

    const result = loadConfigAndMigrateWallpaper(backend);
    assert.equal(saved, result.syncWallpaper);
    assert.equal(result.migratedFromConfig, true);
    assert.equal(result.syncWallpaper, 'data:image/png;base64,LEGACY');
    assert.equal(result.config.theme, 'sakura-twilight');
    assert.equal(result.config.cardOpacity, 75);

    const savedConfig = backend.get<Record<string, unknown>>(CONFIG_STORAGE_KEY);
    if (!savedConfig) {
      assert.fail('expected savedConfig to be defined');
    }
    assert.equal('wallpaperDataUrl' in savedConfig, false);
  });
});

describe('createDefaultBackend freshness', () => {
  it('prefers fresher localStorage config if GM_setValue failed on last write', (t) => {
    let gmStore: Record<string, unknown> = { theme: 'woodfish', chatWidth: 940 };
    const lsMap = new Map<string, string>();
    let failGmWrite = false;
    stubGlobal(t, 'GM_getValue', (key: string) => (key === CONFIG_STORAGE_KEY ? gmStore : null));
    stubGlobal(t, 'GM_setValue', (key: string, val: unknown) => {
      if (key !== CONFIG_STORAGE_KEY) return;
      if (failGmWrite) throw new Error('gm write failed');
      gmStore = val as Record<string, unknown>;
    });
    stubGlobal(t, 'window', {
      localStorage: {
        getItem: (key: string) => lsMap.get(key) ?? null,
        setItem: (key: string, val: string) => { lsMap.set(key, val); },
      },
    });

    const backend = createDefaultBackend();
    saveConfig({ ...DEFAULT_CONFIG, theme: 'woodfish', chatWidth: 960 }, backend);
    assert.equal(sanitizeConfig(backend.get(CONFIG_STORAGE_KEY)).chatWidth, 960);

    failGmWrite = true;
    saveConfig({ ...DEFAULT_CONFIG, theme: 'cyber-grid', chatWidth: 1200 }, backend);
    const recovered = sanitizeConfig(backend.get(CONFIG_STORAGE_KEY));
    assert.equal(recovered.theme, 'cyber-grid');
    assert.equal(recovered.chatWidth, 1200);
    assert.equal('_savedAt' in recovered, false);

    // Legacy tie without timestamps keeps GM primary.
    gmStore = { ...DEFAULT_CONFIG, theme: 'emerald-abyss' };
    lsMap.set(CONFIG_STORAGE_KEY, JSON.stringify({ ...DEFAULT_CONFIG, theme: 'velvet-crimson' }));
    assert.equal(sanitizeConfig(backend.get(CONFIG_STORAGE_KEY)).theme, 'emerald-abyss');
  });
});

describe('sanitizeWallpaperDataUrl', () => {
  it('accepts valid image data URLs and rejects malformed or non-image inputs', () => {
    assert.equal(
      sanitizeWallpaperDataUrl('data:image/webp;base64,QUFB'),
      'data:image/webp;base64,QUFB'
    );
    assert.equal(sanitizeWallpaperDataUrl('data:image/png;base64,abc"),url(evil'), '');
    assert.equal(sanitizeWallpaperDataUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeWallpaperDataUrl('https://example.com/a.png'), '');
  });
});

describe('wallpaper library management', () => {
  it('upserts, deduplicates, selects, and removes presets without losing other presets on aurora reset', () => {
    let lib = sanitizeWallpaperLibrary(null);
    assert.equal(lib.presets.length, 0);
    assert.equal(lib.activeId, null);

    const add1 = upsertWallpaperPreset(lib, {
      name: 'asuka.png',
      dataUrl: 'data:image/png;base64,AAA1',
      bytes: 1200,
    });
    assert.equal(add1.ok, true);
    if (!add1.ok) assert.fail('expected add1 ok');
    lib = add1.library;
    assert.equal(add1.preset.name, 'asuka');
    assert.equal(getActiveWallpaperUrl(lib), 'data:image/png;base64,AAA1');

    const add2 = upsertWallpaperPreset(lib, {
      name: 'night-sky.webp',
      dataUrl: 'data:image/webp;base64,BBB2',
      bytes: 2400,
    });
    assert.equal(add2.ok, true);
    if (!add2.ok) assert.fail('expected add2 ok');
    lib = add2.library;
    assert.equal(lib.presets.length, 2);
    assert.equal(lib.activeId, add2.preset.id);

    // Duplicate dataUrl re-selects existing preset instead of creating a duplicate
    const dup = upsertWallpaperPreset(lib, {
      name: 'asuka-renamed.png',
      dataUrl: 'data:image/png;base64,AAA1',
    });
    assert.equal(dup.ok, true);
    if (!dup.ok) assert.fail('expected dup ok');
    lib = dup.library;
    assert.equal(lib.presets.length, 2);
    assert.equal(lib.activeId, add1.preset.id);

    // Selecting null clears active wallpaper (aurora gradient) while keeping presets & bindings intact
    const cleared = selectWallpaperPreset(lib, null);
    lib = cleared.library;
    assert.equal(cleared.activeUrl, '');
    assert.equal(lib.presets.length, 2);
    assert.equal(lib.activeId, null);
    assert.equal(lib.auroraMode, true);

    // Selecting by ID restores it immediately
    const reselected = selectWallpaperPreset(lib, add2.preset.id);
    lib = reselected.library;
    assert.equal(reselected.activeUrl, 'data:image/webp;base64,BBB2');
    assert.equal(lib.auroraMode, false);

    // Deleting active preset clears activeUrl while keeping remaining presets
    const removed = removeWallpaperPreset(lib, add2.preset.id);
    assert.equal(removed.library.presets.length, 1);
    assert.equal(removed.activeUrl, '');
  });

  it('binds wallpapers 1-to-1 to themes and auto-switches when theme changes', () => {
    let lib = sanitizeWallpaperLibrary(null);
    const w1 = upsertWallpaperPreset(lib, { name: 'sunset', dataUrl: 'data:image/png;base64,SUN1' });
    if (!w1.ok) assert.fail('w1 failed');
    lib = w1.library;
    const w2 = upsertWallpaperPreset(lib, { name: 'sakura', dataUrl: 'data:image/png;base64,SAK2' });
    if (!w2.ok) assert.fail('w2 failed');
    lib = w2.library;

    // Bind w1 -> woodfish and w2 -> sakura-twilight
    lib = bindWallpaperToTheme(lib, w1.preset.id, 'woodfish', 'sakura-twilight').library;
    lib = bindWallpaperToTheme(lib, w2.preset.id, 'sakura-twilight', 'sakura-twilight').library;
    assert.equal(lib.themeBindings.woodfish, w1.preset.id);
    assert.equal(lib.themeBindings['sakura-twilight'], w2.preset.id);

    // Switching theme auto-switches active wallpaper to bound preset
    const toWoodfish = syncLibraryForTheme(lib, 'woodfish');
    assert.equal(toWoodfish.activeUrl, 'data:image/png;base64,SUN1');
    assert.equal(toWoodfish.library.activeId, w1.preset.id);

    // Aurora mode stays Aurora across theme switches until exiting Aurora mode
    const inAurora = selectWallpaperPreset(toWoodfish.library, null).library;
    const auroraSwitch = syncLibraryForTheme(inAurora, 'sakura-twilight', false);
    assert.equal(auroraSwitch.activeUrl, '');
    assert.equal(auroraSwitch.library.auroraMode, true);

    // Exiting Aurora mode immediately restores bound wallpaper for current theme
    const exitAurora = syncLibraryForTheme(auroraSwitch.library, 'sakura-twilight', true);
    assert.equal(exitAurora.activeUrl, 'data:image/png;base64,SAK2');
    assert.equal(exitAurora.library.auroraMode, false);

    // Removing a bound preset cleans up its theme binding cleanly
    const afterRemove = removeWallpaperPreset(exitAurora.library, w2.preset.id).library;
    assert.equal(afterRemove.themeBindings['sakura-twilight'], undefined);
  });

  it('rejects invalid URLs and enforces max preset capacity', () => {
    let lib = sanitizeWallpaperLibrary(null);
    const bad = upsertWallpaperPreset(lib, { name: 'bad', dataUrl: 'https://evil.test/x.png' });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.reason, 'invalid');

    for (let i = 0; i < MAX_WALLPAPER_PRESETS; i += 1) {
      const res = upsertWallpaperPreset(lib, {
        name: `wall-${i}`,
        dataUrl: `data:image/png;base64,IMG${i}`,
      });
      assert.equal(res.ok, true);
      if (res.ok) lib = res.library;
    }
    const overflow = upsertWallpaperPreset(lib, {
      name: 'extra',
      dataUrl: 'data:image/png;base64,EXTRA',
    });
    assert.equal(overflow.ok, false);
    if (!overflow.ok) assert.equal(overflow.reason, 'full');
  });

  it('stores, sanitizes, and backfills lightweight gallery thumbnails without overriding full dataUrl', () => {
    const fullUrl = 'data:image/webp;base64,' + 'A'.repeat(400);
    const smallThumb = 'data:image/webp;base64,BBBB';
    const oversizedThumb = 'data:image/webp;base64,' + 'C'.repeat(500);

    const added = upsertWallpaperPreset(sanitizeWallpaperLibrary(null), {
      name: 'eva.png',
      dataUrl: fullUrl,
      thumbDataUrl: smallThumb,
    });
    assert.equal(added.ok, true);
    if (!added.ok) return;
    assert.equal(added.preset.thumbDataUrl, smallThumb);

    // Sanitizing rejects oversized or unsafe thumbnails
    const sanitized = sanitizeWallpaperLibrary({
      presets: [
        { id: 'p1', dataUrl: fullUrl, thumbDataUrl: oversizedThumb },
        { id: 'p2', dataUrl: fullUrl, thumbDataUrl: 'javascript:alert(1)' },
        { id: 'p3', dataUrl: fullUrl, thumbDataUrl: smallThumb },
      ],
      activeId: 'p1',
      auroraMode: true,
    });
    assert.equal(sanitized.presets[0].thumbDataUrl, undefined);
    assert.equal(sanitized.presets[1].thumbDataUrl, undefined);
    assert.equal(sanitized.presets[2].thumbDataUrl, smallThumb);

    // Backfilling a legacy preset preserves activeId & auroraMode and ignores oversized/duplicate thumbs
    const patched = patchWallpaperThumb(sanitized, 'p1', smallThumb);
    assert.equal(patched.changed, true);
    assert.equal(patched.library.presets[0].thumbDataUrl, smallThumb);
    assert.equal(patched.library.activeId, 'p1');
    assert.equal(patched.library.auroraMode, true);
    assert.equal(patchWallpaperThumb(patched.library, 'p1', smallThumb).changed, false);
    assert.equal(patchWallpaperThumb(patched.library, 'p1', oversizedThumb).changed, false);
  });
});

describe('autoSwitch config & rotation order', () => {
  it('sanitizes interval bounds, deduplicates custom order, and falls back when empty', () => {
    const clean = sanitizeAutoSwitchConfig({
      enabled: true,
      intervalSec: 2,
      order: ['cyber-grid', 'woodfish', 'cyber-grid', 'invalid-theme'],
    });
    assert.equal(clean.enabled, true);
    assert.equal(clean.intervalSec, 5);
    assert.deepEqual(clean.order, ['cyber-grid', 'woodfish']);

    const tooLong = sanitizeAutoSwitchConfig({
      intervalSec: 999999,
      order: [],
    });
    assert.equal(tooLong.enabled, false);
    assert.equal(tooLong.intervalSec, 86400);
    assert.deepEqual(tooLong.order, DEFAULT_CONFIG.autoSwitch.order);
  });

  it('cycles along custom order and formats Chinese interval labels', () => {
    const order = ['sakura-twilight', 'cyber-grid', 'woodfish'] as const;
    assert.equal(getNextAutoSwitchTheme('sakura-twilight', [...order]), 'cyber-grid');
    assert.equal(getNextAutoSwitchTheme('woodfish', [...order]), 'sakura-twilight');
    assert.equal(getNextAutoSwitchTheme('emerald-abyss', [...order]), 'sakura-twilight');
    assert.equal(getNextAutoSwitchTheme('cyber-grid', ['cyber-grid']), null);

    assert.equal(formatIntervalLabel(45), '45秒');
    assert.equal(formatIntervalLabel(90), '1分30秒');
    assert.equal(formatIntervalLabel(300), '5分钟');
    assert.equal(formatIntervalLabel(3600), '1小时');
  });
});
