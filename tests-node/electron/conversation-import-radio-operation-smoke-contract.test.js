import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function readImportSmokeSources() {
  return (await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-conversation-import.js', import.meta.url), 'utf8'),
  ])).join('\n');
}

test('会話取込の保存と候補選択は表示版と非表示版で共通検査する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectConversationImports\.toString\(\)/gu) ?? []).length >= 2);
  assert.match(runner, /conversationImports\?\.passed/u);
});

test('会話取込smokeはradioのchecked値を直書きせず実コントロールを操作する', async () => {
  const source = await readImportSmokeSources();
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

test('アーカイブ済み会話の取込結果は通常一覧buttonではなく保存sessionから確認する', async () => {
  const source = await readImportSmokeSources();
  const start = source.indexOf('const importedSessionDeadline = Date.now() + 5000;');
  const end = source.indexOf('const sillyTavernJsonlImportButton', start);
  assert.ok(start >= 0 && end > start, 'Open WebUIの取込直後に保存Sessionを確認してください');
  const flow = source.slice(start, end);
  assert.match(flow, /window\.ataraxia\.sessions\.list\(projectName\)/u,
    'archived:trueのSessionは通常一覧に表示されないため、保存済みSessionの一覧から確認してください');
  assert.match(flow, /\.find\(\(session\) => session\.title === 'Imported smoke' && session\.archived === true\)/u,
    'タイトルとarchived flagを保存metadataから照合してください');
  assert.match(flow, /importedSessionAbsentFromActiveList/u,
    'archived sessionがproject通常一覧から除外されていることも確認してください');
  assert.doesNotMatch(flow, /const importedSessionButton = \[\.\.\.\(branchRow\?\.querySelectorAll/u,
    '通常Sessionボタンへの出現をarchive済みimportの成立条件にしないでください');
});

test('SillyTavern JSONLをprojectの会話import画面から保存し読戻す', async () => {
  const source = await readImportSmokeSources();
  assert.ok(source.includes("format: 'jsonl', content: [JSON.stringify({ user_name: 'Smoke User', character_name: 'Smoke Character' })"),
    '合成SillyTavern JSONL入力をconversation import file adapterへ追加してください');
  assert.ok(source.includes('const sillyTavernJsonlImportButton = branchRow?.querySelector'),
    'Projectの会話import操作からJSONL fixtureを処理してください');
  assert.ok(source.includes('sillyTavernJsonlImportedAndReadBack'),
    '保存status、Session、entry、active swipeの読戻しをGUI gateへ含めてください');
  assert.match(source, /response_candidates\[1\]\?\.response_text\s*===\s*'Synthetic selected swipe'/u,
    'response候補の契約フィールドresponse_textでactive swipeを照合してください');
  assert.match(source, /active_candidate_id\s*===\s*'import-00001-01'/u,
    'SillyTavern JSONLのassistantメッセージ位置に対応するactive swipe IDを照合してください');
});

test('Ataraxia JSONLをprojectの会話import画面から保存し読戻す', async () => {
  const source = await readImportSmokeSources();
  assert.ok(source.includes("format: 'jsonl', content: [JSON.stringify({ schema_version: 1, artifact_type: 'ataraxia_conversation_export',"),
    'Ataraxia JSONL export fixtureをconversation import adapterへ追加してください');
  assert.ok(source.includes('const ataraxiaJsonlImportButton = branchRow?.querySelector'),
    'Projectの会話import操作からAtaraxia JSONL fixtureを取り込んでください');
  assert.ok(source.includes("source_format === 'ataraxia_jsonl'"),
    'Ataraxia JSONLの保存metadataを読戻しgateへ含めてください');
  assert.ok(source.includes("'Synthetic Ataraxia JSONL question|Synthetic Ataraxia JSONL answer'"),
    'export済みuser entryとReporter結果の本文を読戻してください');
  assert.ok(source.includes("entry_id: '10000000-0000-4000-8000-000000000001'"),
    'Ataraxia JSONL export fixtureのentry IDを保存形式のUUIDにしてください');
});

test('LibreChat recursive JSONをproject import画面から保存し選択枝を読戻す', async () => {
  const source = await readImportSmokeSources();
  assert.ok(source.includes("conversationId: 'libre-chat-smoke', title: 'LibreChat GUI smoke', recursive: true"),
    '分岐を持つ合成LibreChat exportをconversation import adapterへ追加してください');
  assert.ok(source.includes('const libreChatJsonImportButton = branchRow?.querySelector'),
    'Projectの会話import画面からLibreChat fixtureを処理してください');
  assert.ok(source.includes("source_format === 'librechat_json'"),
    'LibreChat形式metadataを永続読戻しgateへ含めてください');
  assert.ok(source.includes("omitted_branch_count === 1"),
    '非選択branchを一つ除外した根拠を保存metadataから確認してください');
  assert.ok(source.includes("'Synthetic LibreChat question|Synthetic LibreChat selected answer'"),
    'recursive JSONの選択leafまでの本文を読戻してください');
});

test('GUI smokeのChatGPT ZIP importはElectron picker APIと実file readerを通る', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(source, /const conversationImportDialog = isGuiSmokeMode\(\) \? \{[\s\S]*?showOpenDialog:[\s\S]*?ATARAXIA_SMOKE_CHATGPT_ZIP/u,
    'OSのダイアログを自動操作せず、smoke専用Electron Dialog API応答を注入してください');
  assert.equal((source.match(/viaDialog: true/gu) ?? []).length, 2,
    '取消と選択の両GUI経路でopen-file API branchを通してください');
  assert.match(source, /dialog: conversationImportDialog, fileSystem, getMainWindow: \(\) => mainWindow/u,
    '会話import adapterへsmoke用Dialog APIと実filesystem readerを渡してください');
});
