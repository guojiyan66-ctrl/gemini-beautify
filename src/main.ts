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

  const panel = createPanelController({
    getConfig: () => config,
    updateConfig: (patch) => {
      const prevTheme = config.theme;
      config = sanitizeConfig({ ...config, ...patch });
      saveConfig(config);
      if (patch.theme && patch.theme !== prevTheme) {
        const synced = syncLibraryForTheme(galleryState, config.theme);
        if (synced.changed || synced.activeUrl !== wallpaperDataUrl) {
          galleryState = synced.library;
          wallpaperDataUrl = synced.activeUrl;
          void saveWallpaper(synced.activeUrl);
          void saveWallpaperLibrary(synced.library);
        }
      }
      applyTheme();
      if (patch.theme && patch.theme !== prevTheme) {
        panel.refreshWallpaperStatus();
      }
    },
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
