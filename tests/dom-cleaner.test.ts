import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TOC_HOST_ID, UI_HOST_ID } from '../src/constants';
import { stubGlobal } from './test-globals';
import {
  ACTIVE_CONV_ATTR,
  DOWNLOAD_APP_HIDDEN_VALUE,
  HIDDEN_ATTR,
  SHARE_HIDDEN_VALUE,
  getVisibleLabel,
  isDownloadAppElement,
  isTopShareElement,
  observeDomCleanup,
  syncActiveConversationTag,
  syncCleanUiVisibility,
} from '../src/core';

interface MockNode {
  nodeType: number;
  textContent: string | null;
  tagName?: string;
  attrs?: Map<string, string>;
  childNodes: MockNode[];
  children?: MockNode[];
  parentElement?: MockNode | null;
  getAttribute?(name: string): string | null;
  setAttribute?(name: string, value: string): void;
  removeAttribute?(name: string): void;
  closest?(selector: string): MockNode | null;
}

function makeText(text: string): MockNode {
  return { nodeType: 3, textContent: text, childNodes: [] };
}

function makeEl(
  tagName: string,
  options: {
    attrs?: Record<string, string>;
    children?: MockNode[];
    inProtected?: boolean;
  } = {}
): MockNode {
  const attrs = new Map<string, string>(Object.entries(options.attrs ?? {}));
  const childNodes = options.children ?? [];
  const elem: MockNode = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    textContent: null,
    attrs,
    childNodes,
    children: childNodes.filter((c) => c.nodeType === 1),
    parentElement: null,
    getAttribute(name: string) {
      return attrs.get(name) ?? null;
    },
    setAttribute(name: string, value: string) {
      attrs.set(name, value);
    },
    removeAttribute(name: string) {
      attrs.delete(name);
    },
    closest() {
      return options.inProtected ? elem : null;
    },
  };
  for (const child of childNodes) {
    if (child.nodeType === 1) {
      child.parentElement = elem;
    }
  }
  return elem;
}

describe('getVisibleLabel & isDownloadAppElement', () => {
  it('ignores MAT-ICON ligature text and matches 下载应用 button', () => {
    const btn = makeEl('button', {
      children: [
        makeEl('mat-icon', { children: [makeText('download')] }),
        makeEl('span', { children: [makeText(' 下载应用 ')] }),
      ],
    });

    assert.equal(getVisibleLabel(btn as unknown as Element), '下载应用');
    assert.equal(isDownloadAppElement(btn as unknown as Element), true);
  });

  it('ignores google-symbols / material-symbols spans and ligature prefixes', () => {
    const symbolBtn = makeEl('button', {
      children: [
        makeEl('span', {
          attrs: { class: 'google-symbols notranslate' },
          children: [makeText('download')],
        }),
        makeEl('span', { children: [makeText('下载应用')] }),
      ],
    });
    const ligatureBtn = makeEl('button', {
      children: [makeText('download 下载应用')],
    });

    assert.equal(getVisibleLabel(symbolBtn as unknown as Element), '下载应用');
    assert.equal(isDownloadAppElement(symbolBtn as unknown as Element), true);
    assert.equal(isDownloadAppElement(ligatureBtn as unknown as Element), true);
  });

  it('matches English Get app aria-label and ignores unrelated buttons', () => {
    const getAppBtn = makeEl('a', {
      attrs: { 'aria-label': 'Get app' },
      children: [makeEl('span', { children: [makeText('Get app')] })],
    });
    const chatBtn = makeEl('button', {
      children: [makeEl('span', { children: [makeText('发起新对话')] })],
    });

    assert.equal(isDownloadAppElement(getAppBtn as unknown as Element), true);
    assert.equal(isDownloadAppElement(chatBtn as unknown as Element), false);
  });

  it('never matches elements inside protected chat or panel regions', () => {
    const quotedBtn = makeEl('button', {
      children: [makeText('下载应用')],
      inProtected: true,
    });
    assert.equal(isDownloadAppElement(quotedBtn as unknown as Element), false);
  });
});

describe('syncCleanUiVisibility & isTopShareElement', () => {
  it('matches top-right Share button, ignores protected regions, and restores when disabled', () => {
    const downloadBtn = makeEl('button', {
      children: [
        makeEl('svg', { children: [makeText('icon')] }),
        makeEl('span', { children: [makeText('下载应用')] }),
      ],
    });
    const wrapper = makeEl('download-app-cta', { children: [downloadBtn] });
    const shareBtn = makeEl('button', {
      children: [
        makeEl('mat-icon', { children: [makeText('share')] }),
        makeEl('span', { children: [makeText(' 分享 ')] }),
      ],
    });
    const protectedShareBtn = makeEl('button', {
      children: [makeText('分享')],
      inProtected: true,
    });

    assert.equal(isTopShareElement(shareBtn as unknown as Element), true);
    assert.equal(isTopShareElement(protectedShareBtn as unknown as Element), false);

    let fullDomScans = 0;
    const allElements = [wrapper, downloadBtn, shareBtn];
    const mockRoot = {
      querySelectorAll(selector: string) {
        if (selector === '*') {
          fullDomScans += 1;
          return allElements;
        }
        if (selector.includes(HIDDEN_ATTR)) {
          return allElements.filter((n) => {
            const val = n.getAttribute?.(HIDDEN_ATTR);
            return val === DOWNLOAD_APP_HIDDEN_VALUE || val === SHARE_HIDDEN_VALUE;
          });
        }
        return [downloadBtn, shareBtn];
      },
    } as unknown as ParentNode;

    syncCleanUiVisibility(true, mockRoot);
    assert.equal(fullDomScans, 1);
    assert.equal(wrapper.getAttribute?.(HIDDEN_ATTR), DOWNLOAD_APP_HIDDEN_VALUE);
    assert.equal(shareBtn.getAttribute?.(HIDDEN_ATTR), SHARE_HIDDEN_VALUE);

    syncCleanUiVisibility(false, mockRoot);
    assert.equal(fullDomScans, 1);
    assert.equal(wrapper.getAttribute?.(HIDDEN_ATTR), null);
    assert.equal(shareBtn.getAttribute?.(HIDDEN_ATTR), null);
  });
});

describe('syncActiveConversationTag', () => {
  it('matches both relative and full Gemini URLs for the active conversation', () => {
    const row = makeEl('div', { attrs: { class: 'conversation' } });
    const link = makeEl('a', {
      attrs: { href: 'https://gemini.google.com/app/abc123?hl=zh-CN' },
    });
    link.closest = (selector: string) => (selector.includes('.conversation') ? row : null);

    const sidebar = {
      querySelectorAll: () => [link],
    };
    const mockRoot = {
      querySelector: () => sidebar,
      querySelectorAll: () => [],
    } as unknown as ParentNode;

    syncActiveConversationTag(true, mockRoot, '/app/abc123/');
    assert.equal(row.getAttribute?.(ACTIVE_CONV_ATTR), 'true');
  });
});

describe('document cleanup scope', () => {
  it('limits candidate and shadow-root scans to top bars without full-document * scans', () => {
    const share = makeEl('button', { attrs: { 'aria-label': 'Share' } });
    let barShadowScans = 0;
    const bar = {
      querySelectorAll(selector: string) {
        if (selector === '*') {
          barShadowScans++;
          return [];
        }
        return [share];
      },
    };
    let docShadowScans = 0;
    const doc = {
      querySelectorAll(selector: string) {
        if (selector === '*') {
          docShadowScans++;
          return [];
        }
        if (selector.startsWith('header,')) return [bar];
        if (selector.startsWith(`[${HIDDEN_ATTR}`)) return [share];
        assert.fail(`unexpected document scan: ${selector}`);
      },
    };
    const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
    Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
    try {
      syncCleanUiVisibility(false);
      assert.equal(docShadowScans, 0);
      assert.equal(barShadowScans, 0);
      syncCleanUiVisibility(true);
      assert.equal(share.getAttribute?.(HIDDEN_ATTR), SHARE_HIDDEN_VALUE);
      assert.equal(docShadowScans, 0);
      assert.equal(barShadowScans, 1);
      syncCleanUiVisibility(false);
      assert.equal(share.getAttribute?.(HIDDEN_ATTR), null);
      assert.equal(docShadowScans, 0);
      assert.equal(barShadowScans, 1);
    } finally {
      if (original) Object.defineProperty(globalThis, 'document', original);
      else Reflect.deleteProperty(globalThis, 'document');
    }
  });
});

it('preserves ordinary English verbs and matches complete app phrases only', () => {
  for (const label of ['Download app', 'Download Gemini app', 'Share conversation', 'Share chat']) {
    const btn = makeEl('button', { children: [makeText(label)] }) as unknown as Element;
    assert.equal(getVisibleLabel(btn), label.toLowerCase());
    assert.equal(isDownloadAppElement(btn), label.startsWith('Download'));
    assert.equal(isTopShareElement(btn), label.startsWith('Share'));
  }
  for (const label of ['Get approval', 'Forget app', 'Download application']) {
    const btn = makeEl('button', { attrs: { 'aria-label': label } });
    assert.equal(isDownloadAppElement(btn as unknown as Element), false);
  }
});

it('restores a repurposed wrapper including its original inline priority while Zen stays on', () => {
  const btn = makeEl('button', { attrs: { title: 'Download app' } });
  const style = {
    display: 'inline-flex',
    priority: 'important',
    getPropertyPriority() { return this.priority; },
    setProperty(_key: string, value: string, priority: string) {
      this.display = value;
      this.priority = priority;
    },
    removeProperty() { this.display = this.priority = ''; },
  };
  const wrapper = makeEl('app-action', { children: [btn] });
  Object.assign(wrapper, { style, hasAttribute: (key: string) => wrapper.attrs?.has(key) });
  const root = {
    querySelectorAll(selector: string) {
      if (selector.includes(HIDDEN_ATTR)) return wrapper.attrs?.has(HIDDEN_ATTR) ? [wrapper] : [];
      return [btn];
    },
  } as unknown as ParentNode;
  syncCleanUiVisibility(true, root);
  syncCleanUiVisibility(true, root);
  assert.equal(style.display, 'none');
  btn.setAttribute?.('title', 'Get approval');
  syncCleanUiVisibility(true, root);
  assert.equal(style.display, 'inline-flex');
  assert.equal(style.priority, 'important');
  assert.equal(wrapper.attrs?.size, 0);
});

it('discovers a late shadow root after cooldown and skips both extension hosts', (t) => {
  let notify!: (mutations: unknown[]) => void;
  const timers = new Map<number, () => void>();
  const btn = makeEl('button', { attrs: { title: 'Download app' } });
  const hosts: Array<{ id: string; shadowRoot: { querySelectorAll(selector: string): MockNode[] } }> =
    [UI_HOST_ID, TOC_HOST_ID].map((id) => ({
      id, shadowRoot: { querySelectorAll() { assert.fail('scanned extension UI'); } },
    }));
  const doc = {
    body: {},
    querySelectorAll(selector: string) { return selector === '*' ? hosts : []; },
  };
  stubGlobal(t, 'document', doc);
  stubGlobal(t, 'window', {
    location: { pathname: '' }, addEventListener() {},
    setTimeout(fn: () => void, ms: number) { timers.set(ms, fn); return ms; },
  });
  stubGlobal(t, 'setTimeout', () => 0);
  stubGlobal(t, 'Element', class {});
  stubGlobal(t, 'MutationObserver', class {
    constructor(cb: typeof notify) { notify = cb; }
    observe() {}
  });
  let now = Date.now() + 5000;
  t.mock.method(Date, 'now', () => now);
  observeDomCleanup(() => true, () => false);
  const insert = () => notify([{ target: {}, type: 'childList', addedNodes: [{}] }]);
  insert();
  timers.get(180)!();
  now += 100;
  const shadowRoot = {
    querySelectorAll(selector: string) {
      return selector === '*' || selector.includes(HIDDEN_ATTR) ? [] : [btn];
    },
  };
  hosts.push({ id: 'late', shadowRoot });
  insert();
  timers.get(180)!();
  assert.equal(btn.getAttribute?.(HIDDEN_ATTR), null);
  now += 2400;
  timers.get(2400)!();
  assert.equal(btn.getAttribute?.(HIDDEN_ATTR), DOWNLOAD_APP_HIDDEN_VALUE);
});
