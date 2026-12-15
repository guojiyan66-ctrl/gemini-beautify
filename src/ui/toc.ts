import { TOC_FLASH_ATTR, TOC_HOST_ID, UI_HOST_ID } from '../constants';
import { getThemePreset } from '../themes';
import type { BeautifyConfig } from '../types';
import { el, floatingGlass } from './dom';

export interface TocHeading {
  label: string;
  target: Element;
}

export interface TocTurn {
  index: number;
  label: string;
  target: Element;
  headings: TocHeading[];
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

function truncateText(raw: string, maxLen: number): string {
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  return normalized.length > maxLen ? `${normalized.slice(0, maxLen - 1)}…` : normalized;
}

const QUERY_SELECTOR = 'user-query, .user-query-container';

export function extractConversationOutline(
  root: ParentNode | null = typeof document !== 'undefined' ? document : null
): TocTurn[] {
  if (!root) return [];

  // Walk in document order. A new question ends the previous pairing, even
  // when several turns share a container or the next query is wrapped.
  const nodes = Array.from(root.querySelectorAll(`${QUERY_SELECTOR}, model-response`))
    .filter((node) => node.matches('model-response') || !node.parentElement?.closest(QUERY_SELECTOR));
  const turns: TocTurn[] = [];
  nodes.forEach((queryEl, position) => {
    if (queryEl.matches('model-response')) return;
    const idx = turns.length;
    const textSource =
      queryEl.querySelector('.query-text, .user-query-bubble-with-background, p') ?? queryEl;
    const label = truncateText(textSource.textContent ?? '', 30) || `提问 #${idx + 1}`;

    const headings: TocHeading[] = [];
    const responseEl = nodes[position + 1];
    const turnSelector = '.turn-container, .conversation-container';
    if (
      responseEl?.matches('model-response') &&
      responseEl.closest(turnSelector) === queryEl.closest(turnSelector)
    ) {
      const hNodes = Array.from(
        responseEl.querySelectorAll(
          '.markdown h1, .markdown h2, .markdown h3, message-content h1, message-content h2, message-content h3'
        )
      );
      for (const h of hNodes) {
        if (headings.length >= 3) break;
        const hLabel = truncateText(h.textContent ?? '', 24);
        if (hLabel) {
          headings.push({ label: hLabel, target: h });
        }
      }
    }

    turns.push({
      index: idx + 1,
      label,
      target: queryEl,
      headings,
    });
  });

  return turns;
}

export function affectsOutline(mutation: MutationRecord): boolean {
  const target = mutation.target.nodeType === 1
    ? mutation.target as Element
    : mutation.target.parentElement;
  if (!target) return false;
  const label = target.closest('h1, h2, h3, user-query, .user-query-container');
  if (!label) {
    if (mutation.type !== 'childList') return false;
    if (
      !hasElement(mutation.addedNodes) &&
      !hasElement(mutation.removedNodes) &&
      !target.matches('model-response')
    ) return false;
  }
  return !target.closest(
    `#${UI_HOST_ID}, #${TOC_HOST_ID}, input-area-v2, input-area, .bottom-container, bard-sidenav, mat-sidenav, .cdk-overlay-container`
  );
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
    .toc-sub {
      padding: 3px 8px 3px 24px;
      border: none;
      background: transparent;
      color: ${t.textMuted};
      font-size: 11px;
      text-align: left;
      cursor: pointer;
      border-radius: 6px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: color 0.15s ease, background 0.15s ease;
    }
    .toc-sub:hover {
      color: ${t.accentSecondary};
      background: rgba(255, 255, 255, 0.05);
    }
  `;
}

export function createTocController(deps: TocDependencies): TocController {
  let hostEl: HTMLDivElement | null = null;
  let styleEl: HTMLStyleElement | null = null;
  let wrapEl: HTMLDivElement | null = null;
  let railEl: HTMLDivElement | null = null;
  let popoverEl: HTMLDivElement | null = null;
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

  function resetOutline(): void {
    clearFlash();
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

  function scrollToTarget(turnIndex: number, headingIndex?: number): void {
    const turn = currentTurns[turnIndex];
    const target = headingIndex === undefined ? turn?.target : turn?.headings[headingIndex]?.target;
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
    const sig = turns
      .map((t) => `${t.index}:${t.label}:${t.headings.map((h) => h.label).join(',')}`)
      .join('|');
    currentTurns = turns;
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
        },
        [el('span', { class: 'toc-num' }, [numStr]), el('span', { class: 'toc-text' }, [turn.label])]
      );
      itemEls.push(itemBtn);
      popoverEl?.appendChild(itemBtn);

      for (const [headingIndex, h] of turn.headings.entries()) {
        const subBtn = el(
          'button',
          {
            class: 'toc-sub',
            title: h.label,
            onClick: () => scrollToTarget(idx, headingIndex),
          },
          [`↳ ${h.label}`]
        );
        popoverEl?.appendChild(subBtn);
      }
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
    wrapEl = el('div', { class: 'toc-wrap' }, [popoverEl, railEl]);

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
