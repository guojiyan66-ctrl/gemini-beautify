import { TOC_FLASH_ATTR, TOC_HOST_ID, UI_HOST_ID } from '../constants';
import {
  extractConversationId,
  loadConversationTocCache,
  mergeConversationTurns,
  normalizeCachedText,
  saveConversationTocCache,
  type CachedTocTurn,
  type MergedTocTurn,
} from '../storage/toc-cache';
import { hexToRgba } from '../styles/color';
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
const SCROLLER_FALLBACK_SELECTOR =
  'infinite-scroller.chat-history, [data-test-id="chat-history-container"], .chat-history-scroll-container, infinite-scroller, .chat-history';
const LOADING_INDICATOR_SELECTOR =
  'mat-progress-spinner, [role="progressbar"], .loading-history, .chat-history-loading';
const SPEAKER_PREFIX_RE = /^(?:你说|你說|you said)\s+/i;
const HIDDEN_TEXT_CLASS_RE = /\b(?:cdk-visually-hidden|visually-hidden|sr-only)\b/i;
const BLOCK_TEXT_TAGS = new Set(['P', 'DIV', 'LI', 'BLOCKQUOTE', 'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

const MAX_LOAD_ROUNDS = 40;
const HISTORY_POLL_MS = 140;
const HISTORY_IDLE_WAIT_MS = 1800;
const HISTORY_BUSY_WAIT_MS = 4200;
const HISTORY_SETTLE_MS = 120;
const SCROLL_NUDGE_MS = 40;
const CACHE_SAVE_MS = 500;

type QueryCache = WeakMap<Element, { rawLen: number; label: string; fullText: string }>;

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
  return root ? readOutline(root) : [];
}

function readOutline(root: ParentNode, cache?: QueryCache): TocTurn[] {
  const queryNodes = Array.from(root.querySelectorAll(QUERY_SELECTOR)).filter(
    (node) => !node.parentElement?.closest(QUERY_SELECTOR)
  );
  const turns: TocTurn[] = [];
  queryNodes.forEach((queryEl, idx) => {
    let parsed = cache?.get(queryEl);
    if (!parsed) {
      const textSource =
        queryEl.querySelector('.query-text, .user-query-bubble-with-background, p') ?? queryEl;
      const rawText = extractVisibleQueryText(textSource) || (textSource.textContent ?? '');
      const fullText = normalizeFullText(rawText);
      parsed = { rawLen: rawText.length, fullText, label: truncateText(fullText, 30) };
      cache?.set(queryEl, parsed);
    }
    // Empty placeholders must follow the current index after a history prepend.
    const fullText = parsed.fullText || `提问 #${idx + 1}`;
    turns.push({
      index: idx + 1,
      label: parsed.label || fullText,
      fullText,
      target: queryEl,
    });
  });

  return turns;
}

export function findChatScrollContainer(
  anchorEl: Element | null = null,
  doc: Document | null = typeof document !== 'undefined' ? document : null
): HTMLElement | null {
  let cur: Element | null = anchorEl?.parentElement ?? null;
  while (cur && (!doc || (cur !== doc.body && cur !== doc.documentElement))) {
    const htmlCur = cur as HTMLElement;
    const scrollHeight = typeof htmlCur.scrollHeight === 'number' ? htmlCur.scrollHeight : 0;
    const clientHeight = typeof htmlCur.clientHeight === 'number' ? htmlCur.clientHeight : 0;
    if (scrollHeight > clientHeight + 2) {
      if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        const overflowY = window.getComputedStyle(htmlCur).overflowY || '';
        if (
          /auto|scroll|overlay/i.test(overflowY) ||
          (typeof htmlCur.matches === 'function' && htmlCur.matches(SCROLLER_FALLBACK_SELECTOR))
        ) {
          return htmlCur;
        }
      } else {
        return htmlCur;
      }
    }
    cur = cur.parentElement;
  }

  if (doc) {
    const known = doc.querySelector(SCROLLER_FALLBACK_SELECTOR);
    if (known) return known as HTMLElement;
    const fallback = (doc.scrollingElement ?? doc.documentElement) as HTMLElement | null;
    if (fallback) return fallback;
  }
  return null;
}

export function affectsOutline(mutation: MutationRecord): boolean {
  return inspectMutation(mutation);
}

function inspectMutation(mutation: MutationRecord, cache?: QueryCache): boolean {
  const target =
    mutation.target.nodeType === 1
      ? (mutation.target as Element)
      : mutation.target.parentElement;
  if (!target) return false;
  if (
    target.closest(
      `#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, generative-ui-response, .response-container, input-area-v2, input-area, .bottom-container, bard-sidenav, mat-sidenav, .cdk-overlay-container`
    )
  ) {
    return false;
  }
  let query = target.closest(QUERY_SELECTOR);
  if (query) {
    // A bubble can have both a user-query and an outer .user-query-container.
    while (query && cache) {
      cache.delete(query);
      query = query.parentElement?.closest(QUERY_SELECTOR) ?? null;
    }
    return true;
  }
  if (mutation.type !== 'childList') return false;
  if (!cache) return hasElement(mutation.addedNodes) || hasElement(mutation.removedNodes);
  return containsQuery(mutation.addedNodes) || containsQuery(mutation.removedNodes);
}

function containsQuery(nodes: NodeList): boolean {
  for (const node of nodes) {
    if (node.nodeType !== 1) continue;
    const el = node as Element;
    if (el.matches(QUERY_SELECTOR) || el.querySelector(QUERY_SELECTOR)) return true;
  }
  return false;
}

function hasElement(nodes: NodeList): boolean {
  for (let i = 0; i < nodes.length; i += 1) {
    if (nodes[i].nodeType === 1) return true;
  }
  return false;
}

function dispatchScrollEvent(scroller: HTMLElement): void {
  try {
    if (typeof Event === 'function' && typeof scroller.dispatchEvent === 'function') {
      scroller.dispatchEvent(new Event('scroll'));
    }
  } catch {
    // ignore synthetic scroll event failures in restricted environments
  }
}

function hasLoadingIndicator(scroller: HTMLElement | null): boolean {
  if (!scroller || typeof scroller.querySelector !== 'function') return false;
  return Boolean(scroller.querySelector(LOADING_INDICATOR_SELECTOR));
}

function countFromBottomByKey(
  turns: Array<{ fullText: string }>,
  turnIndex: number
): { key: string; rankFromBottom: number } | null {
  const target = turns[turnIndex];
  if (!target) return null;
  const key = normalizeCachedText(target.fullText);
  let rankFromBottom = 0;
  for (let i = turns.length - 1; i > turnIndex; i -= 1) {
    if (normalizeCachedText(turns[i].fullText) === key) {
      rankFromBottom += 1;
    }
  }
  return { key, rankFromBottom };
}

function findIndexByKeyFromBottom(
  turns: Array<{ fullText: string }>,
  key: string,
  rankFromBottom: number
): number {
  let seen = 0;
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    if (normalizeCachedText(turns[i].fullText) === key) {
      if (seen === rankFromBottom) return i;
      seen += 1;
    }
  }
  return -1;
}

function buildTocCss(cfg: BeautifyConfig): string {
  const t = getThemePreset(cfg.theme);
  const tintSubtle = hexToRgba(t.text, 0.055);
  const tintHover = hexToRgba(t.text, 0.11);
  const tintActive = hexToRgba(t.accent, 0.15);
  return `
    * { box-sizing: border-box; }
    button:focus-visible {
      outline: 2px solid ${t.accent};
      outline-offset: 2px;
    }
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
      border-radius: 16px;
      background: ${t.surfaceElevated};
      ${floatingGlass(cfg.blurPx, 14, 135)}
      border: 1px solid ${t.border};
      box-shadow: ${t.specular}, 0 8px 24px rgba(0, 0, 0, 0.32);
      transition: border-color 0.2s ease, opacity 0.2s ease, box-shadow 0.2s ease;
      opacity: 0.92;
    }
    .toc-rail::-webkit-scrollbar { display: none; }
    .toc-badge {
      border: none;
      background: ${tintSubtle};
      color: ${t.accent};
      border-radius: 999px;
      padding: 2px 6px;
      font-size: 11px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
      cursor: pointer;
      align-self: center;
      margin-bottom: 2px;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .toc-badge:hover {
      background: ${tintHover};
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
    .toc-dot.cached {
      opacity: 0.42;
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
      right: calc(100% + 8px);
      top: 0;
      width: 268px;
      max-height: 58vh;
      padding: 10px;
      border-radius: 16px;
      background: ${t.surfaceElevated};
      ${floatingGlass(cfg.blurPx, 18, 135)}
      border: 1px solid ${t.border};
      box-shadow: ${t.shadow}, ${t.specular};
      color: ${t.text};
      display: none;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }
    .toc-popover::after {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      right: -10px;
      width: 10px;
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
    .toc-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      font-weight: 600;
      color: ${t.textMuted};
      padding: 2px 4px 7px;
      border-bottom: 1px solid ${t.border};
      margin-bottom: 2px;
      flex-shrink: 0;
    }
    .toc-header-title {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .toc-load-btn {
      border: 1px solid ${t.border};
      background: ${tintSubtle};
      color: ${t.text};
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.35;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .toc-load-btn:hover {
      background: ${tintHover};
      border-color: ${t.borderGlow};
    }
    .toc-load-btn.active {
      background: ${tintActive};
      border-color: ${t.borderGlow};
      color: ${t.accent};
    }
    .toc-load-btn.done {
      color: ${t.textMuted};
      background: transparent;
    }
    .toc-status {
      display: none;
      font-size: 11px;
      line-height: 1.4;
      color: ${t.accent};
      padding: 5px 8px;
      border-radius: 10px;
      background: ${tintSubtle};
      border: 1px solid ${t.border};
      flex-shrink: 0;
    }
    .toc-status.visible {
      display: block;
    }
    .toc-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      overflow-y: auto;
      min-height: 0;
    }
    .toc-list::-webkit-scrollbar { width: 4px; }
    .toc-list::-webkit-scrollbar-track { background: transparent; }
    .toc-list::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .toc-item {
      display: flex;
      align-items: baseline;
      gap: 6px;
      width: 100%;
      padding: 6px 8px;
      border-radius: 10px;
      border: 1px solid transparent;
      background: transparent;
      color: ${t.text};
      font-size: 12px;
      line-height: 1.35;
      text-align: left;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
    }
    .toc-item.cached {
      opacity: 0.78;
      border-style: dashed;
      border-color: ${t.border};
    }
    .toc-item:hover {
      opacity: 1;
      background: ${tintSubtle};
    }
    .toc-item.active {
      opacity: 1;
      background: ${tintActive};
      border-color: ${t.borderGlow};
    }
    .toc-num {
      font-size: 11px;
      font-weight: 600;
      color: ${t.accent};
      font-variant-numeric: tabular-nums;
      flex-shrink: 0;
    }
    .toc-text {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .toc-tag {
      font-size: 11px;
      line-height: 1.2;
      padding: 1px 6px;
      border-radius: 999px;
      color: ${t.textMuted};
      background: ${tintSubtle};
      flex-shrink: 0;
    }
    .toc-preview {
      position: absolute;
      right: calc(100% + 276px);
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
      width: min(320px, calc(100vw - 340px));
      min-width: 180px;
      max-height: 56vh;
      overflow-y: auto;
      padding: 12px 14px;
      border-radius: 16px;
      background: ${t.surfaceElevated};
      ${floatingGlass(cfg.blurPx, 18, 135)}
      border: 1px solid ${t.border};
      box-shadow: ${t.shadow}, ${t.specular};
      color: ${t.text};
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 13px;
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
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition: none !important;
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
  let badgeEl: HTMLButtonElement | null = null;
  let headerTitleEl: HTMLSpanElement | null = null;
  let loadBtnEl: HTMLButtonElement | null = null;
  let statusEl: HTMLDivElement | null = null;
  let previewEl: HTMLDivElement | null = null;
  let previewHeaderEl: HTMLDivElement | null = null;
  let previewBodyEl: HTMLDivElement | null = null;
  let hidePreviewTimer: number | null = null;
  let previewIndex = -1;
  let currentTurns: MergedTocTurn<Element>[] = [];
  let dotEls: HTMLButtonElement[] = [];
  let itemEls: HTMLButtonElement[] = [];
  let lastSignature = '';
  let activeIndex = -1;
  let lastFlashEl: Element | null = null;
  let flashTimer: number | null = null;
  let windowListenersAttached = false;
  let observedBody: HTMLElement | null = null;
  let tocObserver: MutationObserver | null = null;
  let mutTimer: number | null = null;
  let scheduleRefreshRef: (() => void) | null = null;
  let pinned = false;
  let lastHref = typeof window !== 'undefined' ? window.location.href : '';

  let activeChatId: string | null = null;
  let chatContextInitialized = false;
  let cachedTurnsForChat: CachedTocTurn[] = [];
  let lastSavedCacheSig = '';
  let cacheTimer: number | null = null;
  const queryCache: QueryCache = new WeakMap();
  let lastLiveTargets: Element[] = [];
  let scrollAncestors = new WeakSet<EventTarget>();
  let staleNodesFromPrevChat = new Set<Element>();

  let loadRunId = 0;
  let loadingMode: 'idle' | 'all' | 'target' = 'idle';
  let reachedTopChatId: string | null = null;
  let statusMessage = '';
  let statusTimer: number | null = null;

  function currentChatId(): string | null {
    if (typeof window === 'undefined') return null;
    return extractConversationId(window.location.href || window.location.pathname);
  }

  function clearStatusTimer(): void {
    if (statusTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(statusTimer);
      statusTimer = null;
    }
  }

  function setStatus(message: string, autoClearMs = 0): void {
    clearStatusTimer();
    statusMessage = message;
    if (statusEl) {
      statusEl.textContent = message;
      statusEl.classList.toggle('visible', Boolean(message));
    }
    if (message && autoClearMs > 0 && typeof window !== 'undefined') {
      statusTimer = window.setTimeout(() => {
        statusTimer = null;
        statusMessage = '';
        if (statusEl) {
          statusEl.textContent = '';
          statusEl.classList.remove('visible');
        }
      }, autoClearMs);
    }
  }

  function syncActionControls(): void {
    const liveCount = currentTurns.filter((t) => t.loaded).length;
    if (badgeEl) {
      badgeEl.textContent = loadingMode === 'idle' ? `≡${currentTurns.length}` : `↻${currentTurns.length}`;
    }
    if (headerTitleEl) {
      headerTitleEl.textContent = `对话目录 (${currentTurns.length})`;
    }
    if (loadBtnEl) {
      const isDone =
        loadingMode === 'idle' &&
        reachedTopChatId !== null &&
        reachedTopChatId === activeChatId;
      if (loadingMode === 'all') {
        loadBtnEl.textContent = `停止 (${liveCount})`;
        loadBtnEl.title = '点击停止继续向上加载历史对话';
        loadBtnEl.className = 'toc-load-btn active';
      } else if (loadingMode === 'target') {
        loadBtnEl.textContent = '停止定位';
        loadBtnEl.title = '点击停止自动向上查找该历史提问';
        loadBtnEl.className = 'toc-load-btn active';
      } else if (isDone) {
        loadBtnEl.textContent = '已到顶';
        loadBtnEl.title = '已加载到对话顶部，点击可再次检查更早历史';
        loadBtnEl.className = 'toc-load-btn done';
      } else {
        loadBtnEl.textContent = '载入全部';
        loadBtnEl.title = '自动向上滚动触发加载本对话的全部更早历史';
        loadBtnEl.className = 'toc-load-btn';
      }
    }
    if (statusEl) {
      statusEl.textContent = statusMessage;
      statusEl.classList.toggle('visible', Boolean(statusMessage));
    }
  }

  function cacheSignature(): string {
    return cachedTurnsForChat.map(t => `${t.fullText.length}:${t.fullText}`).join('');
  }

  function clearCacheTimer(): void {
    if (cacheTimer !== null) window.clearTimeout(cacheTimer);
    cacheTimer = null;
  }

  function flushCache(): void {
    clearCacheTimer();
    if (!activeChatId || !cachedTurnsForChat.length) return;
    const sig = cacheSignature();
    if (sig === lastSavedCacheSig) return;
    saveConversationTocCache(activeChatId, cachedTurnsForChat);
    lastSavedCacheSig = sig;
  }

  function queueCacheSave(authoritative: boolean): void {
    if (!activeChatId || loadingMode !== 'idle') return;
    if (authoritative) return flushCache();
    clearCacheTimer();
    if (cacheSignature() !== lastSavedCacheSig) {
      cacheTimer = window.setTimeout(flushCache, CACHE_SAVE_MS);
    }
  }

  function cancelHistoryLoad(clearStatus = false): void {
    loadRunId += 1;
    loadingMode = 'idle';
    flushCache();
    if (clearStatus) setStatus('');
    syncActionControls();
  }

  function syncChatContext(): void {
    const nextChatId = currentChatId();
    if (chatContextInitialized && nextChatId === activeChatId) return;
    cancelHistoryLoad(true);
    if (chatContextInitialized && lastLiveTargets.length > 0) {
      staleNodesFromPrevChat = new Set(lastLiveTargets);
    } else {
      staleNodesFromPrevChat.clear();
    }
    chatContextInitialized = true;
    activeChatId = nextChatId;
    reachedTopChatId = null;
    lastSignature = '';
    cachedTurnsForChat = loadConversationTocCache(activeChatId);
    lastSavedCacheSig = cacheSignature();
  }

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

  function getDotClass(idx: number, active: boolean): string {
    const cached = currentTurns[idx] && !currentTurns[idx].loaded;
    return `toc-dot${cached ? ' cached' : ''}${active ? ' active' : ''}`;
  }

  function getItemClass(idx: number, active: boolean): string {
    const cached = currentTurns[idx] && !currentTurns[idx].loaded;
    return `toc-item${cached ? ' cached' : ''}${active ? ' active' : ''}`;
  }

  function updateActiveDot(force = false): void {
    if (!railEl || !popoverEl || currentTurns.length === 0) return;
    const viewportPivot = (window.innerHeight || 800) * 0.28;
    let bestIdx = -1;
    let bestDist = Infinity;

    // Cached history is a prefix. Live queries are in document order.
    let lo = currentTurns.length - lastLiveTargets.length;
    let hi = currentTurns.length;
    while (lo < hi) {
      let idx = (lo + hi) >>> 1;
      while (idx < hi && !currentTurns[idx].target?.isConnected) idx++;
      if (idx === hi) {
        hi = (lo + hi) >>> 1;
        continue;
      }
      const top = currentTurns[idx].target!.getBoundingClientRect().top;
      const dist = Math.abs(top - viewportPivot);
      if (dist < bestDist || (dist === bestDist && idx < bestIdx)) {
        bestDist = dist;
        bestIdx = idx;
      }
      if (top < viewportPivot) lo = idx + 1;
      else hi = idx;
    }

    if (bestIdx < 0) return;
    if (!force && bestIdx === activeIndex) {
      return;
    }

    const prevIdx = activeIndex;
    activeIndex = bestIdx;
    if (dotEls[prevIdx]) dotEls[prevIdx].className = getDotClass(prevIdx, false);
    if (itemEls[prevIdx]) itemEls[prevIdx].className = getItemClass(prevIdx, false);
    if (dotEls[activeIndex]) dotEls[activeIndex].className = getDotClass(activeIndex, true);
    if (itemEls[activeIndex]) itemEls[activeIndex].className = getItemClass(activeIndex, true);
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
    previewHeaderEl.textContent = turn.loaded
      ? `#${numStr} 我的提问`
      : `#${numStr} 我的提问 · 历史缓存`;
    previewBodyEl.textContent = turn.fullText;
    previewEl.classList.add('open');
  }

  function resetOutline(): void {
    cancelHistoryLoad(true);
    clearFlash();
    hidePreview(true);
    lastSignature = '';
    currentTurns = [];
    lastLiveTargets = [];
    scrollAncestors = new WeakSet();
    staleNodesFromPrevChat.clear();
    dotEls = [];
    itemEls = [];
    badgeEl = null;
    headerTitleEl = null;
    loadBtnEl = null;
    statusEl = null;
    activeIndex = -1;
    pinned = false;
    syncWrapClasses();
    if (railEl) railEl.textContent = '';
    if (popoverEl) popoverEl.textContent = '';
  }

  function scrollToLiveElement(target: Element): void {
    if (!target.isConnected) return;
    clearFlash();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.setAttribute(TOC_FLASH_ATTR, 'true');
    lastFlashEl = target;
    flashTimer = window.setTimeout(clearFlash, 1150);
  }

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }

  async function nudgeScrollTop(scroller: HTMLElement, runId: number): Promise<void> {
    const scrollHeight = typeof scroller.scrollHeight === 'number' ? scroller.scrollHeight : 0;
    const clientHeight = typeof scroller.clientHeight === 'number' ? scroller.clientHeight : 0;
    const scrollTop = typeof scroller.scrollTop === 'number' ? scroller.scrollTop : 0;
    const maxScroll = Math.max(0, scrollHeight - clientHeight);
    if (scrollTop <= 2 && maxScroll > 8) {
      scroller.scrollTop = Math.min(28, Math.max(4, maxScroll));
      dispatchScrollEvent(scroller);
      await sleep(SCROLL_NUDGE_MS);
      if (runId !== loadRunId) return;
    }
    scroller.scrollTop = 0;
    dispatchScrollEvent(scroller);
  }

  function waitForHistory(
    scroller: HTMLElement,
    before: NodeListOf<Element>,
    headText: string | null,
    isAborted: () => boolean
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let elapsed = 0;
      let timer: number | null = null;
      const finish = (grew: boolean) => {
        observer.disconnect();
        if (timer !== null) window.clearTimeout(timer);
        resolve(grew);
      };
      const check = () => {
        if (isAborted()) return finish(false);
        const nodes = scroller.querySelectorAll(QUERY_SELECTOR);
        if (nodes.length > before.length || (nodes.length &&
            (nodes[0] !== before[0] || nodes[0].textContent !== headText))) {
          return finish(true);
        }
        if (elapsed >= HISTORY_BUSY_WAIT_MS ||
            (elapsed >= HISTORY_IDLE_WAIT_MS && !hasLoadingIndicator(scroller))) {
          return finish(false);
        }
        if (timer === null) {
          timer = window.setTimeout(() => {
            timer = null;
            elapsed += HISTORY_POLL_MS;
            check();
          }, HISTORY_POLL_MS);
        }
      };
      const observer = new MutationObserver((records) => {
        if (records.some(m => containsQuery(m.addedNodes) || containsQuery(m.removedNodes) ||
            before[0]?.contains(m.target))) check();
      });
      observer.observe(scroller, { childList: true, subtree: true, characterData: true });
      check(); // A synchronous prepend may already have happened during the nudge.
    });
  }

  async function runHistoryLoader(
    mode: 'all' | 'target',
    targetInfo?: { key: string; rankFromBottom: number; displayNum: string }
  ): Promise<void> {
    syncChatContext();
    const myRunId = ++loadRunId;
    const myChatId = activeChatId;
    loadingMode = mode;
    clearCacheTimer();
    if (mutTimer !== null) window.clearTimeout(mutTimer);
    mutTimer = null;

    const firstLive = currentTurns.find((t) => t.loaded && t.target)?.target ?? null;
    const scroller = findChatScrollContainer(firstLive, document);
    const savedDistFromBottom =
      mode === 'all' && scroller
        ? Math.max(
            0,
            (typeof scroller.scrollHeight === 'number' ? scroller.scrollHeight : 0) -
              (typeof scroller.scrollTop === 'number' ? scroller.scrollTop : 0)
          )
        : null;

    const restoreReadingPosition = (): void => {
      if (mode !== 'all' || !scroller || savedDistFromBottom === null) return;
      if (loadingMode !== 'idle' || currentChatId() !== myChatId) return;
      const nextHeight = typeof scroller.scrollHeight === 'number' ? scroller.scrollHeight : 0;
      scroller.scrollTop = Math.max(0, nextHeight - savedDistFromBottom);
      updateActiveDot(true);
    };

    if (!scroller) {
      loadingMode = 'idle';
      flushCache();
      setStatus('未检测到可滚动的对话区域', 2200);
      syncActionControls();
      return;
    }

    if (mode === 'all') {
      setStatus('正在向上滚动载入更早历史…');
    } else if (targetInfo) {
      setStatus(`正在向上加载以定位 #${targetInfo.displayNum}…`);
    }
    syncActionControls();

    const isAborted = (): boolean =>
      myRunId !== loadRunId || !deps.isEnabled() || !hostEl || currentChatId() !== myChatId;

    const tryJumpToTarget = (liveTurns: TocTurn[]): boolean => {
      if (mode !== 'target' || !targetInfo) return false;
      const liveIdx = findIndexByKeyFromBottom(
        liveTurns,
        targetInfo.key,
        targetInfo.rankFromBottom
      );
      if (liveIdx < 0) return false;
      const targetEl = liveTurns[liveIdx].target;
      scrollToLiveElement(targetEl);
      setStatus(`已定位到 #${targetInfo.displayNum}`, 2000);
      syncActionControls();
      return true;
    };

    try {
      if (mode === 'target') {
        const initial = readOutline(document, queryCache);
        renderOutline(false, initial);
        if (isAborted() || tryJumpToTarget(initial)) return;
      }
      for (let round = 0; round < MAX_LOAD_ROUNDS; round += 1) {
        if (isAborted()) {
          restoreReadingPosition();
          return;
        }

        const before = scroller.querySelectorAll(QUERY_SELECTOR);
        const headText = before[0]?.textContent ?? null;
        await nudgeScrollTop(scroller, myRunId);
        const grew = !isAborted() && await waitForHistory(scroller, before, headText, isAborted);
        if (isAborted()) {
          restoreReadingPosition();
          return;
        }

        const afterLive = readOutline(document, queryCache);
        if (!grew) {
          reachedTopChatId = myChatId;
          loadingMode = 'idle';
          renderOutline(true, afterLive);
          if (mode === 'target') {
            if (tryJumpToTarget(afterLive)) return;
            setStatus('已到达顶部，该条历史可能已被编辑或删除', 3200);
            syncActionControls();
            return;
          }
          restoreReadingPosition();
          setStatus(`已载入全部 ${currentTurns.length} 条历史`, 2600);
          syncActionControls();
          return;
        }

        renderOutline(false, afterLive);
        if (tryJumpToTarget(afterLive)) return;
        if (mode === 'all') setStatus(`正在载入更早历史… 已载入 ${afterLive.length} 条`);
        await sleep(HISTORY_SETTLE_MS);
      }

      if (!isAborted()) {
        loadingMode = 'idle';
        restoreReadingPosition();
        setStatus(`已分批载入 ${currentTurns.length} 条（可再次点击继续）`, 3000);
        syncActionControls();
      }
    } catch {
      if (myRunId === loadRunId) {
        loadingMode = 'idle';
        restoreReadingPosition();
        setStatus('载入中断，请稍后重试', 2400);
        syncActionControls();
      }
    } finally {
      if (myRunId === loadRunId) {
        loadingMode = 'idle';
        flushCache();
        syncActionControls();
        if (currentChatId() !== myChatId) scheduleRefreshRef?.();
      }
    }
  }

  function handleLoadButtonClick(): void {
    if (loadingMode !== 'idle') {
      renderOutline();
      const liveCount = currentTurns.filter((t) => t.loaded).length;
      cancelHistoryLoad(false);
      setStatus(`已停止，当前已载入 ${liveCount} 条`, 2200);
      syncActionControls();
      return;
    }
    void runHistoryLoader('all');
  }

  function scrollToTarget(turnIndex: number): void {
    const turn = currentTurns[turnIndex];
    if (!turn) return;
    if (turn.loaded && turn.target?.isConnected) {
      scrollToLiveElement(turn.target);
      return;
    }
    const matchInfo = countFromBottomByKey(currentTurns, turnIndex);
    if (!matchInfo) return;
    const displayNum = String(turn.index).padStart(2, '0');
    void runHistoryLoader('target', {
      key: matchInfo.key,
      rankFromBottom: matchInfo.rankFromBottom,
      displayNum,
    });
  }

  function renderOutline(authoritative = false, afterLive?: TocTurn[]): void {
    if (!hostEl || !railEl || !popoverEl) return;

    syncChatContext();
    applyAnchorPosition();

    if (!deps.isEnabled()) {
      hostEl.style.display = 'none';
      if (tocObserver && observedBody) {
        tocObserver.disconnect();
        observedBody = null;
      }
      resetOutline();
      return;
    }
    attachListeners();

    const liveTurns = afterLive ?? readOutline(document, queryCache);
    if (liveTurns.length === 0) {
      hostEl.style.display = 'none';
      resetOutline();
      return;
    }

    // During Gemini SPA route switches, location.href may update slightly before Angular removes
    // the previous conversation's DOM nodes. Skip writing stale nodes into the new chat's cache.
    if (staleNodesFromPrevChat.size > 0) {
      const allStale = liveTurns.every((t) => staleNodesFromPrevChat.has(t.target));
      if (allStale) return;
      staleNodesFromPrevChat.clear();
    }

    lastLiveTargets = liveTurns.map((t) => t.target);
    // Visit each shared ancestor once per render. Scroll events need no DOM walk.
    scrollAncestors = new WeakSet();
    for (const target of lastLiveTargets) {
      let parent = target.parentElement;
      while (parent && !scrollAncestors.has(parent)) {
        scrollAncestors.add(parent);
        parent = parent.parentElement;
      }
    }

    const merged = mergeConversationTurns(cachedTurnsForChat, liveTurns, { authoritative });
    const turns = merged.turns;
    cachedTurnsForChat = merged.cacheTurns;

    queueCacheSave(authoritative);

    hostEl.style.display = 'block';
    const sig = turns
      .map((t) => `${t.index}:${t.loaded ? 1 : 0}:${t.label}:${t.fullText}`)
      .join('|');
    currentTurns = turns;
    if (previewIndex >= 0) {
      if (currentTurns[previewIndex]) showPreview(previewIndex);
      else hidePreview(true);
    }
    if (sig === lastSignature) {
      syncActionControls();
      updateActiveDot();
      return;
    }
    lastSignature = sig;

    dotEls = [];
    itemEls = [];
    railEl.textContent = '';
    popoverEl.textContent = '';

    badgeEl = el(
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
    );
    railEl.appendChild(badgeEl);

    headerTitleEl = el('span', { class: 'toc-header-title' }, [`对话目录 (${turns.length})`]);
    loadBtnEl = el(
      'button',
      {
        class: 'toc-load-btn',
        onClick: () => handleLoadButtonClick(),
      },
      ['载入全部']
    );
    statusEl = el('div', { class: 'toc-status' });
    const listEl = el('div', { class: 'toc-list' });

    popoverEl.append(
      el('div', { class: 'toc-header' }, [headerTitleEl, loadBtnEl]),
      statusEl,
      listEl
    );

    turns.forEach((turn, idx) => {
      const dot = el('button', {
        class: getDotClass(idx, idx === activeIndex),
        title: turn.loaded
          ? `${turn.index}. ${turn.label}`
          : `${turn.index}. ${turn.label}（历史缓存，点击自动加载并定位）`,
        onClick: () => scrollToTarget(idx),
      });
      dotEls.push(dot);
      railEl?.appendChild(dot);

      const numStr = String(turn.index).padStart(2, '0');
      const children: Node[] = [
        el('span', { class: 'toc-num' }, [numStr]),
        el('span', { class: 'toc-text' }, [turn.label]),
      ];
      if (!turn.loaded) {
        children.push(el('span', { class: 'toc-tag' }, ['历史']));
      }

      const itemBtn = el(
        'button',
        {
          class: getItemClass(idx, idx === activeIndex),
          onClick: () => scrollToTarget(idx),
          onMouseenter: () => showPreview(idx),
          onMouseleave: () => hidePreview(false),
          onFocus: () => showPreview(idx),
          onBlur: () => hidePreview(false),
        },
        children
      );
      itemEls.push(itemBtn);
      listEl.appendChild(itemBtn);
    });

    syncActionControls();
    updateActiveDot(true);
  }

  function attachListeners(): void {
    if (!scheduleRefreshRef) {
      scheduleRefreshRef = () => {
        if (mutTimer !== null || !deps.isEnabled() || loadingMode !== 'idle') return;
        mutTimer = window.setTimeout(() => {
          mutTimer = null;
          if (loadingMode === 'idle') renderOutline();
        }, 520);
      };
    }

    if (deps.isEnabled() && document.body && document.body !== observedBody) {
      observedBody = document.body;
      const scheduleRefresh = scheduleRefreshRef;
      if (!tocObserver) {
        tocObserver = new MutationObserver((mutations) => {
          if (!deps.isEnabled()) return;
          let changed = false;
          // Always invalidate every dirty query, even when a refresh is already pending.
          for (const mutation of mutations) {
            if (inspectMutation(mutation, queryCache)) changed = true;
          }
          if (changed && loadingMode === 'idle') scheduleRefresh();
        });
      }
      tocObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
    }

    if (windowListenersAttached) return;
    windowListenersAttached = true;
    window.addEventListener('pagehide', flushCache);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushCache();
    });

    let scrollTimer: number | null = null;
    window.addEventListener(
      'scroll',
      (event) => {
        if (scrollTimer !== null || !deps.isEnabled()) return;
        const target = event.target;
        if (!target || (target !== document && target !== window && !scrollAncestors.has(target))) return;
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
        if (document.hidden || !deps.isEnabled()) return;
        if (window.location.href !== lastHref) {
          lastHref = window.location.href;
          scheduleRefreshRef?.();
        }
      }, 2000);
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
