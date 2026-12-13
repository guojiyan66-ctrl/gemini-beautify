import { STYLE_ELEMENT_ID, TOC_HOST_ID, UI_HOST_ID } from '../constants';

export function injectStyle(cssText: string): void {
  let el = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ELEMENT_ID;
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

export function observeDomIntegrity(onEnsureStyle: () => void, onEnsureUi: () => void): void {
  let observedHead: HTMLHeadElement | null = null;
  let observedBody: HTMLElement | null = null;

  const headObserver = new MutationObserver(() => {
    if (!document.getElementById(STYLE_ELEMENT_ID)) {
      onEnsureStyle();
    }
  });

  const bodyObserver = new MutationObserver(() => {
    if (!document.getElementById(UI_HOST_ID) || !document.getElementById(TOC_HOST_ID)) {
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
      } else if (!document.getElementById(STYLE_ELEMENT_ID)) {
        onEnsureStyle();
      }
    });
    rootObserver.observe(document.documentElement, { childList: true, subtree: false });
  }
}
