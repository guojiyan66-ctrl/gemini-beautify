import {
  createPowerSaveController,
  ensureBackgroundLayer,
  injectStyle,
  injectWallpaperStyle,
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
import { buildThemeCss, buildWallpaperCss } from './styles';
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

  const applyWallpaperLayer = (): void => {
    ensureBackgroundLayer(config.enabled);
    injectWallpaperStyle(buildWallpaperCss(config, wallpaperDataUrl));
  };

  const applyStyleOnly = (): void => {
    injectStyle(buildThemeCss(config, '', { externalWallpaperLayer: true }));
  };

  const applyDomState = (): void => {
    syncCleanUiVisibility(shouldHideTopDistractions());
    syncActiveConversationTag(shouldGlowActiveConv());
    syncStreamingTag(shouldStreamGlow(), document, true);
    power.sync();
    toc.refreshTheme();
    toc.refresh();
  };

  const applyTheme = (opts?: { wallpaperDirty?: boolean; domDirty?: boolean }): void => {
    if (opts?.wallpaperDirty !== false) {
      applyWallpaperLayer();
    }
    applyStyleOnly();
    if (opts?.domDirty !== false) {
      applyDomState();
    }
  };

  let saveConfigTimer: number | null = null;
  let pendingConfigToSave = false;

  const flushPendingSave = (): void => {
    if (saveConfigTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(saveConfigTimer);
      saveConfigTimer = null;
    }
    if (pendingConfigToSave) {
      pendingConfigToSave = false;
      saveConfig(config);
    }
  };

  const scheduleDeferredSave = (): void => {
    pendingConfigToSave = true;
    if (typeof window === 'undefined' || typeof window.setTimeout !== 'function') {
      flushPendingSave();
      return;
    }
    if (saveConfigTimer !== null) {
      window.clearTimeout(saveConfigTimer);
    }
    saveConfigTimer = window.setTimeout(flushPendingSave, 180);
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
    applyTheme({ wallpaperDirty: true, domDirty: false });
    const [wallRes, libRes] = await Promise.all([
      saveWallpaper(nextUrl),
      saveWallpaperLibrary(nextLib),
    ]);
    return {
      ok: wallRes.ok || libRes.ok,
      via: libRes.ok ? libRes.via : wallRes.via,
    };
  };

  const commitConfigUpdate = (
    patch: Partial<BeautifyConfig>,
    syncPanelUi = false,
    deferSave = false
  ): void => {
    const prev = config;
    config = sanitizeConfig({ ...config, ...patch });

    const themeChanged = config.theme !== prev.theme;
    if (themeChanged) {
      const synced = syncLibraryForTheme(galleryState, config.theme);
      if (synced.changed || synced.activeUrl !== wallpaperDataUrl) {
        galleryState = synced.library;
        wallpaperDataUrl = synced.activeUrl;
        void saveWallpaper(synced.activeUrl);
        void saveWallpaperLibrary(synced.library);
      }
    }

    const wallpaperDirty =
      config.enabled !== prev.enabled ||
      themeChanged ||
      config.wallpaperDim !== prev.wallpaperDim;

    const domDirty =
      config.enabled !== prev.enabled ||
      themeChanged ||
      config.zenPreset !== prev.zenPreset ||
      config.glowHalo !== prev.glowHalo ||
      config.streamingGlow !== prev.streamingGlow ||
      config.miniToc !== prev.miniToc ||
      config.fabTopPct !== prev.fabTopPct ||
      config.performanceMode !== prev.performanceMode;

    if (deferSave) {
      scheduleDeferredSave();
    } else {
      pendingConfigToSave = false;
      if (saveConfigTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(saveConfigTimer);
        saveConfigTimer = null;
      }
      saveConfig(config);
    }

    applyTheme({ wallpaperDirty, domDirty });
    if (syncPanelUi) {
      panel.refreshTheme();
      panel.refreshConfig();
    } else if (themeChanged) {
      panel.refreshWallpaperStatus();
    }

    const autoChanged =
      config.enabled !== prev.enabled ||
      config.autoSwitch.enabled !== prev.autoSwitch.enabled ||
      config.autoSwitch.intervalSec !== prev.autoSwitch.intervalSec ||
      config.autoSwitch.order.join(',') !== prev.autoSwitch.order.join(',');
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
    updateConfig: (patch, opts) => commitConfigUpdate(patch, false, Boolean(opts?.deferSave)),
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
        applyTheme({ wallpaperDirty: true, domDirty: false });
      }
    }
    const loadedLib = await loadWallpaperLibrary(seedUrl);
    if (!wallpaperModified) {
      const synced = syncLibraryForTheme(loadedLib, config.theme);
      galleryState = synced.library;
      const libActiveUrl = getActiveWallpaperUrl(synced.library);
      if (libActiveUrl !== wallpaperDataUrl) {
        wallpaperDataUrl = libActiveUrl;
        applyTheme({ wallpaperDirty: true, domDirty: false });
      }
    }
    panel.refreshWallpaperStatus();
  };
  libraryReady = hydrateLibrary();

  applyTheme();
  observeDomIntegrity(
    () => {
      applyWallpaperLayer();
      applyStyleOnly();
    },
    () => {
      ensureBackgroundLayer(config.enabled);
      panel.mount();
      toc.mount();
    }
  );
  observeDomCleanup(shouldHideTopDistractions, shouldGlowActiveConv);
  observeStreamingState(
    shouldStreamGlow,
    () => config.enabled && config.rainbowText && !config.performanceMode
  );
  power.start();
  resetAutoSwitchTimer();
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushPendingSave);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        flushPendingSave();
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
    isPerformanceMode: () => config.performanceMode,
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
