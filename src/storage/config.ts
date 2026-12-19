import {
  CONFIG_LIMITS,
  CONFIG_STORAGE_KEY,
  DEFAULT_CONFIG,
  FONT_PRESETS,
  GALLERY_STORAGE_KEY,
  MAX_WALLPAPER_PRESETS,
  WALLPAPER_STORAGE_KEY,
  ZEN_SCHEMES,
} from '../constants';
import type {
  AutoSwitchConfig,
  BeautifyConfig,
  FontPreset,
  FxPalette,
  StorageBackend,
  ThemeId,
  WallpaperLibraryState,
  WallpaperPreset,
  ZenPreset,
} from '../types';
import { THEMES } from '../themes';
import { idbGetGallery, idbGetWallpaper, idbSetGallery, idbSetWallpaper } from './idb';

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  acrylic: 'woodfish',
  aurora: 'emerald-abyss',
  catppuccin: 'sakura-twilight',
  nord: 'emerald-abyss',
  cyber: 'cyber-grid',
  paper: 'woodfish',
  'ivory-silk': 'woodfish',
  'matcha-paper': 'emerald-abyss',
};

const SAFE_WALLPAPER_DATA_URL_RE =
  /^data:image\/[a-z0-9.+-]+(?:;[a-z0-9=._-]+)*,[a-z0-9+/=%_-]+$/i;

export function sanitizeWallpaperDataUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return SAFE_WALLPAPER_DATA_URL_RE.test(trimmed) ? trimmed : '';
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function numOr(value: unknown, fallback: number): number {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function resolveThemeId(raw: unknown): ThemeId | null {
  if (typeof raw !== 'string') return null;
  if (Object.hasOwn(THEMES, raw)) return raw as ThemeId;
  if (Object.hasOwn(LEGACY_THEME_MAP, raw)) return LEGACY_THEME_MAP[raw];
  return null;
}

export function sanitizeAutoSwitchConfig(raw: unknown): AutoSwitchConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const intervalSec = clamp(
    Math.round(numOr(input.intervalSec, DEFAULT_CONFIG.autoSwitch.intervalSec)),
    CONFIG_LIMITS.autoSwitchIntervalSec.min,
    CONFIG_LIMITS.autoSwitchIntervalSec.max
  );

  const rawOrder = Array.isArray(input.order) ? input.order : [];
  const order: ThemeId[] = [];
  const seen = new Set<ThemeId>();
  for (const item of rawOrder) {
    const resolved = resolveThemeId(item);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      order.push(resolved);
    }
  }

  return {
    enabled:
      typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_CONFIG.autoSwitch.enabled,
    intervalSec,
    order: order.length > 0 ? order : [...DEFAULT_CONFIG.autoSwitch.order],
  };
}

export function getNextAutoSwitchTheme(currentTheme: ThemeId, order: ThemeId[]): ThemeId | null {
  if (order.length === 0) return null;
  const idx = order.indexOf(currentTheme);
  if (idx === -1) return order[0];
  const next = order[(idx + 1) % order.length];
  return next === currentTheme ? null : next;
}

export function formatIntervalLabel(seconds: number): string {
  const sec = Math.max(1, Math.round(seconds));
  if (sec < 60) return `${sec}秒`;
  if (sec < 3600) {
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;
    return remSec > 0 ? `${mins}分${remSec}秒` : `${mins}分钟`;
  }
  const hrs = Math.floor(sec / 3600);
  const remMin = Math.floor((sec % 3600) / 60);
  return remMin > 0 ? `${hrs}小时${remMin}分` : `${hrs}小时`;
}

export function sanitizeConfig(raw: unknown): BeautifyConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const theme: ThemeId = resolveThemeId(input.theme) ?? DEFAULT_CONFIG.theme;

  const validZenIds = new Set<string>(ZEN_SCHEMES.map((s) => s.id));
  let zenPreset: ZenPreset = DEFAULT_CONFIG.zenPreset;
  if (typeof input.zenPreset === 'string' && validZenIds.has(input.zenPreset)) {
    zenPreset = input.zenPreset as ZenPreset;
  } else if (typeof input.zenMode === 'boolean') {
    zenPreset = input.zenMode ? 'clean' : 'off';
  }

  const fxPalette: FxPalette =
    input.fxPalette === 'gold' || input.fxPalette === 'rainbow'
      ? input.fxPalette
      : DEFAULT_CONFIG.fxPalette;

  const fontPreset: FontPreset =
    typeof input.fontPreset === 'string' && Object.hasOwn(FONT_PRESETS, input.fontPreset)
      ? (input.fontPreset as FontPreset)
      : DEFAULT_CONFIG.fontPreset;

  const rawLineHeight = clamp(
    numOr(input.lineHeight, DEFAULT_CONFIG.lineHeight),
    CONFIG_LIMITS.lineHeight.min,
    CONFIG_LIMITS.lineHeight.max
  );
  const lineHeight = Math.round(rawLineHeight * 100) / 100;

  const paragraphGap = Math.round(
    clamp(
      numOr(input.paragraphGap, DEFAULT_CONFIG.paragraphGap),
      CONFIG_LIMITS.paragraphGap.min,
      CONFIG_LIMITS.paragraphGap.max
    )
  );

  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_CONFIG.enabled,
    theme,
    chatWidth: clamp(
      numOr(input.chatWidth, DEFAULT_CONFIG.chatWidth),
      CONFIG_LIMITS.chatWidth.min,
      CONFIG_LIMITS.chatWidth.max
    ),
    blurPx: clamp(
      numOr(input.blurPx, DEFAULT_CONFIG.blurPx),
      CONFIG_LIMITS.blurPx.min,
      CONFIG_LIMITS.blurPx.max
    ),
    fontSize: clamp(
      numOr(input.fontSize, DEFAULT_CONFIG.fontSize),
      CONFIG_LIMITS.fontSize.min,
      CONFIG_LIMITS.fontSize.max
    ),
    cardOpacity: clamp(
      numOr(input.cardOpacity, DEFAULT_CONFIG.cardOpacity),
      CONFIG_LIMITS.cardOpacity.min,
      CONFIG_LIMITS.cardOpacity.max
    ),
    zenPreset,
    codeMathPolish:
      typeof input.codeMathPolish === 'boolean'
        ? input.codeMathPolish
        : DEFAULT_CONFIG.codeMathPolish,
    streamingGlow:
      typeof input.streamingGlow === 'boolean'
        ? input.streamingGlow
        : DEFAULT_CONFIG.streamingGlow,
    miniToc:
      typeof input.miniToc === 'boolean' ? input.miniToc : DEFAULT_CONFIG.miniToc,
    fabTopPct: clamp(
      numOr(input.fabTopPct, DEFAULT_CONFIG.fabTopPct),
      CONFIG_LIMITS.fabTopPct.min,
      CONFIG_LIMITS.fabTopPct.max
    ),
    fontPreset,
    lineHeight,
    paragraphGap,
    rainbowText:
      typeof input.rainbowText === 'boolean' ? input.rainbowText : DEFAULT_CONFIG.rainbowText,
    glowHalo: typeof input.glowHalo === 'boolean' ? input.glowHalo : DEFAULT_CONFIG.glowHalo,
    typingFx: typeof input.typingFx === 'boolean' ? input.typingFx : DEFAULT_CONFIG.typingFx,
    mouseTrail:
      typeof input.mouseTrail === 'boolean' ? input.mouseTrail : DEFAULT_CONFIG.mouseTrail,
    fxPalette,
    wallpaperDim: clamp(
      numOr(input.wallpaperDim, DEFAULT_CONFIG.wallpaperDim),
      CONFIG_LIMITS.wallpaperDim.min,
      CONFIG_LIMITS.wallpaperDim.max
    ),
    wallpaperReadingGuard:
      typeof input.wallpaperReadingGuard === 'boolean'
        ? input.wallpaperReadingGuard
        : DEFAULT_CONFIG.wallpaperReadingGuard,
    autoSwitch: sanitizeAutoSwitchConfig(input.autoSwitch),
  };
}

let lastConfigSavedAt = 0;

function readSavedStamp(val: unknown): number {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return 0;
  const stamp = (val as Record<string, unknown>)._savedAt;
  return typeof stamp === 'number' && Number.isFinite(stamp) && stamp > 0 ? stamp : 0;
}

export function createDefaultBackend(): StorageBackend {
  return {
    get<T>(key: string): T | null {
      let gmVal: T | null = null;
      try {
        if (typeof GM_getValue === 'function') {
          const val = GM_getValue<T | null>(key, null);
          if (val !== null && val !== undefined) gmVal = val;
        }
      } catch {
        // ignore GM access failure
      }
      let lsVal: T | null = null;
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw) as T | null;
            if (parsed !== null && parsed !== undefined) lsVal = parsed;
          }
        }
      } catch {
        // ignore localStorage access failure
      }
      if (gmVal !== null && lsVal !== null) {
        return readSavedStamp(lsVal) > readSavedStamp(gmVal) ? lsVal : gmVal;
      }
      return gmVal ?? lsVal;
    },
    set<T>(key: string, value: T): void {
      let payload: T = value;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        lastConfigSavedAt = Math.max(Date.now(), lastConfigSavedAt + 1);
        payload = { ...(value as Record<string, unknown>), _savedAt: lastConfigSavedAt } as T;
      }
      try {
        if (typeof GM_setValue === 'function') {
          GM_setValue(key, payload);
        }
      } catch {
        // ignore GM write failure
      }
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(key, JSON.stringify(payload));
        }
      } catch {
        // ignore localStorage quota/access failure
      }
    },
  };
}

/**
 * 同步读取配置并兼容迁移 v1.0.0 中内嵌在配置对象里的 wallpaperDataUrl，
 * 避免大容量 Base64 长期占用 localStorage 配额。
 */
export function loadConfigAndMigrateWallpaper(
  backend: StorageBackend = createDefaultBackend()
): { config: BeautifyConfig; syncWallpaper: string; migratedFromConfig: boolean } {
  const raw = backend.get<Record<string, unknown>>(CONFIG_STORAGE_KEY);
  const config = sanitizeConfig(raw);

  let syncWallpaper = '';
  try {
    if (typeof GM_getValue === 'function') {
      const gmWall = GM_getValue<string>(WALLPAPER_STORAGE_KEY, '');
      syncWallpaper = sanitizeWallpaperDataUrl(gmWall);
    }
  } catch {
    // ignore
  }

  let migratedFromConfig = false;
  const embedded = raw?.wallpaperDataUrl;
  if (typeof embedded === 'string' && embedded) {
    const legacyWall = sanitizeWallpaperDataUrl(embedded);
    if (!syncWallpaper && legacyWall) {
      syncWallpaper = legacyWall;
    }
    migratedFromConfig = true;
    if (syncWallpaper) {
      const stripLegacy = () => {
        const latest = backend.get<Record<string, unknown>>(CONFIG_STORAGE_KEY);
        if (!latest || latest.wallpaperDataUrl !== embedded) return;
        const next = { ...latest };
        delete next.wallpaperDataUrl;
        backend.set(CONFIG_STORAGE_KEY, next);
      };
      let gmSaved = false;
      try {
        if (typeof GM_setValue === 'function') {
          GM_setValue(WALLPAPER_STORAGE_KEY, syncWallpaper);
          gmSaved = true;
        }
      } catch {
        // Keep the embedded copy until IndexedDB commits.
      }
      if (gmSaved) stripLegacy();
      void idbSetWallpaper(syncWallpaper).then((saved) => {
        if (saved && !gmSaved) stripLegacy();
      });
    }
  }

  return { config, syncWallpaper, migratedFromConfig };
}

export function saveConfig(
  config: BeautifyConfig,
  backend: StorageBackend = createDefaultBackend()
): void {
  // A settings edit can race migration, or follow a failed migration.
  const legacy = backend.get<Record<string, unknown>>(CONFIG_STORAGE_KEY)?.wallpaperDataUrl;
  const clean = sanitizeConfig(config);
  backend.set(
    CONFIG_STORAGE_KEY,
    sanitizeWallpaperDataUrl(legacy) ? { ...clean, wallpaperDataUrl: legacy } : clean
  );
}

export async function loadWallpaperAsync(): Promise<string> {
  try {
    if (typeof GM_getValue === 'function') {
      const gmWall = sanitizeWallpaperDataUrl(GM_getValue<string>(WALLPAPER_STORAGE_KEY, ''));
      if (gmWall) {
        return gmWall;
      }
    }
  } catch {
    // ignore
  }
  return sanitizeWallpaperDataUrl(await idbGetWallpaper());
}

/**
 * 专用壁纸持久化：优先写入 GM_setValue + IndexedDB，绝不写入 localStorage，
 * 防止大图触发 5MB QuotaExceededError。
 */
export async function saveWallpaper(dataUrl: string): Promise<{ ok: boolean; via: string }> {
  const safeUrl = sanitizeWallpaperDataUrl(dataUrl);
  let gmOk = false;
  try {
    if (typeof GM_setValue === 'function') {
      if (safeUrl) {
        GM_setValue(WALLPAPER_STORAGE_KEY, safeUrl);
      } else if (typeof GM_deleteValue === 'function') {
        GM_deleteValue(WALLPAPER_STORAGE_KEY);
      } else {
        GM_setValue(WALLPAPER_STORAGE_KEY, '');
      }
      gmOk = true;
    }
  } catch {
    gmOk = false;
  }

  const idbOk = await idbSetWallpaper(safeUrl);
  if (gmOk && idbOk) return { ok: true, via: 'GM + IndexedDB' };
  if (gmOk) return { ok: true, via: 'GM_storage' };
  if (idbOk) return { ok: true, via: 'IndexedDB' };
  return { ok: false, via: 'none' };
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const padding = dataUrl.endsWith('==') ? 2 : dataUrl.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor(((dataUrl.length - commaIdx - 1) * 3) / 4) - padding);
}

function cleanPresetName(rawName: unknown, fallback = '自定义壁纸'): string {
  if (typeof rawName !== 'string') return fallback;
  const trimmed = rawName.replace(/\.[^.]{1,6}$/, '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, 36);
}

export function sanitizeWallpaperLibrary(raw: unknown): WallpaperLibraryState {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawPresets = Array.isArray(input.presets) ? input.presets : [];
  const presets: WallpaperPreset[] = [];
  const seenIds = new Set<string>();

  for (const item of rawPresets) {
    if (presets.length >= MAX_WALLPAPER_PRESETS) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const safeUrl = sanitizeWallpaperDataUrl(rec.dataUrl);
    if (!safeUrl) continue;

    const rawId = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `wp-${presets.length + 1}`;
    if (seenIds.has(rawId)) continue;
    seenIds.add(rawId);

    const bytes =
      typeof rec.bytes === 'number' && Number.isFinite(rec.bytes) && rec.bytes >= 0
        ? Math.round(rec.bytes)
        : estimateDataUrlBytes(safeUrl);
    const createdAt =
      typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
        ? rec.createdAt
        : Date.now();

    const safeThumb = sanitizeWallpaperDataUrl(rec.thumbDataUrl);
    const preset: WallpaperPreset = {
      id: rawId,
      name: cleanPresetName(rec.name, `壁纸 #${presets.length + 1}`),
      dataUrl: safeUrl,
      bytes,
      createdAt,
    };
    if (safeThumb && safeThumb.length < safeUrl.length) {
      preset.thumbDataUrl = safeThumb;
    }
    presets.push(preset);
  }

  const activeId =
    typeof input.activeId === 'string' && presets.some((p) => p.id === input.activeId)
      ? input.activeId
      : null;

  const themeBindings: Partial<Record<ThemeId, string>> = {};
  if (input.themeBindings && typeof input.themeBindings === 'object') {
    for (const [k, v] of Object.entries(input.themeBindings as Record<string, unknown>)) {
      if (Object.hasOwn(THEMES, k) && typeof v === 'string' && presets.some((p) => p.id === v)) {
        themeBindings[k as ThemeId] = v;
      }
    }
  }

  const auroraMode =
    typeof input.auroraMode === 'boolean'
      ? input.auroraMode
      : activeId === null && presets.length > 0;

  const lib: WallpaperLibraryState = { presets, activeId, themeBindings, auroraMode };
  const { updatedAt } = input;
  if (typeof updatedAt === 'number' && Number.isSafeInteger(updatedAt) && updatedAt >= 0) {
    lib.updatedAt = updatedAt;
  }
  return lib;
}

export function getActiveWallpaperUrl(lib: WallpaperLibraryState): string {
  if (lib.auroraMode || !lib.activeId) return '';
  return lib.presets.find((p) => p.id === lib.activeId)?.dataUrl ?? '';
}

export function upsertWallpaperPreset(
  lib: WallpaperLibraryState,
  input: { name?: string; dataUrl: string; thumbDataUrl?: string; bytes?: number }
):
  | { ok: true; library: WallpaperLibraryState; preset: WallpaperPreset; activeUrl: string }
  | { ok: false; reason: 'invalid' | 'full'; library: WallpaperLibraryState } {
  const safeUrl = sanitizeWallpaperDataUrl(input.dataUrl);
  if (!safeUrl) {
    return { ok: false, reason: 'invalid', library: lib };
  }
  const rawThumb = sanitizeWallpaperDataUrl(input.thumbDataUrl);
  const safeThumb = rawThumb && rawThumb.length < safeUrl.length ? rawThumb : undefined;

  const existing = lib.presets.find((p) => p.dataUrl === safeUrl);
  if (existing) {
    const nextName = input.name ? cleanPresetName(input.name, existing.name) : existing.name;
    const updated: WallpaperPreset = {
      ...existing,
      name: nextName,
      ...(safeThumb ? { thumbDataUrl: safeThumb } : {}),
    };
    const nextPresets = lib.presets.map((p) => (p.id === existing.id ? updated : p));
    return {
      ok: true,
      library: { ...lib, presets: nextPresets, activeId: existing.id, auroraMode: false },
      preset: updated,
      activeUrl: updated.dataUrl,
    };
  }

  if (lib.presets.length >= MAX_WALLPAPER_PRESETS) {
    return { ok: false, reason: 'full', library: lib };
  }

  const now = Date.now();
  const id = `wp-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const preset: WallpaperPreset = {
    id,
    name: cleanPresetName(input.name, `壁纸 #${lib.presets.length + 1}`),
    dataUrl: safeUrl,
    ...(safeThumb ? { thumbDataUrl: safeThumb } : {}),
    bytes:
      typeof input.bytes === 'number' && Number.isFinite(input.bytes) && input.bytes >= 0
        ? Math.round(input.bytes)
        : estimateDataUrlBytes(safeUrl),
    createdAt: now,
  };

  return {
    ok: true,
    library: {
      ...lib,
      presets: [preset, ...lib.presets],
      activeId: preset.id,
      auroraMode: false,
    },
    preset,
    activeUrl: preset.dataUrl,
  };
}

export function patchWallpaperThumb(
  lib: WallpaperLibraryState,
  presetId: string,
  thumbDataUrl: string
): { library: WallpaperLibraryState; changed: boolean } {
  const safeThumb = sanitizeWallpaperDataUrl(thumbDataUrl);
  if (!safeThumb) return { library: lib, changed: false };
  const target = lib.presets.find((p) => p.id === presetId);
  if (!target || safeThumb.length >= target.dataUrl.length || target.thumbDataUrl === safeThumb) {
    return { library: lib, changed: false };
  }
  const nextPresets = lib.presets.map((p) =>
    p.id === presetId ? { ...p, thumbDataUrl: safeThumb } : p
  );
  return { library: { ...lib, presets: nextPresets }, changed: true };
}

export function selectWallpaperPreset(
  lib: WallpaperLibraryState,
  id: string | null
): { library: WallpaperLibraryState; activeUrl: string } {
  if (id === null) {
    return {
      library: { ...lib, activeId: null, auroraMode: true },
      activeUrl: '',
    };
  }
  const match = lib.presets.find((p) => p.id === id);
  if (!match) {
    return { library: lib, activeUrl: getActiveWallpaperUrl(lib) };
  }
  return {
    library: { ...lib, activeId: match.id, auroraMode: false },
    activeUrl: match.dataUrl,
  };
}

export function removeWallpaperPreset(
  lib: WallpaperLibraryState,
  id: string
): { library: WallpaperLibraryState; activeUrl: string } {
  const nextPresets = lib.presets.filter((p) => p.id !== id);
  const nextBindings: Partial<Record<ThemeId, string>> = {};
  for (const [k, v] of Object.entries(lib.themeBindings)) {
    if (Object.hasOwn(THEMES, k) && v && v !== id) {
      nextBindings[k as ThemeId] = v;
    }
  }
  const removedActive = lib.activeId === id;
  const nextActiveId = removedActive ? null : lib.activeId;
  const nextLib: WallpaperLibraryState = {
    ...lib,
    presets: nextPresets,
    activeId: nextActiveId,
    themeBindings: nextBindings,
    auroraMode: removedActive || lib.auroraMode,
  };
  return { library: nextLib, activeUrl: getActiveWallpaperUrl(nextLib) };
}

export function bindWallpaperToTheme(
  lib: WallpaperLibraryState,
  presetId: string,
  themeId: ThemeId | null,
  currentTheme?: ThemeId
): { library: WallpaperLibraryState; activeUrl: string } {
  const presetExists = lib.presets.some((p) => p.id === presetId);
  if (!presetExists) {
    return { library: lib, activeUrl: getActiveWallpaperUrl(lib) };
  }

  const nextBindings: Partial<Record<ThemeId, string>> = {};
  for (const [k, v] of Object.entries(lib.themeBindings)) {
    if (Object.hasOwn(THEMES, k) && v && v !== presetId && k !== themeId) {
      nextBindings[k as ThemeId] = v;
    }
  }
  if (themeId !== null && Object.hasOwn(THEMES, themeId)) {
    nextBindings[themeId] = presetId;
  }

  const shouldActivateNow = Boolean(
    currentTheme && Object.hasOwn(nextBindings, currentTheme) && nextBindings[currentTheme] === presetId
  );
  const nextLib: WallpaperLibraryState = {
    ...lib,
    themeBindings: nextBindings,
    activeId: shouldActivateNow ? presetId : lib.activeId,
    auroraMode: shouldActivateNow ? false : lib.auroraMode,
  };
  return { library: nextLib, activeUrl: getActiveWallpaperUrl(nextLib) };
}

export function syncLibraryForTheme(
  lib: WallpaperLibraryState,
  themeId: ThemeId,
  forceExitAurora = false
): { library: WallpaperLibraryState; activeUrl: string; changed: boolean } {
  const nextAurora = forceExitAurora ? false : lib.auroraMode;
  if (nextAurora) {
    const nextLib = { ...lib, auroraMode: true };
    return {
      library: nextLib,
      activeUrl: '',
      changed: nextAurora !== lib.auroraMode,
    };
  }

  const boundId = Object.hasOwn(lib.themeBindings, themeId) ? lib.themeBindings[themeId] : undefined;
  if (boundId && lib.presets.some((p) => p.id === boundId)) {
    const nextLib: WallpaperLibraryState = {
      ...lib,
      activeId: boundId,
      auroraMode: false,
    };
    return {
      library: nextLib,
      activeUrl: getActiveWallpaperUrl(nextLib),
      changed: nextLib.activeId !== lib.activeId || nextLib.auroraMode !== lib.auroraMode,
    };
  }

  const fallbackId =
    lib.activeId && lib.presets.some((p) => p.id === lib.activeId)
      ? lib.activeId
      : forceExitAurora && lib.presets.length > 0
        ? lib.presets[0].id
        : null;
  const nextLib: WallpaperLibraryState = {
    ...lib,
    activeId: fallbackId,
    auroraMode: false,
  };
  return {
    library: nextLib,
    activeUrl: getActiveWallpaperUrl(nextLib),
    changed: nextLib.activeId !== lib.activeId || nextLib.auroraMode !== lib.auroraMode,
  };
}

// Preserve write order even for multiple mutations within one millisecond.
let lastGalleryUpdate = 0;

export async function saveWallpaperLibrary(
  lib: WallpaperLibraryState
): Promise<{ ok: boolean; via: string }> {
  const clean = sanitizeWallpaperLibrary(lib);
  lastGalleryUpdate = Math.max(Date.now(), lastGalleryUpdate + 1, (clean.updatedAt ?? 0) + 1);
  clean.updatedAt = lastGalleryUpdate;
  const idbOk = await idbSetGallery(clean);
  if (idbOk) {
    try {
      // A newer fallback may have been written while this transaction was pending.
      if (typeof GM_deleteValue === 'function' && typeof GM_getValue === 'function') {
        const fallback = readGalleryRecord(GM_getValue<unknown>(GALLERY_STORAGE_KEY, null));
        if (fallback && (fallback.updatedAt ?? 0) <= clean.updatedAt) {
          GM_deleteValue(GALLERY_STORAGE_KEY);
        }
      }
    } catch {
      // ignore
    }
    return { ok: true, via: 'IndexedDB' };
  }

  try {
    if (typeof GM_setValue === 'function') {
      GM_setValue(GALLERY_STORAGE_KEY, clean);
      return { ok: true, via: 'GM_storage' };
    }
  } catch {
    // ignore
  }
  return { ok: false, via: 'none' };
}

function readGalleryRecord(raw: unknown): WallpaperLibraryState | null {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(raw, 'presets')) return null;
  const { presets } = raw as Record<string, unknown>;
  if (!Array.isArray(presets)) return null;
  const lib = sanitizeWallpaperLibrary(raw);
  return presets.length > 0 && !lib.presets.length ? null : lib;
}

export async function loadWallpaperLibrary(
  currentActiveUrl = ''
): Promise<WallpaperLibraryState> {
  const idb = readGalleryRecord(await idbGetGallery());
  let gm: WallpaperLibraryState | null = null;
  try {
    if (typeof GM_getValue === 'function') {
      gm = readGalleryRecord(GM_getValue<unknown>(GALLERY_STORAGE_KEY, null));
    }
  } catch {
    // IndexedDB can still provide a valid gallery.
  }

  const latest = gm && (!idb || (gm.updatedAt ?? 0) > (idb.updatedAt ?? 0)) ? gm : idb;
  const lib = latest ?? sanitizeWallpaperLibrary(null);
  if (lib.presets.length || lib.auroraMode || lib.updatedAt) return lib;

  const safeCurrent = sanitizeWallpaperDataUrl(currentActiveUrl);
  if (safeCurrent) {
    const added = upsertWallpaperPreset(lib, { name: '当前壁纸', dataUrl: safeCurrent });
    if (added.ok) {
      await saveWallpaperLibrary(added.library);
      return added.library;
    }
  }
  return lib;
}
