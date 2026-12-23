import test from 'node:test';
import assert from 'node:assert/strict';
import { createStructuredStateApplication } from '../../src/application/structured-state-application.js';
import { createStructuredState } from '../../src/domain/structured-state.js';

const definition = { id: 'progress', name: '進捗', description: '', schema: { type: 'integer', minimum: 0, maximum: 100 }, initial_value: 0 };
function fixture() {
  let catalog = { schema_version: 1, definitions: [definition] };
  const sessions = new Map([['a/one', createStructuredState()], ['a/two', createStructuredState()], ['b/one', createStructuredState()]]);
  const receipts = new Map();
  const key = (p, s) => p + '/' + s;
  const app = createStructuredStateApplication({
    loadCatalog: async () => structuredClone(catalog),
    saveCatalog: async (value) => { catalog = structuredClone(value); },
    getSession: async (p, s) => { if (!sessions.has(key(p, s))) throw new Error('missing'); return structuredClone(sessions.get(key(p, s))); },
    mutateSession: async (p, s, mutate) => {
      const k = key(p, s); if (!sessions.has(k)) throw new Error('missing');
      const next = mutate(structuredClone(sessions.get(k)), receipts.get(k));
      if (next.receipt) receipts.set(k, next.receipt);
      sessions.set(k, structuredClone(next.state)); return structuredClone(next.state);
    },
  });
  return { app, sessions };
}

test('共有定義とセッション値を分離し、版競合と未選択更新を拒否する', async () => {
  const { app } = fixture();
  await app.select('a', 'one', ['progress'], 0);
  await app.edit('a', 'one', { progress: 40 }, 1);
  await assert.rejects(app.edit('a', 'one', { progress: 50 }, 1), { code: 'STRUCTURED_STATE_STALE' });
  await assert.rejects(app.edit('a', 'two', { progress: 50 }, 0));
  assert.equal((await app.get('a', 'one')).state.values.progress, 40);
  assert.deepEqual((await app.get('b', 'one')).state.values, {});
});

test('ワークフロー提案は対象と版を検査し同じ実行の再適用を拒否する', async () => {
  const { app } = fixture();
  await app.select('a', 'one', ['progress'], 0);
  const snapshot = await app.forWorkflow('a', 'one');
  assert.deepEqual(snapshot.definitions.map((item) => item.id), ['progress']);
  const proposal = { ...snapshot, run_id: 'run-1', changes: { progress: 75 } };
  await app.applyWorkflow('a', 'one', proposal);
  await assert.rejects(app.applyWorkflow('a', 'one', proposal), { code: 'STRUCTURED_STATE_STALE' });
  await assert.rejects(app.applyWorkflow('a', 'two', proposal));
  assert.equal((await app.get('a', 'one')).state.values.progress, 75);
});

test('定義削除は値を保持し、未選択としてワークフローへ渡さない', async () => {
  const { app } = fixture();
  await app.select('a', 'one', ['progress'], 0);
  await app.saveCatalog({ schema_version: 1, definitions: [] }, { schema_version: 1, definitions: [definition] });
  const result = await app.get('a', 'one');
  assert.deepEqual(result.incompatible, ['progress']);
  assert.equal(result.state.values.progress, 0);
  assert.deepEqual((await app.forWorkflow('a', 'one')).definitions, []);
});

test('選択と明示編集は一括で保存し不正値では選択も変えない', async () => {
  const { app } = fixture();
  await assert.rejects(app.configure('a', 'one', ['progress'], { progress: 101 }, 0));
  assert.deepEqual((await app.get('a', 'one')).state.selected_ids, []);
  const saved = await app.configure('a', 'one', ['progress'], { progress: 30 }, 0);
  assert.equal(saved.values.progress, 30);
});
