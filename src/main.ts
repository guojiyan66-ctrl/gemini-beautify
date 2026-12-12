import {
  injectStyle,
  observeDomIntegrity,
  observeDownloadAppCleanup,
  startTypingFxEngine,
  syncActiveConversationTag,
  syncDownloadAppVisibility,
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
import { createPanelController } from './ui';

function bootstrap(): void {
  const initial = loadConfigAndMigrateWallpaper();
  let config: BeautifyConfig = initial.config;
  let wallpaperDataUrl: string = initial.syncWallpaper;
  let wallpaperModified = false;

  const shouldHideDownloadApp = (): boolean => config.enabled && config.zenPreset !== 'off';
  const shouldGlowActiveConv = (): boolean => config.enabled && config.glowHalo;

  const applyTheme = (): void => {
    injectStyle(buildThemeCss(config, wallpaperDataUrl));
    syncDownloadAppVisibility(shouldHideDownloadApp());
    syncActiveConversationTag(shouldGlowActiveConv());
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
  });

  applyTheme();
  observeDomIntegrity(applyTheme, () => panel.mount());
  observeDownloadAppCleanup(shouldHideDownloadApp, shouldGlowActiveConv);
  startTypingFxEngine({
    isEnabled: () => config.enabled && config.typingFx,
    isMouseTrailEnabled: () => config.enabled && config.mouseTrail,
    getPalette: () => config.fxPalette,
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
