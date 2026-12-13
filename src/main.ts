import {
  collectRuntimeDiagnostics,
  createPowerSaveController,
  injectStyle,
  observeDomCleanup,
  observeDomIntegrity,
  observeStreamingState,
  startTypingFxEngine,
  syncActiveConversationTag,
  syncCleanUiVisibility,
  syncStreamingTag,
  triggerStreamingPreview,
} from './core';
import {
  loadConfigAndMigrateWallpaper,
  loadWallpaperAsync,
  sanitizeConfig,
  saveConfig,
  saveWallpaper,
} from './storage';
import { buildThemeCss } from './styles';
import type { BeautifyConfig } from './types';
import { createPanelController, createTocController } from './ui';

function bootstrap(): void {
  const initial = loadConfigAndMigrateWallpaper();
  let config: BeautifyConfig = initial.config;
  let wallpaperDataUrl: string = initial.syncWallpaper;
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

  const panel = createPanelController({
    getConfig: () => config,
    updateConfig: (patch) => {
      config = sanitizeConfig({ ...config, ...patch });
      saveConfig(config);
      applyTheme();
    },
    getWallpaper: () => wallpaperDataUrl,
    setWallpaper: async (dataUrl) => {
      wallpaperModified = true;
      wallpaperDataUrl = dataUrl;
      applyTheme();
      return saveWallpaper(dataUrl);
    },
    getDiagnostics: () => collectRuntimeDiagnostics(config),
    previewStreamingGlow: () => {
      power.notifyActivity();
      triggerStreamingPreview(3000, () => config.enabled);
      power.sync();
    },
  });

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

  if (!wallpaperDataUrl) {
    void loadWallpaperAsync().then((loaded) => {
      if (loaded && !wallpaperDataUrl && !wallpaperModified) {
        wallpaperDataUrl = loaded;
        applyTheme();
        panel.refreshWallpaperStatus();
      }
    });
  }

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
