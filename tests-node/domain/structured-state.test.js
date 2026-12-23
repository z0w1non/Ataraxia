import test from 'node:test';
import assert from 'node:assert/strict';
import { createStructuredState, validateStructuredStateCatalog, selectStructuredStates,
  updateStructuredStateValues, inspectStructuredStateCompatibility, findStructuredStateDefinitionImpacts } from '../../src/domain/structured-state.js';

const catalog = { schema_version: 1, definitions: [
  { id: 'progress', name: '進捗', description: '', schema: { type: 'object', properties: {
    percent: { type: 'number', minimum: 0, maximum: 100 },
    notes: { type: 'array', items: { type: 'string', maxLength: 20 } },
    ready: { type: 'boolean' },
  }, required: ['percent', 'notes', 'ready'], additionalProperties: false },
  initial_value: { percent: 0, notes: [], ready: false } },
  { id: 'score', name: '評価', description: '', schema: { type: 'integer', minimum: 0 }, initial_value: 0 },
] };

test('共有定義は入れ子の型と制約、初期値、重複を検査する', () => {
  assert.deepEqual(validateStructuredStateCatalog(catalog), catalog);
  for (const change of [
    (x) => { x.definitions[0].initial_value.percent = 101; },
    (x) => { x.definitions[0].schema.properties.notes.items.type = 'unknown'; },
    (x) => { x.definitions[1].id = 'PROGRESS'; },
    (x) => { x.definitions[0].initial_value.extra = true; },
  ]) {
    const candidate = structuredClone(catalog); change(candidate);
    assert.throws(() => validateStructuredStateCatalog(candidate), { code: 'STRUCTURED_STATE_INVALID' });
  }
});

test('選択解除は値を保持し再選択時に復元し、セッション間で値を共有しない', () => {
  const first = selectStructuredStates(catalog, createStructuredState(), ['progress', 'score'], 0);
  const updated = updateStructuredStateValues(catalog, first, { score: 7 }, first.revision);
  const removed = selectStructuredStates(catalog, updated, [], updated.revision);
  assert.throws(() => updateStructuredStateValues(catalog, removed, { score: 9 }, removed.revision));
  const restored = selectStructuredStates(catalog, removed, ['score'], removed.revision);
  assert.equal(restored.values.score, 7);
  const other = selectStructuredStates(catalog, createStructuredState(), ['score'], 0);
  assert.equal(other.values.score, 0);
  assert.equal(first.values.score, 0);
});

test('複数更新の不正と版競合は全体を拒否し、定義変更後も既存値を保持する', () => {
  const selected = selectStructuredStates(catalog, createStructuredState(), ['progress', 'score'], 0);
  const before = structuredClone(selected);
  assert.throws(() => updateStructuredStateValues(catalog, selected, { score: 2, progress: { percent: -1 } }, selected.revision));
  assert.throws(() => updateStructuredStateValues(catalog, selected, { score: 2 }, 0), { code: 'STRUCTURED_STATE_STALE' });
  assert.deepEqual(selected, before);
  const changed = structuredClone(catalog);
  changed.definitions[1].schema.minimum = 5;
  changed.definitions[1].initial_value = 5;
  assert.deepEqual(inspectStructuredStateCompatibility(changed, selected), ['score']);
  assert.equal(selected.values.score, 0);
});

test('定義の削除と型制約の変更を影響候補として示す', () => {
  const changed = structuredClone(catalog);
  changed.definitions[0].name = '新しい名前';
  changed.definitions[1].schema.minimum = 1;
  changed.definitions[1].initial_value = 1;
  assert.deepEqual(findStructuredStateDefinitionImpacts(catalog, changed), ['score']);
  changed.definitions.shift();
  assert.deepEqual(findStructuredStateDefinitionImpacts(catalog, changed), ['progress', 'score']);
});
