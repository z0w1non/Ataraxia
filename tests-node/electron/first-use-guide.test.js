import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { connectFirstUseGuide } from '../../src/electron/first-use-guide.js';

function setup(testConnection = async () => true) {
  const elements = new Map(['panel', 'open', 'close', 'model', 'check', 'project', 'request', 'status'].map((name) => [name, {
    hidden: false, dataset: {}, listeners: {}, textContent: '',
    addEventListener(type, listener) { this.listeners[type] = listener; },
    click() { return this.listeners.click?.(); },
  }]));
  const document = { querySelector: (selector) => elements.get(selector.replace('#first-use-guide-', '')) };
  const calls = [];
  const guide = connectFirstUseGuide({ document, message: (key) => key,
    openModel: () => calls.push('model'), openProject: (exists) => calls.push(['project', exists]),
    focusRequest: () => calls.push('request'), testConnection });
  return { guide, elements, calls };
}

test('初回案内は既存プロジェクトを再作成せず閉鎖後も再表示できる', async () => {
  const { guide, elements, calls } = setup();
  guide.update({ projectCount: 0, hasSession: false });
  assert.equal(elements.get('panel').hidden, false);
  elements.get('project').click();
  guide.update({ projectCount: 1, hasSession: true });
  elements.get('project').click();
  elements.get('request').click();
  elements.get('close').click();
  assert.equal(elements.get('panel').hidden, true);
  elements.get('open').click();
  assert.equal(elements.get('panel').hidden, false);
  assert.deepEqual(calls, [['project', false], ['project', true], 'request']);
  await elements.get('model').click();
  assert.deepEqual(calls.at(-1), 'model');
});

test('接続確認の失敗と取消を成功にせず既存状態を保持する', async () => {
  let finish;
  const { guide, elements } = setup(() => new Promise((resolve) => { finish = resolve; }));
  guide.update({ projectCount: 2, hasSession: false });
  assert.equal(elements.get('panel').hidden, true);
  elements.get('open').click();
  assert.equal(elements.get('status').dataset.connection, 'unknown');
  const checking = elements.get('check').click();
  elements.get('close').click();
  elements.get('open').click();
  finish(true);
  await checking;
  assert.equal(elements.get('status').dataset.connection, 'unknown');
  const failed = setup(async () => { throw new Error('offline'); });
  failed.guide.update({ projectCount: 0, hasSession: false });
  await failed.elements.get('check').click();
  assert.equal(failed.elements.get('status').dataset.connection, 'failed');
});

test('案内の操作要素と両言語の表示キーが揃う', async () => {
  const read = (file) => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const html = await read('src/electron/index.html');
  const locales = await Promise.all(['ja', 'en'].map(async (language) => JSON.parse((await read('locales/' + language + '.json')).replace(/^\uFEFF/u, ''))));
  for (const key of [...html.matchAll(/data-i18n="(gui_first_use_\w+)"/gu)].map((match) => match[1])) {
    assert.ok(locales.every((locale) => typeof locale[key] === 'string' && locale[key].length), key);
  }
  for (const name of ['panel', 'open', 'close', 'model', 'check', 'project', 'request', 'status', 'project-status', 'request-status']) {
    assert.ok(html.includes('id="first-use-guide-' + name + '"'), name);
  }
});
