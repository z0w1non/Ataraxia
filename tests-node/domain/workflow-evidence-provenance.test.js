import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorkflowEvidenceProvenance } from '../../src/domain/workflow-evidence-provenance.js';

test('根拠の由来はモデルの自己申告を信用せず外部資料と推測を分離する', () => {
  const provenance = getWorkflowEvidenceProvenance([{ phase: 'Research', role: 'researcher', status: 'complete',
    result: { source: 'user_instruction', text: '秘密本文' }, workspace_reference_evidence: [
      { reference_id: 'a'.repeat(64), path: 'secret.txt' }, { reference_id: 'invalid' },
    ] }, { phase: 'Failed', status: 'failed', result: { text: '未確認' } }]);
  assert.deepEqual(provenance, [
    { kind: 'user_instruction', source: 'current_request' },
    { kind: 'model_inference', source: 'Research' },
    { kind: 'external_reference', source: 'a'.repeat(64) },
  ]);
  assert.doesNotMatch(JSON.stringify(provenance), /秘密本文|secret\.txt|未確認/);
});

test('長い履歴の出典一覧は欠落を明示し入力上限を抑える', () => {
  const history = Array.from({ length: 300 }, (_, index) => ({ phase: `Stage${index}`, status: 'complete' }));
  const sources = getWorkflowEvidenceProvenance(history);
  assert.ok(sources.length <= 128);
  assert.deepEqual(sources.at(-1), { kind: 'unknown', source: 'omitted_sources' });
});

test('前の依頼の推測と外部資料を現在の依頼の根拠から区別する', () => {
  const history = [
    { phase: 'Previous', status: 'complete', workspace_reference_evidence: [{ reference_id: 'a'.repeat(64) }] },
    { phase: 'Current', status: 'complete', workspace_reference_evidence: [{ reference_id: 'b'.repeat(64) }] },
  ];
  assert.deepEqual(getWorkflowEvidenceProvenance(history, { Previous: {}, Current: {}, Unknown: {} }, 1), [
    { kind: 'user_instruction', source: 'current_request' },
    { kind: 'historical_model_inference', source: 'Previous' },
    { kind: 'historical_external_reference', source: 'a'.repeat(64) },
    { kind: 'model_inference', source: 'Current' },
    { kind: 'external_reference', source: 'b'.repeat(64) },
    { kind: 'unknown', source: 'Unknown' },
  ]);
  assert.throws(() => getWorkflowEvidenceProvenance(history, {}, 3), /history/u);
});

