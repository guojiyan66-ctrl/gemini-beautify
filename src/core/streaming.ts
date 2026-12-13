import { STREAMING_ATTR, TOC_HOST_ID, UI_HOST_ID } from '../constants';

const STOP_LABEL_RE = /(?:stop|cancel|停止|中止|暂停)/i;
const VOICE_EXCLUDE_RE = /(?:voice|mic|record|dictat|语音|麦克风|录音)/i;

const ACTIVE_RESPONSE_SELECTOR =
  'model-response [aria-busy="true"], model-response .streaming, model-response.is-streaming, model-response .generating, model-response mat-progress-bar, model-response .avatar_spinner_animation, model-response .avatar-spinner, model-response lottie-animation[playing], generative-ui-response [aria-busy="true"], .response-container [aria-busy="true"]';

const STOP_BUTTON_ICON_SELECTOR =
  '.stop-icon, [class*="stop-icon"], [class*="stop_icon"], [data-test-id*="stop"]';

export type StreamingReason =
  | 'idle'
  | 'active-marker'
  | 'stop-button'
  | 'mutation-burst'
  | 'preview';

export interface StreamingTelemetry {
  active: boolean;
  reason: StreamingReason;
  lastTriggeredAt: number;
  detectedCount: number;
  previewRemainingMs: number;
}

const STREAMING_BURST_MS = 950;

let previewUntil = 0;
let previewTimer: number | null = null;
let mutationBurstUntil = 0;
let mutationBurstTimer: number | null = null;
let lastReason: StreamingReason = 'idle';
let lastTriggeredAt = 0;
let detectedCount = 0;
let telemetryWasActive = false;

export function getStreamingTelemetry(): StreamingTelemetry {
  const now = Date.now();
  const previewRemainingMs = Math.max(0, previewUntil - now);
  return {
    active: telemetryWasActive,
    reason: lastReason,
    lastTriggeredAt,
    detectedCount,
    previewRemainingMs,
  };
}

export function detectStreamingReason(
  root: ParentNode | null = typeof document !== 'undefined' ? document : null
): Exclude<StreamingReason, 'idle' | 'mutation-burst' | 'preview'> | null {
  if (!root) return null;

  if (root.querySelector(ACTIVE_RESPONSE_SELECTOR)) {
    return 'active-marker';
  }

  const inputRegions = root.querySelectorAll('input-area-v2, input-area, .bottom-container');
  for (const region of Array.from(inputRegions)) {
    const buttons = region.querySelectorAll('button, [role="button"]');
    for (const btn of Array.from(buttons)) {
      if (btn.getAttribute('aria-disabled') === 'true') continue;
      if ('disabled' in btn && (btn as HTMLButtonElement).disabled) continue;

      if (btn.querySelector(STOP_BUTTON_ICON_SELECTOR)) {
        return 'stop-button';
      }

      const icon = btn.querySelector('mat-icon');
      const labelParts = [
        btn.getAttribute('aria-label') ?? '',
        btn.getAttribute('title') ?? '',
        btn.getAttribute('data-test-id') ?? '',
        btn.getAttribute('class') ?? '',
        icon?.textContent ?? '',
        icon?.getAttribute('fonticon') ?? '',
        icon?.getAttribute('data-mat-icon-name') ?? '',
      ]
        .join(' ')
        .trim();

      if (!labelParts) continue;
      if (VOICE_EXCLUDE_RE.test(labelParts)) continue;
      if (STOP_LABEL_RE.test(labelParts)) {
        return 'stop-button';
      }

      // Gemini 停止按钮常在 .send-button 内渲染一个纯 SVG 方块 <rect>
      const cls = (btn.getAttribute('class') ?? '').toLowerCase();
      if (cls.includes('send-button') && btn.querySelector('svg rect')) {
        return 'stop-button';
      }
    }
  }

  return null;
}

export function isStreamingActive(
  root: ParentNode | null = typeof document !== 'undefined' ? document : null
): boolean {
  return detectStreamingReason(root) !== null;
}

function getEffectiveReason(
  root: ParentNode | null,
  includeRuntimeSignals: boolean
): StreamingReason {
  const now = Date.now();
  if (includeRuntimeSignals && now < previewUntil) {
    return 'preview';
  }
  const domReason = detectStreamingReason(root);
  if (domReason) return domReason;
  if (includeRuntimeSignals && now < mutationBurstUntil) {
    return 'mutation-burst';
  }
  return 'idle';
}

export function syncStreamingTag(
  enabled: boolean,
  root: ParentNode | null = typeof document !== 'undefined' ? document : null,
  includeRuntimeSignals = false
): boolean {
  if (!root) return false;

  const docEl =
    typeof document !== 'undefined' && root === document ? document.documentElement : null;
  const previous = Array.from(root.querySelectorAll(`[${STREAMING_ATTR}="true"]`));
  const reason = enabled ? getEffectiveReason(root, includeRuntimeSignals) : 'idle';

  if (!enabled || reason === 'idle') {
    previous.forEach((node) => node.removeAttribute(STREAMING_ATTR));
    if (docEl) docEl.removeAttribute(STREAMING_ATTR);
    lastReason = 'idle';
    telemetryWasActive = false;
    return false;
  }

  const candidates = Array.from(
    root.querySelectorAll(
      'model-response, generative-ui-response:not(model-response *), .response-container:not(model-response *):not(generative-ui-response *)'
    )
  );
  const fallbackInputs =
    candidates.length === 0 && reason === 'preview'
      ? Array.from(root.querySelectorAll('input-area-v2, input-area:not(input-area-v2 *)'))
      : [];
  const targets = candidates.length > 0 ? candidates : fallbackInputs;
  const target = targets.length > 0 ? targets[targets.length - 1] : null;

  previous.forEach((node) => {
    if (node !== target && node !== docEl) {
      node.removeAttribute(STREAMING_ATTR);
    }
  });

  if (target && target.getAttribute(STREAMING_ATTR) !== 'true') {
    target.setAttribute(STREAMING_ATTR, 'true');
  }
  if (docEl && docEl.getAttribute(STREAMING_ATTR) !== 'true') {
    docEl.setAttribute(STREAMING_ATTR, 'true');
  }

  if (!telemetryWasActive) {
    detectedCount += 1;
  }
  telemetryWasActive = true;
  lastReason = reason;
  lastTriggeredAt = Date.now();

  return Boolean(target || docEl);
}

export function triggerStreamingPreview(
  durationMs = 3000,
  isEnabled: () => boolean = () => true
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const clampedMs = Math.max(800, Math.min(8000, durationMs));
  previewUntil = Date.now() + clampedMs;
  syncStreamingTag(isEnabled(), document, true);

  if (previewTimer !== null) {
    window.clearTimeout(previewTimer);
  }
  previewTimer = window.setTimeout(() => {
    previewTimer = null;
    previewUntil = 0;
    syncStreamingTag(isEnabled(), document, true);
  }, clampedMs + 30);
}

export function observeStreamingState(isEnabled: () => boolean): void {
  const startedAt = Date.now();
  let scheduled = false;
  let settleTimer: number | null = null;

  const runSync = () => {
    syncStreamingTag(isEnabled(), document, true);
  };

  const bumpMutationBurst = () => {
    mutationBurstUntil = Date.now() + STREAMING_BURST_MS;
    if (mutationBurstTimer !== null) {
      window.clearTimeout(mutationBurstTimer);
    }
    mutationBurstTimer = window.setTimeout(() => {
      mutationBurstTimer = null;
      runSync();
    }, STREAMING_BURST_MS + 40);
  };

  const scheduleSync = () => {
    if (scheduled) return;
    scheduled = true;
    const run = () => {
      scheduled = false;
      runSync();
    };
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(run);
    } else {
      setTimeout(run, 80);
    }
    if (settleTimer !== null) {
      window.clearTimeout(settleTimer);
    }
    settleTimer = window.setTimeout(runSync, 260);
  };

  const isIncrementalResponseMutation = (m: MutationRecord): boolean => {
    if (Date.now() - startedAt < 1200) return false;
    const targetEl =
      m.target instanceof Element ? m.target : m.target.parentElement;
    if (!targetEl) return false;
    const markdownHost = targetEl.closest(
      'model-response .markdown, generative-ui-response .markdown'
    );
    if (!markdownHost) return false;

    const allResponses = document.querySelectorAll('model-response, generative-ui-response');
    const lastResponse = allResponses.length > 0 ? allResponses[allResponses.length - 1] : null;
    if (!lastResponse || !lastResponse.contains(markdownHost)) return false;

    return m.type === 'characterData' || m.addedNodes.length > 0;
  };

  const start = () => {
    runSync();
    if (!document.body) return;
    const observer = new MutationObserver((mutations) => {
      if (!isEnabled()) {
        runSync();
        return;
      }
      let sawExternalMutation = false;
      let sawMarkdownStream = false;

      for (const m of mutations) {
        if (m.target instanceof Element && m.target.closest(`#${UI_HOST_ID}, #${TOC_HOST_ID}`)) {
          continue;
        }
        sawExternalMutation = true;
        if (isIncrementalResponseMutation(m)) {
          sawMarkdownStream = true;
        }
      }

      if (sawMarkdownStream) {
        bumpMutationBurst();
      }
      if (sawExternalMutation) {
        scheduleSync();
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['aria-label', 'aria-busy', 'disabled', 'class', 'fonticon'],
    });
  };

  if (typeof document !== 'undefined' && document.body) {
    start();
  } else if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', start, { once: true });
  }
}
