import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('Session分類の成功・拒否statusは選択中localeへ翻訳される', async () => {
  const [renderer, english] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8').then(JSON.parse),
  ]);
  const handler = renderer.slice(renderer.indexOf('async function saveSessionClassification'),
    renderer.indexOf('function openSessionTags'));
  assert.match(handler, /projectStatus\.textContent\s*=\s*translate\(success\)/u);
  assert.match(handler, /translate\('このセッションは実行中のため変更できません。'\)/u);
  assert.match(handler, /translate\('セッション状態を保存できませんでした。'\)/u);
  assert.equal(english['セッション状態を保存しました。'], 'Session state saved.');
  assert.equal(english['セッション優先度を保存しました。'], 'Session priority saved.');
  assert.equal(english['このセッションは実行中のため変更できません。'], 'This session is active and cannot be changed.');
  assert.equal(english['セッション状態を保存できませんでした。'], 'Could not save the session state.');
});
