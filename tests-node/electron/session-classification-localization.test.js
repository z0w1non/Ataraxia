import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('Session分類の成功・拒否statusは選択中localeへ翻訳される', async () => {
  const [renderer, english, japanese, staticTranslations] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8').then((text) => JSON.parse(text.replace(/^\uFEFF/u, ''))),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8').then((text) => JSON.parse(text.replace(/^\uFEFF/u, ''))),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8').then(JSON.parse),
  ]);
  const handler = renderer.slice(renderer.indexOf('async function saveSessionClassification'),
    renderer.indexOf('function openSessionTags'));
  assert.match(handler, /offerSessionClassificationUndo\(\{[^}]*message:\s*translate\(success\)/u);
  assert.match(handler, /translate\('このセッションは実行中のため変更できません。'\)/u);
  assert.match(handler, /translate\('セッション状態を保存できませんでした。'\)/u);
  for (const key of ['gui_session_state_saved', 'gui_session_priority_saved_text']) {
    assert.ok(renderer.includes(japanese[key]));
    assert.ok(typeof english[key] === 'string' && english[key].trim());
  }
  assert.ok(staticTranslations['このセッションは実行中のため変更できません。']);
  assert.ok(staticTranslations['セッション状態を保存できませんでした。']);
});
