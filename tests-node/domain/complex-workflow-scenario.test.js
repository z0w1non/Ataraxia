import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { evaluateComplexWorkflow, complexScenarios } from '../support/complex-workflow-scenario.js';
import { createCoreWorkflowMeasurementArtifact } from '../support/core-workflow-live-measurement.js';

function fixture(id = 'migration') {
  const scenario = complexScenarios[id];
  const sections = id === 'migration'
    ? ['パスワードからパスキーへ段階移行し互換性、既存データ、依存関係、利用者と運用への影響を確認する。',
      '障害時は旧認証へ復旧する。', '登録とログインの成功を確認する。', '実装資料がないため端末対応を要確認。']
    : ['提案: CSVとJSON Linesの互換性を確認する。', '提案: 空行、不正行、重複を検証する。',
      '提案: 段階移行する。', '実装資料がないため仕様を要確認。'];
  const content = scenario.headings.map((heading, index) =>
    `## ${heading}\n- ${sections[index]}`).join('\n');
  const artifact = { path: scenario.path, content, encoding: 'utf-8',
    sha256: createHash('sha256').update(content).digest('hex'), byte_length: Buffer.byteLength(content) };
  const roles = ['core', 'planner', 'impact_reviewer', 'executor', 'security_reviewer', 'verifier', 'reporter'];
  const responseText = `${scenario.path} を確認しました。検証成功。リスクは中。根拠は実装資料が未確認であること。 ${scenario.headings.join('、')}`;
  const results = {
    core: {}, planner: { plan: '移行計画', actions: ['調査'], success_criteria: ['見出し確認'] },
    impact_reviewer: { result: '影響を確認', affected_areas: id === 'migration'
      ? ['互換性', '既存データ', '依存関係', '利用者', '運用'] : ['CSV互換性', '異常行', '重複', '段階移行'] },
    executor: { file_changes: [{ path: scenario.path }] },
    security_reviewer: { risk_level: 'medium', findings: ['資料不足'] },
    verifier: { verified: true, evidence: [...scenario.headings] }, reporter: { response_text: responseText },
  };
  return { scenario: id, before: [], after: [artifact], executedRoles: roles, responseText,
    roleResults: roles.map((role) => ({ role, result: results[role] })) };
}

test('複雑な移行と取込の成果物・全ロール・監査・最終回答を検証する', () => {
  for (const id of ['migration', 'data_import']) assert.equal(evaluateComplexWorkflow(fixture(id)).valid, true);
});

test('複雑なワークフローの欠落、順序違い、根拠不足と未確認の断定を拒否する', () => {
  for (const mutate of [
    (x) => { x.executedRoles.splice(4, 1); },
    (x) => { x.after[0].content = '## 移行段階\n- 内容'; },
    (x) => { x.roleResults.find((r) => r.role === 'verifier').result.evidence = ['移行段階']; },
    (x) => { x.roleResults.find((r) => r.role === 'security_reviewer').result.risk_level = ''; },
    (x) => { x.roleResults.find((r) => r.role === 'executor').commands_run = [{}]; },
    (x) => { x.responseText = '完了'; },
  ]) {
    const value = fixture(); mutate(value);
    assert.equal(evaluateComplexWorkflow(value).valid, false);
  }
  const dataImport = fixture('data_import');
  dataImport.after[0].content = dataImport.after[0].content.replace('提案:', '現状:');
  assert.equal(evaluateComplexWorkflow(dataImport).valid, false);
});

test('複雑な実測では影響評価の対象と実装資料不足の明示を独立して検査する', () => {
  for (const id of ['migration', 'data_import']) {
    const value = fixture(id);
    const impact = value.roleResults.find((entry) => entry.role === 'impact_reviewer').result;
    impact.affected_areas = ['画面'];
    assert.ok(evaluateComplexWorkflow(value).failure_reasons.includes('impact.requested_areas'));
    const unknown = fixture(id);
    const artifact = unknown.after[0];
    artifact.content = artifact.content.replace('実装資料がないため', '仕様は確定済みで');
    artifact.sha256 = createHash('sha256').update(artifact.content).digest('hex');
    assert.ok(evaluateComplexWorkflow(unknown).failure_reasons.includes('workspace.implementation_evidence'));
  }
});

test('複雑な実測証拠は保存時に再採点し改変された不合格理由を拒否する', () => {
  const value = fixture();
  const scenario = 'complex_migration';
  const evaluation = evaluateComplexWorkflow({ ...value, scenario });
  const roles = value.executedRoles.slice(1, -1);
  const benchmark = { schema_version: 1, cases: [{ id: 'migration', scenario, goal: '合成依頼', expected_roles: roles }] };
  const run = { caseId: 'migration', repetition: 1, rawRoles: roles, normalizedRoles: roles,
    executedRoles: value.executedRoles, roleResults: value.roleResults, workflowComplete: true,
    responseText: value.responseText, answerValid: true, elapsedMs: 1, workspaceArtifacts: value.after,
    scenarioEvidence: { scenario, valid: evaluation.valid, initial_artifacts: [], failure_reasons: evaluation.failure_reasons } };
  const metadata = { benchmarkFile: 'complex-workflow-benchmark.json', benchmarkSha256: 'a'.repeat(64),
    modelName: 'synthetic', modelSha256: 'b'.repeat(64), executableSha256: 'c'.repeat(64),
    seed: 42, generationSettings: {}, warmupCount: 0, createdUtc: '2026-12-17T00:00:00Z', elapsedMs: 1 };
  assert.equal(createCoreWorkflowMeasurementArtifact({ ...metadata, benchmark, runs: [run] }).summary.successful, 1);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...metadata, benchmark,
    runs: [{ ...run, scenarioEvidence: { ...run.scenarioEvidence, failure_reasons: ['fabricated'] } }] }), /failure reasons/u);
});
