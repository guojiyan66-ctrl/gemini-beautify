import { STREAMING_ATTR, TOC_HOST_ID, UI_HOST_ID } from '../constants';

const STOP_LABEL_RE = /(?:stop|cancel|停止|中止|暂停)/i;
const VOICE_EXCLUDE_RE = /(?:voice|mic|record|dictat|语音|麦克风|录音)/i;

const ACTIVE_RESPONSE_SELECTOR =
  'model-response [aria-busy="true"], model-response .streaming, model-response.is-streaming, model-response .generating, model-response mat-progress-bar, model-response .avatar_spinner_animation, model-response .avatar-spinner, model-response lottie-animation[playing], generative-ui-response [aria-busy="true"], .response-container [aria-busy="true"]';

const BUTTON_SELECTOR = 'button, [role="button"]';
const INPUT_SELECTOR = 'input-area-v2, input-area, .bottom-container';

const RESPONSE_SELECTOR = 'model-response, generative-ui-response';

function containsMatch(nodes: NodeList, selector: string): boolean {
  for (const node of nodes) {
    if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) {
      return true;
    }
  }
  return false;
}

const STOP_BUTTON_ICON_SELECTOR =
  '.stop-icon, [class*="stop-icon"], [class*="stop_icon"], [data-test-id*="stop"]';

export type StreamingReason =
  | 'idle'
  | 'active-marker'
  | 'stop-button'
  | 'mutation-burst';

const STREAMING_BURST_MS = 950;

let mutationBurstUntil = 0;
let mutationBurstTimer: number | null = null;

export function detectStreamingReason(
  root: ParentNode | null = typeof document !== 'undefined' ? document : null
): Exclude<StreamingReason, 'idle' | 'mutation-burst'> | null {
  if (!root) return null;

  if (root.querySelector(ACTIVE_RESPONSE_SELECTOR)) {
    return 'active-marker';
  }

  const inputRegions = root.querySelectorAll(INPUT_SELECTOR);
  for (const region of inputRegions) {
    const buttons = region.querySelectorAll(BUTTON_SELECTOR);
    for (const btn of buttons) {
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
  const domReason = detectStreamingReason(root);
  if (domReason) return domReason;
  if (includeRuntimeSignals && Date.now() < mutationBurstUntil) {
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
  const previous = root.querySelectorAll(`[${STREAMING_ATTR}="true"]`);
  const reason = enabled ? getEffectiveReason(root, includeRuntimeSignals) : 'idle';

  if (!enabled || reason === 'idle') {
    previous.forEach((node) => node.removeAttribute(STREAMING_ATTR));
    if (docEl) docEl.removeAttribute(STREAMING_ATTR);
    return false;
  }

  const targets = root.querySelectorAll(
    'model-response, generative-ui-response:not(model-response *), .response-container:not(model-response *):not(generative-ui-response *)'
  );
  const target = targets[targets.length - 1];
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

  return Boolean(target || docEl);
}

export function observeStreamingState(isEnabled: () => boolean): void {
  const startedAt = Date.now();
  let syncTimer: number | null = null;
  let lastSyncedAt = 0;
  let hadEnabledOnce = false;
  let cachedLastResponse: Element | null = null;

  const refreshLastResponse = () => {
    const responses = document.querySelectorAll(RESPONSE_SELECTOR);
    cachedLastResponse = responses[responses.length - 1] ?? null;
    return cachedLastResponse;
  };

  const runSync = () => {
    lastSyncedAt = Date.now();
    const enabled = isEnabled();
    if (!enabled) cachedLastResponse = null;
    else if (!cachedLastResponse?.isConnected) refreshLastResponse();
    syncStreamingTag(enabled, document, true);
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
    if (syncTimer !== null) return;
    const elapsed = Date.now() - lastSyncedAt;
    const delayMs = elapsed >= 160 ? 24 : 160 - elapsed;
    syncTimer = window.setTimeout(() => {
      syncTimer = null;
      runSync();
    }, delayMs);
  };

  const start = () => {
    runSync();
    if (!document.body) return;
    const observer = new MutationObserver((mutations) => {
      const streamOn = isEnabled();
      if (!streamOn) {
        if (hadEnabledOnce) {
          hadEnabledOnce = false;
          runSync();
        }
        return;
      }
      hadEnabledOnce = true;
      let sawExternalMutation = false;
      const canDetectBurst = Date.now() - startedAt >= 1200;
      // Check the whole batch before an early exit on the first burst.
      if (cachedLastResponse && mutations.some(m =>
        m.type === 'childList' &&
        (containsMatch(m.addedNodes, RESPONSE_SELECTOR) || containsMatch(m.removedNodes, RESPONSE_SELECTOR))
      )) {
        cachedLastResponse = null;
      }
      let lastResponse = cachedLastResponse;

      for (const m of mutations) {
        const targetEl = m.target instanceof Element ? m.target : m.target.parentElement;
        if (!targetEl || targetEl.closest(
          `#${UI_HOST_ID}, #${TOC_HOST_ID}, rich-textarea, .ql-editor, [contenteditable="true"], textarea`
        )) continue;

        if (targetEl.closest(INPUT_SELECTOR) && !targetEl.closest(BUTTON_SELECTOR)) {
          if (m.attributeName !== 'role' &&
              !containsMatch(m.addedNodes, BUTTON_SELECTOR) && !containsMatch(m.removedNodes, BUTTON_SELECTOR)) continue;
        }
        sawExternalMutation = true;
        if (!canDetectBurst) break;
        if (m.type !== 'characterData' && !m.addedNodes.length) continue;
        const markdown = targetEl.closest('model-response .markdown, generative-ui-response .markdown');
        if (!markdown) continue;
        if (!lastResponse?.isConnected) lastResponse = refreshLastResponse();
        if (lastResponse?.contains(markdown)) {
          bumpMutationBurst();
          break;
        }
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
      attributeFilter: [
        'aria-label', 'aria-busy', 'aria-disabled', 'disabled', 'class', 'fonticon',
        'data-mat-icon-name', 'data-test-id', 'title', 'role', 'playing',
      ],
    });
  };

  if (typeof document !== 'undefined' && document.body) {
    start();
  } else if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', start, { once: true });
  }
}
