import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STREAMING_ATTR, TOC_CACHE_STORAGE_KEY } from '../src/constants';
import {
  BLUR_GRACE_MS,
  IDLE_PAUSE_MS,
  createPowerSaveController,
  detectStreamingReason,
  evaluatePowerSave,
  getAdaptiveFrameIntervalMs,
  isStreamingActive,
  observeStreamingState,
  syncStreamingTag,
} from '../src/core';
import {
  MAX_CACHED_CONVERSATIONS,
  extractConversationId,
  loadConversationTocCache,
  mergeConversationTurns,
  saveConversationTocCache,
} from '../src/storage';
import { affectsOutline, extractConversationOutline } from '../src/ui/toc';
import { stubGlobal } from './test-globals';
import { setup, TestElement } from './ui-fixture';

interface MockElem {
  tagName: string;
  textContent: string;
  attrs: Map<string, string>;
  disabled?: boolean;
  children: MockElem[];
  nextElementSibling: MockElem | null;
  selectorsMatched: Set<string>;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  matches(selector: string): boolean;
  closest(selector: string): MockElem | null;
  querySelector(selector: string): MockElem | null;
  querySelectorAll(selector: string): MockElem[];
}

function createMockElem(
  tagName: string,
  opts: {
    textContent?: string;
    attrs?: Record<string, string>;
    disabled?: boolean;
    selectors?: string[];
    children?: MockElem[];
  } = {}
): MockElem {
  const attrs = new Map<string, string>(Object.entries(opts.attrs ?? {}));
  const selectors = new Set<string>(opts.selectors ?? []);
  selectors.add(tagName.toLowerCase());
  const children = opts.children ?? [];
  for (let i = 0; i < children.length - 1; i++) {
    children[i].nextElementSibling = children[i + 1];
  }

  const walk = (node: MockElem, out: MockElem[] = []): MockElem[] => {
    for (const c of node.children) {
      out.push(c);
      walk(c, out);
    }
    return out;
  };

  const elem: MockElem = {
    tagName: tagName.toUpperCase(),
    textContent: opts.textContent ?? '',
    attrs,
    disabled: opts.disabled,
    children,
    nextElementSibling: null,
    selectorsMatched: selectors,
    getAttribute(name: string) {
      return attrs.get(name) ?? null;
    },
    setAttribute(name: string, value: string) {
      attrs.set(name, value);
      if (name === STREAMING_ATTR) {
        selectors.add(`[${STREAMING_ATTR}="${value}"]`);
      }
    },
    removeAttribute(name: string) {
      const prev = attrs.get(name);
      attrs.delete(name);
      if (name === STREAMING_ATTR && prev) {
        selectors.delete(`[${STREAMING_ATTR}="${prev}"]`);
      }
    },
    matches(selector: string) {
      return selector
        .split(',')
        .map((s) => s.trim())
        .some((s) => selectors.has(s));
    },
    closest() {
      return null;
    },
    querySelector(selector: string) {
      return elem.querySelectorAll(selector)[0] ?? null;
    },
    querySelectorAll(selector: string) {
      const parts = selector.split(',').map((s) => s.trim());
      return walk(elem).filter((desc) => parts.some((p) => desc.selectorsMatched.has(p)));
    },
  };
  return elem;
}

describe('streaming indicator', () => {
  it('reuses the last response during text bursts and invalidates it on structural changes', (t) => {
    const { body, doc, timers } = setup(t);
    stubGlobal(t, 'Element', TestElement);
    let notify!: (records: object[]) => void;
    stubGlobal(t, 'MutationObserver', class {
      constructor(callback: typeof notify) { notify = callback; }
      observe() {}
    });
    let now = 10000;
    t.mock.method(Date, 'now', () => now);
    const reads = t.mock.method(doc, 'querySelectorAll');
    const scans = () => reads.mock.calls.filter(c =>
      c.arguments[0] === 'model-response, generative-ui-response').length;
    const response = new TestElement('model-response');
    const markdown = new TestElement('model-response .markdown');
    response.append(markdown);
    body.append(response);
    observeStreamingState(() => true);
    now += 1500;
    const edit = (target: TestElement) => ({
      type: 'characterData', target: { parentElement: target }, addedNodes: [], removedNodes: [],
    });
    for (let i = 0; i < 100; i++) notify([edit(markdown)]);
    assert.equal(scans(), 1);
    assert.ok(timers.delete(990), 'the latest response triggered a burst');
    const wrapper = new TestElement('section');
    const next = new TestElement('generative-ui-response');
    const nextText = new TestElement('generative-ui-response .markdown');
    next.append(nextText);
    wrapper.append(next);
    body.append(wrapper);
    notify([edit(markdown), { type: 'childList', target: body, addedNodes: [wrapper], removedNodes: [] }]);
    assert.equal(timers.has(990), false);
    notify([edit(nextText)]);
    assert.ok(timers.delete(990));
    assert.equal(scans(), 2);
    body.children.pop();
    next.isConnected = false;
    notify([edit(markdown)]);
    assert.equal(scans(), 3);
    assert.ok(timers.has(990));
  });

  it('detects active stop button while ignoring microphone voice buttons, and tags only the last response', () => {
    const micBtn = createMockElem('button', {
      attrs: { 'aria-label': '使用语音输入' },
    });
    const stopBtn = createMockElem('button', {
      attrs: { 'aria-label': '停止生成' },
    });
    const inputArea = createMockElem('input-area-v2', {
      children: [micBtn, stopBtn],
    });
    const r1 = createMockElem('model-response');
    const r2 = createMockElem('model-response');
    const root = createMockElem('main', {
      children: [r1, r2, inputArea],
    });

    assert.equal(isStreamingActive(root as unknown as ParentNode), true);
    assert.equal(syncStreamingTag(true, root as unknown as ParentNode), true);
    assert.equal(inputArea.getAttribute(STREAMING_ATTR), null);
    assert.equal(r1.getAttribute(STREAMING_ATTR), null);
    assert.equal(r2.getAttribute(STREAMING_ATTR), 'true');

    // Removing stop button clears streaming tag cleanly
    stopBtn.disabled = true;
    assert.equal(isStreamingActive(root as unknown as ParentNode), false);
    assert.equal(syncStreamingTag(true, root as unknown as ParentNode), false);
    assert.equal(r2.getAttribute(STREAMING_ATTR), null);

    // Also detects mat-icon fonticon="stop" when aria-label is absent
    const iconStopBtn = createMockElem('button', {
      children: [createMockElem('mat-icon', { attrs: { fonticon: 'stop' } })],
    });
    inputArea.children.push(iconStopBtn);
    assert.equal(isStreamingActive(root as unknown as ParentNode), true);
    assert.equal(detectStreamingReason(root as unknown as ParentNode), 'stop-button');
  });

  it('detects pure CSS .stop-icon and SVG rect stop buttons inside .send-button', () => {
    const svgStopBtn = createMockElem('button', {
      attrs: { class: 'send-button' },
      children: [
        createMockElem('svg', {
          children: [createMockElem('rect', { selectors: ['svg rect'] })],
        }),
      ],
    });
    const inputArea = createMockElem('input-area-v2', { children: [svgStopBtn] });
    const root = createMockElem('main', { children: [inputArea] });

    assert.equal(detectStreamingReason(root as unknown as ParentNode), 'stop-button');

    const cssStopBtn = createMockElem('button', {
      children: [createMockElem('div', { selectors: ['.stop-icon'] })],
    });
    const inputArea2 = createMockElem('input-area-v2', { children: [cssStopBtn] });
    const root2 = createMockElem('main', { children: [inputArea2] });
    assert.equal(detectStreamingReason(root2 as unknown as ParentNode), 'stop-button');
  });

  it('disconnects streaming observer when disabled and ignores unrelated class mutations', (t) => {
    const { body, timers } = setup(t);
    stubGlobal(t, 'Element', TestElement);
    let notify!: (records: object[]) => void;
    let observeCalls = 0;
    let disconnectCalls = 0;
    stubGlobal(t, 'MutationObserver', class {
      constructor(cb: typeof notify) { notify = cb; }
      observe() { observeCalls++; }
      disconnect() { disconnectCalls++; }
    });
    const resp = new TestElement('model-response');
    const unrelated = new TestElement('aside');
    body.append(resp, unrelated);
    let enabled = true;
    const syncObs = observeStreamingState(() => enabled);
    assert.equal(observeCalls, 1);
    timers.clear();
    notify([{ type: 'attributes', attributeName: 'class', target: unrelated, addedNodes: [], removedNodes: [] }]);
    assert.equal(timers.size, 0, 'unrelated class change should not schedule sync');
    enabled = false;
    syncObs();
    assert.equal(disconnectCalls, 1);
    enabled = true;
    syncObs();
    assert.equal(observeCalls, 2);
  });
});

describe('power save & adaptive frame rate', () => {
  it('pauses immediately on hidden tab, after blur grace or user idle, unless streaming keeps visible split-screen alive', () => {
    assert.deepEqual(
      evaluatePowerSave({
        hidden: true,
        hasFocus: false,
        isStreaming: true,
        idleMs: 0,
        blurredMs: 0,
      }),
      { paused: true, reason: 'tab-hidden' }
    );

    assert.deepEqual(
      evaluatePowerSave({
        hidden: false,
        hasFocus: false,
        isStreaming: false,
        idleMs: 1000,
        blurredMs: BLUR_GRACE_MS,
      }),
      { paused: true, reason: 'window-blur' }
    );

    // Split-screen visible streaming should keep running at throttled fps
    assert.deepEqual(
      evaluatePowerSave({
        hidden: false,
        hasFocus: false,
        isStreaming: true,
        idleMs: IDLE_PAUSE_MS + 5000,
        blurredMs: BLUR_GRACE_MS + 5000,
      }),
      { paused: false, reason: 'active' }
    );

    assert.deepEqual(
      evaluatePowerSave({
        hidden: false,
        hasFocus: true,
        isStreaming: false,
        idleMs: IDLE_PAUSE_MS,
        blurredMs: 0,
      }),
      { paused: true, reason: 'user-idle' }
    );
  });

  it('uses 24 ms normally, 42 ms when streaming unfocused and 0 when paused', () => {
    assert.equal(getAdaptiveFrameIntervalMs({ paused: true, hasFocus: true, isStreaming: false }), 0);
    assert.equal(getAdaptiveFrameIntervalMs({ paused: false, hasFocus: false, isStreaming: true }), 42);
    assert.equal(getAdaptiveFrameIntervalMs({ paused: false, hasFocus: true, isStreaming: false }), 24);
  });

  it('keeps controller snapshots independent and derives targets from frame intervals', () => {
    const first = createPowerSaveController();
    const second = createPowerSaveController();
    first.sync();
    second.sync();
    assert.equal(first.getSnapshot().targetFps, Math.round(1000 / 24));
    assert.equal(second.getSnapshot().targetFps, Math.round(1000 / 24));
  });
});

describe('extractConversationOutline', () => {
  it('extracts only user queries, keeps fullText with line breaks, strips speaker prefixes, and omits reply headings', () => {
    const longPrompt =
      '帮我解释一下一维卡尔曼滤波器的完整推导原理与离散化步骤，并补充一个带噪声观测的 Python 仿真示例\n第二段：请顺便对比一下均值滤波的滞后特性';
    const q1Text = createMockElem('p', {
      textContent: `  你说   ${longPrompt}  `,
      selectors: ['.query-text'],
    });
    const q1 = createMockElem('user-query', { children: [q1Text] });
    const h1 = createMockElem('h2', { textContent: '1. 数学模型', selectors: ['.markdown h2'] });
    const r1 = createMockElem('model-response', { children: [h1] });

    const q2 = createMockElem('user-query', { textContent: 'You said 继续补充 Python 实现' });
    const q3 = createMockElem('user-query', { textContent: '你说得对，继续下一题' });
    const root = createMockElem('chat-window', { children: [q1, r1, q2, q3] });

    const outline = extractConversationOutline(root as unknown as ParentNode);
    assert.equal(outline.length, 3);
    assert.equal(outline[0].index, 1);
    assert.equal(outline[0].label.length, 30);
    assert.equal(outline[0].label.endsWith('…'), true);
    assert.equal(outline[0].fullText, longPrompt);
    assert.equal('headings' in outline[0], false);
    assert.equal(outline[1].index, 2);
    assert.equal(outline[1].label, '继续补充 Python 实现');
    assert.equal(outline[1].fullText, '继续补充 Python 实现');
    assert.equal(outline[2].index, 3);
    assert.equal(outline[2].label, '你说得对，继续下一题');
  });
});

describe('outline mutation filtering', () => {
  it('ignores AI response & heading edits while keeping user queries and structural edits', () => {
    const parent = createMockElem('span');
    const mutation = {
      type: 'characterData',
      target: { nodeType: 3, parentElement: parent },
      addedNodes: [],
      removedNodes: [],
    } as unknown as MutationRecord;
    assert.equal(affectsOutline(mutation), false);
    const replacement = { ...mutation, type: 'childList', addedNodes: [{ nodeType: 3 }] } as unknown as MutationRecord;
    assert.equal(affectsOutline(replacement), false);

    // AI response & heading edits should not trigger user-only TOC refresh
    for (const tag of ['h1', 'h2', 'h3', 'model-response']) {
      const node = createMockElem(tag);
      parent.closest = (selector) => node.matches(selector) ? node : null;
      assert.equal(affectsOutline(mutation), false);
    }

    const queryNode = createMockElem('user-query');
    parent.closest = (selector) => queryNode.matches(selector) ? queryNode : null;
    assert.equal(affectsOutline(mutation), true);

    parent.closest = () => null;
    for (const key of ['addedNodes', 'removedNodes']) {
      assert.equal(affectsOutline({ ...replacement, [key]: [{ nodeType: 1 }] }), true);
    }
  });
});

describe('conversation TOC cache & merging', () => {
  it('budgets escaped text and giant chats without serializing the GM store', (t) => {
    let stored: Record<string, { turns: { label: string; fullText: string }[] }> = {};
    stubGlobal(t, 'GM_getValue', () => stored);
    stubGlobal(t, 'GM_setValue', (_: string, val: typeof stored) => { stored = val; });
    const stringify = t.mock.method(JSON, 'stringify');
    const turns = Array.from({ length: 200 }, (_, i) => ({
      label: `Q${i}`, fullText: 'A"\\\n\u0001\ud800😀'.repeat(300),
    }));
    saveConversationTocCache('app:old', [turns[0]], 1);
    saveConversationTocCache('app:huge', turns, 2);
    assert.equal(stringify.mock.callCount(), 0);
    stringify.mock.restore();
    assert.deepEqual(Object.keys(stored), ['app:huge']);
    const kept = stored['app:huge'].turns;
    assert.ok(kept.length > 0 && kept.length < turns.length);
    assert.deepEqual(kept, turns.slice(-kept.length));
    assert.ok(JSON.stringify(stored).length <= 180_000);
    kept.unshift(turns[turns.length - kept.length - 1]);
    assert.ok(JSON.stringify(stored).length > 180_000);
  });

  it('evicts oldest entries first and serializes just once on localStorage fallback', (t) => {
    const turn = { label: 'large', fullText: 'x'.repeat(2400) };
    const seed = Object.fromEntries(Array.from({ length: 40 }, (_, i) =>
      [`chat${i}`, { updatedAt: i, turns: Array(20).fill(turn) }]));
    stubGlobal(t, 'GM_getValue', () => seed);
    stubGlobal(t, 'GM_setValue', () => { throw new Error('unavailable'); });
    let raw = '';
    stubGlobal(t, 'localStorage', { setItem: (_: string, value: string) => { raw = value; } });
    const stringify = t.mock.method(JSON, 'stringify');
    saveConversationTocCache('app:new', [turn], 100);
    assert.equal(stringify.mock.callCount(), 1);
    stringify.mock.restore();
    assert.ok(raw.length <= 180_000);
    assert.deepEqual(Object.keys(JSON.parse(raw)), ['app:new', 'chat39', 'chat38', 'chat37']);
  });

  it('extracts stable conversation IDs for standard, multi-account, and gem URLs while ignoring new chats', () => {
    assert.equal(
      extractConversationId('https://gemini.google.com/app/255f82656cb636bd?hl=zh-CN'),
      'app:255f82656cb636bd'
    );
    assert.equal(
      extractConversationId('https://gemini.google.com/u/2/app/chat_9988'),
      'app:chat_9988'
    );
    assert.equal(
      extractConversationId('https://gemini.google.com/u/1/gem/verilog-tutor/conv1234'),
      'gem:verilog-tutor:conv1234'
    );
    assert.equal(extractConversationId('https://gemini.google.com/app'), null);
    assert.equal(extractConversationId('/u/0/app/'), null);
    assert.equal(extractConversationId(''), null);
  });

  it('merges cached prefix with partial live tail, handles duplicate prompts, new messages, and authoritative reset', () => {
    const cached = [
      { label: '第一题', fullText: '第一题' },
      { label: '继续', fullText: '继续' },
      { label: '第二题', fullText: '第二题' },
      { label: '继续', fullText: '继续' },
    ];

    // Reopen long chat with only the last turn ("继续") loaded -> aligns to rightmost tail match
    const reopen = mergeConversationTurns(cached, [
      { label: '继续', fullText: '继续', target: 'el-4' },
    ]);
    assert.equal(reopen.turns.length, 4);
    assert.deepEqual(
      reopen.turns.map((t) => [t.index, t.fullText, t.loaded, t.target]),
      [
        [1, '第一题', false, null],
        [2, '继续', false, null],
        [3, '第二题', false, null],
        [4, '继续', true, 'el-4'],
      ]
    );

    // User sends a new 5th turn while turns 1-2 are still unloaded
    const appended = mergeConversationTurns(cached, [
      { label: '第二题', fullText: '第二题', target: 'el-3' },
      { label: '继续', fullText: '继续', target: 'el-4' },
      { label: '第三题', fullText: '第三题', target: 'el-5' },
    ]);
    assert.equal(appended.turns.length, 5);
    assert.deepEqual(
      appended.turns.map((t) => [t.fullText, t.loaded]),
      [
        ['第一题', false],
        ['继续', false],
        ['第二题', true],
        ['继续', true],
        ['第三题', true],
      ]
    );
    assert.equal(appended.cacheTurns.length, 5);

    // Reaching top (authoritative) replaces stale cache entries cleanly
    const auth = mergeConversationTurns(
      cached,
      [
        { label: '修改后第一题', fullText: '修改后第一题', target: 'el-a' },
        { label: '继续', fullText: '继续', target: 'el-b' },
      ],
      { authoritative: true }
    );
    assert.deepEqual(
      auth.turns.map((t) => [t.fullText, t.loaded]),
      [
        ['修改后第一题', true],
        ['继续', true],
      ]
    );

    // Transient empty live DOM must not wipe cached turns
    const empty = mergeConversationTurns(cached, []);
    assert.equal(empty.turns.length, 0);
    assert.equal(empty.cacheTurns.length, 4);
  });

  it('persists per-conversation cache via GM storage and prunes oldest chats beyond LRU limit', (t) => {
    const gm = new Map<string, unknown>();
    stubGlobal(t, 'GM_getValue', (key: string, def: unknown) => (gm.has(key) ? gm.get(key) : def));
    stubGlobal(t, 'GM_setValue', (key: string, val: unknown) => {
      gm.set(key, val);
    });

    for (let i = 0; i < MAX_CACHED_CONVERSATIONS + 5; i += 1) {
      saveConversationTocCache(
        `app:chat${String(i).padStart(3, '0')}`,
        [{ label: `Q${i}`, fullText: `Question ${i}` }],
        1000 + i
      );
    }

    const raw = gm.get(TOC_CACHE_STORAGE_KEY) as Record<string, unknown>;
    assert.equal(Object.keys(raw).length, MAX_CACHED_CONVERSATIONS);
    assert.deepEqual(loadConversationTocCache('app:chat000'), []);
    assert.deepEqual(loadConversationTocCache(`app:chat${String(MAX_CACHED_CONVERSATIONS + 4).padStart(3, '0')}`), [
      { label: `Q${MAX_CACHED_CONVERSATIONS + 4}`, fullText: `Question ${MAX_CACHED_CONVERSATIONS + 4}` },
    ]);
  });
});
