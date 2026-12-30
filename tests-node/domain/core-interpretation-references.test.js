import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCoreInterpretationReferences, validateRequestInterpretation } from '../../src/domain/request-interpretation.js';

test('空の親項目を参照する派生項目だけを除去する', () => {
  const value = { modes: ['work'], generation_style: 'precise', evaluation_items: [], failure_handling_items: ['missing'],
    artifact: { headings: [], require_order: false, max_lines: 0, bullet_labels: [], bullet_count: 0,
      bullets_per_heading: 0, actions: [], unknowns_heading: '不明点', forbidden_paths: [], independent_headings: ['不明点'] } };
  const normalized = normalizeCoreInterpretationReferences(value);
  assert.deepEqual(normalized.failure_handling_items, []);
  assert.equal(normalized.artifact.unknowns_heading, '');
  assert.deepEqual(normalized.artifact.independent_headings, []);
  assert.doesNotThrow(() => validateRequestInterpretation(normalized));
  assert.equal(value.artifact.unknowns_heading, '不明点');
  const conflicting = { ...value, evaluation_items: ['check'], artifact: { ...value.artifact, headings: ['result'] } };
  assert.equal(normalizeCoreInterpretationReferences(conflicting), conflicting);
  assert.throws(() => validateRequestInterpretation(conflicting), /failure_handling_items/u);
});

test('省略された親一覧は派生項目から復元する', () => {
  const value = { modes: ['work'], generation_style: 'precise', failure_handling_items: ['check'] };
  const normalized = normalizeCoreInterpretationReferences(value);
  assert.deepEqual(normalized.evaluation_items, ['check']);
  assert.deepEqual(normalized.failure_handling_items, ['check']);
  assert.doesNotThrow(() => validateRequestInterpretation(normalized));
  assert.deepEqual(value.failure_handling_items, ['check']);
});

test('省略時の復元は重複を除き、不正な値と上限超過は検証に残す', () => {
  const base = { modes: ['work'], generation_style: 'precise' };
  const normalized = normalizeCoreInterpretationReferences({ ...base, failure_handling_items: ['a', 'a', 'b'] });
  assert.deepEqual(normalized.evaluation_items, ['a', 'b']);
  for (const failure_handling_items of [[42], [''], Array(33).fill('a')]) {
    const value = { ...base, failure_handling_items };
    assert.equal(normalizeCoreInterpretationReferences(value), value);
    assert.throws(() => validateRequestInterpretation(value));
  }
});
