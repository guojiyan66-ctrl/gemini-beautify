import assert from 'node:assert/strict';
import { it } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, UI_HOST_ID } from '../src/constants';
import { stubGlobal } from './test-globals';
import { setup } from './ui-fixture';

it('counts only visible time for rotation and flushes deferred slider saves once', async (t) => {
  const { doc, timers, shadow, win } = setup(t);
  doc.hidden = true;
  let now = 10_000;
  t.mock.method(Date, 'now', () => now);
  stubGlobal(t, 'setTimeout', () => 0);
  let saved = {
    ...DEFAULT_CONFIG,
    autoSwitch: { ...DEFAULT_CONFIG.autoSwitch, enabled: true, intervalSec: 5 },
  };
  let writes = 0;
  stubGlobal(t, 'GM_getValue', (key: string) => key === CONFIG_STORAGE_KEY ? saved : null);
  stubGlobal(t, 'GM_setValue', (key: string, value: typeof saved) => {
    if (key === CONFIG_STORAGE_KEY) {
      saved = value;
      writes++;
    }
  });
  await import('../src/main');
  await setImmediate();
  const visibility = (hidden: boolean) => {
    doc.hidden = hidden;
    doc.fire('visibilitychange');
  };
  assert.equal(timers.has(5000), false);
  now += 60_000;
  visibility(false);
  assert.ok(timers.has(5000));

  const ui = shadow(UI_HOST_ID);
  const label = ui.querySelectorAll('label').find(el => el.textContent === '毛玻璃模糊强度')!;
  const slider = ui.querySelectorAll('input').find(input => input.id === label.getAttribute('for'))!;
  slider.value = '23';
  slider.fire('input');
  slider.value = '24';
  slider.fire('input');
  assert.equal(writes, 0);
  now += 2000;
  visibility(true);
  assert.equal(saved.blurPx, 24);
  assert.equal(timers.has(5000), false);
  assert.equal(timers.has(180), false);
  win.fire('pagehide');
  assert.equal(writes, 1);

  now += 100_000;
  visibility(false);
  assert.equal(saved.theme, DEFAULT_CONFIG.theme);
  assert.ok(timers.has(3000));
  now += 2900;
  visibility(true);
  now += 20_000;
  visibility(false);
  assert.ok(timers.has(100));
  now += 100;
  timers.get(100)!();
  assert.equal(saved.theme, DEFAULT_CONFIG.autoSwitch.order[1]);
  assert.ok(timers.has(5000));

  slider.value = '25';
  slider.fire('input');
  slider.fire('change');
  assert.equal(timers.has(180), false);
  win.fire('pagehide');
  assert.equal(writes, 3);
  assert.equal(saved.blurPx, 25);

  slider.value = '26';
  slider.fire('input');
  assert.equal(timers.has(180), true);
  assert.equal(writes, 3);
  win.fire('pagehide');
  assert.equal(timers.has(180), false);
  assert.equal(writes, 4);
  assert.equal(saved.blurPx, 26);
});
