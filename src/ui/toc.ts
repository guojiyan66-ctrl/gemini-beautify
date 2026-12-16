import { TOC_FLASH_ATTR, TOC_HOST_ID, UI_HOST_ID } from '../constants';
import { getThemePreset } from '../themes';
import type { BeautifyConfig } from '../types';
import { el, floatingGlass } from './dom';

export interface TocTurn {
  index: number;
  label: string;
  fullText: string;
  target: Element;
}

export interface TocController {
  mount(): void;
  refresh(): void;
  refreshTheme(): void;
}

export interface TocDependencies {
  isEnabled(): boolean;
  getConfig(): BeautifyConfig;
}

const QUERY_SELECTOR = 'user-query, .user-query-container';
const SPEAKER_PREFIX_RE = /^(?:你说|你說|you said)\s+/i;
const HIDDEN_TEXT_CLASS_RE = /\b(?:cdk-visually-hidden|visually-hidden|sr-only)\b/i;
const BLOCK_TEXT_TAGS = new Set(['P', 'DIV', 'LI', 'BLOCKQUOTE', 'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

function extractVisibleQueryText(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? '';
  if (node.nodeType !== 1) return '';
  const elem = node as Element;
  const tag = typeof elem.tagName === 'string' ? elem.tagName.toUpperCase() : '';
  if (tag === 'BR') return '\n';
  const cls = typeof elem.getAttribute === 'function' ? elem.getAttribute('class') : null;
  if (cls && HIDDEN_TEXT_CLASS_RE.test(cls)) return '';
  if (elem.childNodes && elem.childNodes.length > 0) {
    let out = '';
    for (let i = 0; i < elem.childNodes.length; i += 1) {
      const child = elem.childNodes[i];
      const part = extractVisibleQueryText(child);
      if (!part) continue;
      const childTag =
        child.nodeType === 1 && typeof (child as Element).tagName === 'string'
          ? (child as Element).tagName.toUpperCase()
          : '';
      if (BLOCK_TEXT_TAGS.has(childTag) && out && !out.endsWith('\n')) {
        out += '\n';
      }
      out += part;
      if (BLOCK_TEXT_TAGS.has(childTag) && !out.endsWith('\n')) {
        out += '\n';
      }
    }
    return out;
  }
  return elem.textContent ?? '';
}

function normalizeFullText(raw: string): string {
  const cleaned = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned.replace(SPEAKER_PREFIX_RE, '').trim();
}

function truncateText(raw: string, maxLen: number): string {
  const normalized = raw.replace(/\s+/g, ' ').trim().replace(SPEAKER_PREFIX_RE, '').trim();
  if (!normalized) return '';
  return normalized.length > maxLen ? `${normalized.slice(0, maxLen - 1)}…` : normalized;
}

export function extractConversationOutline(
  root: ParentNode | null = typeof document !== 'undefined' ? document : null
): TocTurn[] {
  if (!root) return [];

  const queryNodes = Array.from(root.querySelectorAll(QUERY_SELECTOR)).filter(
    (node) => !node.parentElement?.closest(QUERY_SELECTOR)
  );
  const turns: TocTurn[] = [];
  queryNodes.forEach((queryEl, idx) => {
    const textSource =
      queryEl.querySelector('.query-text, .user-query-bubble-with-background, p') ?? queryEl;
    const rawText = extractVisibleQueryText(textSource) || (textSource.textContent ?? '');
    const fullText = normalizeFullText(rawText) || `提问 #${idx + 1}`;
    const label = truncateText(fullText, 30) || `提问 #${idx + 1}`;

    turns.push({
      index: idx + 1,
      label,
      fullText,
      target: queryEl,
    });
  });

  return turns;
}

export function affectsOutline(mutation: MutationRecord): boolean {
  const target = mutation.target.nodeType === 1
    ? mutation.target as Element
    : mutation.target.parentElement;
  if (!target) return false;
  if (
    target.closest(
      `#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, generative-ui-response, .response-container, input-area-v2, input-area, .bottom-container, bard-sidenav, mat-sidenav, .cdk-overlay-container`
    )
  ) {
    return false;
  }
  if (target.closest(QUERY_SELECTOR)) return true;
  if (mutation.type !== 'childList') return false;
  return hasElement(mutation.addedNodes) || hasElement(mutation.removedNodes);
}

function hasElement(nodes: NodeList): boolean {
  for (let i = 0; i < nodes.length; i += 1) {
    if (nodes[i].nodeType === 1) return true;
  }
  return false;
}

function buildTocCss(cfg: BeautifyConfig): string {
  const t = getThemePreset(cfg.theme);
  return `
    * { box-sizing: border-box; }
    .toc-wrap {
      position: relative;
      display: flex;
      align-items: center;
      pointer-events: auto;
    }
    .toc-rail {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
      padding: 8px 7px;
      max-height: calc(42vh - 20px);
      overflow-y: auto;
      scrollbar-width: none;
      border-radius: 14px;
      background: ${t.surfaceElevated};
      ${floatingGlass(cfg.performanceMode, 16, 160)}
      border: 1px solid ${t.border};
      box-shadow: ${t.specular}, 0 8px 24px rgba(0, 0, 0, 0.32);
      transition: border-color 0.2s ease, opacity 0.2s ease, box-shadow 0.2s ease;
      opacity: 0.92;
    }
    .toc-rail::-webkit-scrollbar { display: none; }
    .toc-badge {
      border: none;
      background: rgba(255, 255, 255, 0.08);
      color: ${t.accent};
      border-radius: 999px;
      padding: 2px 6px;
      font-size: 10px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
      cursor: pointer;
      align-self: center;
      margin-bottom: 2px;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .toc-badge:hover {
      background: rgba(255, 255, 255, 0.16);
      color: ${t.text};
    }
    .toc-wrap:hover .toc-rail,
    .toc-wrap.pinned .toc-rail {
      opacity: 1;
      border-color: ${t.borderGlow};
      box-shadow: ${t.specular}, 0 8px 26px rgba(0, 0, 0, 0.42);
    }
    .toc-dot {
      width: 10px;
      height: 5px;
      border-radius: 999px;
      border: none;
      padding: 0;
      cursor: pointer;
      background: ${t.textMuted};
      opacity: 0.72;
      flex-shrink: 0;
      transition: width 0.18s ease, background 0.18s ease, opacity 0.18s ease, box-shadow 0.18s ease;
    }
    .toc-dot:hover,
    .toc-dot.active {
      width: 20px;
      opacity: 1;
      background: ${t.accent};
      box-shadow: 0 0 12px ${t.borderGlow};
    }
    .toc-popover {
      position: absolute;
      right: 36px;
      top: 0;
      width: 256px;
      max-height: 56vh;
      overflow-y: auto;
      padding: 10px;
      border-radius: 16px;
      background: ${t.surfaceElevated};
      ${floatingGlass(cfg.performanceMode, 22, 160)}
      border: 1px solid ${t.border};
      box-shadow: ${t.shadow}, ${t.specular};
      color: ${t.text};
      display: none;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }
    .toc-wrap.bottom-anchor .toc-popover {
      top: auto;
      bottom: 0;
    }
    .toc-wrap:hover .toc-popover,
    .toc-wrap:focus-within .toc-popover,
    .toc-wrap.pinned .toc-popover {
      display: flex;
    }
    .toc-popover::-webkit-scrollbar { width: 4px; }
    .toc-popover::-webkit-scrollbar-track { background: transparent; }
    .toc-popover::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .toc-header {
      font-size: 11px;
      font-weight: 600;
      color: ${t.textMuted};
      padding: 2px 6px 6px;
      border-bottom: 1px solid ${t.border};
      margin-bottom: 2px;
    }
    .toc-item {
      display: flex;
      align-items: baseline;
      gap: 6px;
      width: 100%;
      padding: 6px 8px;
      border-radius: 9px;
      border: 1px solid transparent;
      background: transparent;
      color: ${t.text};
      font-size: 12px;
      line-height: 1.35;
      text-align: left;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .toc-item:hover {
      background: rgba(255, 255, 255, 0.08);
    }
    .toc-item.active {
      background: rgba(255, 255, 255, 0.09);
      border-color: ${t.borderGlow};
    }
    .toc-num {
      font-size: 10.5px;
      font-weight: 600;
      color: ${t.accent};
      font-variant-numeric: tabular-nums;
      flex-shrink: 0;
    }
    .toc-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .toc-preview {
      position: absolute;
      right: 292px;
      top: 0;
      padding-right: 8px;
      display: none;
      pointer-events: auto;
      z-index: 2;
    }
    .toc-wrap.bottom-anchor .toc-preview {
      top: auto;
      bottom: 0;
    }
    .toc-preview.open {
      display: block;
    }
    .toc-preview-card {
      width: min(360px, calc(100vw - 328px));
      min-width: 180px;
      max-height: 56vh;
      overflow-y: auto;
      padding: 12px 14px;
      border-radius: 16px;
      background: ${t.surfaceElevated};
      ${floatingGlass(cfg.performanceMode, 22, 160)}
      border: 1px solid ${t.border};
      box-shadow: ${t.shadow}, ${t.specular};
      color: ${t.text};
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 12.5px;
      line-height: 1.6;
    }
    .toc-preview-card::-webkit-scrollbar { width: 4px; }
    .toc-preview-card::-webkit-scrollbar-track { background: transparent; }
    .toc-preview-card::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .toc-preview-header {
      font-size: 11px;
      font-weight: 600;
      color: ${t.accent};
      padding-bottom: 6px;
      border-bottom: 1px solid ${t.border};
      flex-shrink: 0;
    }
    .toc-preview-body {
      white-space: pre-wrap;
      word-break: break-word;
      color: ${t.text};
    }
    @media (max-width: 540px) {
      .toc-preview {
        display: none !important;
      }
    }
  `;
}

export function createTocController(deps: TocDependencies): TocController {
  let hostEl: HTMLDivElement | null = null;
  let styleEl: HTMLStyleElement | null = null;
  let wrapEl: HTMLDivElement | null = null;
  let railEl: HTMLDivElement | null = null;
  let popoverEl: HTMLDivElement | null = null;
  let previewEl: HTMLDivElement | null = null;
  let previewHeaderEl: HTMLDivElement | null = null;
  let previewBodyEl: HTMLDivElement | null = null;
  let hidePreviewTimer: number | null = null;
  let previewIndex = -1;
  let currentTurns: TocTurn[] = [];
  let dotEls: HTMLButtonElement[] = [];
  let itemEls: HTMLButtonElement[] = [];
  let lastSignature = '';
  let activeIndex = -1;
  let lastFlashEl: Element | null = null;
  let flashTimer: number | null = null;
  let windowListenersAttached = false;
  let observedBody: HTMLElement | null = null;
  let mutTimer: number | null = null;
  let scheduleRefreshRef: (() => void) | null = null;
  let pinned = false;
  let lastHref = typeof window !== 'undefined' ? window.location.href : '';

  function syncWrapClasses(): void {
    if (!wrapEl) return;
    const bottomAnchor = deps.getConfig().fabTopPct < 42;
    const classes = ['toc-wrap'];
    if (bottomAnchor) classes.push('bottom-anchor');
    if (pinned) classes.push('pinned');
    wrapEl.className = classes.join(' ');
  }

  function applyAnchorPosition(): void {
    if (!hostEl || !wrapEl) return;
    const bottomAnchor = deps.getConfig().fabTopPct < 42;
    if (bottomAnchor) {
      hostEl.style.top = 'auto';
      hostEl.style.bottom = '96px';
    } else {
      hostEl.style.top = '78px';
      hostEl.style.bottom = 'auto';
    }
    syncWrapClasses();
  }

  function updateActiveDot(force = false): void {
    if (!railEl || !popoverEl || currentTurns.length === 0) return;
    const viewportPivot = (window.innerHeight || 800) * 0.28;
    let bestIdx = 0;
    let bestDist = Infinity;

    for (let idx = 0; idx < currentTurns.length; idx += 1) {
      const turn = currentTurns[idx];
      if (!turn.target.isConnected) continue;
      const rect = turn.target.getBoundingClientRect();
      const dist = Math.abs(rect.top - viewportPivot);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      } else if (rect.top > viewportPivot) {
        break;
      }
    }

    if (!force && bestIdx === activeIndex) {
      return;
    }

    const prevIdx = activeIndex;
    activeIndex = bestIdx;
    if (dotEls[prevIdx]) dotEls[prevIdx].className = 'toc-dot';
    if (itemEls[prevIdx]) itemEls[prevIdx].className = 'toc-item';
    if (dotEls[activeIndex]) dotEls[activeIndex].className = 'toc-dot active';
    if (itemEls[activeIndex]) itemEls[activeIndex].className = 'toc-item active';
  }

  function clearFlash(): void {
    if (flashTimer !== null) window.clearTimeout(flashTimer);
    flashTimer = null;
    lastFlashEl?.removeAttribute(TOC_FLASH_ATTR);
    lastFlashEl = null;
  }

  function cancelHidePreview(): void {
    if (hidePreviewTimer !== null) {
      window.clearTimeout(hidePreviewTimer);
      hidePreviewTimer = null;
    }
  }

  function hidePreview(immediate = false): void {
    cancelHidePreview();
    if (!immediate) {
      hidePreviewTimer = window.setTimeout(() => {
        hidePreviewTimer = null;
        hidePreview(true);
      }, 140);
      return;
    }
    previewIndex = -1;
    previewEl?.classList.remove('open');
    if (previewHeaderEl) previewHeaderEl.textContent = '';
    if (previewBodyEl) previewBodyEl.textContent = '';
  }

  function showPreview(turnIndex: number): void {
    const turn = currentTurns[turnIndex];
    if (!turn || !previewEl || !previewHeaderEl || !previewBodyEl) return;
    cancelHidePreview();
    previewIndex = turnIndex;
    const numStr = String(turn.index).padStart(2, '0');
    previewHeaderEl.textContent = `#${numStr} 我的提问`;
    previewBodyEl.textContent = turn.fullText;
    previewEl.classList.add('open');
  }

  function resetOutline(): void {
    clearFlash();
    hidePreview(true);
    lastSignature = '';
    currentTurns = [];
    dotEls = [];
    itemEls = [];
    activeIndex = -1;
    pinned = false;
    syncWrapClasses();
    if (railEl) railEl.textContent = '';
    if (popoverEl) popoverEl.textContent = '';
  }

  function scrollToTarget(turnIndex: number): void {
    const target = currentTurns[turnIndex]?.target;
    if (!target?.isConnected) return;
    clearFlash();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.setAttribute(TOC_FLASH_ATTR, 'true');
    lastFlashEl = target;
    flashTimer = window.setTimeout(clearFlash, 1150);
  }

  function renderOutline(): void {
    if (!hostEl || !railEl || !popoverEl) return;

    applyAnchorPosition();
    const turns = deps.isEnabled() ? extractConversationOutline(document) : [];
    if (turns.length === 0) {
      hostEl.style.display = 'none';
      resetOutline();
      return;
    }

    hostEl.style.display = 'block';
    const sig = turns.map((t) => `${t.index}:${t.label}:${t.fullText}`).join('|');
    currentTurns = turns;
    if (previewIndex >= 0) {
      if (currentTurns[previewIndex]) showPreview(previewIndex);
      else hidePreview(true);
    }
    if (sig === lastSignature) {
      updateActiveDot();
      return;
    }
    lastSignature = sig;

    dotEls = [];
    itemEls = [];
    railEl.textContent = '';
    popoverEl.textContent = '';
    railEl.appendChild(
      el(
        'button',
        {
          class: 'toc-badge',
          title: '悬浮或点击展开对话目录大纲',
          onClick: () => {
            pinned = !pinned;
            syncWrapClasses();
          },
        },
        [`≡${turns.length}`]
      )
    );
    popoverEl.appendChild(
      el('div', { class: 'toc-header' }, [`对话目录 (${turns.length})`])
    );

    turns.forEach((turn, idx) => {
      const dot = el('button', {
        class: `toc-dot${idx === activeIndex ? ' active' : ''}`,
        title: `${turn.index}. ${turn.label}`,
        onClick: () => scrollToTarget(idx),
      });
      dotEls.push(dot);
      railEl?.appendChild(dot);

      const numStr = String(turn.index).padStart(2, '0');
      const itemBtn = el(
        'button',
        {
          class: `toc-item${idx === activeIndex ? ' active' : ''}`,
          onClick: () => scrollToTarget(idx),
          onMouseenter: () => showPreview(idx),
          onMouseleave: () => hidePreview(false),
          onFocus: () => showPreview(idx),
          onBlur: () => hidePreview(false),
        },
        [el('span', { class: 'toc-num' }, [numStr]), el('span', { class: 'toc-text' }, [turn.label])]
      );
      itemEls.push(itemBtn);
      popoverEl?.appendChild(itemBtn);
    });

    updateActiveDot(true);
  }

  function attachListeners(): void {
    if (!scheduleRefreshRef) {
      scheduleRefreshRef = () => {
        if (mutTimer !== null || !deps.isEnabled()) return;
        mutTimer = window.setTimeout(() => {
          mutTimer = null;
          renderOutline();
        }, 520);
      };
    }

    if (document.body && document.body !== observedBody) {
      observedBody = document.body;
      const scheduleRefresh = scheduleRefreshRef;
      const observer = new MutationObserver((mutations) => {
        if (mutTimer === null && deps.isEnabled() && mutations.some(affectsOutline)) scheduleRefresh();
      });
      observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    }

    if (windowListenersAttached) return;
    windowListenersAttached = true;

    let scrollTimer: number | null = null;
    window.addEventListener(
      'scroll',
      () => {
        if (scrollTimer !== null || !deps.isEnabled()) return;
        scrollTimer = window.setTimeout(() => {
          scrollTimer = null;
          updateActiveDot();
        }, 90);
      },
      true
    );
    window.addEventListener('popstate', () => scheduleRefreshRef?.());
    window.addEventListener('hashchange', () => scheduleRefreshRef?.());
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (!pinned || !hostEl) return;
        const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
        if (path.includes(hostEl) || (e.target instanceof Node && hostEl.contains(e.target))) {
          return;
        }
        pinned = false;
        hidePreview(true);
        syncWrapClasses();
      },
      true
    );
    if (typeof window.setInterval === 'function') {
      window.setInterval(() => {
        if (window.location.href !== lastHref) {
          lastHref = window.location.href;
          scheduleRefreshRef?.();
        }
      }, 1200);
    }
  }

  function mount(): void {
    if (!document.body) return;
    if (document.getElementById(TOC_HOST_ID)) {
      attachListeners();
      return;
    }

    resetOutline();
    const host = el('div', {
      id: TOC_HOST_ID,
      style: {
        position: 'fixed',
        top: '78px',
        right: '10px',
        zIndex: '2147483635',
        pointerEvents: 'none',
        display: 'none',
      },
    });
    hostEl = host;

    const shadow = host.attachShadow({ mode: 'open' });
    styleEl = el('style', {}, [buildTocCss(deps.getConfig())]);
    railEl = el('div', { class: 'toc-rail' });
    popoverEl = el('div', { class: 'toc-popover' });
    previewHeaderEl = el('div', { class: 'toc-preview-header' });
    previewBodyEl = el('div', { class: 'toc-preview-body' });
    previewEl = el(
      'div',
      {
        class: 'toc-preview',
        role: 'tooltip',
        onMouseenter: () => cancelHidePreview(),
        onMouseleave: () => hidePreview(false),
      },
      [el('div', { class: 'toc-preview-card' }, [previewHeaderEl, previewBodyEl])]
    );
    wrapEl = el(
      'div',
      {
        class: 'toc-wrap',
        onMouseleave: () => hidePreview(true),
      },
      [previewEl, popoverEl, railEl]
    );

    shadow.append(styleEl, wrapEl);
    document.body.appendChild(host);
    attachListeners();
    renderOutline();
  }

  function refresh(): void {
    if (!hostEl) {
      if (document.body) {
        mount();
      }
      return;
    }
    renderOutline();
  }

  function refreshTheme(): void {
    if (styleEl) {
      styleEl.textContent = buildTocCss(deps.getConfig());
    }
    applyAnchorPosition();
  }

  return { mount, refresh, refreshTheme };
}
