import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createLocaleTextTranslator } from '../../src/electron/ui-localization.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('Sessionタグ保存の成功・実行中拒否・保存失敗statusは選択中localeで表示する', async () => {
  const [renderer, japanese, english, staticEnglish] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8').then((text) => JSON.parse(text.replace(/^\uFEFF/u, ''))),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8').then((text) => JSON.parse(text.replace(/^\uFEFF/u, ''))),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8').then(JSON.parse),
  ]);
  const handler = renderer.slice(renderer.indexOf("sessionTagsSave.addEventListener('click'"),
    renderer.indexOf("sessionTagsDialog.addEventListener('cancel'"));
  assert.match(handler, /sessionTagsStatus\.textContent\s*=\s*error\?\.code\s*===\s*'SESSION_ACTIVITY_ACTIVE'[\s\S]*?translate\('このセッションは実行中のためタグを変更できません。'\)[\s\S]*?:\s*translate\('タグを保存できませんでした。タグ数、文字数、入力形式を確認してください。'\)/u);
  const translate = createLocaleTextTranslator(japanese, english, staticEnglish);
  assert.equal(translate('セッションタグを保存しました。'), 'Session tags saved.');
  assert.equal(translate('このセッションは実行中のためタグを変更できません。'), 'Tags cannot be changed while this session is active.');
  assert.equal(translate('タグを保存できませんでした。タグ数、文字数、入力形式を確認してください。'),
    'Could not save the tags. Check the number of tags, character limits, and input format.');
});
