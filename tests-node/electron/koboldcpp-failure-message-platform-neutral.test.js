import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const english = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));

test('KoboldCppの失敗案内は実行OSに依存しないログ案内を使う', () => {
  const messages = [
    '起動できませんでした。Ataraxiaログを確認してください。',
    '停止できませんでした。Ataraxiaログを確認してください。',
  ];
  for (const message of messages) {
    assert.ok(renderer.includes(`translate('${message}')`), `失敗表示が共通案内を使うこと: ${message}`);
    assert.equal(typeof english[message], 'string', `英語訳が存在すること: ${message}`);
  }
  assert.doesNotMatch(renderer, /%LOCALAPPDATA%/u, 'Rendererの利用者向け失敗表示でWindows環境変数を前提にしないこと');
  assert.doesNotMatch(english[messages[0]] + english[messages[1]], /LOCALAPPDATA/u,
    '英語の失敗表示でもWindows環境変数を案内しないこと');
});
