import {
  APP_VERSION,
  POWER_SAVE_ATTR,
  STREAMING_ATTR,
  STYLE_ELEMENT_ID,
  TOC_HOST_ID,
  UI_HOST_ID,
} from '../constants';
import type { BeautifyConfig } from '../types';
import { getPowerSaveSnapshot, type PowerSaveReason } from './power';
import { getStreamingTelemetry, type StreamingReason } from './streaming';

export interface RuntimeDiagnostics {
  version: string;
  enabled: boolean;
  theme: string;
  zenPreset: string;
  styleInjected: boolean;
  styleLength: number;
  uiMounted: boolean;
  tocMounted: boolean;
  tocVisible: boolean;
  queryCount: number;
  responseCount: number;
  inputCount: number;
  codeBlockCount: number;
  mathBlockCount: number;
  streamingAttrActive: boolean;
  streamingReason: StreamingReason;
  streamingPreviewRemainingMs: number;
  streamingDetectedCount: number;
  powerPaused: boolean;
  powerReason: PowerSaveReason;
  powerTargetFps: number;
  url: string;
}

export function collectRuntimeDiagnostics(
  config: BeautifyConfig,
  root: Document | null = typeof document !== 'undefined' ? document : null
): RuntimeDiagnostics {
  const streaming = getStreamingTelemetry();
  const power = getPowerSaveSnapshot();
  if (!root) {
    return {
      version: APP_VERSION,
      enabled: config.enabled,
      theme: config.theme,
      zenPreset: config.zenPreset,
      styleInjected: false,
      styleLength: 0,
      uiMounted: false,
      tocMounted: false,
      tocVisible: false,
      queryCount: 0,
      responseCount: 0,
      inputCount: 0,
      codeBlockCount: 0,
      mathBlockCount: 0,
      streamingAttrActive: false,
      streamingReason: streaming.reason,
      streamingPreviewRemainingMs: streaming.previewRemainingMs,
      streamingDetectedCount: streaming.detectedCount,
      powerPaused: power.paused,
      powerReason: power.reason,
      powerTargetFps: power.targetFps,
      url: '',
    };
  }

  const styleEl = root.getElementById(STYLE_ELEMENT_ID);
  const uiEl = root.getElementById(UI_HOST_ID);
  const tocEl = root.getElementById(TOC_HOST_ID) as HTMLElement | null;

  const queryCount = root.querySelectorAll(
    'user-query, .user-query-container:not(user-query *)'
  ).length;
  const responseCount = root.querySelectorAll(
    'model-response, generative-ui-response:not(model-response *), .response-container:not(model-response *):not(generative-ui-response *)'
  ).length;
  const inputCount = root.querySelectorAll(
    'input-area-v2, input-area:not(input-area-v2 *)'
  ).length;
  const codeBlockCount = root.querySelectorAll(
    'code-block, .code-block:not(code-block *)'
  ).length;
  const mathBlockCount = root.querySelectorAll('.math-block, .katex-display').length;
  const streamingAttrActive = Boolean(
    root.documentElement?.getAttribute(STREAMING_ATTR) === 'true' ||
      root.querySelector(`[${STREAMING_ATTR}="true"]`)
  );
  const powerPaused = Boolean(
    power.paused || root.documentElement?.getAttribute(POWER_SAVE_ATTR) === 'true'
  );

  return {
    version: APP_VERSION,
    enabled: config.enabled,
    theme: config.theme,
    zenPreset: config.zenPreset,
    styleInjected: Boolean(styleEl && (styleEl.textContent?.length ?? 0) > 0),
    styleLength: styleEl?.textContent?.length ?? 0,
    uiMounted: Boolean(uiEl),
    tocMounted: Boolean(tocEl),
    tocVisible: Boolean(tocEl && tocEl.style.display !== 'none'),
    queryCount,
    responseCount,
    inputCount,
    codeBlockCount,
    mathBlockCount,
    streamingAttrActive,
    streamingReason: streaming.reason,
    streamingPreviewRemainingMs: streaming.previewRemainingMs,
    streamingDetectedCount: streaming.detectedCount,
    powerPaused,
    powerReason: power.reason,
    powerTargetFps: power.targetFps,
    url: typeof window !== 'undefined' ? window.location.href : '',
  };
}
