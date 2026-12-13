import { STREAMING_ATTR, TOC_HOST_ID, UI_HOST_ID } from '../constants';

const STOP_LABEL_RE = /(?:stop|cancel|停止|中止)/i;
const VOICE_EXCLUDE_RE = /(?:voice|mic|record|dictat|语音|麦克风|录音)/i;

const ACTIVE_RESPONSE_SELECTOR =
  'model-response [aria-busy="true"], model-response .streaming, model-response.is-streaming, model-response .generating, model-response mat-progress-bar, model-response .avatar_spinner_animation, .response-container [aria-busy="true"]';

export function isStreamingActive(
  root: ParentNode | null = typeof document !== 'undefined' ? document : null
): boolean {
  if (!root) return false;

  if (root.querySelector(ACTIVE_RESPONSE_SELECTOR)) {
    return true;
  }

  const inputRegions = root.querySelectorAll('input-area-v2, input-area, .bottom-container');
  for (const region of Array.from(inputRegions)) {
    const buttons = region.querySelectorAll('button, [role="button"]');
    for (const btn of Array.from(buttons)) {
      if (btn.getAttribute('aria-disabled') === 'true') continue;
      if ('disabled' in btn && (btn as HTMLButtonElement).disabled) continue;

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
        return true;
      }
    }
  }

  return false;
}

export function syncStreamingTag(
  enabled: boolean,
  root: ParentNode | null = typeof document !== 'undefined' ? document : null
): boolean {
  if (!root) return false;

  const docEl =
    typeof document !== 'undefined' && root === document ? document.documentElement : null;
  const previous = Array.from(root.querySelectorAll(`[${STREAMING_ATTR}="true"]`));

  if (!enabled || !isStreamingActive(root)) {
    previous.forEach((node) => node.removeAttribute(STREAMING_ATTR));
    if (docEl) docEl.removeAttribute(STREAMING_ATTR);
    return false;
  }

  const candidates = Array.from(
    root.querySelectorAll('model-response, .response-container:not(model-response *)')
  );
  const target = candidates.length > 0 ? candidates[candidates.length - 1] : null;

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

  return Boolean(target);
}

export function observeStreamingState(isEnabled: () => boolean): void {
  let scheduled = false;
  let settleTimer: number | null = null;

  const runSync = () => {
    syncStreamingTag(isEnabled());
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

  const start = () => {
    runSync();
    if (!document.body) return;
    const observer = new MutationObserver((mutations) => {
      if (!isEnabled()) {
        runSync();
        return;
      }
      for (const m of mutations) {
        if (m.target instanceof Element && m.target.closest(`#${UI_HOST_ID}, #${TOC_HOST_ID}`)) {
          continue;
        }
        scheduleSync();
        break;
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-label', 'aria-busy', 'disabled', 'class'],
    });
  };

  if (typeof document !== 'undefined' && document.body) {
    start();
  } else if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', start, { once: true });
  }
}
