import { UI_HOST_ID } from '../constants';
import type { FxPalette } from '../types';

const FX_CANVAS_ID = 'gemini-aurora-fx-canvas';

const PALETTES: Record<FxPalette, string[]> = {
  rainbow: ['#fbbf24', '#f472b6', '#c084fc', '#38bdf8', '#34d399', '#fde68a'],
  gold: ['#ffd700', '#fde68a', '#fbbf24', '#f59e0b', '#fffbeb'],
};

export interface CaretPoint {
  x: number;
  y: number;
  height: number;
}

export interface TrailNode {
  x: number;
  y: number;
  height: number;
  alpha: number;
}

interface MouseNode {
  x: number;
  y: number;
  alpha: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
}

export interface TypingFxOptions {
  isEnabled: () => boolean;
  isMouseTrailEnabled: () => boolean;
  isPerformanceMode?: () => boolean;
  getPalette: () => FxPalette;
  shouldPause?: () => boolean;
  getFrameIntervalMs?: () => number;
  onPowerSubscribe?: (listener: (paused: boolean) => void) => () => void;
}

function pickFxColors(palette: FxPalette): string[] {
  return PALETTES[palette] ?? PALETTES.rainbow;
}

function measureTextNodeChar(
  textNode: Node,
  offset: number,
  edge: 'left' | 'right',
  createRange: () => Range
): CaretPoint | null {
  const len = textNode.textContent?.length ?? 0;
  if (len === 0) return null;

  const start = Math.max(0, Math.min(len - 1, offset));
  const end = Math.min(len, start + 1);
  const sub = createRange();
  sub.setStart(textNode, start);
  sub.setEnd(textNode, end);
  const r = sub.getBoundingClientRect();
  const x = edge === 'right' ? r.right : r.left;
  if (r.height > 0 && (x > 0 || r.top > 0)) {
    return { x, y: r.top + r.height * 0.5, height: r.height };
  }
  return null;
}

/**
 * 从 collapsed Range 精确计算文本输入光标的屏幕坐标。
 * 兼容 TextNode 边界与 Element (如 Quill <p>) startContainer，避免坐标卡在容器左边缘。
 */
export function resolveCaretFromSelection(
  sel: Pick<Selection, 'rangeCount' | 'getRangeAt'> | null,
  createRange: () => Range = () => document.createRange()
): CaretPoint | null {
  if (!sel || sel.rangeCount === 0) return null;

  const baseRange = sel.getRangeAt(0);
  const range = baseRange.cloneRange();
  range.collapse(true);

  const clientRects = range.getClientRects();
  if (clientRects.length > 0) {
    const r = clientRects[0];
    if (r.height > 0 && (r.left > 0 || r.top > 0)) {
      return { x: r.left, y: r.top + r.height * 0.5, height: r.height };
    }
  }

  const container = range.startContainer;
  const offset = range.startOffset;

  // TextNode (nodeType === 3)
  if (container && container.nodeType === 3) {
    const textLen = container.textContent?.length ?? 0;
    if (offset > 0) {
      const pt = measureTextNodeChar(container, offset - 1, 'right', createRange);
      if (pt) return pt;
    } else if (textLen > 0) {
      const pt = measureTextNodeChar(container, 0, 'left', createRange);
      if (pt) return pt;
    }
  }

  // Element node (nodeType === 1): e.g. Quill <p> containing TextNode children
  if (container && container.nodeType === 1) {
    const elem = container as Element;
    if (offset > 0 && elem.childNodes[offset - 1]) {
      const prevChild = elem.childNodes[offset - 1];
      if (prevChild.nodeType === 3) {
        const len = prevChild.textContent?.length ?? 0;
        if (len > 0) {
          const pt = measureTextNodeChar(prevChild, len - 1, 'right', createRange);
          if (pt) return pt;
        }
      } else if (prevChild.nodeType === 1) {
        const prevEl = prevChild as Element;
        if (prevEl.tagName !== 'BR') {
          const pr = prevEl.getBoundingClientRect();
          if (pr.height > 0 && (pr.right > 0 || pr.top > 0)) {
            return { x: pr.right, y: pr.top + pr.height * 0.5, height: pr.height };
          }
        }
      }
    }

    const nextChild = elem.childNodes[offset];
    if (nextChild) {
      if (nextChild.nodeType === 3) {
        const pt = measureTextNodeChar(nextChild, 0, 'left', createRange);
        if (pt) return pt;
      } else if (nextChild.nodeType === 1) {
        const nr = (nextChild as Element).getBoundingClientRect();
        if (nr.height > 0 && (nr.left > 0 || nr.top > 0)) {
          return { x: nr.left, y: nr.top + nr.height * 0.5, height: nr.height };
        }
      }
    }
  }

  const bounding = range.getBoundingClientRect();
  if (bounding.height > 0 && (bounding.left > 0 || bounding.top > 0)) {
    return {
      x: bounding.left,
      y: bounding.top + bounding.height * 0.5,
      height: bounding.height,
    };
  }

  if (container && container.nodeType === 1) {
    const er = (container as Element).getBoundingClientRect();
    if (er.height > 0 && (er.left > 0 || er.top > 0)) {
      return {
        x: er.left + 4,
        y: er.top + Math.min(20, er.height * 0.5),
        height: Math.min(22, Math.max(16, er.height * 0.7)),
      };
    }
  }

  return null;
}

export function stepTrailNodes(nodes: TrailNode[], decay = 0.026): TrailNode[] {
  const next: TrailNode[] = [];
  for (const n of nodes) {
    const alpha = n.alpha - decay;
    if (alpha > 0.02) {
      next.push({ ...n, alpha });
    }
  }
  return next;
}

function getDeepActiveElement(): Element | null {
  let active: Element | null = document.activeElement;
  while (active && active.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

function getDeepSelection(target: HTMLElement): Selection | null {
  const root = typeof target.getRootNode === 'function' ? target.getRootNode() : null;
  const shadow = (root instanceof ShadowRoot ? root : target.shadowRoot) as
    | (ShadowRoot & { getSelection?: () => Selection | null })
    | null;
  if (shadow && typeof shadow.getSelection === 'function') {
    const shadowSel = shadow.getSelection();
    if (shadowSel && shadowSel.rangeCount > 0) return shadowSel;
  }
  return window.getSelection();
}

function resolveEventTarget(e: Event): EventTarget | null {
  if (typeof e.composedPath === 'function') {
    const path = e.composedPath();
    if (path.length > 0) return path[0];
  }
  return e.target;
}

function isComposerElement(target: EventTarget | null): target is HTMLElement {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest(`#${UI_HOST_ID}`)) return false;
  if (target.tagName === 'TEXTAREA') return true;
  if (target.isContentEditable) return true;
  return target.closest('rich-textarea, [contenteditable="true"]') !== null;
}

function getCaretPosition(target: HTMLElement): CaretPoint | null {
  if (target.tagName === 'TEXTAREA') {
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    return {
      x: rect.left + Math.min(rect.width * 0.5, 48),
      y: rect.top + rect.height * 0.5,
      height: 18,
    };
  }

  const fromSel = resolveCaretFromSelection(getDeepSelection(target));
  if (fromSel) return fromSel;

  const fallback = target.getBoundingClientRect();
  if (fallback.width === 0 && fallback.height === 0) return null;
  return { x: fallback.left + 16, y: fallback.top + Math.min(24, fallback.height * 0.5), height: 18 };
}

function findLastTextEndPoint(container: Element): CaretPoint | null {
  const walkBack = (node: Node): Node | null => {
    if (node.nodeType === 3 && node.textContent && node.textContent.trim().length > 0) {
      return node;
    }
    for (let i = node.childNodes.length - 1; i >= 0; i -= 1) {
      const found = walkBack(node.childNodes[i]);
      if (found) return found;
    }
    return null;
  };

  const textNode = walkBack(container);
  if (!textNode || !textNode.textContent) return null;

  const trimmedLen = textNode.textContent.replace(/\s+$/, '').length;
  if (trimmedLen === 0) return null;

  try {
    return measureTextNodeChar(textNode, trimmedLen - 1, 'right', () => document.createRange());
  } catch {
    return null;
  }
}

export function startTypingFxEngine(options: TypingFxOptions): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const particles: Particle[] = [];
  let caretNodes: TrailNode[] = [];
  let streamNodes: TrailNode[] = [];
  const mouseNodes: MouseNode[] = [];

  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let rafId = 0;
  let lastFrameAt = 0;

  let targetCaret: CaretPoint | null = null;
  let visualHead: CaretPoint | null = null;
  let headGlowAlpha = 0;

  let targetStream: CaretPoint | null = null;
  let streamHead: CaretPoint | null = null;
  let streamGlowAlpha = 0;

  let colorCycleIdx = 0;
  let streamScanPending = false;
  let latestMutatedMarkdown: Element | null = null;

  let currentDpr = 1;
  const resizeCanvas = () => {
    if (!canvas) return;
    const dpr = 1;
    currentDpr = dpr;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };

  const ensureCanvas = (): CanvasRenderingContext2D | null => {
    if (!document.body) return null;
    if (!canvas || !document.body.contains(canvas)) {
      canvas = document.createElement('canvas');
      canvas.id = FX_CANVAS_ID;
      Object.assign(canvas.style, {
        position: 'fixed',
        inset: '0',
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
        zIndex: '2147483635',
        display: 'none',
      });
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
      resizeCanvas();
    }
    if (canvas.style.display === 'none') {
      canvas.style.display = 'block';
    }
    return ctx;
  };

  const buildStrokeStyle = (
    context: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colors: string[],
    idxOffset: number
  ): string | CanvasGradient => {
    const headColor = colors[(colorCycleIdx + idxOffset + 1) % colors.length];
    if (Math.hypot(x2 - x1, y2 - y1) < 4) {
      return headColor;
    }
    const grad = context.createLinearGradient(x1, y1, x2, y2);
    if (colors.length >= 2) {
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.35, colors[(colorCycleIdx + idxOffset) % colors.length]);
      grad.addColorStop(1, headColor);
    } else {
      grad.addColorStop(0, 'rgba(255, 215, 0, 0)');
      grad.addColorStop(1, headColor);
    }
    return grad;
  };

  const drawCometRibbon = (
    context: CanvasRenderingContext2D,
    nodes: TrailNode[],
    colors: string[],
    idxOffset: number
  ) => {
    if (nodes.length < 2) return;

    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const style = buildStrokeStyle(context, first.x, first.y, last.x, last.y, colors, idxOffset);

    context.save();
    context.shadowBlur = 0;
    context.beginPath();
    for (let i = 0; i < nodes.length; i += 1) {
      const t = i / (nodes.length - 1);
      const halfH = Math.max(2, nodes[i].height * 0.44 * Math.pow(t, 1.1));
      const py = nodes[i].y - halfH;
      if (i === 0) context.moveTo(nodes[i].x, py);
      else context.lineTo(nodes[i].x, py);
    }
    for (let i = nodes.length - 1; i >= 0; i -= 1) {
      const t = i / (nodes.length - 1);
      const halfH = Math.max(2, nodes[i].height * 0.44 * Math.pow(t, 1.1));
      const py = nodes[i].y + halfH;
      context.lineTo(nodes[i].x, py);
    }
    context.closePath();

    context.globalAlpha = Math.min(0.68, last.alpha * 0.72);
    context.fillStyle = style;
    context.fill();

    // Soft outer halo + crisp bright core spine (zero GPU shadowBlur cost)
    context.beginPath();
    for (let i = 0; i < nodes.length; i += 1) {
      if (i === 0) context.moveTo(nodes[i].x, nodes[i].y);
      else context.lineTo(nodes[i].x, nodes[i].y);
    }
    context.strokeStyle = style;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = 7.2;
    context.globalAlpha = Math.min(0.24, last.alpha * 0.25);
    context.stroke();

    context.lineWidth = 2.8;
    context.globalAlpha = Math.min(0.96, last.alpha);
    context.stroke();
    context.restore();
  };

  const drawGlowingHead = (
    context: CanvasRenderingContext2D,
    head: CaretPoint | null,
    alpha: number,
    colors: string[],
    idxOffset: number
  ) => {
    if (!head || alpha <= 0.02) return;
    const headColor = colors[(colorCycleIdx + idxOffset + 1) % colors.length];
    const halfH = Math.max(7, head.height * 0.48);

    context.save();
    context.shadowBlur = 0;
    context.strokeStyle = headColor;
    context.lineCap = 'round';

    context.globalAlpha = alpha * 0.28;
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(head.x, head.y - halfH);
    context.lineTo(head.x, head.y + halfH);
    context.stroke();

    context.globalAlpha = alpha;
    context.lineWidth = 2.6;
    context.beginPath();
    context.moveTo(head.x, head.y - halfH);
    context.lineTo(head.x, head.y + halfH);
    context.stroke();
    context.restore();
  };

  const drawMouseRibbon = (context: CanvasRenderingContext2D, colors: string[]) => {
    if (mouseNodes.length < 2) return;

    context.save();
    context.lineCap = 'round';
    context.shadowBlur = 0;

    // 1. Soft outer glow pass (avoids per-segment shadowBlur GPU cost)
    for (let i = 1; i < mouseNodes.length; i += 1) {
      const prev = mouseNodes[i - 1];
      const curr = mouseNodes[i];
      const t = i / (mouseNodes.length - 1);
      context.globalAlpha = curr.alpha * 0.22 * t;
      context.strokeStyle = colors[(colorCycleIdx + i) % colors.length];
      context.lineWidth = 4.2 + t * 5.2;
      context.beginPath();
      context.moveTo(prev.x, prev.y);
      context.lineTo(curr.x, curr.y);
      context.stroke();
    }

    // 2. Crisp bright core pass
    for (let i = 1; i < mouseNodes.length; i += 1) {
      const prev = mouseNodes[i - 1];
      const curr = mouseNodes[i];
      const t = i / (mouseNodes.length - 1);
      context.globalAlpha = curr.alpha * 0.88 * t;
      context.strokeStyle = colors[(colorCycleIdx + i) % colors.length];
      context.lineWidth = 0.8 + t * 3.4;
      context.beginPath();
      context.moveTo(prev.x, prev.y);
      context.lineTo(curr.x, curr.y);
      context.stroke();
    }

    context.restore();
  };

  const stepChaser = (
    target: CaretPoint | null,
    head: CaretPoint | null,
    nodes: TrailNode[]
  ): { nextHead: CaretPoint | null; nextNodes: TrailNode[]; moving: boolean } => {
    let nextHead = head;
    let moving = false;

    if (target && nextHead) {
      const dx = target.x - nextHead.x;
      const dy = target.y - nextHead.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.4) {
        const lerp = dist > 90 ? 0.28 : 0.22;
        nextHead = {
          x: nextHead.x + dx * lerp,
          y: nextHead.y + dy * lerp,
          height: nextHead.height + (target.height - nextHead.height) * 0.3,
        };
        nodes.push({
          x: nextHead.x,
          y: nextHead.y,
          height: nextHead.height,
          alpha: 0.96,
        });
        if (nodes.length > 28) {
          nodes.shift();
        }
        moving = Math.hypot(target.x - nextHead.x, target.y - nextHead.y) > 0.5;
      }
    }

    return {
      nextHead,
      nextNodes: stepTrailNodes(nodes, 0.025),
      moving,
    };
  };

  const clearFxAndStop = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameAt = 0;
    particles.length = 0;
    caretNodes = [];
    streamNodes = [];
    mouseNodes.length = 0;
    targetCaret = null;
    visualHead = null;
    targetStream = null;
    streamHead = null;
    headGlowAlpha = 0;
    streamGlowAlpha = 0;
    if (ctx && canvas) {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      canvas.style.display = 'none';
    }
  };

  const tick = (now = performance.now()) => {
    rafId = 0;
    if (options.shouldPause?.()) {
      clearFxAndStop();
      return;
    }

    const perfMode = Boolean(options.isPerformanceMode?.());
    const minInterval = Math.max(perfMode ? 34 : 24, options.getFrameIntervalMs?.() ?? 24);
    if (minInterval <= 0) {
      clearFxAndStop();
      return;
    }
    if (lastFrameAt > 0 && now - lastFrameAt < minInterval) {
      rafId = window.requestAnimationFrame(tick);
      return;
    }
    lastFrameAt = now;

    const context = ensureCanvas();
    if (!context || !canvas) return;
    if (currentDpr !== 1) {
      resizeCanvas();
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    context.clearRect(0, 0, w, h);

    const colors = pickFxColors(options.getPalette());
    const fxEnabled = options.isEnabled();
    if (!fxEnabled) {
      targetCaret = null;
      visualHead = null;
      targetStream = null;
      streamHead = null;
      headGlowAlpha = 0;
      streamGlowAlpha = 0;
    }

    // 1. Composer caret trail
    const caretStep = stepChaser(targetCaret, visualHead, caretNodes);
    visualHead = caretStep.nextHead;
    caretNodes = caretStep.nextNodes;
    headGlowAlpha = Math.max(0, headGlowAlpha - 0.025);
    drawCometRibbon(context, caretNodes, colors, 0);
    drawGlowingHead(context, visualHead, headGlowAlpha, colors, 0);

    // 2. AI streaming response caret trail
    const streamStep = stepChaser(targetStream, streamHead, streamNodes);
    streamHead = streamStep.nextHead;
    streamNodes = streamStep.nextNodes;
    streamGlowAlpha = Math.max(0, streamGlowAlpha - 0.032);
    drawCometRibbon(context, streamNodes, colors, 2);
    drawGlowingHead(context, streamHead, streamGlowAlpha, colors, 2);

    // 3. Mouse cursor trail
    for (let i = mouseNodes.length - 1; i >= 0; i -= 1) {
      mouseNodes[i].alpha -= 0.055;
      if (mouseNodes[i].alpha <= 0.02) {
        mouseNodes.splice(i, 1);
      }
    }
    drawMouseRibbon(context, colors);

    // 4. Particle sparks (zero shadowBlur double-pass halo + core)
    if (particles.length > 0) {
      context.save();
      context.shadowBlur = 0;
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.035;
        p.vx *= 0.98;
        p.alpha -= p.decay;
        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }
        context.fillStyle = p.color;
        if (!perfMode && p.alpha > 0.62 && particles.length <= 40) {
          context.globalAlpha = p.alpha * 0.24;
          context.beginPath();
          context.arc(p.x, p.y, p.radius * 2.1, 0, Math.PI * 2);
          context.fill();
        }
        context.globalAlpha = p.alpha;
        context.beginPath();
        context.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }

    const active =
      particles.length > 0 ||
      caretNodes.length > 0 ||
      streamNodes.length > 0 ||
      mouseNodes.length > 0 ||
      headGlowAlpha > 0.02 ||
      streamGlowAlpha > 0.02 ||
      caretStep.moving ||
      streamStep.moving;

    if (active) {
      rafId = window.requestAnimationFrame(tick);
    } else if (canvas) {
      context.clearRect(0, 0, w, h);
      canvas.style.display = 'none';
    }
  };

  const kickLoop = () => {
    if (options.shouldPause?.()) return;
    if (!rafId) {
      rafId = window.requestAnimationFrame(tick);
    }
  };

  if (options.onPowerSubscribe) {
    options.onPowerSubscribe((paused) => {
      if (paused) {
        clearFxAndStop();
      }
    });
  }

  const spawnBurst = (x: number, y: number, count: number) => {
    const colors = pickFxColors(options.getPalette());
    const effectiveCount = options.isPerformanceMode?.()
      ? Math.max(2, Math.floor(count / 2))
      : count;
    const maxParticles = options.isPerformanceMode?.() ? 45 : 72;
    for (let i = 0; i < effectiveCount; i += 1) {
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.4;
      const speed = 0.7 + Math.random() * 1.9;
      particles.push({
        x: x + (Math.random() - 0.5) * 4,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.4,
        radius: 1.4 + Math.random() * 1.7,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 0.92,
        decay: 0.028 + Math.random() * 0.02,
      });
    }
    if (particles.length > maxParticles) {
      particles.splice(0, particles.length - maxParticles);
    }
  };

  const updateCaret = (target: HTMLElement, burstCount: number) => {
    if (options.shouldPause?.() || !options.isEnabled()) return;
    const pos = getCaretPosition(target);
    if (!pos) return;

    if (!visualHead) {
      visualHead = { ...pos };
      caretNodes.push({ ...pos, alpha: 0.96 });
    } else {
      const jumpDist = Math.hypot(pos.x - visualHead.x, pos.y - visualHead.y);
      if (jumpDist > 420) {
        caretNodes = [{ ...pos, alpha: 0.92 }];
        visualHead = { ...pos };
      } else if (jumpDist >= 1) {
        caretNodes.push({ x: visualHead.x, y: visualHead.y, height: visualHead.height, alpha: 0.96 });
      }
    }

    targetCaret = pos;
    headGlowAlpha = 0.95;
    if (burstCount > 0) {
      colorCycleIdx = (colorCycleIdx + 1) % 12;
      spawnBurst(pos.x, pos.y, burstCount);
    }
    kickLoop();
  };

  const updateStreamCaret = (markdownEl: Element) => {
    if (options.shouldPause?.() || !options.isEnabled()) return;
    const pos = findLastTextEndPoint(markdownEl);
    if (!pos) return;

    if (!streamHead) {
      streamHead = { ...pos };
      streamNodes.push({ ...pos, alpha: 0.9 });
    } else {
      const jumpDist = Math.hypot(pos.x - streamHead.x, pos.y - streamHead.y);
      if (jumpDist > 360) {
        streamNodes = [{ ...pos, alpha: 0.9 }];
        streamHead = { ...pos };
      } else if (jumpDist >= 1.5) {
        streamNodes.push({ x: streamHead.x, y: streamHead.y, height: streamHead.height, alpha: 0.9 });
      }
    }

    targetStream = pos;
    streamGlowAlpha = 0.85;
    kickLoop();
  };

  let caretUpdateRaf = 0;
  let pendingCaretTarget: HTMLElement | null = null;
  let pendingBurstCount = 0;

  const flushCaretUpdate = () => {
    caretUpdateRaf = 0;
    const target = pendingCaretTarget;
    const burst = pendingBurstCount;
    pendingCaretTarget = null;
    pendingBurstCount = 0;
    if (target && target.isConnected) {
      updateCaret(target, burst);
    }
  };

  const scheduleCaretUpdate = (target: HTMLElement, burstCount: number) => {
    pendingCaretTarget = target;
    if (burstCount > pendingBurstCount) {
      pendingBurstCount = burstCount;
    }
    if (!caretUpdateRaf) {
      caretUpdateRaf = window.requestAnimationFrame(flushCaretUpdate);
    }
  };

  document.addEventListener(
    'input',
    (e) => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      const raw = resolveEventTarget(e);
      if (isComposerElement(raw)) {
        scheduleCaretUpdate(raw, 5);
      }
    },
    true
  );

  document.addEventListener(
    'compositionupdate',
    (e) => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      const raw = resolveEventTarget(e);
      if (isComposerElement(raw)) {
        scheduleCaretUpdate(raw, 2);
      }
    },
    true
  );

  document.addEventListener(
    'selectionchange',
    () => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      const active = getDeepActiveElement();
      if (isComposerElement(active)) {
        scheduleCaretUpdate(active, 0);
      }
    },
    true
  );

  document.addEventListener(
    'keyup',
    (e) => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      if (
        e.key.startsWith('Arrow') ||
        e.key === 'Backspace' ||
        e.key === 'Delete' ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === 'Enter'
      ) {
        const raw = resolveEventTarget(e);
        if (isComposerElement(raw)) {
          scheduleCaretUpdate(raw, 0);
        }
      }
    },
    true
  );

  document.addEventListener(
    'mouseup',
    (e) => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      const raw = resolveEventTarget(e);
      if (isComposerElement(raw)) {
        scheduleCaretUpdate(raw, 0);
      }
    },
    true
  );

  window.addEventListener(
    'pointermove',
    (e) => {
      if (options.shouldPause?.() || !options.isMouseTrailEnabled()) return;
      const maxMouseNodes = options.isPerformanceMode?.() ? 14 : 24;
      const last = mouseNodes[mouseNodes.length - 1];
      if (last && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 3) {
        return;
      }
      mouseNodes.push({ x: e.clientX, y: e.clientY, alpha: 0.92 });
      if (mouseNodes.length > maxMouseNodes) {
        mouseNodes.shift();
      }
      colorCycleIdx = (colorCycleIdx + 1) % 12;
      kickLoop();
    },
    { passive: true }
  );

  // Observe active AI streaming responses for trailing stream caret
  const attachStreamObserver = () => {
    if (!document.body) return;
    const observer = new MutationObserver((mutations) => {
      if (streamScanPending || options.shouldPause?.() || !options.isEnabled()) return;
      for (const m of mutations) {
        const targetEl = m.target instanceof Element ? m.target : m.target.parentElement;
        const hit = targetEl?.closest(
          'rich-textarea, input-area-v2, model-response .markdown, generative-ui-response .markdown'
        );
        if (!hit) continue;
        if (hit.matches('.markdown')) {
          latestMutatedMarkdown = hit;
          streamScanPending = true;
          window.requestAnimationFrame(() => {
            streamScanPending = false;
            if (latestMutatedMarkdown) {
              updateStreamCaret(latestMutatedMarkdown);
            }
          });
          break;
        }
      }
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
  };

  if (document.body) {
    attachStreamObserver();
  } else {
    window.addEventListener('DOMContentLoaded', attachStreamObserver, { once: true });
  }

  window.addEventListener('resize', resizeCanvas);
}
