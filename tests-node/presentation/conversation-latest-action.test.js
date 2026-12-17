import test from 'node:test';
import assert from 'node:assert/strict';
import { connectConversationLatestAction } from '../../src/electron/conversation-latest-action.js';
import { readFile } from 'node:fs/promises';
import { createLocaleTextTranslator } from '../../src/electron/ui-localization.js';

test('会話末尾への操作は履歴が画面外にあるときだけ表示し末尾へ移動する', () => {
  const events = new Map();
  const buttonEvents = new Map();
  let bottom = 900;
  let scrollOptions;
  let reduceMotion = false;
  const last = { scrollIntoView: (options) => { scrollOptions = options; } };
  const list = { lastElementChild: last, getBoundingClientRect: () => ({ bottom }) };
  const button = { hidden: true, addEventListener: (name, fn) => buttonEvents.set(name, fn),
    removeEventListener: (name) => buttonEvents.delete(name) };
  const panel = { hidden: false };
  const windowRef = { innerHeight: 600, addEventListener: (name, fn) => events.set(name, fn),
    removeEventListener: (name) => events.delete(name) };
  const controller = connectConversationLatestAction({ button, list, panel, windowRef, reduceMotion: () => reduceMotion });
  assert.equal(button.hidden, false);
  buttonEvents.get('click')();
  assert.deepEqual(scrollOptions, { block: 'end', behavior: 'smooth' });
  reduceMotion = true;
  buttonEvents.get('click')();
  assert.deepEqual(scrollOptions, { block: 'end', behavior: 'instant' });
  bottom = 605;
  events.get('scroll')();
  assert.equal(button.hidden, true);
  bottom = 900;
  panel.hidden = true;
  controller.refresh();
  assert.equal(button.hidden, true);
  panel.hidden = false;
  list.lastElementChild = null;
  controller.refresh();
  assert.equal(button.hidden, true);
  controller.dispose();
  assert.equal(events.size, 0);
  assert.equal(buttonEvents.size, 0);
});

test('会話末尾ボタンは共有アイコンと日英の説明を使用する', async () => {
  const read = (file) => readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
  const [html, css, ja, en] = await Promise.all(['src/electron/index.html', 'src/electron/styles.css',
    'locales/ja.json', 'locales/en.json'].map(read));
  const source = JSON.parse(ja.replace(/^\uFEFF/u, ''));
  const target = JSON.parse(en.replace(/^\uFEFF/u, ''));
  const button = html.match(/<button id="conversation-scroll-latest"[^>]+>/u)?.[0];
  assert.ok(button?.includes('data-icon="scroll-to-latest"') && button.includes('hidden'));
  assert.ok(button.includes(`aria-label="${source.gui_scroll_to_latest}"`));
  assert.equal(createLocaleTextTranslator(source, target)(source.gui_scroll_to_latest), target.gui_scroll_to_latest);
  assert.match(css, /data-icon="scroll-to-latest"[^\n]+scroll-to-latest\.svg/u);
});
