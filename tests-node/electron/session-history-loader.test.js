import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSessionHistoryLoader } from '../../src/electron/session-history-loader.js';

test('GUI検証は履歴読込完了を待って会話操作を開始する', async () => {
  const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const smoke = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(renderer, /conversationList\.setAttribute\('aria-busy', String\(loading\)\)/u);
  assert.match(smoke, /followUpSessionSwitchGate[\s\S]*?conversation-entries'\)\.getAttribute\('aria-busy'\) === 'false'/u);
  assert.match(smoke, /restoredSelectionDeadline[\s\S]{0,600}conversation-entries'\)\.getAttribute\('aria-busy'\) !== 'false'/u);
});

test('切替時に旧履歴を消し、古い取得結果を新しい会話へ表示しない', async () => {
  const rendered = [];
  const loading = [];
  const loader = createSessionHistoryLoader({ render: (value) => rendered.push(value), setLoading: (value) => loading.push(value) });
  let resolveOld;
  const old = loader.begin();
  const oldResult = loader.load(old, () => new Promise((resolve) => { resolveOld = resolve; }), () => true);
  const current = loader.begin();
  const result = await loader.load(current, async () => ({ entries: ['new'] }), () => true);
  resolveOld({ entries: ['old'] });
  assert.equal(await oldResult, 'superseded');
  assert.equal(result, 'loaded');
  assert.deepEqual(rendered, [{ entries: [] }, { entries: [] }, { entries: ['new'] }]);
  assert.deepEqual(loading, [true, true, false]);
  assert.equal(loader.isLoading(), false);
});

test('履歴取得失敗は空表示を保ち、現行の切替だけを完了する', async () => {
  const rendered = [];
  const loading = [];
  const loader = createSessionHistoryLoader({ render: (value) => rendered.push(value), setLoading: (value) => loading.push(value) });
  const token = loader.begin();
  assert.equal(loader.isLoading(), true);
  assert.equal(await loader.load(token, async () => { throw new Error('unavailable'); }, () => true), 'failed');
  assert.deepEqual(rendered, [{ entries: [] }]);
  assert.deepEqual(loading, [true, false]);
});

test('選択が無効になった取得結果は描画も解除もしない', async () => {
  const rendered = [];
  const loading = [];
  const loader = createSessionHistoryLoader({ render: (value) => rendered.push(value), setLoading: (value) => loading.push(value) });
  const token = loader.begin();
  assert.equal(await loader.load(token, async () => ({ entries: ['old'] }), () => false), 'superseded');
  assert.deepEqual(rendered, [{ entries: [] }]);
  assert.deepEqual(loading, [true]);
});

test('選択を破棄すると読込状態を解除し、遅れた応答を無視する', async () => {
  const rendered = [];
  const loading = [];
  const loader = createSessionHistoryLoader({ render: (value) => rendered.push(value), setLoading: (value) => loading.push(value) });
  let resolve;
  const token = loader.begin();
  const request = loader.load(token, () => new Promise((accept) => { resolve = accept; }), () => true);
  loader.cancel();
  resolve({ entries: ['deleted'] });
  assert.equal(await request, 'superseded');
  assert.equal(loader.isLoading(), false);
  assert.deepEqual(loading, [true, false]);
  assert.deepEqual(rendered, [{ entries: [] }]);
});
