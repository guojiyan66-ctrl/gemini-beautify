import { POWER_SAVE_ATTR, SCROLLING_ATTR, STREAMING_ATTR, TYPING_ATTR } from '../constants';

export const IDLE_PAUSE_MS = 25_000;
export const BLUR_GRACE_MS = 3_500;

export type PowerSaveReason = 'active' | 'tab-hidden' | 'window-blur' | 'user-idle';

export interface PowerSaveInput {
  hidden: boolean;
  hasFocus: boolean;
  isStreaming: boolean;
  idleMs: number;
  blurredMs: number;
}

export interface PowerSaveDecision {
  paused: boolean;
  reason: PowerSaveReason;
}

export interface PowerSaveSnapshot {
  paused: boolean;
  reason: PowerSaveReason;
  targetFps: number;
}

export function evaluatePowerSave(input: PowerSaveInput): PowerSaveDecision {
  if (input.hidden) {
    return { paused: true, reason: 'tab-hidden' };
  }
  if (!input.hasFocus && !input.isStreaming && input.blurredMs >= BLUR_GRACE_MS) {
    return { paused: true, reason: 'window-blur' };
  }
  if (!input.isStreaming && input.idleMs >= IDLE_PAUSE_MS) {
    return { paused: true, reason: 'user-idle' };
  }
  return { paused: false, reason: 'active' };
}

export function getAdaptiveFrameIntervalMs(params: {
  paused: boolean;
  hasFocus: boolean;
  isStreaming: boolean;
}): number {
  if (params.paused) return 0;
  if (!params.hasFocus && params.isStreaming) return 42; // ~24fps split-screen streaming
  return 15; // ~60fps cap on high-refresh displays
}

let latestSnapshot: PowerSaveSnapshot = {
  paused: false,
  reason: 'active',
  targetFps: 60,
};

export function getPowerSaveSnapshot(): PowerSaveSnapshot {
  return latestSnapshot;
}

export interface PowerSaveController {
  start(): void;
  sync(): void;
  notifyActivity(): void;
  getSnapshot(): PowerSaveSnapshot;
  getFrameIntervalMs(): number;
  subscribe(listener: (snapshot: PowerSaveSnapshot) => void): () => void;
}

export function createPowerSaveController(opts?: {
  isStreaming?: () => boolean;
}): PowerSaveController {
  let started = false;
  let lastActivityAt = Date.now();
  let blurStartedAt: number | null = null;
  let lastActivityBumpAt = 0;
  const listeners = new Set<(snapshot: PowerSaveSnapshot) => void>();

  const defaultStreamingCheck = (): boolean =>
    typeof document !== 'undefined' &&
    document.documentElement?.getAttribute(STREAMING_ATTR) === 'true';

  const checkStreaming = (): boolean => (opts?.isStreaming ? opts.isStreaming() : defaultStreamingCheck());

  const computeSnapshot = (): PowerSaveSnapshot => {
    if (typeof document === 'undefined') {
      return { paused: false, reason: 'active', targetFps: 60 };
    }
    const now = Date.now();
    const hidden = Boolean(document.hidden);
    const hasFocus = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
    if (hasFocus) {
      blurStartedAt = null;
    } else if (blurStartedAt === null) {
      blurStartedAt = now;
    }

    const isStreaming = checkStreaming();
    const idleMs = Math.max(0, now - lastActivityAt);
    const blurredMs = blurStartedAt === null ? 0 : Math.max(0, now - blurStartedAt);
    const decision = evaluatePowerSave({
      hidden,
      hasFocus,
      isStreaming,
      idleMs,
      blurredMs,
    });
    const interval = getAdaptiveFrameIntervalMs({
      paused: decision.paused,
      hasFocus,
      isStreaming,
    });
    const targetFps = interval === 0 ? 0 : interval >= 40 ? 24 : 60;
    return {
      paused: decision.paused,
      reason: decision.reason,
      targetFps,
    };
  };

  const sync = (): void => {
    const next = computeSnapshot();
    const changed =
      next.paused !== latestSnapshot.paused ||
      next.reason !== latestSnapshot.reason ||
      next.targetFps !== latestSnapshot.targetFps;

    latestSnapshot = next;

    if (typeof document !== 'undefined' && document.documentElement) {
      if (next.paused) {
        if (document.documentElement.getAttribute(POWER_SAVE_ATTR) !== 'true') {
          document.documentElement.setAttribute(POWER_SAVE_ATTR, 'true');
        }
      } else {
        document.documentElement.removeAttribute(POWER_SAVE_ATTR);
      }
    }

    if (changed) {
      listeners.forEach((cb) => cb(next));
    }
  };

  const createTimedHtmlAttr = (attrName: string, durationMs: number): (() => void) => {
    let clearTimer: number | null = null;
    let activeFlag = false;
    return () => {
      if (typeof document === 'undefined' || !document.documentElement) return;
      if (!activeFlag) {
        activeFlag = true;
        document.documentElement.setAttribute(attrName, 'true');
      }
      if (clearTimer !== null) {
        window.clearTimeout(clearTimer);
      }
      clearTimer = window.setTimeout(() => {
        clearTimer = null;
        activeFlag = false;
        document.documentElement?.removeAttribute(attrName);
      }, durationMs);
    };
  };

  const pulseScrollingAttr = createTimedHtmlAttr(SCROLLING_ATTR, 160);
  const pulseTypingAttr = createTimedHtmlAttr(TYPING_ATTR, 320);

  const notifyActivity = (): void => {
    const now = Date.now();
    const wasPaused = latestSnapshot.paused;
    lastActivityAt = now;
    blurStartedAt = null;
    if (!wasPaused) {
      lastActivityBumpAt = now;
      return;
    }
    if (now - lastActivityBumpAt < 200) {
      return;
    }
    lastActivityBumpAt = now;
    sync();
  };

  const onKeyDownActivity = (): void => {
    notifyActivity();
    pulseTypingAttr();
  };

  const notifyActivityThrottled = (): void => {
    const now = Date.now();
    if (now - lastActivityBumpAt < 300) return;
    lastActivityBumpAt = now;
    lastActivityAt = now;
    if (latestSnapshot.paused) {
      sync();
    }
  };

  const onVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && !document.hidden) {
      blurStartedAt = null;
      lastActivityAt = Date.now();
    }
    sync();
  };

  const start = (): void => {
    if (started || typeof window === 'undefined' || typeof document === 'undefined') return;
    started = true;

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', () => {
      blurStartedAt = null;
      notifyActivity();
    });
    window.addEventListener('blur', () => {
      if (blurStartedAt === null) {
        blurStartedAt = Date.now();
      }
      sync();
    });

    window.addEventListener('pointerdown', notifyActivity, { passive: true });
    window.addEventListener('pointermove', notifyActivityThrottled, { passive: true });
    window.addEventListener('wheel', notifyActivityThrottled, { passive: true });
    window.addEventListener('scroll', pulseScrollingAttr, { passive: true, capture: true });
    document.addEventListener('keydown', onKeyDownActivity, { passive: true, capture: true });

    if (typeof window.setInterval === 'function') {
      window.setInterval(sync, 1000);
    }

    sync();
  };

  return {
    start,
    sync,
    notifyActivity,
    getSnapshot: () => latestSnapshot,
    getFrameIntervalMs: () => {
      if (typeof document === 'undefined') return 15;
      const hasFocus = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
      return getAdaptiveFrameIntervalMs({
        paused: latestSnapshot.paused,
        hasFocus,
        isStreaming: checkStreaming(),
      });
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
