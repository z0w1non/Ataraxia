import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessConversationExportFiles } from '../../src/electron/gui-smoke-conversation-export.js';

test('書き出し証拠は全形式の内容と対象セッションを要求する', () => {
  const request = 'Synthetic GUI conversation request';
  const files = {
    json: JSON.stringify({ artifact_type: 'ataraxia_conversation_export', session: { id: 's' }, conversation: { entries: [{ body: request }] } }),
    jsonl: JSON.stringify({ record_type: 'user_query', body: request }),
    training_jsonl: JSON.stringify({ messages: [{ content: request }] }),
    text: request, markdown: request, csv: request,
  };
  assert.ok(Object.values(assessConversationExportFiles(files, 's')).every(Boolean));
  assert.equal(assessConversationExportFiles(files, 'other').json, false);
  assert.equal(assessConversationExportFiles({ ...files, csv: '' }, 's').csv, false);
});

test('可視GUI smokeはSession行から全export形式を保存し各実ファイル内容を確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const source = await readFile(new URL('../../src/electron/gui-smoke-conversation-export.js', import.meta.url), 'utf8');
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectConversationExport\.toString\(\)/gu) ?? []).length >= 2);
  assert.match(runner, /conversationExport\?\.passed/u);
  assert.ok(/const exportSaveFormats\s*=\s*\[\s*\['json',\s*'json'\][\s\S]{0,240}\['csv',\s*'csv'\],?\s*\]/u.test(source),
    'JSONからCSVまでの保存形式を一つのSession行操作列で扱ってください');
  assert.ok(/data-export-action="save"/u.test(source)
    && /conversationExportSaveFileResults\.every\(\(item\)\s*=>\s*item\.saved\s*&&\s*item\.fileExists\s*&&\s*item\.contentMatchesSession\)/u.test(main),
    '各形式の保存ボタン結果をすべてsmoke合否へ反映してください');
  assert.ok(/waitForDom\(\(\) => saveButton && !saveButton\.disabled/u.test(source)
    && /waitForDom\(\(\) => saveCancelButton && !saveCancelButton\.disabled/u.test(source),
    'statusの更新後に保存操作が再有効化する状態を待ってから連続操作してください');
  assert.match(source, /for \(const \[format, label\] of exportFormats\) \{\s*const exportButton = findSessionRow\(\)/u,
    '行が再描画された後も現在のコピー操作を取得してください');
  assert.ok(/conversationExportSaveFileResults/u.test(main)
    && /exportFileContentsByFormat/u.test(main)
    && /Synthetic GUI conversation request/u.test(source),
  '成功通知だけでなく形式ごとに読戻した実ファイル内容を合格条件へ含めてください');
  assert.ok(/const destination\s*=\s*nodePaths\.join\(getGuiSmokeDirectory\(\),\s*`\$\{format\}-\$\{fileName\}`\)/u.test(main)
    && /if\s*\(cancelled\)\s*\{[\s\S]{0,350}return null;/u.test(main),
    '同じ拡張子を持つexport形式もsmoke専用の別ファイルとして保存してください');
});
