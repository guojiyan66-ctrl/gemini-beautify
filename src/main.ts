import {
  createPowerSaveController,
  injectStyle,
  observeDomCleanup,
  observeDomIntegrity,
  observeStreamingState,
  startTypingFxEngine,
  syncActiveConversationTag,
  syncCleanUiVisibility,
  syncStreamingTag,
} from './core';
import {
  bindWallpaperToTheme,
  getActiveWallpaperUrl,
  getNextAutoSwitchTheme,
  loadConfigAndMigrateWallpaper,
  loadWallpaperAsync,
  loadWallpaperLibrary,
  removeWallpaperPreset,
  sanitizeConfig,
  saveConfig,
  saveWallpaper,
  saveWallpaperLibrary,
  selectWallpaperPreset,
  syncLibraryForTheme,
  upsertWallpaperPreset,
} from './storage';
import { buildThemeCss } from './styles';
import type { BeautifyConfig, WallpaperLibraryState } from './types';
import { createPanelController, createTocController } from './ui';

function bootstrap(): void {
  const initial = loadConfigAndMigrateWallpaper();
  let config: BeautifyConfig = initial.config;
  let wallpaperDataUrl: string = initial.syncWallpaper;
  let galleryState: WallpaperLibraryState = {
    presets: [],
    activeId: null,
    themeBindings: {},
    auroraMode: false,
  };
  let wallpaperModified = false;

  const shouldHideTopDistractions = (): boolean => config.enabled && config.zenPreset !== 'off';
  const shouldGlowActiveConv = (): boolean => config.enabled && config.glowHalo;
  const shouldStreamGlow = (): boolean => config.enabled && config.streamingGlow;
  const shouldShowToc = (): boolean => config.enabled && config.miniToc;

  const toc = createTocController({
    isEnabled: shouldShowToc,
    getConfig: () => config,
  });
  const power = createPowerSaveController();

  const applyTheme = (): void => {
    injectStyle(buildThemeCss(config, wallpaperDataUrl));
    syncCleanUiVisibility(shouldHideTopDistractions());
    syncActiveConversationTag(shouldGlowActiveConv());
    syncStreamingTag(shouldStreamGlow(), document, true);
    power.sync();
    toc.refreshTheme();
    toc.refresh();
  };

  let libraryReady: Promise<void> = Promise.resolve();
  let autoSwitchTimer: number | null = null;
  let lastAutoSwitchAt = Date.now();

  const clearAutoSwitchTimer = (): void => {
    if (autoSwitchTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(autoSwitchTimer);
      autoSwitchTimer = null;
    }
  };

  let resetAutoSwitchTimer = (): void => {};

  const persistLibraryChange = async (
    nextLib: WallpaperLibraryState,
    nextUrl: string
  ): Promise<{ ok: boolean; via: string }> => {
    wallpaperModified = true;
    galleryState = nextLib;
    wallpaperDataUrl = nextUrl;
    applyTheme();
    const [wallRes, libRes] = await Promise.all([
      saveWallpaper(nextUrl),
      saveWallpaperLibrary(nextLib),
    ]);
    return {
      ok: wallRes.ok || libRes.ok,
      via: libRes.ok ? libRes.via : wallRes.via,
    };
  };

  const commitConfigUpdate = (patch: Partial<BeautifyConfig>, syncPanelUi = false): void => {
    const prevTheme = config.theme;
    const prevAuto = config.autoSwitch;
    const prevEnabled = config.enabled;
    config = sanitizeConfig({ ...config, ...patch });
    saveConfig(config);

    const themeChanged = config.theme !== prevTheme;
    if (themeChanged) {
      const synced = syncLibraryForTheme(galleryState, config.theme);
      if (synced.changed || synced.activeUrl !== wallpaperDataUrl) {
        galleryState = synced.library;
        wallpaperDataUrl = synced.activeUrl;
        void saveWallpaper(synced.activeUrl);
        void saveWallpaperLibrary(synced.library);
      }
    }

    applyTheme();
    if (syncPanelUi) {
      panel.refreshTheme();
      panel.refreshConfig();
    } else if (themeChanged) {
      panel.refreshWallpaperStatus();
    }

    const autoChanged =
      config.enabled !== prevEnabled ||
      config.autoSwitch.enabled !== prevAuto.enabled ||
      config.autoSwitch.intervalSec !== prevAuto.intervalSec ||
      config.autoSwitch.order.join(',') !== prevAuto.order.join(',');
    if (themeChanged || autoChanged) {
      lastAutoSwitchAt = Date.now();
      resetAutoSwitchTimer();
    }
  };

  const stepAutoSwitch = (): void => {
    lastAutoSwitchAt = Date.now();
    const nextTheme = getNextAutoSwitchTheme(config.theme, config.autoSwitch.order);
    if (nextTheme) {
      commitConfigUpdate({ theme: nextTheme }, true);
    } else {
      resetAutoSwitchTimer();
    }
  };

  resetAutoSwitchTimer = (): void => {
    clearAutoSwitchTimer();
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (!config.enabled || !config.autoSwitch.enabled || document.hidden) return;
    const canCycle =
      config.autoSwitch.order.length > 1 ||
      (config.autoSwitch.order.length === 1 && config.autoSwitch.order[0] !== config.theme);
    if (!canCycle) return;

    const intervalMs = Math.max(5000, config.autoSwitch.intervalSec * 1000);
    const elapsed = Math.max(0, Date.now() - lastAutoSwitchAt);
    const delayMs = Math.max(200, intervalMs - elapsed);
    autoSwitchTimer = window.setTimeout(() => {
      autoSwitchTimer = null;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!config.enabled || !config.autoSwitch.enabled) return;
      stepAutoSwitch();
    }, delayMs);
  };

  const panel = createPanelController({
    getConfig: () => config,
    updateConfig: (patch) => commitConfigUpdate(patch, false),
    getWallpaper: () => wallpaperDataUrl,
    getWallpaperLibrary: () => galleryState,
    addWallpaperToLibrary: async (input) => {
      await libraryReady;
      const added = upsertWallpaperPreset(galleryState, input);
      if (!added.ok) {
        return { ok: false, reason: added.reason };
      }
      const res = await persistLibraryChange(added.library, added.activeUrl);
      return { ok: res.ok, via: res.via };
    },
    selectWallpaperFromLibrary: async (id) => {
      await libraryReady;
      const next = selectWallpaperPreset(galleryState, id);
      return persistLibraryChange(next.library, next.activeUrl);
    },
    bindWallpaperTheme: async (presetId, themeId) => {
      await libraryReady;
      const next = bindWallpaperToTheme(galleryState, presetId, themeId, config.theme);
      return persistLibraryChange(next.library, next.activeUrl);
    },
    activatePresetWallpaperMode: async () => {
      await libraryReady;
      const synced = syncLibraryForTheme(galleryState, config.theme, true);
      if (!synced.changed && synced.activeUrl === wallpaperDataUrl) {
        return { ok: true, via: 'memory' };
      }
      return persistLibraryChange(synced.library, synced.activeUrl);
    },
    removeWallpaperFromLibrary: async (id) => {
      await libraryReady;
      const next = removeWallpaperPreset(galleryState, id);
      return persistLibraryChange(next.library, next.activeUrl);
    },
    triggerNextThemeNow: () => {
      stepAutoSwitch();
    },
  });

  const hydrateLibrary = async (): Promise<void> => {
    let seedUrl = wallpaperDataUrl;
    if (!seedUrl) {
      const legacyUrl = await loadWallpaperAsync();
      if (legacyUrl && !wallpaperDataUrl && !wallpaperModified) {
        seedUrl = legacyUrl;
        wallpaperDataUrl = legacyUrl;
        applyTheme();
      }
    }
    const loadedLib = await loadWallpaperLibrary(seedUrl);
    if (!wallpaperModified) {
      const synced = syncLibraryForTheme(loadedLib, config.theme);
      galleryState = synced.library;
      const libActiveUrl = getActiveWallpaperUrl(synced.library);
      if (libActiveUrl !== wallpaperDataUrl) {
        wallpaperDataUrl = libActiveUrl;
        applyTheme();
      }
    }
    panel.refreshWallpaperStatus();
  };
  libraryReady = hydrateLibrary();

  applyTheme();
  observeDomIntegrity(applyTheme, () => {
    panel.mount();
    toc.mount();
  });
  observeDomCleanup(shouldHideTopDistractions, shouldGlowActiveConv);
  observeStreamingState(shouldStreamGlow);
  power.start();
  resetAutoSwitchTimer();
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        clearAutoSwitchTimer();
        return;
      }
      if (config.enabled && config.autoSwitch.enabled) {
        const intervalMs = Math.max(5000, config.autoSwitch.intervalSec * 1000);
        if (Date.now() - lastAutoSwitchAt >= intervalMs) {
          stepAutoSwitch();
        } else {
          resetAutoSwitchTimer();
        }
      }
    });
  }
  startTypingFxEngine({
    isEnabled: () => config.enabled && config.typingFx,
    isMouseTrailEnabled: () => config.enabled && config.mouseTrail,
    getPalette: () => config.fxPalette,
    shouldPause: () => power.getSnapshot().paused,
    getFrameIntervalMs: () => power.getFrameIntervalMs(),
    onPowerSubscribe: (listener) => power.subscribe((snap) => listener(snap.paused)),
  });

  try {
    if (typeof GM_registerMenuCommand === 'function') {
      GM_registerMenuCommand('打开/关闭 Aurora 美化面板', () => {
        panel.toggleDrawer();
      });
    }
  } catch {
    // ignore menu registration failure in non-GM environments
  }
}

bootstrap();
