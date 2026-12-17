import test from 'node:test';
import assert from 'node:assert/strict';
import { getVerificationCriteria, checkVerificationEvidence } from '../../src/domain/verification-criteria.js';
import { createVerifierOutputSchema, normalizeVerifierCriterionEvidence } from '../../src/domain/verifier-output-schema.js';
import { assertJsonSchema } from '../../src/domain/json-schema-validation.js';

test('英語の複数文と箇条書きの制約を独立した検証条件にしパスと引用を保持する', () => {
  const task = { goal: 'Write report.md. Include sources! Use "A. B" as the title.',
    constraints: ['Requirements:\n- Keep 3.14 unchanged.\n- Do not run commands.'] };
  assert.deepEqual(getVerificationCriteria([], task).map(({ description }) => description), [
    'Write report.md.', 'Include sources!', 'Use "A. B" as the title.',
    'Requirements:', 'Keep 3.14 unchanged.', 'Do not run commands.',
  ]);
});

test('略語・URL・引用内の箇条書きと折り返し行は分割しない', () => {
  const goal = 'Ask Dr. Smith to check https://example.test/a.md. Include e.g. examples.\n'
    + '1. Keep `a. B` intact.\n2. Preserve "text\n- quoted" and\n  wrapped lines.';
  assert.deepEqual(getVerificationCriteria([], { goal }).map(({ description }) => description), [
    'Ask Dr. Smith to check https://example.test/a.md.', 'Include e.g. examples.',
    'Keep `a. B` intact.', 'Preserve "text\n- quoted" and\n  wrapped lines.',
  ]);
});

test('Verifierの構造化応答は各基準の根拠を一度ずつ要求し既存の証拠形式に変換する', () => {
  const base = { type: 'object', required: ['evidence'], properties: {
    evidence: { type: 'array', items: { type: 'string' } },
  }, additionalProperties: false };
  const criteria = [{ id: 'plan-criterion-1', description: '計画' }, { id: 'request-criterion-1', description: '依頼' }];
  const schema = createVerifierOutputSchema(base, criteria);
  const response = { evidence: { 'plan-criterion-1': '計画を確認', 'request-criterion-1': '成果物を確認' } };
  assert.doesNotThrow(() => assertJsonSchema(response, schema));
  assert.throws(() => assertJsonSchema({ evidence: { 'plan-criterion-1': '計画を確認' } }, schema));
  const normalized = normalizeVerifierCriterionEvidence(response);
  assert.doesNotThrow(() => assertJsonSchema(normalized, base));
  assert.deepEqual(checkVerificationEvidence(criteria, normalized.evidence), []);
  assert.throws(() => createVerifierOutputSchema(base, [criteria[0], criteria[0]]));
  assert.equal(createVerifierOutputSchema(base, []), base);
});

test('構造化証拠に同じIDが付いていても重複させず、別IDは拒否する', () => {
  assert.deepEqual(normalizeVerifierCriterionEvidence({ evidence: {
    'request-criterion-1': '[request-criterion-1] inspected file',
  } }).evidence, ['[request-criterion-1] inspected file']);
  assert.throws(() => normalizeVerifierCriterionEvidence({ evidence: {
    'request-criterion-1': '[request-criterion-2] inspected another file',
  } }), /criterion ID/u);
});

test('複数文の依頼は各文を独立した検証条件として保持する', () => {
  const task = { goal: '計画書 brief.md を作成してください。互換性と運用影響を評価してください。実装資料がないことを明記してください。',
    constraints: ['外部コマンドは禁止。'] };
  const criteria = getVerificationCriteria([{ role: 'core', status: 'complete' }], task);
  assert.deepEqual(criteria.map((entry) => entry.description), [
    '計画書 brief.md を作成してください。', '互換性と運用影響を評価してください。',
    '実装資料がないことを明記してください。', '外部コマンドは禁止。',
  ]);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] brief.md exists']),
    ['request-criterion-2', 'request-criterion-3', 'request-criterion-4']);
});

test('引用内の句点とインラインコードを分割せず原文を保持する', () => {
  const goal = '「変更する。確認する。」を引用してください。`a。b` を保持してください。';
  assert.deepEqual(getVerificationCriteria([], { goal }).map(({ description }) => description), [
    '「変更する。確認する。」を引用してください。', '`a。b` を保持してください。',
  ]);
});

test('uses the latest completed planner in the current request and assigns stable criterion IDs', () => {
  const history = [
    { role: 'planner', status: 'complete', result: { success_criteria: ['old'] } },
    { role: 'core', status: 'complete' },
    { role: 'planner', status: 'complete', result: { success_criteria: ['File exists', 'Tests pass'] } },
    { role: 'planner', status: 'failed', result: { success_criteria: ['failed'] } },
  ];
  assert.deepEqual(getVerificationCriteria(history), [
    { id: 'plan-criterion-1', description: 'File exists' },
    { id: 'plan-criterion-2', description: 'Tests pass' },
  ]);
  assert.deepEqual(getVerificationCriteria([...history, { role: 'core', status: 'complete' }]), []);
});

test('requires one nonempty evidence entry per criterion and rejects duplicate or unknown IDs', () => {
  const criteria = [{ id: 'plan-criterion-1', description: 'Exists' }, { id: 'plan-criterion-2', description: 'Passes' }];
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] a.md exists', '[plan-criterion-2] test exit 0']), []);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] exists', '[plan-criterion-1] duplicate',
    '[plan-criterion-2]  ', '[plan-criterion-3] unknown']), ['plan-criterion-1', 'plan-criterion-2', 'plan-criterion-3']);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] exists', '[plan-criterion-1] ',
    '[plan-criterion-2] passes']), ['plan-criterion-1']);
});

test('基準IDのない証拠や文字列以外の証拠が混在する場合も拒否する', () => {
  const criteria = [{ id: 'plan-criterion-1', description: 'Exists' }];
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] a.md exists', 'all checks passed']),
    ['invalid-evidence']);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] a.md exists', null]),
    ['invalid-evidence']);
});

test('requires evidence for the request and explicit constraints when the current workflow has no planner', () => {
  const task = { goal: 'Write a report', constraints: ['Include sources', 'Use Japanese'] };
  const criteria = getVerificationCriteria([{ role: 'core', status: 'complete' }], task);
  assert.deepEqual(criteria, [
    { id: 'request-criterion-1', description: 'Write a report' },
    { id: 'request-criterion-2', description: 'Include sources' },
    { id: 'request-criterion-3', description: 'Use Japanese' },
  ]);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] report.md exists']),
    ['request-criterion-2', 'request-criterion-3']);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] report.md exists',
    '[request-criterion-2] source section present', '[request-criterion-3] Japanese text']), []);
});

test('Plannerが条件を省略しても依頼と明示制約を検証対象に残す', () => {
  const history = [{ role: 'core', status: 'complete' },
    { role: 'planner', status: 'complete', result: { success_criteria: ['Report exists'] } }];
  const criteria = getVerificationCriteria(history, { goal: 'Write a report', constraints: ['Include sources', 'Use Japanese'] });
  assert.deepEqual(criteria, [
    { id: 'plan-criterion-1', description: 'Report exists' },
    { id: 'request-criterion-1', description: 'Write a report' },
    { id: 'request-criterion-2', description: 'Include sources' },
    { id: 'request-criterion-3', description: 'Use Japanese' },
  ]);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] report exists']),
    ['request-criterion-1', 'request-criterion-2', 'request-criterion-3']);
});
