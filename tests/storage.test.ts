import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG } from '../src/constants';
import {
  loadConfigAndMigrateWallpaper,
  sanitizeConfig,
  sanitizeWallpaperDataUrl,
} from '../src/storage';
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

describe('sanitizeConfig', () => {
  it('clamps out-of-range numeric values and falls back on invalid theme', () => {
    const clean = sanitizeConfig({
      theme: 'unknown_theme',
      chatWidth: 9999,
      blurPx: -5,
      fontSize: 40,
      cardOpacity: 5,
      wallpaperDim: 200,
    });

    assert.equal(clean.theme, DEFAULT_CONFIG.theme);
    assert.equal(clean.chatWidth, 1600);
    assert.equal(clean.blurPx, 0);
    assert.equal(clean.fontSize, 20);
    assert.equal(clean.cardOpacity, 30);
    assert.equal(clean.wallpaperDim, 90);
    assert.equal(clean.zenPreset, 'off');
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
  it('extracts legacy wallpaperDataUrl and strips it from config storage', () => {
    const backend = createMemoryBackend({
      [CONFIG_STORAGE_KEY]: {
        enabled: true,
        theme: 'catppuccin',
        cardOpacity: 75,
        wallpaperDataUrl: 'data:image/png;base64,LEGACY',
      },
    });

    const result = loadConfigAndMigrateWallpaper(backend);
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
