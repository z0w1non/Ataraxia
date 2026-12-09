import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('会話取込smokeはradioのchecked値を直書きせず実コントロールを操作する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = source.indexOf('const zipChoiceInput =');
  assert.notEqual(start, -1, 'ZIP会話選択radioを取得してください');
  const end = source.indexOf(';', source.indexOf('const chatGptZipChoiceSelected', start));
  assert.ok(end > start, 'radio操作後の選択状態を確認してください');
  const operation = source.slice(start, end + 1);
  assert.match(operation, /zipOtherChoiceInput\?\.click\(\)/u,
    '初期選択のままではなく別候補への遷移を検査してください');
  assert.match(operation, /zipChoiceInput\?\.click\(\)/u,
    '選択値を書き換えず、会話取込のradio自身を操作してください');
  assert.doesNotMatch(operation, /zipChoiceInput\.checked\s*=/u,
    'checkedの代入はユーザー操作・radioグループ遷移を再現しません');
  assert.match(operation, /zipChoiceInput\?\.checked/u,
    '実操作後の選択状態を検査してください');
  assert.match(operation, /!zipOtherChoiceInput\?\.checked/u,
    'radio groupで同時選択が起きないことを検査してください');
});
