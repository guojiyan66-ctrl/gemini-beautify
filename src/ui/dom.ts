export type DomChild = Node | string | null | undefined | false;

export type DomAttrs = Record<string, unknown> & {
  style?: Partial<CSSStyleDeclaration>;
};

/**
 * 安全的 DOM 创建工具（零 innerHTML，完全兼容 Google Trusted Types）
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: DomAttrs = {},
  children: DomChild[] = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'style' && v && typeof v === 'object') {
      Object.assign(node.style, v);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    } else if (v !== undefined && v !== null) {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of children) {
    if (typeof child === 'string') {
      node.appendChild(document.createTextNode(child));
    } else if (child) {
      node.appendChild(child);
    }
  }
  return node;
}

export function floatingGlass(performanceMode: boolean, blur: number, saturation: number): string {
  const filter = performanceMode ? 'none' : `blur(${blur}px) saturate(${saturation}%)`;
  return `backdrop-filter: ${filter}; -webkit-backdrop-filter: ${filter};`;
}
