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
  upsertWallpaperPreset,
} from './storage';
import { buildThemeCss } from './styles';
import type { BeautifyConfig, WallpaperLibraryState } from './types';
import { createPanelController, createTocController } from './ui';

function bootstrap(): void {
  const initial = loadConfigAndMigrateWallpaper();
  let config: BeautifyConfig = initial.config;
  let wallpaperDataUrl: string = initial.syncWallpaper;
  let galleryState: WallpaperLibraryState = { presets: [], activeId: null };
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
      config = sanitizeConfig({ ...config, ...patch });
      saveConfig(config);
      applyTheme();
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
      galleryState = loadedLib;
      const libActiveUrl = getActiveWallpaperUrl(loadedLib);
      if (libActiveUrl && !wallpaperDataUrl) {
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
