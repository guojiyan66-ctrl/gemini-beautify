import { TOC_CACHE_STORAGE_KEY } from '../constants';

export interface CachedTocTurn {
  label: string;
  fullText: string;
}

export interface MergedTocTurn<T = Element> {
  index: number;
  label: string;
  fullText: string;
  target: T | null;
  loaded: boolean;
}

export interface ConversationTocCacheEntry {
  turns: CachedTocTurn[];
  updatedAt: number;
}

type TocCacheStore = Record<string, ConversationTocCacheEntry>;

export const MAX_CACHED_CONVERSATIONS = 40;
export const MAX_CACHED_TURNS_PER_CHAT = 200;
export const MAX_CACHED_TEXT_LEN = 2400;
const MAX_CACHE_SERIALIZED_CHARS = 180_000;

const APP_CHAT_RE = /^(?:\/u\/\d+)?\/app\/([a-zA-Z0-9_-]{4,})(?:\/|$)/;
const GEM_CHAT_RE = /^(?:\/u\/\d+)?\/gem\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]{4,})(?:\/|$)/;

export function extractConversationId(hrefOrPath?: string | null): string | null {
  if (!hrefOrPath || typeof hrefOrPath !== 'string') return null;
  let pathname = hrefOrPath.trim();
  if (!pathname) return null;
  if (/^https?:\/\//i.test(pathname)) {
    try {
      pathname = new URL(pathname).pathname;
    } catch {
      return null;
    }
  } else {
    pathname = pathname.split(/[?#]/, 1)[0];
  }
  const appMatch = pathname.match(APP_CHAT_RE);
  if (appMatch) return `app:${appMatch[1]}`;
  const gemMatch = pathname.match(GEM_CHAT_RE);
  if (gemMatch) return `gem:${gemMatch[1]}:${gemMatch[2]}`;
  return null;
}

export function normalizeCachedText(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > MAX_CACHED_TEXT_LEN ? trimmed.slice(0, MAX_CACHED_TEXT_LEN) : trimmed;
}

function toCachedTurn(turn: { label: string; fullText: string }): CachedTocTurn {
  return {
    label: turn.label.trim().slice(0, 64),
    fullText: normalizeCachedText(turn.fullText),
  };
}

function trimCachedTurns(turns: CachedTocTurn[]): CachedTocTurn[] {
  if (turns.length <= MAX_CACHED_TURNS_PER_CHAT) return turns;
  return turns.slice(turns.length - MAX_CACHED_TURNS_PER_CHAT);
}

export function mergeConversationTurns<T>(
  cached: CachedTocTurn[],
  live: Array<{ label: string; fullText: string; target: T }>,
  opts?: { authoritative?: boolean }
): { turns: MergedTocTurn<T>[]; cacheTurns: CachedTocTurn[] } {
  if (live.length === 0) {
    return { turns: [], cacheTurns: cached };
  }

  if (opts?.authoritative || cached.length === 0) {
    const turns: MergedTocTurn<T>[] = live.map((item, idx) => ({
      index: idx + 1,
      label: item.label,
      fullText: item.fullText,
      target: item.target,
      loaded: true,
    }));
    return {
      turns,
      cacheTurns: trimCachedTurns(live.map(toCachedTurn)),
    };
  }

  const cachedKeys = cached.map((t) => normalizeCachedText(t.fullText));
  const liveKeys = live.map((t) => normalizeCachedText(t.fullText));

  let best: { pos: number; len: number; reachesTail: boolean } | null = null;
  for (let pos = 0; pos < cachedKeys.length; pos += 1) {
    let len = 0;
    while (
      pos + len < cachedKeys.length &&
      len < liveKeys.length &&
      cachedKeys[pos + len] === liveKeys[len]
    ) {
      len += 1;
    }
    if (len === 0) continue;
    const reachesTail = pos + len === cachedKeys.length;
    if (!reachesTail && len < 2 && len < liveKeys.length) continue;

    if (
      !best ||
      len > best.len ||
      (len === best.len && reachesTail && !best.reachesTail) ||
      (len === best.len && reachesTail === best.reachesTail && pos > best.pos)
    ) {
      best = { pos, len, reachesTail };
    }
  }

  if (!best || best.pos === 0) {
    const turns: MergedTocTurn<T>[] = live.map((item, idx) => ({
      index: idx + 1,
      label: item.label,
      fullText: item.fullText,
      target: item.target,
      loaded: true,
    }));
    return {
      turns,
      cacheTurns: trimCachedTurns(live.map(toCachedTurn)),
    };
  }

  const prefix = cached.slice(0, best.pos);
  const turns: MergedTocTurn<T>[] = [
    ...prefix.map((item, idx) => ({
      index: idx + 1,
      label: item.label,
      fullText: item.fullText,
      target: null,
      loaded: false,
    })),
    ...live.map((item, idx) => ({
      index: prefix.length + idx + 1,
      label: item.label,
      fullText: item.fullText,
      target: item.target,
      loaded: true,
    })),
  ];

  const cacheTurns = trimCachedTurns([
    ...prefix.map(toCachedTurn),
    ...live.map(toCachedTurn),
  ]);

  return { turns, cacheTurns };
}

function sanitizeTurnList(raw: unknown): CachedTocTurn[] {
  if (!Array.isArray(raw)) return [];
  const out: CachedTocTurn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.label !== 'string' || typeof rec.fullText !== 'string') continue;
    const label = rec.label.trim().slice(0, 64);
    const fullText = normalizeCachedText(rec.fullText);
    if (!label || !fullText) continue;
    out.push({ label, fullText });
  }
  return trimCachedTurns(out);
}

function sanitizeStore(raw: unknown): TocCacheStore {
  const store: TocCacheStore = Object.create(null) as TocCacheStore;
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return store;
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return store;
  for (const [chatId, entry] of Object.entries(parsed as Record<string, unknown>)) {
    if (!chatId || !entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const turns = sanitizeTurnList(rec.turns);
    if (turns.length === 0) continue;
    const updatedAt =
      typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : 0;
    store[chatId] = { turns, updatedAt };
  }
  return store;
}

function readRawStore(): TocCacheStore {
  try {
    if (typeof GM_getValue === 'function') {
      const gmVal = GM_getValue<unknown>(TOC_CACHE_STORAGE_KEY, null);
      if (gmVal !== null && gmVal !== undefined) {
        return sanitizeStore(gmVal);
      }
    }
  } catch {
    // fallback to localStorage
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(TOC_CACHE_STORAGE_KEY);
      if (raw) return sanitizeStore(raw);
    }
  } catch {
    // ignore storage errors
  }
  return Object.create(null) as TocCacheStore;
}

// Count JSON string delimiters and escapes without allocating serialized copies.
// Unicode mode matches lone surrogates here, leaving valid pairs intact.
function jsonStringSize(value: string): number {
  let size = value.length + 2;
  const escapes = /["\\\u0000-\u001f\ud800-\udfff]/gu;
  let match: RegExpExecArray | null;
  while ((match = escapes.exec(value))) {
    size += '"\\\b\t\n\f\r'.includes(match[0]) ? 1 : 5;
  }
  return size;
}

function writeRawStore(store: TocCacheStore): void {
  const entries = Object.entries(store)
    .filter(([, entry]) => entry.turns.length > 0)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
    .slice(0, MAX_CACHED_CONVERSATIONS);

  const trimmed: TocCacheStore = Object.create(null);
  let used = 2; // outer braces
  for (const [chatId, entry] of entries) {
    const { turns, updatedAt } = entry;
    let size = (used > 2 ? 1 : 0) + jsonStringSize(chatId) +
      ':{"turns":[],"updatedAt":}'.length + String(Number.isFinite(updatedAt) ? updatedAt : null).length;
    let start = turns.length;
    // Preserve a contiguous LRU prefix. Only the newest chat can be partial,
    // and its most recent turns are needed to align with the live tail.
    while (start > 0) {
      const turn = turns[start - 1];
      const cost = (start < turns.length ? 1 : 0) + '{"label":,"fullText":}'.length +
        jsonStringSize(turn.label) + jsonStringSize(turn.fullText);
      if (used + size + cost > MAX_CACHE_SERIALIZED_CHARS) break;
      size += cost;
      start -= 1;
    }
    if (start > 0 && (used > 2 || start === turns.length)) break;
    trimmed[chatId] = start === 0 ? entry : { turns: turns.slice(start), updatedAt };
    used += size;
    if (start > 0) break;
  }

  try {
    if (typeof GM_setValue === 'function') {
      GM_setValue(TOC_CACHE_STORAGE_KEY, trimmed);
      return;
    }
  } catch {
    // fallback to localStorage
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TOC_CACHE_STORAGE_KEY, JSON.stringify(trimmed));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadConversationTocCache(chatId: string | null): CachedTocTurn[] {
  if (!chatId) return [];
  const store = readRawStore();
  if (!Object.hasOwn(store, chatId)) return [];
  return store[chatId].turns;
}

export function saveConversationTocCache(
  chatId: string | null,
  turns: CachedTocTurn[],
  now = Date.now()
): void {
  if (!chatId || turns.length === 0) return;
  const store = readRawStore();
  store[chatId] = {
    turns: trimCachedTurns(turns.map(toCachedTurn)),
    updatedAt: now,
  };
  writeRawStore(store);
}
