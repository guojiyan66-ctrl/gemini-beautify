import {
  ACTIVE_CONV_ATTR,
  DOWNLOAD_APP_HIDDEN_VALUE,
  HIDDEN_ATTR,
  SHARE_HIDDEN_VALUE,
  TOC_HOST_ID,
  UI_HOST_ID,
} from '../constants';

const PREV_DISPLAY_ATTR = 'data-ga-prev-display';
const PREV_PRIORITY_ATTR = 'data-ga-prev-display-priority';

const DOWNLOAD_APP_EXACT_LABELS = new Set([
  '下载应用',
  '下载应用程序',
  '下載應用程式',
  '下載應用',
  '获取应用',
  '獲取應用',
  '下载 gemini 应用',
]);

const DOWNLOAD_APP_PHRASE = /下载应用|下載應用|下载 gemini 应用|\b(?:get|download) (?:gemini )?app\b/i;

const SHARE_EXACT_LABELS = new Set([
  '分享',
  '分享对话',
  '分享此对话',
  '分享当前对话',
  '共享',
  'share',
  'share chat',
  'share conversation',
  'share this conversation',
]);

const PROTECTED_ANCESTORS =
  `#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, generative-ui-response, .response-container, user-query, .user-query-container, .query-text, .markdown, bard-sidenav, mat-sidenav, .sidenav-container, .mat-drawer, input-area-v2, input-area, .input-area, .input-area-container, .mat-mdc-menu-panel, .mdc-menu-surface, [role="menu"], [role="dialog"], mat-dialog-container, mdc-dialog-container`;

const TOP_BAR_ANCESTORS = 'header, [role="banner"], top-bar-actions, .top-bar-container';

const ICON_LIGATURE_PREFIX =
  /^(?:file_download|get_app|install_desktop|install_mobile|smartphone|open_in_new|ios_share|(?:download|share)(?=\s+(?:download\b|get\b|share\b|[\u3400-\u9fff])))\s+/i;

const SKIP_ICON_TAGS = new Set(['MAT-ICON', 'SVG', 'I']);
const SKIP_CLASS_FRAGMENTS = [
  'google-symbols',
  'material-symbols',
  'material-icons',
  'visually-hidden',
  'sr-only',
];

const CONTAINER_CUSTOM_TAGS = new Set([
  'CHAT-APP',
  'BARD-SIDENAV-CONTAINER',
  'BARD-SIDENAV',
  'MAT-SIDENAV-CONTAINER',
  'MAT-SIDENAV-CONTENT',
  'MAT-SIDENAV',
  'TOP-BAR-ACTIONS',
]);

const CANDIDATE_SELECTOR = 'button, a, [role="button"], mat-chip, [tabindex]';
const MAX_LABEL_LENGTH = 32;

function normalizeLabel(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function shouldSkipElement(elem: Element): boolean {
  if (SKIP_ICON_TAGS.has(elem.tagName.toUpperCase())) return true;
  if (elem.getAttribute('aria-hidden') === 'true') return true;

  const cls = elem.getAttribute('class');
  if (cls) {
    const lowerCls = cls.toLowerCase();
    for (const frag of SKIP_CLASS_FRAGMENTS) {
      if (lowerCls.includes(frag)) return true;
    }
  }
  return false;
}

export function getVisibleLabel(root: Element): string {
  const parts: string[] = [];

  const walk = (node: Node): void => {
    // 3 = TEXT_NODE, 1 = ELEMENT_NODE
    if (node.nodeType === 3) {
      if (node.textContent) parts.push(node.textContent);
      return;
    }
    if (node.nodeType !== 1) return;

    const elem = node as Element;
    if (shouldSkipElement(elem)) return;

    for (let i = 0; i < elem.childNodes.length; i += 1) {
      walk(elem.childNodes[i]);
    }
  };

  walk(root);
  return normalizeLabel(parts.join('')).replace(ICON_LIGATURE_PREFIX, '');
}

function matchesDownloadAppLabel(raw: string): boolean {
  const label = normalizeLabel(raw).replace(ICON_LIGATURE_PREFIX, '');
  if (!label || label.length > MAX_LABEL_LENGTH) return false;
  return DOWNLOAD_APP_EXACT_LABELS.has(label) || DOWNLOAD_APP_PHRASE.test(label);
}

function matchesElementLabel(elem: Element, matcher: (raw: string) => boolean): boolean {
  const aria = elem.getAttribute('aria-label');
  if (aria && matcher(aria)) return true;

  const title = elem.getAttribute('title');
  if (title && matcher(title)) return true;

  const visibleText = getVisibleLabel(elem);
  return Boolean(visibleText && matcher(visibleText));
}

export function isDownloadAppElement(elem: Element): boolean {
  if (typeof elem.closest === 'function' && elem.closest(PROTECTED_ANCESTORS) !== null) {
    return false;
  }
  return matchesElementLabel(elem, matchesDownloadAppLabel);
}

function matchesShareLabel(raw: string): boolean {
  const label = normalizeLabel(raw).replace(ICON_LIGATURE_PREFIX, '');
  if (!label || label.length > MAX_LABEL_LENGTH) return false;
  return SHARE_EXACT_LABELS.has(label);
}

export function isTopShareElement(elem: Element): boolean {
  if (typeof elem.closest === 'function') {
    if (elem.closest(PROTECTED_ANCESTORS) !== null) {
      return false;
    }
    const inTopBar = elem.closest(TOP_BAR_ANCESTORS) !== null;
    if (!inTopBar && typeof elem.getBoundingClientRect === 'function') {
      const rect = elem.getBoundingClientRect();
      if (rect.height > 0 && rect.top > 160) {
        return false;
      }
    }
  }
  return matchesElementLabel(elem, matchesShareLabel);
}

function resolveHideTarget(elem: Element): Element {
  const parent = elem.parentElement;
  if (
    parent &&
    parent.tagName.includes('-') &&
    !CONTAINER_CUSTOM_TAGS.has(parent.tagName.toUpperCase()) &&
    parent.children.length === 1
  ) {
    return parent;
  }
  return elem;
}

const cachedShadowRoots = new Set<ShadowRoot>();
let shadowScanDirty = true;
let lastShadowScanAt = 0;

function collectRoots(root: ParentNode, scan: boolean): ParentNode[] {
  const isDoc = typeof document !== 'undefined' && root === document;
  if (!scan && !isDoc) return [root];
  if (scan && (!isDoc || shadowScanDirty)) {
    const roots: ParentNode[] = [root];
    const visited = new Set<ParentNode>([root]);
    const queue: ParentNode[] = [root];

    if (isDoc) {
      cachedShadowRoots.clear();
      lastShadowScanAt = Date.now();
    }

    while (queue.length > 0) {
      const current = queue.shift()!;
      // On document, restrict shadow-root discovery to top bars so long conversations
      // never pay for a full-page document.querySelectorAll('*') scan.
      let scanScopes: ParentNode[] = [current];
      if (isDoc && current === root && typeof current.querySelectorAll === 'function') {
        const bars = Array.from(current.querySelectorAll(TOP_BAR_ANCESTORS));
        if (bars.length > 0) {
          scanScopes = bars.filter((bar) => !bar.parentElement?.closest?.(TOP_BAR_ANCESTORS));
        }
      }
      for (const scope of scanScopes) {
        if (scope !== current && 'shadowRoot' in scope) {
          const barEl = scope as Element & { shadowRoot?: ShadowRoot | null };
          const sr = barEl.shadowRoot;
          if (sr && barEl.id !== UI_HOST_ID && barEl.id !== TOC_HOST_ID && !visited.has(sr)) {
            visited.add(sr);
            roots.push(sr);
            queue.push(sr);
            if (isDoc) cachedShadowRoots.add(sr);
          }
        }
        const allElems = scope.querySelectorAll?.('*');
        if (!allElems) continue;
        allElems.forEach((el) => {
          const sr = (el as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot;
          if (sr && el.id !== UI_HOST_ID && el.id !== TOC_HOST_ID && !visited.has(sr)) {
            visited.add(sr);
            roots.push(sr);
            queue.push(sr);
            if (isDoc) {
              cachedShadowRoots.add(sr);
            }
          }
        });
      }
    }

    if (isDoc) {
      shadowScanDirty = false;
    }
    return roots;
  }

  const roots: ParentNode[] = [root];
  for (const sr of cachedShadowRoots) {
    if (sr.host?.isConnected) {
      roots.push(sr);
    } else {
      cachedShadowRoots.delete(sr);
    }
  }
  return roots;
}

function applyHide(target: Element, reason: string): void {
  if (target.getAttribute(HIDDEN_ATTR) !== reason) {
    target.setAttribute(HIDDEN_ATTR, reason);
  }
  const styled = target as Element & { style?: CSSStyleDeclaration };
  if (styled.style && typeof styled.style.setProperty === 'function') {
    if (!target.hasAttribute(PREV_DISPLAY_ATTR)) {
      target.setAttribute(PREV_DISPLAY_ATTR, styled.style.display);
      target.setAttribute(PREV_PRIORITY_ATTR, styled.style.getPropertyPriority('display'));
    }
    if (styled.style.display !== 'none' || styled.style.getPropertyPriority('display') !== 'important') {
      styled.style.setProperty('display', 'none', 'important');
    }
  }
}

function restoreHide(target: Element): void {
  target.removeAttribute(HIDDEN_ATTR);
  const styled = target as Element & { style?: CSSStyleDeclaration };
  if (styled.style && typeof styled.style.removeProperty === 'function') {
    const prev = target.getAttribute(PREV_DISPLAY_ATTR);
    if (prev) {
      styled.style.setProperty('display', prev, target.getAttribute(PREV_PRIORITY_ATTR) ?? '');
    } else {
      styled.style.removeProperty('display');
    }
  }
  target.removeAttribute(PREV_DISPLAY_ATTR);
  target.removeAttribute(PREV_PRIORITY_ATTR);
}

export function syncCleanUiVisibility(
  shouldHide: boolean,
  root: ParentNode | null = typeof document !== 'undefined' ? document : null
): void {
  if (!root) return;

  const hiddenSelector =
    `[${HIDDEN_ATTR}="${DOWNLOAD_APP_HIDDEN_VALUE}"], [${HIDDEN_ATTR}="${SHARE_HIDDEN_VALUE}"]`;
  for (const scope of collectRoots(root, shouldHide)) {
    const stale = new Set(scope.querySelectorAll(hiddenSelector));
    const scanCandidates = (region: ParentNode) => {
      region.querySelectorAll(CANDIDATE_SELECTOR).forEach((candidate) => {
        const reason = isDownloadAppElement(candidate)
          ? DOWNLOAD_APP_HIDDEN_VALUE
          : isTopShareElement(candidate) ? SHARE_HIDDEN_VALUE : null;
        if (!reason) return;
        const target = resolveHideTarget(candidate);
        stale.delete(target);
        applyHide(target, reason);
      });
    };

    if (shouldHide) {
      const bars = typeof document !== 'undefined' && scope === document
        ? scope.querySelectorAll(TOP_BAR_ANCESTORS)
        : null;
      if (bars?.length) {
        bars.forEach((bar) => {
          if (!bar.parentElement?.closest(TOP_BAR_ANCESTORS)) scanCandidates(bar);
        });
      } else {
        scanCandidates(scope);
      }
    }
    stale.forEach(restoreHide);
  }
}

export function syncActiveConversationTag(
  enabled: boolean,
  root: ParentNode | null = typeof document !== 'undefined' ? document : null,
  currentPathname: string = typeof window !== 'undefined' ? window.location.pathname : ''
): void {
  if (!root) return;

  const existing = root.querySelectorAll(`[${ACTIVE_CONV_ATTR}="true"]`);
  if (!enabled) {
    existing.forEach((node) => node.removeAttribute(ACTIVE_CONV_ATTR));
    return;
  }

  const sidebar = root.querySelector('bard-sidenav, mat-sidenav, .sidenav-container, .mat-drawer');
  if (!sidebar) return;

  const normalizedPath = currentPathname.replace(/\/+$/, '');
  const isSpecificChat = normalizedPath.startsWith('/app/') && normalizedPath.length > 5;

  existing.forEach((node) => node.removeAttribute(ACTIVE_CONV_ATTR));

  if (!isSpecificChat) return;

  const extractPathname = (rawHref: string): string => {
    const trimmed = rawHref.trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed, 'https://gemini.google.com');
      if (parsed.origin !== 'https://gemini.google.com') return '';
      return parsed.pathname.replace(/\/+$/, '');
    } catch {
      return trimmed.split('?')[0].split('#')[0].replace(/\/+$/, '');
    }
  };

  const links = sidebar.querySelectorAll('a[href]');
  links.forEach((link) => {
    const hrefPath = extractPathname(link.getAttribute('href') ?? '');
    if (hrefPath === normalizedPath) {
      const target = link.closest('.conversation, [role="listitem"], mat-list-item') ?? link;
      target.setAttribute(ACTIVE_CONV_ATTR, 'true');
    }
  });
}

export function observeDomCleanup(
  shouldHide: () => boolean,
  shouldGlowConv: () => boolean = () => true
): () => void {
  let syncTimer: number | null = null;
  let shadowTimer: number | null = null;
  let lastPathname = typeof window !== 'undefined' ? window.location.pathname : '';
  let convTagDirty = true;
  let observer: MutationObserver | null = null;
  let observing = false;
  let clickAttached = false;

  const runAllSync = (forceConv = false) => {
    const hideOn = shouldHide();
    const convOn = shouldGlowConv();
    if (!hideOn && !convOn) return;
    if (hideOn) {
      syncCleanUiVisibility(true);
    }
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
    if (convOn && (forceConv || convTagDirty || currentPath !== lastPathname)) {
      lastPathname = currentPath;
      convTagDirty = false;
      syncActiveConversationTag(true);
    }
  };

  const scheduleSync = () => {
    if (syncTimer !== null) return;
    syncTimer = window.setTimeout(() => {
      syncTimer = null;
      runAllSync(false);
    }, 180);
  };

  const runStaggeredSync = () => {
    if (!shouldHide() && !shouldGlowConv()) return;
    convTagDirty = true;
    scheduleSync();
    setTimeout(() => runAllSync(true), 400);
    setTimeout(() => runAllSync(true), 1500);
  };

  const onWindowClick = (e: Event) => {
    if (!shouldHide() && !shouldGlowConv()) return;
    const target = e.target;
    if (
      target instanceof Element &&
      target.closest(
        `#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, user-query, input-area-v2, input-area, rich-textarea`
      )
    ) {
      return;
    }
    convTagDirty = true;
    setTimeout(() => runAllSync(true), 180);
  };

  const syncObserverState = () => {
    const needed = shouldHide() || shouldGlowConv();
    if (!needed) {
      if (observing && observer) {
        observer.disconnect();
        observing = false;
      }
      if (clickAttached && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('click', onWindowClick, true);
        clickAttached = false;
      }
      if (syncTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(syncTimer);
        syncTimer = null;
      }
      if (shadowTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(shadowTimer);
        shadowTimer = null;
      }
      return;
    }

    if (!document.body) return;
    if (!observing) {
      if (!observer) {
        observer = new MutationObserver((mutations) => {
          if (!shouldHide() && !shouldGlowConv()) {
            syncObserverState();
            return;
          }
          let shouldSchedule = false;
          for (const m of mutations) {
            if (m.type === 'childList' && m.addedNodes.length === 0) continue;
            if (
              m.target instanceof Element &&
              m.target.closest(
                `#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, user-query, .conversation-container, .cdk-overlay-container, input-area-v2, input-area, .input-area-container, rich-textarea, .ql-editor`
              )
            ) {
              continue;
            }
            if (m.target instanceof Element && m.target.closest('bard-sidenav, mat-sidenav')) {
              convTagDirty = true;
            }
            if (m.type === 'childList' && shouldHide() && !shadowScanDirty && shadowTimer === null) {
              const remaining = 2500 - (Date.now() - lastShadowScanAt);
              if (remaining <= 0) {
                shadowScanDirty = true;
              } else {
                shadowTimer = window.setTimeout(() => {
                  shadowTimer = null;
                  shadowScanDirty = true;
                  if (shouldHide()) syncCleanUiVisibility(true);
                }, remaining);
              }
            }
            shouldSchedule = true;
          }
          if (shouldSchedule) {
            scheduleSync();
          }
        });
      }
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-label', 'title'],
      });
      observing = true;
    }

    if (!clickAttached && typeof window !== 'undefined') {
      window.addEventListener('click', onWindowClick, true);
      clickAttached = true;
    }
  };

  const startObserver = () => {
    syncObserverState();
    runStaggeredSync();
    if (typeof window !== 'undefined') {
      window.addEventListener('popstate', runStaggeredSync);
    }
  };

  if (typeof document !== 'undefined' && document.body) {
    startObserver();
  } else if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', startObserver, { once: true });
  }

  return syncObserverState;
}
