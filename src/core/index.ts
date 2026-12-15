export {
  ensureBackgroundLayer,
  injectStyle,
  injectWallpaperStyle,
  observeDomIntegrity,
} from './injector';
export {
  ACTIVE_CONV_ATTR,
  DOWNLOAD_APP_HIDDEN_VALUE,
  HIDDEN_ATTR,
  SHARE_HIDDEN_VALUE,
  getVisibleLabel,
  isDownloadAppElement,
  isTopShareElement,
  observeDomCleanup,
  syncActiveConversationTag,
  syncCleanUiVisibility,
} from './dom-cleaner';
export {
  resolveCaretFromSelection,
  startTypingFxEngine,
  stepTrailNodes,
} from './effects';
export {
  detectStreamingReason,
  isStreamingActive,
  observeStreamingState,
  syncStreamingTag,
  type StreamingReason,
} from './streaming';
export {
  BLUR_GRACE_MS,
  IDLE_PAUSE_MS,
  createPowerSaveController,
  evaluatePowerSave,
  getAdaptiveFrameIntervalMs,
  getPowerSaveSnapshot,
  type PowerSaveController,
  type PowerSaveReason,
  type PowerSaveSnapshot,
} from './power';
