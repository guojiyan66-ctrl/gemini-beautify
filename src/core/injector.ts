import { STYLE_ELEMENT_ID, UI_HOST_ID } from '../constants';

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
  const attachBodyObserver = () => {
    onEnsureStyle();
    onEnsureUi();
    if (document.body) {
      const bodyObserver = new MutationObserver(() => {
        if (!document.getElementById(UI_HOST_ID)) {
          onEnsureUi();
        }
      });
      bodyObserver.observe(document.body, { childList: true, subtree: false });
    }
  };

  if (document.body) {
    attachBodyObserver();
  } else {
    window.addEventListener('DOMContentLoaded', attachBodyObserver, { once: true });
  }

  const headObserver = new MutationObserver(() => {
    if (!document.getElementById(STYLE_ELEMENT_ID)) {
      onEnsureStyle();
    }
  });

  if (document.documentElement) {
    headObserver.observe(document.documentElement, { childList: true, subtree: false });
  }
}
