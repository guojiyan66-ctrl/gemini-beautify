import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveCaretFromSelection, startTypingFxEngine, stepTrailNodes } from '../src/core';
import { stubGlobal } from './test-globals';
import { setup, TestElement } from './ui-fixture';

describe('resolveCaretFromSelection', () => {
  it('falls back to previous char bounding rect when collapsed TextNode getClientRects is empty', () => {
    const textNode = { nodeType: 3, textContent: 'hello' } as unknown as Node;

    const baseRange = {
      startContainer: textNode,
      startOffset: 5,
      collapse() {},
      cloneRange() {
        return {
          startContainer: textNode,
          startOffset: 5,
          collapse() {},
          getClientRects() {
            return [] as unknown as DOMRectList;
          },
          getBoundingClientRect() {
            return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 } as DOMRect;
          },
        } as unknown as Range;
      },
    } as unknown as Range;

    const sel = {
      rangeCount: 1,
      getRangeAt: () => baseRange,
    };

    let measuredStart = -1;
    let measuredEnd = -1;
    const createMockRange = () =>
      ({
        setStart(_node: Node, s: number) {
          measuredStart = s;
        },
        setEnd(_node: Node, e: number) {
          measuredEnd = e;
        },
        getBoundingClientRect() {
          return {
            left: 200,
            right: 212,
            top: 500,
            bottom: 520,
            width: 12,
            height: 20,
          } as DOMRect;
        },
      }) as unknown as Range;

    const caret = resolveCaretFromSelection(sel, createMockRange);
    assert.deepEqual(caret, { x: 212, y: 510, height: 20 });
    assert.equal(measuredStart, 4);
    assert.equal(measuredEnd, 5);
  });

  it('uses first char left edge when offset is 0 in non-empty TextNode', () => {
    const textNode = { nodeType: 3, textContent: 'abc' } as unknown as Node;
    const baseRange = {
      cloneRange() {
        return {
          startContainer: textNode,
          startOffset: 0,
          collapse() {},
          getClientRects() {
            return [] as unknown as DOMRectList;
          },
          getBoundingClientRect() {
            return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 } as DOMRect;
          },
        } as unknown as Range;
      },
    } as unknown as Range;

    const sel = { rangeCount: 1, getRangeAt: () => baseRange };
    const createMockRange = () =>
      ({
        setStart() {},
        setEnd() {},
        getBoundingClientRect() {
          return {
            left: 120,
            right: 130,
            top: 400,
            bottom: 418,
            width: 10,
            height: 18,
          } as DOMRect;
        },
      }) as unknown as Range;

    const caret = resolveCaretFromSelection(sel, createMockRange);
    assert.deepEqual(caret, { x: 120, y: 409, height: 18 });
  });

  it('measures TextNode child when startContainer is a Quill paragraph Element', () => {
    const textChild = { nodeType: 3, textContent: 'world' } as unknown as Node;
    const pElem = {
      nodeType: 1,
      tagName: 'P',
      childNodes: [textChild],
      getBoundingClientRect() {
        return { left: 50, top: 500, width: 400, height: 22 } as DOMRect;
      },
    } as unknown as Element;

    const baseRange = {
      cloneRange() {
        return {
          startContainer: pElem,
          startOffset: 1,
          collapse() {},
          getClientRects() {
            return [] as unknown as DOMRectList;
          },
          getBoundingClientRect() {
            return { left: 0, top: 0, width: 0, height: 0 } as DOMRect;
          },
        } as unknown as Range;
      },
    } as unknown as Range;

    let startIdx = -1;
    let endIdx = -1;
    const sel = { rangeCount: 1, getRangeAt: () => baseRange };
    const createMockRange = () =>
      ({
        setStart(_node: Node, s: number) {
          startIdx = s;
        },
        setEnd(_node: Node, e: number) {
          endIdx = e;
        },
        getBoundingClientRect() {
          return {
            left: 300,
            right: 314,
            top: 500,
            bottom: 520,
            width: 14,
            height: 20,
          } as DOMRect;
        },
      }) as unknown as Range;

    const caret = resolveCaretFromSelection(sel, createMockRange);
    assert.deepEqual(caret, { x: 314, y: 510, height: 20 });
    assert.equal(startIdx, 4);
    assert.equal(endIdx, 5);
  });
});

describe('stepTrailNodes', () => {
  it('uses the engine decay without mutating the caller’s nodes', () => {
    const nodes = [{ x: 1, y: 2, height: 18, alpha: 0.5 }];
    const [next] = stepTrailNodes(nodes);
    assert.equal(next.alpha, 0.475);
    assert.equal(nodes[0].alpha, 0.5);
  });

  it('decays alpha and removes faded nodes', () => {
    const next = stepTrailNodes(
      [
        { x: 10, y: 20, height: 18, alpha: 0.04 },
        { x: 20, y: 20, height: 18, alpha: 0.5 },
      ],
      0.05
    );
    assert.equal(next.length, 1);
    assert.equal(next[0].x, 20);
    assert.ok(Math.abs(next[0].alpha - 0.45) < 1e-6);
  });
});

it('cancels pending caret work on pause and clears disabled effects independently', t => {
  const { win, doc } = setup(t);
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  Object.assign(win, {
    requestAnimationFrame(cb: FrameRequestCallback) { frames.set(++id, cb); return id; },
    cancelAnimationFrame(key: number) { frames.delete(key); },
    innerWidth: 800, innerHeight: 600,
  });
  const frame = (now: number) => {
    const queue = Array.from(frames.values());
    frames.clear();
    queue.forEach(cb => cb(now));
  };
  let sparks = 0;
  let strokes = 0;
  const ctx = {
    clearRect() {}, save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, fill() {},
    arc() { sparks++; },
    stroke() { strokes++; },
  };
  const canvas = Object.assign(new TestElement('canvas'), { getContext: () => ctx });
  doc.createElement = () => canvas;
  stubGlobal(t, 'HTMLElement', TestElement);
  const target = Object.assign(new TestElement('textarea'), {
    tagName: 'TEXTAREA',
    getBoundingClientRect: () => ({ width: 100, height: 24, top: 20, left: 20 }),
  });
  let typing = true;
  let mouse = true;
  let onPower!: (paused: boolean) => void;
  const sync = startTypingFxEngine({
    isEnabled: () => typing,
    isMouseTrailEnabled: () => mouse,
    getPalette: () => 'gold',
    onPowerSubscribe(cb) { onPower = cb; return () => {}; },
  })!;
  doc.fire('input', { target });
  assert.equal(frames.size, 1);
  onPower(true);
  assert.equal(frames.size, 0);

  onPower(false);
  doc.fire('input', { target });
  frame(10);
  frame(40);
  assert.ok(sparks > 0);
  doc.fire('input', { target });
  win.fire('pointermove', { clientX: 1, clientY: 1 });
  win.fire('pointermove', { clientX: 5, clientY: 5 });
  typing = false;
  sync();
  assert.equal(frames.size, 1);
  sparks = strokes = 0;
  frame(80);
  assert.equal(sparks, 0);
  assert.equal(strokes, 2); // Mouse ribbon only, with two passes.
  typing = true;
  mouse = false;
  sync();
  strokes = 0;
  frame(120);
  assert.equal(strokes, 0);
  assert.equal(frames.size, 0);
});

it('attaches zero observers or input listeners while effects are off and uses dirty-rect clears', (t) => {
  const { win, doc } = setup(t);
  let observedCount = 0;
  let disconnectedCount = 0;
  stubGlobal(t, 'MutationObserver', class {
    observe() { observedCount++; }
    disconnect() { disconnectedCount++; }
  });
  const clears: Array<[number, number, number, number]> = [];
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  Object.assign(win, {
    requestAnimationFrame(cb: FrameRequestCallback) { frames.set(++id, cb); return id; },
    cancelAnimationFrame(key: number) { frames.delete(key); },
    innerWidth: 1920,
    innerHeight: 1080,
  });
  const ctx = {
    clearRect(x: number, y: number, w: number, h: number) { clears.push([x, y, w, h]); },
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, fill() {}, arc() {}, stroke() {},
  };
  const canvas = Object.assign(new TestElement('canvas'), { getContext: () => ctx });
  doc.createElement = () => canvas;

  let typing = false;
  let mouse = false;
  const sync = startTypingFxEngine({
    isEnabled: () => typing,
    isMouseTrailEnabled: () => mouse,
    getPalette: () => 'rainbow',
  })!;
  assert.equal(observedCount, 0);
  assert.equal(doc.listeners.has('input'), false);
  assert.equal(win.listeners.has('pointermove'), false);

  typing = true;
  mouse = true;
  sync();
  assert.equal(observedCount, 1);
  assert.equal(doc.listeners.has('input'), true);
  assert.equal(win.listeners.has('pointermove'), true);

  win.fire('pointermove', { clientX: 100, clientY: 100 });
  win.fire('pointermove', { clientX: 120, clientY: 110 });
  const runFrame = (now: number) => {
    const q = Array.from(frames.values());
    frames.clear();
    q.forEach(cb => cb(now));
  };
  runFrame(50);
  runFrame(100);
  assert.ok(clears.length >= 2);
  // Second frame should clear only the tight dirty bounding box, far smaller than 1920x1080.
  const [, , dirtyW, dirtyH] = clears[1];
  assert.ok(dirtyW < 200 && dirtyH < 200, `expected small dirty rect, got ${dirtyW}x${dirtyH}`);

  typing = false;
  mouse = false;
  sync();
  assert.equal(disconnectedCount, 1);
  assert.equal(doc.listeners.has('input'), false);
  assert.equal(win.listeners.has('pointermove'), false);
});
