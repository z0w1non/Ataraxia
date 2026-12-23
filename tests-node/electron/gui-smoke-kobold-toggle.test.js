import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createKoboldSmokeMessages, inspectKoboldCppProcessLifecycle } from '../../src/electron/gui-smoke-koboldcpp-lifecycle.js';

test('KoboldCppの検査は共有トグルの起動・停止状態を使用する', () => {
  const source = inspectKoboldCppProcessLifecycle.toString();
  assert.match(source, /#koboldcpp-toggle/u);
  assert.doesNotMatch(source, /#koboldcpp-(start|stop)'/u);
});

test('起動失敗表示の期待値は翻訳定義から取得する', () => {
  const ja = createKoboldSmokeMessages('ja', {});
  assert.equal(ja.code, '終了コード');
  const translations = Object.fromEntries(Object.values(ja).map((key) => [key, 'translated ' + key]));
  assert.equal(createKoboldSmokeMessages('en', translations).code, 'translated 終了コード');
  assert.throws(() => createKoboldSmokeMessages('en', {}), /Missing UI translation/u);
});

test('実際の英語定義に起動失敗表示の期待値が揃う', async () => {
  const translations = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));
  const messages = createKoboldSmokeMessages('en', translations);
  assert.equal(Object.keys(messages).length, Object.keys(createKoboldSmokeMessages('ja', {})).length);
  assert.ok(Object.values(messages).every((value) => typeof value === 'string' && value.length > 0));
});
