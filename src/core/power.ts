import { POWER_SAVE_ATTR, STREAMING_ATTR } from '../constants';

export const IDLE_PAUSE_MS = 25_000;
export const BLUR_GRACE_MS = 3_500;

export function getFrameFloorMs(performanceMode = false): number {
  return performanceMode ? 34 : 24;
}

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
  performanceMode?: boolean;
  isStreaming: boolean;
}): number {
  if (params.paused) return 0;
  if (!params.hasFocus && params.isStreaming) return 42; // ~24 fps during split-screen streaming
  return getFrameFloorMs(params.performanceMode);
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
  isPerformanceMode?: () => boolean;
}): PowerSaveController {
  const activeSnapshot = (): PowerSaveSnapshot => ({
    paused: false,
    reason: 'active',
    targetFps: Math.round(1000 / getFrameFloorMs(opts?.isPerformanceMode?.())),
  });
  let snapshot = activeSnapshot();
  let started = false;
  let lastActivityAt = Date.now();
  let blurStartedAt: number | null = null;
  let lastActivityBumpAt = 0;
  const listeners = new Set<(snapshot: PowerSaveSnapshot) => void>();

  const defaultStreamingCheck = (): boolean =>
    typeof document !== 'undefined' &&
    document.documentElement?.getAttribute(STREAMING_ATTR) === 'true';

  const checkStreaming = (): boolean => (opts?.isStreaming ? opts.isStreaming() : defaultStreamingCheck());

  const windowHasFocus = () =>
    typeof document === 'undefined' || typeof document.hasFocus !== 'function' || document.hasFocus();

  const computeSnapshot = (): PowerSaveSnapshot => {
    if (typeof document === 'undefined') {
      return activeSnapshot();
    }
    const now = Date.now();
    const hidden = Boolean(document.hidden);
    const hasFocus = windowHasFocus();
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
      performanceMode: opts?.isPerformanceMode?.(),
      hasFocus,
      isStreaming,
    });
    const targetFps = interval === 0 ? 0 : Math.round(1000 / interval);
    return {
      paused: decision.paused,
      reason: decision.reason,
      targetFps,
    };
  };

  const sync = (): void => {
    const next = computeSnapshot();
    const changed =
      next.paused !== snapshot.paused ||
      next.reason !== snapshot.reason ||
      next.targetFps !== snapshot.targetFps;

    snapshot = next;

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

  const notifyActivity = (): void => {
    const now = Date.now();
    const wasPaused = snapshot.paused;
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

  const notifyActivityThrottled = (): void => {
    const now = Date.now();
    if (now - lastActivityBumpAt < 300) return;
    lastActivityBumpAt = now;
    lastActivityAt = now;
    if (snapshot.paused) {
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
    document.addEventListener('keydown', notifyActivity, { passive: true, capture: true });

    if (typeof window.setInterval === 'function') {
      window.setInterval(sync, 1000);
    }

    sync();
  };

  return {
    start,
    sync,
    notifyActivity,
    getSnapshot: () => snapshot,
    getFrameIntervalMs: () => getAdaptiveFrameIntervalMs({
      paused: snapshot.paused,
      performanceMode: opts?.isPerformanceMode?.(),
      hasFocus: windowHasFocus(),
      isStreaming: checkStreaming(),
    }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
