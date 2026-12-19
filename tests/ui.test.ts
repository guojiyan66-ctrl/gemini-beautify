import assert from 'node:assert/strict';
import { it } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import {
  BG_LAYER_ID, DEFAULT_CONFIG, GALLERY_STORAGE_KEY, STYLE_ELEMENT_ID, TOC_CACHE_STORAGE_KEY,
  TOC_FLASH_ATTR, TOC_HOST_ID, UI_HOST_ID, WALLPAPER_STORAGE_KEY, WALLPAPER_STYLE_ID,
} from '../src/constants';
import {
  createWallpaperSpotlightSync,
  releaseBackgroundLayer,
  startBackgroundCrossfade,
  syncBackgroundWallpaperImage,
} from '../src/core/injector';
import { loadConversationTocCache, saveConversationTocCache } from '../src/storage';
import { createTocController, extractConversationOutline, findChatScrollContainer } from '../src/ui/toc';
import { setup, TestElement } from './ui-fixture';
import { stubGlobal } from './test-globals';

function makeTurn() {
  const query = new TestElement('user-query', 'Question');
  const heading = new TestElement('.markdown h2', 'Heading');
  const response = new TestElement('model-response');
  response.append(heading);
  return { query, heading, response };
}

it('caches only sanitized images and initializes a replacement background independently', (t) => {
  const url = 'data:image/webp;base64,AAAA';
  for (const bg of [new TestElement('div'), new TestElement('div')]) {
    const writes = t.mock.method(bg.style, 'setProperty');
    const sync = (value: string) => syncBackgroundWallpaperImage(bg as unknown as HTMLElement, value);
    sync(url);
    sync('  ' + url + ' ');
    sync(url);
    assert.equal(bg.style.getPropertyValue('--ga-wall-image'), 'url("' + url + '")');
    sync('data:image/png;base64,BAD")');
    sync('');
    assert.equal(bg.style.getPropertyValue('--ga-wall-image'), 'none');
    assert.equal(writes.mock.callCount(), 2);
  }
});

it('converts large wallpapers to Blob URLs, defers revocation during crossfade, and cleans up overlays', (t) => {
  const { body, doc, win, timers } = setup(t);
  const bg = new TestElement('div');
  body.append(bg);

  const created: string[] = [];
  const revoked: string[] = [];
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  t.after(() => {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  });
  URL.createObjectURL = () => {
    const id = `blob:https://gemini.google.com/mock-${created.length + 1}`;
    created.push(id);
    return id;
  };
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };

  let reducedMotion = false;
  const frames: Array<() => void> = [];
  Object.assign(win, {
    getComputedStyle: () => ({
      backgroundImage: bg.style.getPropertyValue('--ga-wall-image') || 'none',
      backgroundColor: 'rgb(17, 13, 31)',
      backgroundPosition: 'center',
      backgroundSize: 'cover',
      backgroundRepeat: 'no-repeat',
    }),
    matchMedia: () => ({ matches: reducedMotion }),
    requestAnimationFrame: (cb: () => void) => {
      frames.push(cb);
      return frames.length;
    },
    cancelAnimationFrame: () => {},
  });

  const wall1 = 'data:image/webp;base64,' + 'A'.repeat(8192);
  const wall2 = 'data:image/webp;base64,' + 'B'.repeat(8192);

  syncBackgroundWallpaperImage(bg as unknown as HTMLElement, wall1);
  assert.equal(created.length, 1);
  assert.equal(bg.style.getPropertyValue('--ga-wall-image'), `url("${created[0]}")`);

  // Identical wallpaper does not recreate or leak a Blob URL
  syncBackgroundWallpaperImage(bg as unknown as HTMLElement, wall1);
  assert.equal(created.length, 1);
  assert.equal(revoked.length, 0);

  // Switching with crossfade keeps outgoing Blob URL alive until transition finishes
  const triggerFade = startBackgroundCrossfade(bg as unknown as HTMLElement);
  assert.ok(triggerFade, 'crossfade should create a fade overlay when background is painted');
  assert.equal(bg.querySelectorAll('.ga-bg-fade-out').length, 1);
  syncBackgroundWallpaperImage(bg as unknown as HTMLElement, wall2);
  assert.equal(created.length, 2);
  assert.equal(bg.style.getPropertyValue('--ga-wall-image'), `url("${created[1]}")`);
  assert.equal(revoked.length, 0, 'outgoing blob URL must stay alive during fade');

  triggerFade!();
  // Double-rAF triggers opacity -> 0
  frames.shift()!();
  frames.shift()!();
  const overlay = bg.querySelector('.ga-bg-fade-out');
  assert.equal(overlay.style.opacity, '0');
  assert.ok(timers.has(360));

  // Transition completion removes overlay and revokes outgoing Blob URL
  overlay.fire('transitionend', { propertyName: 'opacity' });
  assert.equal(bg.querySelectorAll('.ga-bg-fade-out').length, 0);
  assert.deepEqual(revoked, [created[0]]);
  assert.equal(timers.has(360), false);

  // Skips crossfade under reduced motion or hidden tab
  reducedMotion = true;
  assert.equal(startBackgroundCrossfade(bg as unknown as HTMLElement), null);
  reducedMotion = false;
  doc.hidden = true;
  assert.equal(startBackgroundCrossfade(bg as unknown as HTMLElement), null);
  doc.hidden = false;

  // Switching to Aurora revokes the active Blob URL immediately when no crossfade is active
  syncBackgroundWallpaperImage(bg as unknown as HTMLElement, '');
  assert.equal(bg.style.getPropertyValue('--ga-wall-image'), 'none');
  assert.deepEqual(revoked, [created[0], created[1]]);

  // Releasing a background layer revokes any active Blob URL
  syncBackgroundWallpaperImage(bg as unknown as HTMLElement, wall1);
  releaseBackgroundLayer(bg as unknown as HTMLElement);
  assert.equal(revoked.length, 3);
});

it('tracks the reading column on resize and skips hidden, centered and inactive measurements', (t) => {
  const { body, doc, win } = setup(t);
  const bg = new TestElement('div');
  const chat = new TestElement('chat-window');
  const column = new TestElement('main');
  column.className = 'conversation-container';
  chat.append(column);
  body.append(bg, chat);
  let rect = { top: 0, left: 333.6, width: 500 };
  const reads = t.mock.method(column, 'getBoundingClientRect', () => rect);
  const writes = t.mock.method(bg.style, 'setProperty');
  const targets = new Set<TestElement>();
  let resize!: () => void;
  stubGlobal(t, 'ResizeObserver', class {
    constructor(callback: () => void) { resize = callback; }
    observe(target: TestElement) { targets.add(target); }
    disconnect() { targets.clear(); }
  });
  const sync = createWallpaperSpotlightSync();
  const update = (mode: 'off' | 'pure' | 'cinema' | null, width = 940) =>
    sync(bg as unknown as HTMLElement, mode, width);
  const spot = () => bg.style.getPropertyValue('--ga-spot-x');
  update('off');
  assert.ok(targets.has(body) && targets.has(column));
  assert.equal(spot(), '58.4%');
  update('off');
  assert.equal(reads.mock.callCount(), 1);
  resize();
  assert.equal(writes.mock.callCount(), 1);
  rect.left = 600;
  win.fire('resize');
  assert.equal(spot(), '65%');
  rect.left = 0;
  resize();
  assert.equal(spot(), '35%');
  rect.width = 0;
  resize();
  assert.equal(spot(), '50%');
  rect.width = 800;
  update('off', 800);
  assert.equal(spot(), '40%');
  const count = reads.mock.callCount();
  update('pure');
  assert.equal(spot(), '50%');
  update('cinema');
  doc.hidden = true;
  update('off');
  win.fire('resize');
  assert.equal(reads.mock.callCount(), count);
  doc.hidden = false;
  doc.fire('visibilitychange');
  assert.equal(spot(), '40%');
  update(null);
  win.fire('resize');
  assert.equal(targets.size, 0);
  assert.equal(reads.mock.callCount(), count + 1);
});

it('coalesces resizes and picks up a late reading column without ResizeObserver', (t) => {
  const { body, win } = setup(t);
  const bg = new TestElement('div');
  const shell = new TestElement('chat-window');
  body.append(bg, shell);
  const frames: Array<() => void> = [];
  Object.assign(win, { requestAnimationFrame: (frame: () => void) => frames.push(frame) });
  stubGlobal(t, 'ResizeObserver', undefined);
  stubGlobal(t, 'Element', TestElement);
  let mounted!: (records: { addedNodes: TestElement[] }[]) => void;
  stubGlobal(t, 'MutationObserver', class {
    constructor(callback: typeof mounted) { mounted = callback; }
    observe() {}
    disconnect() {}
  });
  const sync = createWallpaperSpotlightSync();
  sync(bg as unknown as HTMLElement, 'off', 940);
  frames.shift()!();
  assert.equal(bg.style.getPropertyValue('--ga-spot-x'), '50%');

  const column = new TestElement('main');
  column.className = 'conversation-container';
  column.getBoundingClientRect = () => ({ top: 0, left: 200, width: 800 });
  shell.append(column);
  mounted([{ addedNodes: [column] }]);
  assert.equal(frames.length, 1);
  win.fire('resize');
  win.fire('resize');
  assert.equal(frames.length, 1);
  frames.shift()!();
  assert.equal(bg.style.getPropertyValue('--ga-spot-x'), '60%');
  win.innerWidth = 0;
  win.fire('resize');
  frames.shift()!();
  assert.equal(bg.style.getPropertyValue('--ga-spot-x'), '50%');
});

it('deduplicates nested query containers and omits AI responses', () => {
  const root = new TestElement('main');
  root.className = 'conversation-container';
  const first = new TestElement('div');
  first.className = 'user-query-container';
  first.append(new TestElement('user-query', '你说 No answer'));
  const { query, response } = makeTurn();
  const nested = new TestElement('div');
  nested.className = 'user-query-container';
  query.append(nested);
  const wrapped = new TestElement('section');
  wrapped.append(query, response);
  root.append(first, wrapped, new TestElement('user-query', 'Pending'));
  const turns = extractConversationOutline(root as unknown as ParentNode);
  assert.deepEqual(turns.map((turn) => turn.label), ['No answer', 'Question', 'Pending']);
});

it('resolves live user turns across identical replacements, remounts and clears flashes without sub-headings', (t) => {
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
  assert.equal(shadow(TOC_HOST_ID).querySelectorAll('.toc-sub').length, 0);
  const item = shadow(TOC_HOST_ID).querySelector('.toc-item');
  const preview = shadow(TOC_HOST_ID).querySelector('.toc-preview');
  assert.equal(preview.classList.contains('open'), false);
  item.fire('mouseenter');
  assert.equal(preview.classList.contains('open'), true);
  assert.equal(shadow(TOC_HOST_ID).querySelector('.toc-preview-header').textContent, '#01 我的提问');
  assert.equal(shadow(TOC_HOST_ID).querySelector('.toc-preview-body').textContent, 'Question');
  item.fire('mouseleave');
  assert.equal(timers.has(140), true);
  preview.fire('mouseenter');
  assert.equal(timers.has(140), false);
  assert.equal(preview.classList.contains('open'), true);
  shadow(TOC_HOST_ID).querySelector('.toc-wrap').fire('mouseleave');
  assert.equal(preview.classList.contains('open'), false);
  assert.equal(shadow(TOC_HOST_ID).querySelector('.toc-preview-body').textContent, '');
  rail.querySelector('.toc-dot').fire();
  item.fire();
  assert.equal(next.query.scrolls, 2);
  assert.equal(next.heading.scrolls, 0);
  assert.equal(next.query.getAttribute(TOC_FLASH_ATTR), 'true');

  body.children.pop();
  toc.mount();
  assert.equal(next.query.getAttribute(TOC_FLASH_ATTR), null);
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
  const { shadow, win, doc } = setup(t);
  stubGlobal(t, 'setTimeout', () => 0);
  const a = 'data:image/gif;base64,AAAA';
  const b = 'data:image/gif;base64,' + 'B'.repeat(2 ** 21);
  const bThumb = 'data:image/webp;base64,THUMBB';
  const gallery = {
    presets: [{ id: 'a', dataUrl: a }, { id: 'b', dataUrl: b, thumbDataUrl: bThumb }],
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
  const bg = doc.getElementById(BG_LAYER_ID)!;
  const wall = doc.getElementById(WALLPAPER_STYLE_ID)!;
  const writes = t.mock.method(bg.style, 'setProperty');
  const imageWrites = () => writes.mock.calls.filter(call => call.arguments[0] === '--ga-wall-image').length;
  const control = (label: string) => {
    const id = ui.querySelectorAll('label').find(el => el.textContent === label)!.getAttribute('for');
    return ui.querySelectorAll('input').find(el => el.id === id)!;
  };
  const dim = control('壁纸暗角与主题光晕');
  const guard = control('亮色壁纸阅读保护');
  const master = control('启用界面美化');
  const hint = (input: TestElement) =>
    ui.querySelectorAll('.hint').find(el => el.id === input.getAttribute('aria-describedby'))!.textContent;
  const checkControls = (disabled: boolean, message: string) => {
    for (const input of [dim, guard]) {
      assert.equal(input.disabled, disabled);
      assert.equal(input.closest('.row')!.classList.contains('is-disabled'), disabled);
    }
    assert.equal(hint(dim), message);
    assert.equal(dim.closest('.row')!.querySelector('.val').textContent, '85%');
    assert.equal(guard.checked, true);
  };
  const themes = ui.querySelectorAll('.theme-btn');
  themes[1].fire();
  themes.find(btn => btn.textContent.includes('Cyberpunk'))!.fire();
  assert.equal(gm.get(WALLPAPER_STORAGE_KEY), a);
  assert.equal(gm.get(GALLERY_STORAGE_KEY), gallery);
  assert.equal(imageWrites(), 0);
  Reflect.deleteProperty(globalThis, 'indexedDB');
  request.onerror!();
  await setImmediate();
  assert.equal(gm.get(WALLPAPER_STORAGE_KEY), b);
  assert.equal((gm.get(GALLERY_STORAGE_KEY) as typeof gallery).activeId, 'b');
  assert.equal(imageWrites(), 1);
  assert.match(bg.style.getPropertyValue('--ga-wall-image'), /^url\("blob:[^"]+"\)$/);

  await t.test('updates only overlay CSS for dim and guard and retains both while disabled', (sub) => {
    const lookups = sub.mock.method(doc, 'getElementById');
    const before = wall.textContent;
    dim.value = '85';
    dim.fire('input');
    dim.fire('change');
    assert.notEqual(wall.textContent, before);
    assert.match(wall.textContent, /--ga-reading-base: rgba\(.*0\.62\)/);
    guard.checked = false;
    guard.fire('change');
    assert.match(wall.textContent, /--ga-reading-base: transparent/);
    guard.checked = true;
    guard.fire('change');
    assert.match(wall.textContent, /--ga-reading-base: rgba\(.*0\.62\)/);
    assert.match(wall.textContent, /var\(--ga-wall-image, none\)/);
    assert.doesNotMatch(wall.textContent, /data:image/);
    assert.ok(!lookups.mock.calls.some(call => call.arguments[0] === STYLE_ELEMENT_ID));
    assert.match(hint(guard), /深色护眼底衬/);
    checkControls(false, '调节边缘暗化与四角主题光晕，0% 关闭');
    master.checked = false;
    master.fire('change');
    checkControls(true, '启用界面美化后生效');
    assert.match(wall.textContent, /--ga-reading-base: transparent/);
    master.checked = true;
    master.fire('change');
    checkControls(false, '调节边缘暗化与四角主题光晕，0% 关闭');
    assert.equal(imageWrites(), 1);
    assert.ok(lookups.mock.calls.some(call => call.arguments[0] === STYLE_ELEMENT_ID));
  });

  const openGallery = () => ui.querySelectorAll('button').find(btn => btn.textContent.startsWith('预设壁纸'))!.fire();
  assert.equal(ui.querySelectorAll('.gallery-card').length, 0);
  assert.match(ui.textContent, /预设壁纸 \(2\)/);
  ui.querySelector('.fab').fire();
  openGallery();
  await setImmediate();
  assert.equal(ui.querySelectorAll('.gallery-card').length, 2);
  const thumbs = ui.querySelectorAll('.gallery-thumb');
  assert.equal(thumbs[0].getAttribute('src'), a);
  assert.equal(thumbs[1].getAttribute('src'), bThumb);
  assert.equal(thumbs[1].getAttribute('loading'), 'lazy');
  assert.equal(thumbs[1].getAttribute('decoding'), 'async');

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
    assert.ok(ui.querySelector('.gallery-win').querySelector('.gallery-auto-bar'));
    assert.equal(ui.querySelector('.tab-panel').querySelector('.gallery-auto-bar'), undefined);
    ui.querySelector('.gallery-win').querySelectorAll('button').find(btn => btn.textContent === '顺序与时间')!.fire();
    const labels = ui.querySelectorAll('label');
    assert.ok(labels.some(l => l.textContent === '流光呼吸光环（侧栏/输入坞）'));
    assert.ok(!labels.some(l => l.textContent.includes('性能模式')));
    assert.doesNotMatch(ui.textContent, /性能总闸/);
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

  await t.test('toggles particle palette visibility and requires 2-step confirmation for reset', () => {
    assert.equal(ui.querySelectorAll('.scene-btn').length, 0);
    const rainbow = control('彩虹流光回复文字');
    const typing = control('打字光点粒子与输入拖尾');
    rainbow.checked = true;
    rainbow.fire('change');
    typing.checked = true;
    typing.fire('change');
    assert.equal(rainbow.checked, true);
    assert.equal(typing.checked, true);
    assert.equal(ui.querySelector('.palette-wrap').classList.contains('is-hidden'), false);
    const resetBtn = ui.querySelectorAll('button').find(btn => btn.textContent === '恢复默认设置')!;
    resetBtn.fire();
    assert.equal(resetBtn.textContent, '再次点击确认恢复');
    assert.equal(rainbow.checked, true);
    resetBtn.fire();
    assert.equal(resetBtn.textContent, '恢复默认设置');
    assert.equal(rainbow.checked, false);
    assert.equal(ui.querySelector('.palette-wrap').classList.contains('is-hidden'), true);
    // Restore dim=85% for subsequent wallpaper mode checks in this test.
    dim.value = '85';
    dim.fire('change');
  });

  failGallery = true;
  const status = () => ui.querySelector('.gallery-win').querySelector('.err');
  const unbind = ui.querySelector('.matched');
  unbind.value = '';
  await unbind.fire('change');
  assert.match(status().textContent, /取消绑定保存失败/);
  ui.querySelector('.gallery-win').querySelector('.back-btn').fire();
  ui.querySelectorAll('button').find(btn => btn.textContent === '极光背景')!.fire();
  await setImmediate();
  assert.equal(gm.get(WALLPAPER_STORAGE_KEY), '');
  assert.equal(bg.style.getPropertyValue('--ga-wall-image'), 'none');
  checkControls(true, '仅对自定义壁纸生效，当前使用极光背景');
  assert.match(wall.textContent, /--ga-reading-base: transparent/);
  assert.match(status().textContent, /保存失败/);
  // Opening gallery no longer implicitly leaves Aurora mode until a card is clicked.
  openGallery();
  await setImmediate();
  assert.equal(gm.get(WALLPAPER_STORAGE_KEY), '');
  checkControls(true, '仅对自定义壁纸生效，当前使用极光背景');
  await ui.querySelector('.gallery-card').fire();
  assert.match(status().textContent, /本地保存失败/);
  checkControls(false, '调节边缘暗化与四角主题光晕，0% 关闭');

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

it('binary-searches live turns after a cached prefix and ignores non-chat scrolling', (t) => {
  const { win, body, shadow, timers } = setup(t);
  win.location.href = '/app/search01';
  stubGlobal(t, 'GM_getValue', () => ({
    'app:search01': { updatedAt: 1, turns: ['old', 'Q0'].map(fullText => ({ label: fullText, fullText })) },
  }));
  let reads = 0;
  let pivotIndex = 491.75;
  const scroller = new TestElement('infinite-scroller');
  const nested = new TestElement('section');
  for (let i = 0; i < 512; i++) {
    const query = new TestElement('user-query', `Q${i}`);
    query.getBoundingClientRect = () => {
      reads++;
      return { top: 224 + (i - pivotIndex) * 100, left: 0, width: 100 };
    };
    if (i === 22) {
      nested.append(query);
      scroller.append(nested);
    } else {
      scroller.append(query);
    }
  }
  body.append(scroller);
  createTocController({ isEnabled: () => true, getConfig: () => DEFAULT_CONFIG }).mount();
  const dots = shadow(TOC_HOST_ID).querySelectorAll('.toc-dot');
  assert.equal(dots.length, 513);
  assert.ok(dots[493].classList.contains('active'));
  assert.ok(reads <= 10);
  win.fire('scroll', { target: new TestElement('aside') });
  assert.ok(!timers.has(90));
  reads = 0;
  pivotIndex = 22.25;
  win.fire('scroll', { target: scroller });
  timers.get(90)!();
  assert.ok(dots[23].classList.contains('active'));
  assert.ok(!dots[493].classList.contains('active'));
  assert.ok(reads <= 10);
  timers.delete(90);
  win.fire('scroll', { target: nested });
  assert.ok(timers.has(90));
});

it('reparses only mutated user prompts and skips unrelated structural changes', (t) => {
  const { body, timers, shadow } = setup(t);
  let notify!: (records: object[]) => void;
  stubGlobal(t, 'MutationObserver', class {
    constructor(callback: typeof notify) { notify = callback; }
    observe() {}
  });
  const first = Object.assign(new TestElement('user-query', 'First'), { nodeType: 1 });
  const second = Object.assign(new TestElement('user-query', 'Other'), { nodeType: 1 });
  const firstReads = t.mock.method(first, 'querySelector');
  const secondReads = t.mock.method(second, 'querySelector');
  body.append(first, second);
  const toc = createTocController({ isEnabled: () => true, getConfig: () => DEFAULT_CONFIG });
  toc.mount();
  toc.refresh();
  const wrapper = Object.assign(new TestElement('section'), { nodeType: 1 });
  const insertion = { type: 'childList', target: Object.assign(body, { nodeType: 1 }),
    addedNodes: [wrapper], removedNodes: [] };
  notify([insertion]);
  assert.ok(!timers.has(520));
  wrapper.append(new TestElement('user-query', 'Third'));
  body.append(wrapper);
  notify([insertion]);
  assert.ok(timers.has(520));
  first.textContent = 'Edits';
  notify([{ type: 'characterData', target: { nodeType: 3, parentElement: first } }]);
  timers.get(520)!();
  assert.equal(firstReads.mock.callCount(), 2);
  assert.equal(secondReads.mock.callCount(), 1);
  const items = shadow(TOC_HOST_ID).querySelectorAll('.toc-item');
  assert.equal(items.length, 3);
  items[0].fire('mouseenter');
  assert.equal(shadow(TOC_HOST_ID).querySelector('.toc-preview-body').textContent, 'Edits');
});

it('skips unchanged reopen saves, debounces changes and flushes on hide and chat switch', (t) => {
  const { body, doc, win, timers } = setup(t);
  win.location.href = '/app/cache01';
  let store: unknown = { 'app:cache01': { updatedAt: 1, turns: [{ label: 'one', fullText: 'one' }] } };
  const save = t.mock.fn((_: string, value: unknown) => { store = value; });
  stubGlobal(t, 'GM_getValue', () => store);
  stubGlobal(t, 'GM_setValue', save);
  body.append(new TestElement('user-query', 'one'));
  const toc = createTocController({ isEnabled: () => true, getConfig: () => DEFAULT_CONFIG });
  toc.mount();
  toc.refresh();
  win.fire('pagehide');
  assert.equal(save.mock.callCount(), 0);
  assert.ok(!timers.has(500));
  const append = (text: string) => {
    body.append(new TestElement('user-query', text));
    toc.refresh();
    assert.ok(timers.has(500));
  };
  append('two');
  append('three');
  assert.equal(save.mock.callCount(), 0);
  timers.get(500)!();
  assert.equal(save.mock.callCount(), 1);
  assert.equal(loadConversationTocCache('app:cache01').length, 3);
  append('four');
  doc.hidden = true;
  doc.fire('visibilitychange');
  doc.hidden = false;
  assert.equal(save.mock.callCount(), 2);
  assert.ok(!timers.has(500));
  append('five');
  win.fire('pagehide');
  assert.equal(save.mock.callCount(), 3);
  append('six');
  win.location.href = '/app/cache02';
  toc.refresh();
  assert.equal(save.mock.callCount(), 4);
  assert.equal(loadConversationTocCache('app:cache01').length, 6);
  assert.deepEqual(loadConversationTocCache('app:cache02'), []);
  assert.ok(!timers.has(500));
});

it('suppresses history writes until stopped and wakes on a local prepend without polling', async (t) => {
  const { body, win, shadow, timers } = setup(t);
  win.location.href = '/app/load01';
  const save = t.mock.fn();
  stubGlobal(t, 'GM_getValue', () => null);
  stubGlobal(t, 'GM_setValue', save);
  const scroller = Object.assign(new TestElement('infinite-scroller'), {
    nodeType: 1, scrollHeight: 800, clientHeight: 400, scrollTop: 200,
  });
  const callbacks = new Map<TestElement, (records: object[]) => void>();
  stubGlobal(t, 'MutationObserver', class {
    constructor(private callback: (records: object[]) => void) {}
    observe(el: TestElement) { callbacks.set(el, this.callback); }
    disconnect() { callbacks.delete(scroller); }
  });
  scroller.append(new TestElement('user-query', 'last'));
  body.append(scroller);
  createTocController({ isEnabled: () => true, getConfig: () => DEFAULT_CONFIG }).mount();
  const ui = shadow(TOC_HOST_ID);
  ui.querySelector('.toc-load-btn').fire();
  await setImmediate();
  assert.ok(timers.has(140));
  assert.ok(!timers.has(500));
  const first = Object.assign(new TestElement('user-query', 'first'), { nodeType: 1, parentElement: scroller });
  scroller.children.unshift(first);
  const records = [{ type: 'childList', target: scroller, addedNodes: [first], removedNodes: [] }];
  callbacks.get(body)!(records);
  callbacks.get(scroller)!(records);
  await setImmediate();
  assert.equal(ui.querySelectorAll('.toc-dot').length, 2);
  assert.ok(!timers.has(520) && !timers.has(140) && !timers.has(500));
  assert.ok(!callbacks.has(scroller));
  assert.equal(save.mock.callCount(), 0);
  ui.querySelector('.toc-load-btn').fire();
  assert.equal(save.mock.callCount(), 1);
  win.fire('pagehide');
  assert.equal(save.mock.callCount(), 1);
});

it('shows cached historical TOC turns immediately, loads on-demand when clicked, supports load-all, and prevents cross-chat cache leaks', async (t) => {
  const { body, timers, win, shadow } = setup(t);
  win.location.href = 'https://gemini.google.com/app/longchat01';
  win.location.pathname = '/app/longchat01';
  // Run short loader polling timers immediately while keeping long flash/status timers pending.
  Object.assign(win, {
    setTimeout(cb: () => void, ms: number) {
      if (ms <= 200) {
        queueMicrotask(cb);
        return ms;
      }
      timers.set(ms, cb);
      return ms;
    },
    clearTimeout(id: number) {
      timers.delete(id);
    },
  });

  const gm = new Map<string, unknown>();
  stubGlobal(t, 'GM_getValue', (key: string, def: unknown) => (gm.has(key) ? gm.get(key) : def));
  stubGlobal(t, 'GM_setValue', (key: string, val: unknown) => {
    gm.set(key, val);
  });

  // Pre-seed cache with 4 turns (including duplicate "继续") while DOM initially only has turns 3-4.
  saveConversationTocCache('app:longchat01', [
    { label: '最初的问题', fullText: '最初的问题' },
    { label: '继续', fullText: '继续' },
    { label: '第三轮问题', fullText: '第三轮问题' },
    { label: '继续', fullText: '继续' },
  ]);

  const scroller = Object.assign(new TestElement('infinite-scroller'), {
    className: 'chat-history',
    scrollTop: 900,
    scrollHeight: 1600,
    clientHeight: 600,
  });
  const q3 = new TestElement('user-query', '第三轮问题');
  const q4 = new TestElement('user-query', '继续');
  scroller.append(q3, q4);
  body.append(scroller);

  assert.equal(findChatScrollContainer(q3 as unknown as Element, document), scroller as unknown as HTMLElement);

  // Prepare earlier batches that Gemini would prepend when scroller.scrollTop hits 0.
  const q1 = new TestElement('user-query', '最初的问题');
  const q2 = new TestElement('user-query', '继续');
  let loadStage = 0;
  let scrollEvents = 0;
  Object.assign(scroller, {
    dispatchEvent() {
      scrollEvents += 1;
      if (scroller.scrollTop === 0) {
        if (loadStage === 0) {
          loadStage = 1;
          q2.parentElement = scroller;
          scroller.children.unshift(q2);
          scroller.scrollHeight += 500;
          scroller.scrollTop = 500;
        } else if (loadStage === 1) {
          loadStage = 2;
          q1.parentElement = scroller;
          scroller.children.unshift(q1);
          scroller.scrollHeight += 500;
          scroller.scrollTop = 500;
        }
      }
      return true;
    },
  });

  const toc = createTocController({ isEnabled: () => true, getConfig: () => DEFAULT_CONFIG });
  toc.mount();
  const ui = shadow(TOC_HOST_ID);
  const items = () => ui.querySelectorAll('.toc-item');
  assert.equal(items().length, 4);
  assert.equal(items()[0].classList.contains('cached'), true);
  assert.equal(items()[1].classList.contains('cached'), true);
  assert.equal(items()[2].classList.contains('cached'), false);
  assert.equal(items()[3].classList.contains('cached'), false);

  // Hovering a cached item still opens full-text preview with historical badge
  items()[0].fire('mouseenter');
  assert.equal(ui.querySelector('.toc-preview-header').textContent, '#01 我的提问 · 历史缓存');
  assert.equal(ui.querySelector('.toc-preview-body').textContent, '最初的问题');

  // Clicking cached item #2 ("继续", duplicate of #4) loads upward until q2 appears and jumps to q2 (not q4!)
  items()[1].fire();
  for (let i = 0; i < 15; i += 1) await setImmediate();
  assert.ok(scrollEvents > 0);
  assert.equal(q2.scrolls, 1);
  assert.equal(q4.scrolls, 0);
  assert.equal(q2.getAttribute(TOC_FLASH_ATTR), 'true');
  assert.equal(items()[1].classList.contains('cached'), false);
  assert.equal(items()[0].classList.contains('cached'), true);

  // Clicking "载入全部" loads remaining history to the top, marks 已到顶, and restores scroll offset from bottom
  scroller.scrollTop = 800;
  const distFromBottomBefore = scroller.scrollHeight - scroller.scrollTop;
  const loadBtn = ui.querySelector('.toc-load-btn');
  assert.equal(loadBtn.textContent, '载入全部');
  loadBtn.fire();
  for (let i = 0; i < 40; i += 1) await setImmediate();
  assert.equal(items()[0].classList.contains('cached'), false);
  assert.equal(ui.querySelector('.toc-load-btn').textContent, '已到顶');
  assert.equal(scroller.scrollHeight - scroller.scrollTop, distFromBottomBefore);
  assert.equal(loadConversationTocCache('app:longchat01').length, 4);
  assert.ok(gm.has(TOC_CACHE_STORAGE_KEY));

  // SPA navigation race guard: href switches to chat02 BEFORE Angular removes chat01's DOM nodes
  win.location.href = 'https://gemini.google.com/app/otherchat02';
  win.location.pathname = '/app/otherchat02';
  toc.refresh();
  assert.deepEqual(loadConversationTocCache('app:otherchat02'), []);

  // Once chat02's real DOM node mounts, chat02 caches only its own turns
  scroller.children.splice(0, scroller.children.length);
  const otherQ = new TestElement('user-query', '新会话的提问');
  scroller.append(otherQ);
  toc.refresh();
  assert.deepEqual(loadConversationTocCache('app:otherchat02'), []);
  timers.get(500)!();
  assert.deepEqual(loadConversationTocCache('app:otherchat02'), [
    { label: '新会话的提问', fullText: '新会话的提问' },
  ]);
});
