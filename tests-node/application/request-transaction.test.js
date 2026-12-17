import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestTransaction } from '../../src/application/request-transaction.js';

function setup() {
  const files = new Map([['task', { name: 'session-a', goal: 'old' }], ['metadata', { artifact_type: 'session', id: 'session-a' }]]);
  const writes = [];
  let fail;
  const fileSystem = {
    async readUtf8Text(path) { return JSON.stringify(await this.readJson(path)); },
    async inspectPath(path) { return files.has(path) ? { isFile: true, isSymbolicLink: false } : null; },
    async readJson(path) {
      if (!files.has(path)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return structuredClone(files.get(path));
    },
    async writeJsonAtomically(path, value) {
      writes.push(path); files.set(path, structuredClone(value));
      if (fail?.(path)) throw new Error(`write failed: ${path}`);
    },
    async deleteFile(path) { files.delete(path); },
  };
  return { transaction: createRequestTransaction({ fileSystem }), files, writes, setFailure: (fn) => { fail = fn; } };
}

const paths = { task: 'task', metadata: 'metadata', conversation: 'conversation', journal: 'journal' };
const updates = { task: { name: 'session-a', goal: 'new' }, metadata: { artifact_type: 'session', id: 'session-a', updated: true },
  conversation: { schema_version: 1, artifact_type: 'conversation', entries: [] } };

test('依頼関連ファイルを記録して順に保存し、成功時だけジャーナルを除去する', async () => {
  const { transaction, files, writes } = setup();
  await transaction.commit({ sessionId: 'session-a', paths, updates });
  assert.deepEqual(writes, ['journal', 'task', 'metadata', 'conversation']);
  assert.equal(files.has('journal'), false);
  for (const key of ['task', 'metadata', 'conversation']) assert.deepEqual(files.get(key), updates[key]);
});

test('書込途中の失敗は作成済みファイルも含めて元に戻す', async () => {
  const { transaction, files, setFailure } = setup();
  let failed = false;
  setFailure((path) => path === 'conversation' && !failed && (failed = true));
  await assert.rejects(transaction.commit({ sessionId: 'session-a', paths, updates }), /write failed/u);
  assert.deepEqual([...files], [['task', { name: 'session-a', goal: 'old' }], ['metadata', { artifact_type: 'session', id: 'session-a' }]]);
});

test('補償に失敗したジャーナルは保持し、検証済みの明示復旧だけが元に戻す', async () => {
  const { transaction, files, setFailure } = setup();
  setFailure((path) => path === 'conversation' || path === 'metadata');
  await assert.rejects(transaction.commit({ sessionId: 'session-a', paths, updates }), { code: 'REQUEST_TRANSACTION_RECOVERY_REQUIRED' });
  assert.equal(files.has('journal'), true);
  setFailure(undefined);
  await assert.rejects(transaction.recover({ sessionId: 'session-b', paths }), { code: 'REQUEST_TRANSACTION_INVALID' });
  assert.equal(files.has('journal'), true);
  assert.deepEqual(await transaction.recover({ sessionId: 'session-a', paths }), { recovered: true });
  assert.deepEqual([...files], [['task', { name: 'session-a', goal: 'old' }], ['metadata', { artifact_type: 'session', id: 'session-a' }]]);
});

test('既存または不正なジャーナルを上書きせず、パスをジャーナルから取得しない', async () => {
  const { transaction, files, writes } = setup();
  files.set('journal', { schema_version: 1, session_id: 'session-a', entries: [{ slot: '../outside', existed: true, before: {} }] });
  await assert.rejects(transaction.commit({ sessionId: 'session-a', paths, updates }), { code: 'REQUEST_TRANSACTION_RECOVERY_REQUIRED' });
  await assert.rejects(transaction.recover({ sessionId: 'session-a', paths }), { code: 'REQUEST_TRANSACTION_INVALID' });
  assert.deepEqual(writes, []);
});

test('復旧時に別の変更を検出したら全ファイルを保持する', async () => {
  const { transaction, files, setFailure, writes } = setup();
  setFailure((path) => path === 'conversation' || path === 'metadata');
  await assert.rejects(transaction.commit({ sessionId: 'session-a', paths, updates }), { code: 'REQUEST_TRANSACTION_RECOVERY_REQUIRED' });
  setFailure(undefined);
  files.set('task', { name: 'session-a', goal: '別の変更' });
  const before = structuredClone([...files]);
  const writeCount = writes.length;
  await assert.rejects(transaction.recover({ sessionId: 'session-a', paths }), { code: 'REQUEST_TRANSACTION_CONFLICT' });
  assert.deepEqual([...files], before);
  assert.equal(writes.length, writeCount);
});
