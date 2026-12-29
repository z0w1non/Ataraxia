import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectMediaTools, createGuiSmokeMediaStatusTranslations } from '../../src/electron/gui-smoke-media.js';

test('メディア状態の検査は翻訳済み期待値を受け取り曖昧な英文を使用しない', () => {
  const source = inspectMediaTools.toString();
  assert.match(source, /mediaStatusTranslations/u);
  assert.doesNotMatch(source, /status\.includes\('review'\)|Review and edit the transcript|文字起こし結果を確認/u);
});

test('メディア状態の期待値は翻訳欠落を拒否する', async () => {
  const json = JSON.parse((await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
  const japanese = createGuiSmokeMediaStatusTranslations('ja', {});
  const english = createGuiSmokeMediaStatusTranslations('en', json);
  assert.equal(english.result, json[japanese.result]);
  assert.equal(english.transcript, json[japanese.transcript]);
  assert.throws(() => createGuiSmokeMediaStatusTranslations('en', {}), /Missing UI translation/u);
});

test('メディアの編集・挿入・マイク取得を表示版と非表示版で検証する', async () => {
  assert.equal(typeof inspectMediaTools, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('inspectMediaTools.toString()'));
  assert.match(main, /result\.mediaTools = await mainWindow\.webContents\.executeJavaScript/u);
  assert.match(main, /!result\.mediaTools\?\.passed/u);
});

test('メディア検査は非同期の日時・トークン数表示を会話送信の判定から除外する', () => {
  const source = inspectMediaTools.toString();
  assert.match(source, /querySelectorAll\('\.conversation-entry-times'\)/u);
  assert.match(source, /microphoneTranscriptDidNotSend = conversationBefore === conversationContent\(\)/u);
});
