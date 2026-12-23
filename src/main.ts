import { CONFIG_LIMITS } from './constants';
import {
  createPowerSaveController,
  createWallpaperSpotlightSync,
  ensureBackgroundLayer,
  injectStyle,
  injectWallpaperStyle,
  observeDomCleanup,
  observeDomIntegrity,
  observeStreamingState,
  startBackgroundCrossfade,
  startTypingFxEngine,
  syncActiveConversationTag,
  syncBackgroundWallpaperImage,
  syncCleanUiVisibility,
  syncStreamingTag,
} from './core';
import {
  bindWallpaperToTheme,
  getNextAutoSwitchTheme,
  loadConfigAndMigrateWallpaper,
  loadWallpaperAsync,
  loadWallpaperLibrary,
  patchWallpaperThumb,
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
  let libraryHydrated = false;

  const shouldHideTopDistractions = (): boolean => config.enabled && config.zenPreset !== 'off';
  const shouldGlowActiveConv = (): boolean => config.enabled && config.glowHalo;
  const shouldTrackStreaming = (): boolean =>
    config.enabled && (config.streamingGlow || config.rainbowText);
  const shouldShowToc = (): boolean => config.enabled && config.miniToc;

  const toc = createTocController({
    isEnabled: shouldShowToc,
    getConfig: () => config,
  });
  const power = createPowerSaveController();
  const syncSpotlight = createWallpaperSpotlightSync();

  const syncBackground = (): void => {
    const bg = ensureBackgroundLayer(config.enabled);
    if (bg) syncBackgroundWallpaperImage(bg, wallpaperDataUrl);
    const active = config.enabled && wallpaperDataUrl && config.wallpaperDim > 0;
    syncSpotlight(bg, active ? config.zenPreset : null, config.chatWidth);
  };

  const applyWallpaperLayer = (opts?: { crossfade?: boolean }): void => {
    const bg = ensureBackgroundLayer(config.enabled);
    const finishFade = opts?.crossfade && config.enabled ? startBackgroundCrossfade(bg) : null;
    if (bg) syncBackgroundWallpaperImage(bg, wallpaperDataUrl);
    const active = config.enabled && wallpaperDataUrl && config.wallpaperDim > 0;
    syncSpotlight(bg, active ? config.zenPreset : null, config.chatWidth);
    injectWallpaperStyle(buildWallpaperCss(config, wallpaperDataUrl, { externalImageVar: true }));
    finishFade?.(wallpaperDataUrl);
  };

  const applyStyleOnly = (): void => {
    injectStyle(buildThemeCss(config, '', { externalWallpaperLayer: true }));
  };

  const applyDomState = (): void => {
    syncCleanUiVisibility(shouldHideTopDistractions());
    syncActiveConversationTag(shouldGlowActiveConv());
    syncStreamingTag(shouldTrackStreaming(), document, true);
    power.sync();
    toc.refreshTheme();
    toc.refresh();
  };

  const applyTheme = (opts?: {
    wallpaperDirty?: boolean;
    wallpaperCrossfade?: boolean;
    styleDirty?: boolean;
    domDirty?: boolean;
  }): void => {
    if (opts?.styleDirty !== false) {
      applyStyleOnly();
    }
    if (opts?.wallpaperDirty !== false) {
      applyWallpaperLayer({ crossfade: opts?.wallpaperCrossfade });
    }
    if (opts?.domDirty !== false) {
      applyDomState();
    }
  };

  let saveConfigTimer: number | null = null;

  const saveCurrentConfig = (defer = false): void => {
    if (saveConfigTimer !== null) {
      window.clearTimeout(saveConfigTimer);
      saveConfigTimer = null;
    }
    if (defer && typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
      saveConfigTimer = window.setTimeout(flushPendingConfigSave, 180);
    } else {
      saveConfig(config);
    }
  };

  const flushPendingConfigSave = (): void => {
    if (saveConfigTimer !== null) saveCurrentConfig();
  };

  let autoSwitchTimer: number | null = null;
  let lastAutoSwitchAt = Date.now();
  let hiddenSince: number | null = document.hidden ? lastAutoSwitchAt : null;

  const restartAutoSwitch = (): void => {
    lastAutoSwitchAt = hiddenSince ?? Date.now();
    resetAutoSwitchTimer();
  };

  const clearAutoSwitchTimer = (): void => {
    if (autoSwitchTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(autoSwitchTimer);
      autoSwitchTimer = null;
    }
  };

  const persistLibraryChange = async (
    nextLib: WallpaperLibraryState,
    nextUrl: string
  ): Promise<{ ok: boolean; via: string }> => {
    const imageChanged = nextUrl !== wallpaperDataUrl;
    galleryState = nextLib;
    wallpaperDataUrl = nextUrl;
    applyWallpaperLayer({ crossfade: imageChanged });
    const [, libRes] = await Promise.all([
      saveWallpaper(nextUrl),
      saveWallpaperLibrary(nextLib),
    ]);
    return { ok: libRes.ok, via: libRes.via };
  };

  const commitConfigUpdate = (
    patch: Partial<BeautifyConfig>,
    syncPanelUi = false,
    deferSave = false
  ): void => {
    const prev = config;
    config = sanitizeConfig({ ...config, ...patch });

    const themeChanged = config.theme !== prev.theme;
    let wallpaperUrlChanged = false;
    if (themeChanged && libraryHydrated) {
      const synced = syncLibraryForTheme(galleryState, config.theme);
      if (synced.changed || synced.activeUrl !== wallpaperDataUrl) {
        wallpaperUrlChanged = synced.activeUrl !== wallpaperDataUrl;
        galleryState = synced.library;
        wallpaperDataUrl = synced.activeUrl;
        void saveWallpaper(synced.activeUrl);
        void saveWallpaperLibrary(synced.library);
      }
    }

    const wallpaperDirty =
      config.enabled !== prev.enabled ||
      themeChanged ||
      wallpaperUrlChanged ||
      config.wallpaperDim !== prev.wallpaperDim ||
      config.wallpaperReadingGuard !== prev.wallpaperReadingGuard;
    const wallpaperCrossfade =
      prev.enabled && config.enabled && (themeChanged || wallpaperUrlChanged);

    const styleDirty = (Object.keys(patch) as Array<keyof BeautifyConfig>).some(
      (key) =>
        key !== 'wallpaperDim' &&
        key !== 'wallpaperReadingGuard' &&
        key !== 'autoSwitch' &&
        config[key] !== prev[key]
    );

    const domDirty =
      config.enabled !== prev.enabled ||
      themeChanged ||
      config.zenPreset !== prev.zenPreset ||
      config.glowHalo !== prev.glowHalo ||
      config.streamingGlow !== prev.streamingGlow ||
      config.rainbowText !== prev.rainbowText ||
      config.miniToc !== prev.miniToc ||
      config.fabTopPct !== prev.fabTopPct;

    saveCurrentConfig(deferSave);
    if (
      config.enabled !== prev.enabled ||
      config.typingFx !== prev.typingFx ||
      config.mouseTrail !== prev.mouseTrail ||
      config.streamingGlow !== prev.streamingGlow
    ) {
      syncEnabledEffects?.();
    }
    if (
      config.enabled !== prev.enabled ||
      config.zenPreset !== prev.zenPreset ||
      config.glowHalo !== prev.glowHalo
    ) {
      syncDomCleanupObserver?.();
    }
    if (
      config.enabled !== prev.enabled ||
      config.streamingGlow !== prev.streamingGlow ||
      config.rainbowText !== prev.rainbowText
    ) {
      syncStreamingObserver?.();
    }

    applyTheme({ wallpaperDirty, wallpaperCrossfade, styleDirty, domDirty });
    if (!wallpaperDirty && (config.zenPreset !== prev.zenPreset || config.chatWidth !== prev.chatWidth)) {
      syncBackground();
    }
    if (syncPanelUi || config.blurPx !== prev.blurPx) {
      panel.refreshTheme();
    }
    if (!domDirty && config.blurPx !== prev.blurPx) {
      toc.refreshTheme();
    }
    if (syncPanelUi) {
      panel.refreshConfig();
    } else if (themeChanged) {
      panel.refreshWallpaperStatus();
    }

    const autoChanged =
      config.enabled !== prev.enabled ||
      config.autoSwitch.enabled !== prev.autoSwitch.enabled ||
      config.autoSwitch.intervalSec !== prev.autoSwitch.intervalSec ||
      config.autoSwitch.order.join(',') !== prev.autoSwitch.order.join(',');
    if (themeChanged || autoChanged) restartAutoSwitch();
  };

  const stepAutoSwitch = (): void => {
    const nextTheme = getNextAutoSwitchTheme(config.theme, config.autoSwitch.order);
    if (nextTheme) {
      commitConfigUpdate({ theme: nextTheme }, true);
    } else {
      restartAutoSwitch();
    }
  };

  function resetAutoSwitchTimer(): void {
    clearAutoSwitchTimer();
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (!config.enabled || !config.autoSwitch.enabled || document.hidden) return;
    const canCycle =
      config.autoSwitch.order.length > 1 ||
      (config.autoSwitch.order.length === 1 && config.autoSwitch.order[0] !== config.theme);
    if (!canCycle) return;

    const intervalMs =
      Math.max(CONFIG_LIMITS.autoSwitchIntervalSec.min, config.autoSwitch.intervalSec) * 1000;
    const elapsed = Math.max(0, Date.now() - lastAutoSwitchAt);
    const delayMs = Math.max(0, intervalMs - elapsed);
    autoSwitchTimer = window.setTimeout(() => {
      autoSwitchTimer = null;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!config.enabled || !config.autoSwitch.enabled) return;
      stepAutoSwitch();
    }, delayMs);
  }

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
    backfillWallpaperThumb: async (presetId, thumbDataUrl) => {
      await libraryReady;
      const patched = patchWallpaperThumb(galleryState, presetId, thumbDataUrl);
      if (!patched.changed) return;
      galleryState = patched.library;
      await saveWallpaperLibrary(patched.library);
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
      if (legacyUrl) {
        seedUrl = legacyUrl;
        wallpaperDataUrl = legacyUrl;
        applyWallpaperLayer();
      }
    }
    const loadedLib = await loadWallpaperLibrary(seedUrl);
    // Config edits can happen during either read. Only sync the latest theme against real data.
    const synced = syncLibraryForTheme(loadedLib, config.theme);
    galleryState = synced.library;
    libraryHydrated = true;
    if (synced.changed) {
      void saveWallpaperLibrary(synced.library);
    }
    if (synced.activeUrl !== wallpaperDataUrl) {
      wallpaperDataUrl = synced.activeUrl;
      void saveWallpaper(synced.activeUrl);
      applyWallpaperLayer();
    }
    panel.refreshWallpaperStatus();
  };
  const libraryReady = hydrateLibrary();

  applyTheme();
  observeDomIntegrity(
    () => {
      applyWallpaperLayer();
      applyStyleOnly();
    },
    () => {
      syncBackground();
      panel.mount();
      toc.mount();
    }
  );
  const syncDomCleanupObserver = observeDomCleanup(shouldHideTopDistractions, shouldGlowActiveConv);
  const syncStreamingObserver = observeStreamingState(shouldTrackStreaming);
  power.start();
  resetAutoSwitchTimer();
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushPendingConfigSave);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        hiddenSince ??= Date.now();
        flushPendingConfigSave();
        clearAutoSwitchTimer();
        return;
      }
      if (hiddenSince !== null) {
        lastAutoSwitchAt += Date.now() - hiddenSince;
        hiddenSince = null;
      }
      resetAutoSwitchTimer();
    });
  }
  const syncEnabledEffects = startTypingFxEngine({
    isEnabled: () => config.enabled && config.typingFx,
    isMouseTrailEnabled: () => config.enabled && config.mouseTrail,
    isStreamingGlowEnabled: () => config.streamingGlow,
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
