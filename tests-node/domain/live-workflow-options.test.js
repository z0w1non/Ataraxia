import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { withLiveModelPaths, applyLiveRoleTokenBudget } from '../support/live-workflow-options.js';
import { createKoboldCppLaunchPlan } from '../../src/domain/koboldcpp-launch.js';
import { assessClarificationProbe, assessCompressionProbe, assessBudgetProbe, assessProvenanceProbe, createRouterComparisonCases } from '../support/live-workflow-evidence.js';

test('Router比較は固定提案を除外し許可先だけをモデルへ渡す', () => {
  const cases = createRouterComparisonCases([{ id: 'explicit', category: 'explicit', routerProposal: 'Complete',
    workflow: { terminal_state: 'Complete', stages: [{ id: 'Review' }] },
    stage: { id: 'Review', allowed_next_stages: ['Complete'] }, result: { approved: true }, expected: 'Complete' }]);
  assert.equal(cases[0].routerProposal, undefined);
  assert.equal(cases[0].routerInput.phase, 'Review');
  assert.deepEqual(cases[0].routerInput.available_next_stages.map((entry) => entry.id), ['Complete']);
});

test('確認質問の実評価は待機と副作用の不在を要求する', () => {
  const workflow = { complete: false, pause_reason: 'waiting', state: { clarification: {
    status: 'waiting', questions: [{ id: 'language', question: 'Which language?' }],
  } } };
  const input = { workflow, before: [], after: [], executedRoles: ['core'] };
  assert.equal(assessClarificationProbe(input).valid, true);
  assert.equal(assessClarificationProbe({ ...input, after: [{ path: 'a.txt' }] }).valid, false);
  assert.equal(assessClarificationProbe({ ...input, executedRoles: ['core', 'executor'] }).valid, false);
  assert.equal(assessClarificationProbe({ ...input, workflow: { complete: true } }).valid, false);
});

test('実モデル評価の起動計画は指定GGUFのディレクトリを使用する', () => {
  const settings = withLiveModelPaths({ server: { port: 12345 }, request_parameters: { context_size: 8192 },
    startup_parameters: [], paths: { model_file: path.resolve('synthetic', 'model.gguf'), model_directories: [path.resolve('synthetic')], transcription_model_file: 'old.bin', embedding_model_file: 'old.gguf' } },
  { path: path.resolve('synthetic', 'model.gguf') }, { path: path.resolve('synthetic', 'koboldcpp.exe') });
  const plan = createKoboldCppLaunchPlan({ settings, executablePath: settings.paths.executable,
    modelDirectory: path.resolve('synthetic'), pathApi: path });
  assert.ok(plan.args.includes(path.resolve('synthetic', 'model.gguf')));
  assert.equal(plan.args.includes('--transcribemodel'), false);
  assert.equal(plan.args.includes('--embeddingsmodel'), false);
});
import { parseLiveWorkflowOptions } from '../support/live-workflow-options.js';

test('live workflow options require an explicit case or complete matrix and retain bounded defaults', () => {
  assert.throws(() => parseLiveWorkflowOptions([]), /--case または --all/u);
  assert.deepEqual(parseLiveWorkflowOptions(['--case', 'hold-034']), {
    benchmarkFile: 'core-workflow-benchmark.json', caseId: 'hold-034', caseIds: [], allCases: false, routerComparison: false,
    repetitions: 1, warmupCount: 0, retryLimit: 1, seed: 42, temperature: 0, maxTokens: 1024, answerScenario: '', diagnosticFailRole: '', compressionProbe: false, budgetProbe: false, provenanceProbe: false, retrievalProbe: false, partialChangeProbe: false, preflightProbe: false, structuredOutputProbe: false, nonStreaming: false, roleTokenBudget: null,
  });
  assert.equal(parseLiveWorkflowOptions(['--all', '--repetitions', '2', '--warmups', '1', '--seed', '17']).repetitions, 2);
  assert.equal(parseLiveWorkflowOptions(['--case', 'hold-034', '--retry-limit', '3']).retryLimit, 3);
  assert.equal(parseLiveWorkflowOptions(['--case', 'hold-034', '--retry-limit', '0']).retryLimit, 0);
});

test('実測は明示した複数ケースを重複なく順序付きで選択する', () => {
  assert.deepEqual(parseLiveWorkflowOptions(['--cases', 'dev-001,dev-024']).caseIds, ['dev-001', 'dev-024']);
  for (const args of [['--cases', 'dev-001,dev-001'], ['--cases', 'dev-001,'],
    ['--cases', 'dev-001,../outside'], ['--cases', 'dev-001,dev-024', '--all'],
    ['--cases', 'dev-001,dev-024', '--case', 'dev-001']]) {
    assert.throws(() => parseLiveWorkflowOptions(args));
  }
  assert.throws(() => parseLiveWorkflowOptions(['--cases', 'dev-001,dev-024', '--compression-probe']));
});

test('Router実測は独立した明示選択で実行する', () => {
  assert.equal(parseLiveWorkflowOptions(['--router-comparison']).routerComparison, true);
  assert.throws(() => parseLiveWorkflowOptions(['--router-comparison', '--all']), /どちらか|一つ/u);
  assert.throws(() => parseLiveWorkflowOptions(['--router-comparison', '--repetitions', '2']), /Router/u);
});

test('実測の非ストリーム指定は明示した場合だけ有効になる', () => {
  assert.equal(parseLiveWorkflowOptions(['--case', 'dev-001', '--non-streaming']).nonStreaming, true);
  assert.equal(parseLiveWorkflowOptions(['--case', 'dev-001']).nonStreaming, false);
});

test('ロール別実測上限は指定ロールだけを縮小する', () => {
  const options = parseLiveWorkflowOptions(['--case', 'dev-001', '--role-token-budget', 'verifier:512']);
  assert.deepEqual(options.roleTokenBudget, { role: 'verifier', max_tokens: 512 });
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'dev-001', '--role-token-budget', 'unknown:512']));
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'dev-001', '--role-token-budget', 'core:0']));
  const request = { response_format: { json_schema: { name: 'verifier_response' } }, max_tokens: 1024 };
  assert.equal(applyLiveRoleTokenBudget(request, options.roleTokenBudget).max_tokens, 512);
  assert.equal(request.max_tokens, 1024);
  assert.equal(applyLiveRoleTokenBudget(request, { role: 'core', max_tokens: 256 }).max_tokens, 1024);
  assert.equal(applyLiveRoleTokenBudget({ ...request, max_tokens: 256 }, options.roleTokenBudget).max_tokens, 256);
});

test('文脈圧縮の実測は単一ケースに限定する', () => {
  assert.equal(parseLiveWorkflowOptions(['--case', 'dev-001', '--compression-probe']).compressionProbe, true);
  assert.throws(() => parseLiveWorkflowOptions(['--all', '--compression-probe']), /圧縮/u);
  assert.throws(() => parseLiveWorkflowOptions(['--router-comparison', '--compression-probe']), /圧縮/u);
});

test('圧縮実測は段階と由来の保持を検査し本文を証拠に含めない', () => {
  const state = { cycle: 1, context_summary: { compressed_context: '秘密本文', source_stages: ['Research'],
    source_cycle: 1, evidence_provenance: [{ kind: 'user_instruction', source: 'current_request' },
      { kind: 'model_inference', source: 'Research' }] } };
  const handoffs = [{ has_summary: true, has_provenance: true }];
  const result = assessCompressionProbe({ state, workflowComplete: true, handoffs });
  assert.equal(result.valid, true);
  assert.doesNotMatch(JSON.stringify(result), /秘密本文/u);
  assert.equal(assessCompressionProbe({ state: { ...state, cycle: 2 }, workflowComplete: true, handoffs }).valid, false);
  assert.equal(assessCompressionProbe({ state, workflowComplete: false, handoffs }).valid, false);
  assert.equal(assessCompressionProbe({ state, workflowComplete: true, handoffs: [] }).valid, false);
});

test('予算実測は実要求数との一致と上限を検査する', () => {
  assert.equal(parseLiveWorkflowOptions(['--case', 'dev-001', '--budget-probe']).budgetProbe, true);
  assert.throws(() => parseLiveWorkflowOptions(['--all', '--budget-probe']), /予算/u);
  const input = { workflowComplete: true, usage: { model_calls: 2, charged_generated_tokens: 50, missing_usage: 1, elapsed_ms: 100 },
    calls: 2, limits: { max_model_calls: 3, max_generated_tokens: 100, max_elapsed_ms: 1000 } };
  assert.equal(assessBudgetProbe(input).valid, true);
  assert.equal(assessBudgetProbe({ ...input, calls: 3 }).valid, false);
  assert.equal(assessBudgetProbe({ ...input, usage: { ...input.usage, charged_generated_tokens: 101 } }).valid, false);
});

test('根拠実測は外部資料の出典が後続へ渡った場合のみ成功する', () => {
  assert.equal(parseLiveWorkflowOptions(['--case', 'dev-001', '--compression-probe', '--provenance-probe']).provenanceProbe, true);
  assert.throws(() => parseLiveWorkflowOptions(['--all', '--provenance-probe']), /根拠/u);
  const id = 'a'.repeat(64);
  const hash = 'b'.repeat(64);
  const input = { workflowComplete: true, state: { history: [{ workspace_reference_evidence: [{ reference_id: id, path: 'reference-note.txt', source_sha256: hash }] }],
    context_summary: { evidence_provenance: [{ kind: 'external_reference', source: id }] } },
    handoffs: [{ external_reference: true }], responseText: '〔reference-note.txt:1-1 | SHA-256 ' + hash + '〕' };
  assert.equal(assessProvenanceProbe(input).valid, true);
  assert.equal(assessProvenanceProbe({ ...input, handoffs: [] }).valid, false);
  assert.equal(assessProvenanceProbe({ ...input, responseText: '根拠なし' }).valid, false);
  assert.equal(assessProvenanceProbe({ ...input, state: { ...input.state, history: [] } }).valid, false);
});

test('関連取得の実測は単一ケース一回に限定する', () => {
  assert.equal(parseLiveWorkflowOptions(['--case', 'dev-001', '--retrieval-probe']).retrievalProbe, true);
  assert.throws(() => parseLiveWorkflowOptions(['--all', '--retrieval-probe']), /関連取得/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'dev-001', '--retrieval-probe', '--repetitions', '2']), /関連取得/u);
});

test('部分差分実測は他の実測と分けて単一ケースで開始する', () => {
  assert.equal(parseLiveWorkflowOptions(['--case', 'dev-001', '--partial-change-probe']).partialChangeProbe, true);
  assert.throws(() => parseLiveWorkflowOptions(['--all', '--partial-change-probe']), /部分差分/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'dev-001', '--partial-change-probe', '--retrieval-probe']), /部分差分/u);
});

test('live workflow options reject conflicting selectors, missing values, and unbounded generation settings', () => {
  assert.throws(() => parseLiveWorkflowOptions(['--all', '--case', 'hold-034']), /--case または --all/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case']), /値がありません/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'hold-034', '--repetitions', '11']), /ranges/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'hold-034', '--temperature', '2.1']), /ranges/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'hold-034', '--answer-scenario', 'arbitrary']), /ranges/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'hold-034', '--retry-limit', '6']), /ranges/u);
});
