import {
  BG_LAYER_ID,
  STYLE_ELEMENT_ID,
  TOC_HOST_ID,
  UI_HOST_ID,
  WALLPAPER_STYLE_ID,
} from '../constants';
import { clamp, sanitizeWallpaperDataUrl } from '../storage';
import type { ZenPreset } from '../types';

function injectStyleById(elementId: string, cssText: string): void {
  let el = document.getElementById(elementId) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = elementId;
    el.type = 'text/css';
    const parent = document.head || document.documentElement;
    if (parent) {
      parent.appendChild(el);
    } else if (typeof GM_addStyle === 'function') {
      GM_addStyle(cssText);
      return;
    }
  }
  if (el.textContent !== cssText) {
    el.textContent = cssText;
  }
}

export function injectStyle(cssText: string): void {
  injectStyleById(STYLE_ELEMENT_ID, cssText);
}

export function injectWallpaperStyle(cssText: string): void {
  injectStyleById(WALLPAPER_STYLE_ID, cssText);
}

export function ensureBackgroundLayer(enabled: boolean): HTMLElement | null {
  if (!document.body) return null;
  let bg = document.getElementById(BG_LAYER_ID);
  if (!bg) {
    bg = document.createElement('div');
    bg.id = BG_LAYER_ID;
    bg.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bg);
  }
  if (!enabled) {
    const state = wallpaperStates.get(bg);
    if (state) cancelFadeOverlay(state);
    bg.style.display = 'none';
  } else if (bg.style.display === 'none') {
    bg.style.removeProperty('display');
  }
  return bg;
}

// Key by element so a replacement background always receives the current image.
const BLOB_URL_MIN_LENGTH = 4096;
const CROSSFADE_DURATION_MS = 280;
const CROSSFADE_FALLBACK_MS = 360;

interface WallpaperLayerState {
  rawUrl: string;
  objectUrl: string | null;
  cssUrl: string;
  fadeEl: HTMLDivElement | null;
  fadeTimer: number | null;
  fadeRaf: number | null;
  pendingRevokeUrl: string | null;
}

const wallpaperStates = new WeakMap<HTMLElement, WallpaperLayerState>();

function getOrCreateLayerState(bg: HTMLElement): WallpaperLayerState {
  let state = wallpaperStates.get(bg);
  if (!state) {
    state = {
      rawUrl: '',
      objectUrl: null,
      cssUrl: '',
      fadeEl: null,
      fadeTimer: null,
      fadeRaf: null,
      pendingRevokeUrl: null,
    };
    wallpaperStates.set(bg, state);
  }
  return state;
}

function revokeObjectUrlSafe(url: string | null): void {
  if (!url) return;
  try {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  } catch {
    // ignore revocation errors in mock/sandbox environments
  }
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  if (typeof Blob === 'undefined') return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;,]+)/i.exec(header);
  const mime = mimeMatch?.[1] || 'application/octet-stream';
  try {
    if (/;base64$/i.test(header) || /;base64;/i.test(header)) {
      if (typeof atob !== 'function') return null;
      const binary = atob(payload);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(payload)], { type: mime });
  } catch {
    return null;
  }
}

function createBlobUrlForWallpaper(safeUrl: string): string | null {
  if (
    safeUrl.length < BLOB_URL_MIN_LENGTH ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return null;
  }
  const blob = dataUrlToBlob(safeUrl);
  if (!blob) return null;
  try {
    const objectUrl = URL.createObjectURL(blob);
    return typeof objectUrl === 'string' && objectUrl ? objectUrl : null;
  } catch {
    return null;
  }
}

function cancelFadeOverlay(state: WallpaperLayerState): void {
  if (state.fadeRaf !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(state.fadeRaf);
    state.fadeRaf = null;
  }
  if (state.fadeTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(state.fadeTimer);
    state.fadeTimer = null;
  }
  if (state.fadeEl) {
    state.fadeEl.remove?.();
    state.fadeEl = null;
  }
  if (state.pendingRevokeUrl && state.pendingRevokeUrl !== state.objectUrl) {
    revokeObjectUrlSafe(state.pendingRevokeUrl);
  }
  state.pendingRevokeUrl = null;
}

function prefersReducedMotion(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

/**
 * 捕获背景层当前视觉画面为临时覆盖层，供切换壁纸/主题时做 280ms 纯 GPU 透明度交叉淡入；
 * 过渡结束后自动移除节点并回收旧 Blob URL，平时零 DOM / 零合成开销。
 */
export function startBackgroundCrossfade(bg: HTMLElement | null): (() => void) | null {
  if (
    !bg ||
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    document.hidden ||
    bg.style?.display === 'none' ||
    prefersReducedMotion() ||
    typeof window.getComputedStyle !== 'function' ||
    typeof document.createElement !== 'function'
  ) {
    return null;
  }

  const computed = window.getComputedStyle(bg);
  const bgImage = computed?.backgroundImage ?? '';
  const bgColor = computed?.backgroundColor ?? '';
  const hasVisiblePaint =
    (bgImage && bgImage !== 'none') ||
    (bgColor && bgColor !== 'transparent' && bgColor !== 'rgba(0, 0, 0, 0)');
  if (!hasVisiblePaint) return null;

  const state = getOrCreateLayerState(bg);
  cancelFadeOverlay(state);

  // Hold the outgoing Blob URL until the fade-out overlay finishes so it never flashes blank.
  state.pendingRevokeUrl = state.objectUrl;

  const overlay = document.createElement('div');
  overlay.className = 'ga-bg-fade-out';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.position = 'absolute';
  overlay.style.inset = '0';
  overlay.style.pointerEvents = 'none';
  overlay.style.zIndex = '1';
  overlay.style.backgroundImage = bgImage || 'none';
  overlay.style.backgroundColor = bgColor || 'transparent';
  overlay.style.backgroundPosition = computed.backgroundPosition || 'center';
  overlay.style.backgroundSize = computed.backgroundSize || 'cover';
  overlay.style.backgroundRepeat = computed.backgroundRepeat || 'no-repeat';
  overlay.style.opacity = '1';
  overlay.style.willChange = 'opacity';
  overlay.style.transition = `opacity ${CROSSFADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;

  bg.appendChild(overlay);
  state.fadeEl = overlay;

  const cleanup = () => {
    if (state.fadeEl !== overlay) return;
    cancelFadeOverlay(state);
  };

  overlay.addEventListener?.('transitionend', (ev: Event) => {
    const prop = (ev as TransitionEvent).propertyName;
    if (!prop || prop === 'opacity') cleanup();
  });

  return () => {
    if (state.fadeEl !== overlay) return;
    const triggerFade = () => {
      if (state.fadeEl !== overlay) return;
      state.fadeRaf = null;
      overlay.style.opacity = '0';
      state.fadeTimer = window.setTimeout(cleanup, CROSSFADE_FALLBACK_MS);
    };
    if (typeof window.requestAnimationFrame === 'function') {
      state.fadeRaf = window.requestAnimationFrame(() => {
        if (state.fadeEl !== overlay) return;
        state.fadeRaf = window.requestAnimationFrame(triggerFade);
      });
    } else {
      triggerFade();
    }
  };
}

export function syncBackgroundWallpaperImage(bg: HTMLElement, url: string): void {
  const existing = wallpaperStates.get(bg);
  if (existing && existing.rawUrl === url) return;
  const safeUrl = sanitizeWallpaperDataUrl(url);
  if (existing && existing.rawUrl === safeUrl) return;

  const state = existing ?? getOrCreateLayerState(bg);
  const prevObjectUrl = state.objectUrl;
  const nextObjectUrl = safeUrl ? createBlobUrlForWallpaper(safeUrl) : null;
  const nextCssUrl = nextObjectUrl ?? safeUrl;

  bg.style?.setProperty?.('--ga-wall-image', nextCssUrl ? `url("${nextCssUrl}")` : 'none');

  state.rawUrl = safeUrl;
  state.objectUrl = nextObjectUrl;
  state.cssUrl = nextCssUrl;

  if (prevObjectUrl && prevObjectUrl !== state.pendingRevokeUrl) {
    revokeObjectUrlSafe(prevObjectUrl);
  }
}

export function releaseBackgroundLayer(bg: HTMLElement | null): void {
  if (!bg) return;
  const state = wallpaperStates.get(bg);
  if (!state) return;
  cancelFadeOverlay(state);
  if (state.objectUrl) {
    revokeObjectUrlSafe(state.objectUrl);
    state.objectUrl = null;
  }
  state.rawUrl = '';
  state.cssUrl = '';
  wallpaperStates.delete(bg);
}

export function createWallpaperSpotlightSync() {
  let background: HTMLElement | null = null;
  let preset: ZenPreset | null = null;
  let chatWidth = 0;
  let pending = false;
  let observedBody: HTMLElement | null = null;
  let observedContainer: Element | null = null;
  let observedChat: Element | null = null;

  function disconnect(): void {
    resize?.disconnect();
    mount.disconnect();
    observedBody = observedContainer = observedChat = null;
  }

  function measure(): void {
    pending = false;
    if (!background || !preset || document.hidden || !document.body) return;
    const centered = preset === 'pure' || preset === 'cinema';
    const chat = centered
      ? null
      : document.querySelector('chat-window-content') ?? document.querySelector('chat-window');
    const column = centered ? null : document.querySelector('.conversation-container');
    const container = column ?? chat;
    const targetsChanged =
      observedBody !== document.body || observedContainer !== container || observedChat !== chat;
    if (!centered && targetsChanged) {
      disconnect();
      observedBody = document.body;
      observedContainer = container;
      observedChat = chat;
      resize?.observe(document.body);
      if (chat && chat !== container) resize?.observe(chat);
      if (container) resize?.observe(container);
      // The reading column can mount later without resizing the body or chat shell.
      if (!column) mount.observe(document.body, { childList: true, subtree: true });
    }

    let spotX = 50;
    if (container && window.innerWidth > 0) {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0) {
        const centerX = rect.left + rect.width / 2;
        spotX = Math.round(clamp((centerX / window.innerWidth) * 100, 35, 65) * 10) / 10;
      }
    }
    const value = `${spotX}%`;
    if (background.style.getPropertyValue('--ga-spot-x') !== value) {
      background.style.setProperty('--ga-spot-x', value);
    }
  }

  function schedule(): void {
    if (pending || !background || !preset || document.hidden) return;
    pending = true;
    if (window.requestAnimationFrame) window.requestAnimationFrame(measure);
    else measure();
  }

  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
  const mount = new MutationObserver((records) => {
    if (pending || document.hidden) return;
    const selector = '.conversation-container, chat-window-content, chat-window';
    for (const { target, addedNodes } of records) {
      if (addedNodes.length === 0) continue;
      if (
        target instanceof Element &&
        target.closest?.(`#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, user-query`)
      ) {
        continue;
      }
      for (const node of addedNodes) {
        if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) {
          schedule();
          return;
        }
      }
    }
  });
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', schedule);

  return (bg: HTMLElement | null, zen: ZenPreset | null, width: number): void => {
    if (bg === background && zen === preset && width === chatWidth) return;
    background = bg;
    preset = zen;
    chatWidth = width;
    if (!bg || !zen || zen === 'pure' || zen === 'cinema') disconnect();
    schedule();
  };
}

export function observeDomIntegrity(onEnsureStyle: () => void, onEnsureUi: () => void): void {
  let observedHead: HTMLHeadElement | null = null;
  let observedBody: HTMLElement | null = null;

  const headObserver = new MutationObserver(() => {
    if (!document.getElementById(STYLE_ELEMENT_ID) || !document.getElementById(WALLPAPER_STYLE_ID)) {
      onEnsureStyle();
    }
  });

  const bodyObserver = new MutationObserver(() => {
    if (
      !document.getElementById(UI_HOST_ID) ||
      !document.getElementById(TOC_HOST_ID) ||
      !document.getElementById(BG_LAYER_ID)
    ) {
      onEnsureUi();
    }
  });

  const syncHeadObserver = () => {
    if (document.head && document.head !== observedHead) {
      headObserver.disconnect();
      observedHead = document.head;
      headObserver.observe(document.head, { childList: true, subtree: false });
    }
  };

  const attachBodyObserver = () => {
    onEnsureStyle();
    onEnsureUi();
    syncHeadObserver();
    if (document.body && document.body !== observedBody) {
      bodyObserver.disconnect();
      observedBody = document.body;
      bodyObserver.observe(document.body, { childList: true, subtree: false });
    }
  };

  syncHeadObserver();
  if (document.body) {
    attachBodyObserver();
  } else {
    window.addEventListener('DOMContentLoaded', attachBodyObserver, { once: true });
  }

  if (document.documentElement) {
    const rootObserver = new MutationObserver(() => {
      syncHeadObserver();
      if (document.body && document.body !== observedBody) {
        attachBodyObserver();
      } else if (
        !document.getElementById(STYLE_ELEMENT_ID) ||
        !document.getElementById(WALLPAPER_STYLE_ID)
      ) {
        onEnsureStyle();
      }
    });
    rootObserver.observe(document.documentElement, { childList: true, subtree: false });
  }
}
