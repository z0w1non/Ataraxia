import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const markup = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');

test('個人メモリGUI smokeは種類・分類pathを絞り込み、0件時に古い候補を無効化する', () => {
  const flow = source.match(/const memoryInitialResultsDeadline[\s\S]*?const personalMemoryInsertedWithoutSending/u)?.[0] ?? '';
  assert.match(flow, /__ataraxiaGuiSmokeSetValue\('#personal-memory-search-type', 'user'\)/u,
    '種類フィルターを実UIで切り替えてください');
  assert.match(flow, /__ataraxiaGuiSmokeSetValue\('#personal-memory-search-path', 'writing\/ataraxia'\)/u,
    '分類pathフィルターを実UIで切り替えてください');
  assert.match(flow, /personalMemoryTypeFilterApplied/u,
    '種類検索がuser候補だけを返すことを結果IDで確認してください');
  assert.match(flow, /personalMemoryEmptyFilterRejected/u,
    '0件検索時に候補が消え、挿入buttonが無効になることを確認してください');
  assert.match(flow, /personalMemoryPathFilterApplied/u,
    '分類path検索が一致するcontext候補だけを返すことを確認してください');
  assert.match(flow, /personalMemoryCombinedFilterApplied/u,
    '検索語・種類・分類pathの組合せが目的の候補へ絞ることを確認してください');
  const resultSelect = markup.match(/<select\b(?=[^>]*\bid="personal-memory-result-select")[^>]*>/u)?.[0] ?? '';
  assert.ok(resultSelect, '個人メモリの候補selectが存在してください');
  assert.doesNotMatch(resultSelect, /\srequired(?:\s|>|$)/u,
    '候補0件でも検索フォームを再送信できるよう、挿入候補を検索formのrequired検証へ結び付けないでください');
  const waitStart = flow.indexOf('const memoryEmptyFilterDeadline');
  const wait = flow.slice(waitStart, flow.indexOf('const personalMemoryEmptyFilterRejected', waitStart));
  assert.ok(waitStart >= 0 && wait.includes('guiBooleanWaitExpression') && wait.includes('memoryEmptyFilterDeadline - Date.now()'),
    '期限付き状態待機で検索結果の確定を確認してください');
  assert.ok(wait.includes('一致する個人メモリがありません。'), '検索中の一時的な空一覧を検索完了と見なさないでください');
});

test('入力源の解除は狭幅200%で実キーから確認し表示状態を復元する', () => {
  const probe = source.slice(source.indexOf('const draftSourceLayoutBounds'), source.indexOf('const sessionManagementProbe'));
  assert.ok(probe.includes('setZoomFactor(2)') && probe.includes('setSize(1024, 720)'));
  assert.ok(probe.includes("sendInputEvent({ type: 'keyDown', keyCode: 'ENTER' })"));
  assert.ok(probe.includes('finally') && probe.includes('setZoomFactor(draftSourceLayoutZoom)'));
});
