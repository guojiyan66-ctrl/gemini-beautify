import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import {
  DEFAULT_CONFIG, GALLERY_STORAGE_KEY, TOC_FLASH_ATTR, TOC_HOST_ID, UI_HOST_ID, WALLPAPER_STORAGE_KEY,
} from '../src/constants';
import { createTocController, extractConversationOutline } from '../src/ui/toc';
import { stubGlobal } from './test-globals';

// Small DOM fixture for exercising real controller callbacks and shadow remounts.
class TestElement {
  id = '';
  className = '';
  style = {};
  attrs = new Map<string, string>();
  children: TestElement[] = [];
  parentElement?: TestElement;
  shadowRoot?: TestElement;
  isConnected = true;
  scrolls = 0;
  inert = false;
  value = '';
  files: File[] = [];
  listeners = new Map<string, (event: unknown) => unknown>();
  classList = { add: (name: string) => { this.className += ' ' + name; } };

  constructor(public tag: string, private text = '') {}
  get textContent(): string { return this.text + this.children.map(c => c.textContent).join(''); }
  set textContent(value: string) { this.children = []; this.text = value; }
  setAttribute(key: string, value: string) {
    if (key === 'class') this.className = value;
    if (key === 'id') this.id = value;
    this.attrs.set(key, value);
  }
  getAttribute(key: string) { return this.attrs.get(key) ?? null; }
  removeAttribute(key: string) { this.attrs.delete(key); }
  attachShadow() { return this.shadowRoot = new TestElement('shadow'); }
  appendChild(el: TestElement) { this.children.push(el); el.parentElement = this; }
  append(...els: TestElement[]) { els.forEach(el => this.appendChild(el)); }
  matches(selector: string): boolean {
    return selector.split(',').some(part => {
      const key = part.trim();
      return key === this.tag || (key.startsWith('.') && this.className.split(' ').includes(key.slice(1)));
    });
  }
  closest(selector: string): TestElement | null {
    return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null;
  }
  querySelectorAll(selector: string): TestElement[] {
    return this.children.flatMap(c => [
      ...(c.matches(selector) ? [c] : []), ...c.querySelectorAll(selector),
    ]);
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0]; }
  addEventListener(name: string, cb: (event: unknown) => unknown) { this.listeners.set(name, cb); }
  fire(name = 'click') { return this.listeners.get(name)!({ target: this, stopPropagation() {} }); }
  getBoundingClientRect() { return { top: 20 }; }
  scrollIntoView() { this.scrolls++; }
}

function setup(t: TestContext) {
  const timers = new Map<number, () => void>();
  const body = new TestElement('body');
  const doc = Object.assign(new TestElement('document'), {
    body,
    head: new TestElement('head'),
    documentElement: new TestElement('html'),
    createElement: (tag: string) => new TestElement(tag),
    createTextNode: (text: string) => new TestElement('#text', text),
    getElementById: (id: string) => [...body.children, ...doc.head.children].find(c => c.id === id),
  });
  doc.append(body);
  stubGlobal(t, 'document', doc);
  stubGlobal(t, 'window', {
    location: { href: '', pathname: '' }, addEventListener() {},
    setTimeout(cb: () => void, ms: number) { timers.set(ms, cb); return ms; },
    clearTimeout(id: number) { timers.delete(id); },
  });
  stubGlobal(t, 'MutationObserver', class { observe() {} disconnect() {} });
  return { body, timers, shadow: (id: string) => doc.getElementById(id)!.shadowRoot! };
}

function makeTurn() {
  const query = new TestElement('user-query', 'Question');
  const heading = new TestElement('.markdown h2', 'Heading');
  const response = new TestElement('model-response');
  response.append(heading);
  return { query, heading, response };
}

it('pairs only the next response and deduplicates both nesting orders', () => {
  const root = new TestElement('main');
  root.className = 'conversation-container';
  const first = new TestElement('div');
  first.className = 'user-query-container';
  first.append(new TestElement('user-query', 'No answer'));
  const { query, response } = makeTurn();
  const nested = new TestElement('div');
  nested.className = 'user-query-container';
  query.append(nested);
  const wrapped = new TestElement('section');
  wrapped.append(query, response);
  root.append(first, wrapped, new TestElement('user-query', 'Pending'));
  const turns = extractConversationOutline(root as unknown as ParentNode);
  assert.deepEqual(turns.map(turn => turn.headings.length), [0, 1, 0]);
});

it('resolves live turns and headings across identical replacements, remounts and clears flashes', (t) => {
  const { body, timers, shadow } = setup(t);
  const first = makeTurn();
  body.append(first.query, first.response);
  let enabled = true;
  const toc = createTocController({ isEnabled: () => enabled, getConfig: () => DEFAULT_CONFIG });
  toc.mount();
  const rail = shadow(TOC_HOST_ID).querySelector('.toc-rail');
  const next = makeTurn();
  first.query.isConnected = first.heading.isConnected = false;
  body.children.splice(0, 2, next.query, next.response);
  toc.refresh();
  rail.querySelector('.toc-dot').fire();
  shadow(TOC_HOST_ID).querySelector('.toc-item').fire();
  shadow(TOC_HOST_ID).querySelector('.toc-sub').fire();
  assert.equal(next.query.scrolls, 2);
  assert.equal(next.heading.scrolls, 1);
  assert.equal(next.heading.getAttribute(TOC_FLASH_ATTR), 'true');

  body.children.pop();
  toc.mount();
  assert.equal(next.heading.getAttribute(TOC_FLASH_ATTR), null);
  const ui = shadow(TOC_HOST_ID);
  for (const disable of [true, false]) {
    ui.querySelector('.toc-dot').fire();
    assert.equal(next.query.getAttribute(TOC_FLASH_ATTR), 'true');
    enabled = !disable;
    if (!disable) body.children.splice(0, 2);
    toc.refresh();
    assert.equal(ui.querySelector('.toc-rail').children.length, 0);
    assert.equal(ui.querySelector('.toc-popover').children.length, 0);
    assert.equal(next.query.getAttribute(TOC_FLASH_ATTR), null);
    assert.equal(timers.size, 0);
    enabled = true;
    toc.refresh();
  }
});

it('defers theme sync until hydration, reports failed gallery saves and refreshes partial uploads', async (t) => {
  const { shadow } = setup(t);
  stubGlobal(t, 'setTimeout', () => 0);
  const a = 'data:image/gif;base64,AAAA';
  const b = 'data:image/gif;base64,BBBB';
  const gallery = {
    presets: [{ id: 'a', dataUrl: a }, { id: 'b', dataUrl: b }],
    activeId: 'a', themeBindings: { 'cyber-grid': 'b' },
  };
  const gm = new Map<string, unknown>([[WALLPAPER_STORAGE_KEY, a], [GALLERY_STORAGE_KEY, gallery]]);
  let failGallery = false;
  stubGlobal(t, 'GM_getValue', (key: string) => gm.get(key));
  stubGlobal(t, 'GM_setValue', (key: string, value: unknown) => {
    if (key === GALLERY_STORAGE_KEY && failGallery) throw new Error('quota');
    gm.set(key, value);
  });
  const request = { onerror: null as (() => void) | null };
  stubGlobal(t, 'indexedDB', { open: () => request });
  await import('../src/main');
  const ui = shadow(UI_HOST_ID);
  const themes = ui.querySelectorAll('.theme-btn');
  themes[1].fire();
  themes.find(btn => btn.textContent.includes('Cyberpunk'))!.fire();
  assert.equal(gm.get(WALLPAPER_STORAGE_KEY), a);
  assert.equal(gm.get(GALLERY_STORAGE_KEY), gallery);
  Reflect.deleteProperty(globalThis, 'indexedDB');
  request.onerror!();
  await setImmediate();
  assert.equal(gm.get(WALLPAPER_STORAGE_KEY), b);
  assert.equal((gm.get(GALLERY_STORAGE_KEY) as typeof gallery).activeId, 'b');

  failGallery = true;
  const status = () => ui.querySelector('.gallery-win').querySelector('.err');
  const unbind = ui.querySelector('.matched');
  unbind.value = '';
  await unbind.fire('change');
  assert.match(status().textContent, /取消绑定保存失败/);
  ui.querySelectorAll('button').find(btn => btn.textContent === '极光背景')!.fire();
  await setImmediate();
  assert.equal(gm.get(WALLPAPER_STORAGE_KEY), '');
  assert.match(status().textContent, /保存失败/);
  ui.querySelectorAll('button').find(btn => btn.textContent.startsWith('预设壁纸'))!.fire();
  await setImmediate();
  assert.match(status().textContent, /启用预设壁纸保存失败/);

  failGallery = false;
  let finishRead!: () => void;
  stubGlobal(t, 'FileReader', class {
    result = 'data:image/gif;base64,CCCC';
    onload!: () => void;
    readAsDataURL() { finishRead = () => this.onload(); }
  });
  const input = ui.querySelectorAll('input').find(el => el.getAttribute('type') === 'file')!;
  input.files = [new File(['a'], 'a.gif', { type: 'image/gif' }), new File([], 'bad.txt')];
  const upload = input.fire('change');
  assert.equal(ui.querySelector('.gallery-grid').inert, true);
  await ui.querySelector('.gallery-del').fire();
  await ui.querySelector('.gallery-card').fire();
  finishRead();
  await upload;
  assert.equal(ui.querySelector('.gallery-grid').inert, false);
  assert.equal(ui.querySelectorAll('.gallery-card').length, 3);
  assert.match(status().textContent, /有效的图片/);
});
