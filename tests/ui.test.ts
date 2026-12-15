import assert from 'node:assert/strict';
import { it } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import {
  DEFAULT_CONFIG, GALLERY_STORAGE_KEY, TOC_FLASH_ATTR, TOC_HOST_ID, UI_HOST_ID, WALLPAPER_STORAGE_KEY,
} from '../src/constants';
import { createTocController, extractConversationOutline } from '../src/ui/toc';
import { setup, TestElement } from './ui-fixture';
import { stubGlobal } from './test-globals';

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
  const { shadow, win } = setup(t);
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

  const openGallery = () => ui.querySelectorAll('button').find(btn => btn.textContent.startsWith('预设壁纸'))!.fire();
  assert.equal(ui.querySelectorAll('.gallery-card').length, 0);
  assert.match(ui.textContent, /预设壁纸 \(2\)/);
  ui.querySelector('.fab').fire();
  openGallery();
  await setImmediate();
  assert.equal(ui.querySelectorAll('.gallery-card').length, 2);

  await t.test('activates cards with Enter or Space and leaves nested controls alone', async () => {
    for (const [index, key, url] of [[0, 'Enter', a], [1, ' ', b]] as const) {
      const card = ui.querySelectorAll('.gallery-card')[index];
      let prevented = false;
      const preventDefault = () => { prevented = true; };
      card.fire('keydown', { key, target: card.querySelector('select'), preventDefault });
      card.fire('keydown', { key, target: card.querySelector('button'), preventDefault });
      card.fire('keydown', { key: 'Tab', preventDefault });
      assert.equal(prevented, false);
      card.fire('keydown', { key, preventDefault });
      await setImmediate();
      assert.equal(prevented, true);
      assert.equal(gm.get(WALLPAPER_STORAGE_KEY), url);
    }
  });

  await t.test('labels all sliders and toggles and closes nested windows in order', () => {
    ui.querySelectorAll('button').find(btn => btn.textContent === '顺序与时间')!.fire();
    const labels = ui.querySelectorAll('label');
    assert.ok(labels.some(l => l.textContent === '流光呼吸光环（侧栏/输入坞）'));
    assert.ok(labels.some(l => l.textContent === '流畅性能模式（关闭毛玻璃与 CSS 流光动画）'));
    assert.match(ui.textContent, /停用呼吸动画，降低 Canvas 绘制频率/);
    assert.equal(ui.querySelectorAll('.rotation-item').length, themes.length);
    for (const input of ui.querySelectorAll('input')) {
      if (!['range', 'checkbox'].includes(input.getAttribute('type') ?? '')) continue;
      assert.ok(input.closest('label') || (input.id && labels.some(l => l.getAttribute('for') === input.id)));
    }
    win.fire('keydown', { key: 'Escape' });
    assert.equal(ui.querySelector('.rotation-win').classList.contains('open'), false);
    assert.equal(ui.querySelector('.gallery-win').classList.contains('open'), true);
    win.fire('keydown', { key: 'Escape' });
    assert.equal(ui.querySelector('.gallery-win').classList.contains('open'), false);
    assert.equal(ui.querySelector('.drawer').classList.contains('open'), true);
  });

  const previousCard = ui.querySelector('.gallery-card');
  themes[1].fire();
  themes.find(btn => btn.textContent.includes('Cyberpunk'))!.fire();
  assert.equal(ui.querySelector('.gallery-card'), previousCard);
  openGallery();
  await setImmediate();
  assert.notEqual(ui.querySelector('.gallery-card'), previousCard);

  failGallery = true;
  const status = () => ui.querySelector('.gallery-win').querySelector('.err');
  const unbind = ui.querySelector('.matched');
  unbind.value = '';
  await unbind.fire('change');
  assert.match(status().textContent, /取消绑定保存失败/);
  ui.querySelector('.gallery-win').querySelector('.close-btn').fire();
  ui.querySelectorAll('button').find(btn => btn.textContent === '极光背景')!.fire();
  await setImmediate();
  assert.equal(gm.get(WALLPAPER_STORAGE_KEY), '');
  assert.match(status().textContent, /保存失败/);
  openGallery();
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
  win.fire('pointerdown', { target: new TestElement('div') });
  assert.equal(ui.querySelector('.drawer').classList.contains('open'), false);
  assert.equal(ui.querySelector('.gallery-win').classList.contains('open'), false);
});
