import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createDevelopmentCheckpoint, assessDevelopmentCheckpoint, extractDevelopmentPlanEvidence } from '../../scripts/development-checkpoint.js';

const environment = { node: 'v22.15.0', platform: 'win32', arch: 'x64' };
const originalHash = createHash('sha256').update('original').digest('hex');
const record = { id: '00000000-0000-4000-8000-000000000000', status: 'passed',
  context: { suite: 'all:regular', test_definitions_stable: true, test_files_complete: true, test_definitions_sha256: 'a'.repeat(64),
    source_evidence_stable: true, source_evidence: { 'src/domain/a.js': originalHash } },
  files: [{ file: 'tests-node/domain/a.test.js', complete: true, passed: true, count: 2, skipped: 0, sha256: originalHash }] };
const input = { files: ['src/domain/a.js', 'tests-node/domain/a.test.js'], items: ['DEV-123'], planStates: { 'DEV-123': '実施中' }, records: [record], environment,
  planEvidence: { 'DEV-123': 'a'.repeat(64) },
  read: async () => 'original' };

test('拡張桁の計画IDを引き継ぎ、短いIDとの変更を独立して検出する', async () => {
  const source = '| DEV-1000 | 実施中 | 条件A |\n| DEV-100 | 完了 | 条件B |';
  const evidence = extractDevelopmentPlanEvidence(source);
  assert.ok(evidence['DEV-1000']);
  assert.ok(evidence['DEV-100']);
  const options = { ...input, items: ['DEV-1000'], planStates: { 'DEV-1000': '実施中' }, planEvidence: evidence };
  const checkpoint = await createDevelopmentCheckpoint({ ...options, recordId: record.id });
  assert.equal((await assessDevelopmentCheckpoint(checkpoint, options)).status, 'unchanged');
  const changed = extractDevelopmentPlanEvidence(source.replace('条件A', '条件C'));
  assert.deepEqual((await assessDevelopmentCheckpoint(checkpoint, { ...options, planEvidence: changed })).changed_items, ['DEV-1000']);
  assert.equal(evidence['DEV-100'], changed['DEV-100']);
});

test('同じ計画状態でも受け入れ条件や依存の変更を引き継ぎ時に検出する', async () => {
  const original = '| DEV-123 | 実施中 |\n| DEV-123 | 検出能力を維持する |\n| DEV-123 | DEV-122 |';
  const changed = original.replace('検出能力を維持する', '検出能力を確認する');
  const a = extractDevelopmentPlanEvidence(original), b = extractDevelopmentPlanEvidence(changed);
  assert.notEqual(a['DEV-123'], b['DEV-123']);
  const checkpoint = await createDevelopmentCheckpoint({ ...input, planEvidence: a, recordId: record.id });
  const result = await assessDevelopmentCheckpoint(checkpoint, { ...input, planEvidence: b });
  assert.equal(result.status, 'review');
  assert.deepEqual(result.changed_items, ['DEV-123']);
  assert.deepEqual(result.revalidation_paths, input.files);
  assert.equal((await assessDevelopmentCheckpoint(checkpoint, { ...input, planEvidence: {} })).status, 'review');
});

test('引き継ぎは内容と環境と既存証拠を照合し成功を新規生成しない', async () => {
  const checkpoint = await createDevelopmentCheckpoint({ ...input, recordId: record.id });
  assert.equal((await assessDevelopmentCheckpoint(checkpoint, input)).status, 'unchanged');
  const changed = await assessDevelopmentCheckpoint(checkpoint, { ...input, read: async (file) => file.startsWith('src/') ? 'changed' : 'original' });
  assert.equal(changed.status, 'review');
  assert.deepEqual(changed.changed_files, ['src/domain/a.js']);
  assert.equal((await assessDevelopmentCheckpoint(checkpoint, { ...input, environment: { ...environment, arch: 'arm64' } })).status, 'review');
  assert.equal((await assessDevelopmentCheckpoint(checkpoint, { ...input, records: [] })).status, 'review');
  const uncovered = await createDevelopmentCheckpoint({ ...input, records: [{ ...record, files: [] }], recordId: record.id });
  assert.equal((await assessDevelopmentCheckpoint(uncovered, { ...input, records: [{ ...record, files: [] }] })).status, 'review');
  const staleRecord = { ...record, files: [{ ...record.files[0], sha256: 'b'.repeat(64) }] };
  const stale = await createDevelopmentCheckpoint({ ...input, records: [staleRecord], recordId: record.id });
  assert.equal((await assessDevelopmentCheckpoint(stale, { ...input, records: [staleRecord] })).test_scope_matches, false);
  const partial = { ...record, context: { ...record.context, test_files_complete: false } };
  const partialCheckpoint = await createDevelopmentCheckpoint({ ...input, records: [partial], recordId: record.id });
  assert.equal((await assessDevelopmentCheckpoint(partialCheckpoint, { ...input, records: [partial] })).status, 'review');
  const partialFile = { ...record, files: [{ ...record.files[0], complete: false }] };
  const partialFileCheckpoint = await createDevelopmentCheckpoint({ ...input, records: [partialFile], recordId: record.id });
  assert.equal((await assessDevelopmentCheckpoint(partialFileCheckpoint, { ...input, records: [partialFile] })).status, 'review');
  const unbound = { ...record, context: { ...record.context, source_evidence: {} } };
  const unboundCheckpoint = await createDevelopmentCheckpoint({ ...input, records: [unbound], recordId: record.id });
  assert.equal((await assessDevelopmentCheckpoint(unboundCheckpoint, { ...input, records: [unbound] })).source_scope_matches, false);
  assert.equal((await assessDevelopmentCheckpoint(unboundCheckpoint, { ...input, records: [unbound] })).status, 'review');
  const plan = await assessDevelopmentCheckpoint(checkpoint, { ...input, planStates: { 'DEV-123': '完了' } });
  assert.equal(plan.status, 'review');
  assert.deepEqual(plan.changed_items, ['DEV-123']);
});

test('失敗証拠と消失したファイルを再検証対象にし対象外パスを拒否する', async () => {
  const failed = { ...record, status: 'failed' };
  const checkpoint = await createDevelopmentCheckpoint({ ...input, records: [failed], recordId: record.id });
  const result = await assessDevelopmentCheckpoint(checkpoint, { ...input, records: [failed], read: async () => null });
  assert.equal(result.status, 'review');
  assert.equal(result.evidence_status, 'failed');
  assert.equal((await assessDevelopmentCheckpoint(checkpoint, { ...input, records: [failed] })).status, 'review');
  await assert.rejects(createDevelopmentCheckpoint({ ...input, files: ['projects/private.json'], recordId: record.id }));
  await assert.rejects(createDevelopmentCheckpoint({ ...input, files: ['src/../projects/private.json'], recordId: record.id }));
});
