import {
  BG_LAYER_ID,
  STYLE_ELEMENT_ID,
  TOC_HOST_ID,
  UI_HOST_ID,
  WALLPAPER_STYLE_ID,
} from '../constants';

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

export function ensureBackgroundLayer(enabled: boolean): void {
  if (!document.body) return;
  let bg = document.getElementById(BG_LAYER_ID);
  if (!bg) {
    bg = document.createElement('div');
    bg.id = BG_LAYER_ID;
    bg.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bg);
  }
  if (!enabled) {
    bg.style.display = 'none';
  } else if (bg.style.display === 'none') {
    bg.style.removeProperty('display');
  }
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
