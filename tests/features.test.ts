import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STREAMING_ATTR } from '../src/constants';
import {
  BLUR_GRACE_MS,
  IDLE_PAUSE_MS,
  createPowerSaveController,
  detectStreamingReason,
  evaluatePowerSave,
  getAdaptiveFrameIntervalMs,
  isStreamingActive,
  syncStreamingTag,
} from '../src/core';
import { affectsOutline, extractConversationOutline } from '../src/ui/toc';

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

  it('uses 24 ms normally, 34 ms in performance mode, 42 ms when streaming unfocused and 0 when paused', () => {
    assert.equal(getAdaptiveFrameIntervalMs({ paused: true, hasFocus: true, isStreaming: false }), 0);
    assert.equal(getAdaptiveFrameIntervalMs({ paused: false, hasFocus: false, isStreaming: true }), 42);
    assert.equal(getAdaptiveFrameIntervalMs({ paused: false, hasFocus: true, isStreaming: false }), 24);
    assert.equal(getAdaptiveFrameIntervalMs({
      paused: false, hasFocus: true, isStreaming: true, performanceMode: true,
    }), 34);
  });

  it('keeps controller snapshots independent and derives targets from frame intervals', () => {
    const normal = createPowerSaveController();
    const perf = createPowerSaveController({ isPerformanceMode: () => true });
    normal.sync();
    perf.sync();
    assert.equal(normal.getSnapshot().targetFps, Math.round(1000 / 24));
    assert.equal(perf.getSnapshot().targetFps, Math.round(1000 / 34));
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
