import test from 'node:test';
import assert from 'node:assert/strict';
import { replayWorkflowDecisions } from '../../src/domain/workflow-decision-replay.js';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('合成記録の再生は遷移と再計画を照合し欠測や改変を成功にしない', () => {
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    max_core_replans_per_query: 1, stages: [
      { id: 'Core', role: 'core', default_next: 'Verify', allowed_next_stages: ['Verify'] },
      { id: 'Verify', role: 'verifier', default_next: 'Report', allowed_next_stages: ['Report'] },
      { id: 'Report', role: 'reporter' },
    ] };
  const steps = [
    { stage_id: 'Core', status: 'complete', result: {}, expected_phase: 'Verify', expected_replan: false },
    { stage_id: 'Verify', status: 'complete', result: { verified: false, replan_requested: true,
      findings: ['不足'], evidence: ['観測'] }, expected_phase: 'Core', expected_replan: true },
  ];
  const initialState = { phase: 'Core', cycle: 0, history: [], results: {} };
  const input = { schema_version: 1, max_workflow_roles: 4, workflow, initialState, steps };
  const result = replayWorkflowDecisions(input);
  assert.equal(result.matched, true);
  assert.equal(result.status, 'incomplete');
  assert.equal(result.final_phase, 'Core');
  assert.deepEqual(initialState.history, []);
  const tampered = structuredClone(input); tampered.steps[1].expected_phase = 'Report';
  assert.equal(replayWorkflowDecisions(tampered).matched, false);
  const missing = structuredClone(input); delete missing.steps[0].result;
  assert.equal(replayWorkflowDecisions(missing).status, 'missing_evidence');
  const unsafe = structuredClone(input); unsafe.workflow.stages[0].id = 'secret/path';
  assert.equal(replayWorkflowDecisions(unsafe).status, 'missing_evidence');
  const reordered = structuredClone(input); reordered.steps.reverse();
  assert.equal(replayWorkflowDecisions(reordered).status, 'mismatch');
  const cli = fileURLToPath(new URL('../../scripts/replay-workflow-decisions.js', import.meta.url));
  const run = (value) => spawnSync(process.execPath, [cli, '--stdin'], {
    input: JSON.stringify(value), encoding: 'utf8', timeout: 10000,
  });
  const matched = run(input);
  assert.equal(matched.status, 2, matched.stderr);
  assert.equal(JSON.parse(matched.stdout).status, 'incomplete');
  assert.equal(JSON.parse(matched.stdout).verified, false);
  assert.equal(run(tampered).status, 1);
});

test('合成記録は終了・失敗後の追加操作を拒否する', () => {
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    stages: [{ id: 'Report', role: 'reporter' }] };
  const initialState = { phase: 'Report', cycle: 0, history: [], results: {} };
  const step = { stage_id: 'Report', status: 'complete', result: {}, expected_phase: 'Complete', expected_replan: false };
  const input = { schema_version: 1, max_workflow_roles: 1, workflow, initialState, steps: [step] };
  assert.equal(replayWorkflowDecisions(input).status, 'complete');
  assert.equal(replayWorkflowDecisions({ ...input, steps: [step, step] }).matched, false);
  const failure = { ...step, status: 'failed', expected_phase: 'Report' };
  assert.equal(replayWorkflowDecisions({ ...input, steps: [failure] }).status, 'failed');
  assert.equal(replayWorkflowDecisions({ ...input, steps: [failure, step] }).matched, false);
});

test('合成記録のCore判断は実行時と同じ計画生成規則で再生する', () => {
  const task = taskFixture();
  const input = { schema_version: 1, max_workflow_roles: 4, task,
    initialState: { phase: 'Core', cycle: 0, history: [], results: {} },
    steps: [
      { stage_id: 'Core', status: 'complete', core_request_id: 'a'.repeat(32),
        result: { workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } },
        expected_phase: 'Q1_Role01', expected_replan: false },
      { stage_id: 'Q1_Role01', status: 'complete', result: {}, expected_phase: 'Q1_Report', expected_replan: false },
      { stage_id: 'Q1_Report', status: 'complete', result: {}, expected_phase: 'Complete', expected_replan: false },
    ] };
  assert.equal(replayWorkflowDecisions(input).status, 'complete');
  const invalid = structuredClone(input); delete invalid.steps[0].core_request_id;
  assert.equal(replayWorkflowDecisions(invalid).matched, false);
});
import {
  getWorkflowStage,
  assertWorkflowStageTransitions,
  installDesignedWorkflow,
  nextWorkflowState,
  resolveWorkflowTransition,
  shouldReplanAfterVerification,
  withAnswerContract,
} from '../../src/domain/workflow-model.js';
import { directAnswerPurpose, directAnswerQualityInstruction } from '../../src/domain/direct-answer-instructions.js';

test('直接回答契約は品質指示を一度だけ適用し、独自の契約を保持する', () => {
  const task = { roles: [] };
  const updated = withAnswerContract(task);
  assert.equal(updated.roles[0].purpose, directAnswerPurpose + directAnswerQualityInstruction);
  assert.equal(withAnswerContract(updated), updated);
  const legacy = { roles: [{ ...updated.roles[0], purpose: directAnswerPurpose }] };
  assert.equal(withAnswerContract(legacy).roles[0].purpose, updated.roles[0].purpose);
  assert.equal(legacy.roles[0].purpose, directAnswerPurpose);
  const custom = { roles: [{ ...updated.roles[0], purpose: 'Custom answer purpose.' }] };
  assert.equal(withAnswerContract(custom), custom);
});

function taskFixture() {
  return {
    name: 'session-a',
    goal: 'Inspect a sample',
    roles: [
      { id: 'core' },
      { id: 'researcher' },
      { id: 'executor' },
      { id: 'reporter', display_name: '報告者' },
      { id: 'context_compressor' },
    ],
    workflow: {
      terminal_state: 'Complete',
      waiting_state: 'AwaitUser',
      replan_state: 'ReplanCore',
      max_core_replans_per_query: 2,
      stages: [{
        id: 'Core', role: 'core', allowed_next_stages: ['Core'], default_next: 'Core',
        transitions: [{ next: 'Core' }],
      }],
    },
  };
}

test('installs a role array as ordered internal stages followed by Reporter', () => {
  const task = taskFixture();
  const planned = installDesignedWorkflow(task, {
    workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
      { role: 'executor', display_name: '実装' },
    ] },
  }, { maxWorkflowRoles: 15, createRequestId: () => 'a'.repeat(32) });

  assert.deepEqual(planned.workflow.stages.map((stage) => [stage.id, stage.role]), [
    ['Core', 'core'], ['Q1_Role01', 'researcher'], ['Q1_Role02', 'executor'], ['Q1_Report', 'reporter'],
  ]);
  assert.deepEqual(planned.workflow.stages[0].allowed_next_stages, ['Q1_Role01']);
  assert.deepEqual(planned.workflow.stages[1].allowed_next_stages, ['Q1_Role02']);
  assert.deepEqual(planned.workflow.stages[2].allowed_next_stages, ['Q1_Report']);
  assert.deepEqual(planned.workflow.stages[3].allowed_next_stages, ['Complete']);
  assert.equal(planned.workflow.stages[2].changes_field, 'file_changes');
  assert.equal(planned.workflow.stages[2].commands_field, 'commands');
  assert.equal(planned.workflow.core_configured, true);
  assert.equal(planned.workflow.request_count, 1);
  assert.equal(planned.workflow.core_request_id, 'a'.repeat(32));
  assert.equal(task.workflow.stages.length, 1);
});

test('選択されたロール間の順序を照合し、単独のロールには前段を強制しない', () => {
  const task = taskFixture();
  task.roles.find(role => role.id === 'executor').after_if_selected = ['researcher'];
  const install = roles => installDesignedWorkflow(task, { workflow: { roles: roles.map(role => ({ role, display_name: role })) } },
    { maxWorkflowRoles: 15, createRequestId: () => 'a'.repeat(32) });
  assert.doesNotThrow(() => install(['executor']));
  assert.doesNotThrow(() => install(['researcher', 'executor']));
  assert.throws(() => install(['executor', 'researcher']), /role order/u);
  task.roles = task.roles.filter(role => role.id !== 'researcher');
  assert.doesNotThrow(() => install(['executor']));
});

test('同じroleの反復にも一意なstage IDを割り当てdisplay_nameを変更せず保存する', () => {
  const repeatedName = `${'長い表示名\n'.repeat(2048)}末尾\0識別子`;
  const task = taskFixture();
  const planned = installDesignedWorkflow(task, {
    workflow: { roles: [
      { role: 'researcher', display_name: repeatedName },
      { role: 'researcher', display_name: '別の調査段階' },
    ] },
  }, { maxWorkflowRoles: 2, createRequestId: () => '9'.repeat(32) });

  const repeatedStages = planned.workflow.stages.filter((stage) => stage.role === 'researcher');
  assert.deepEqual(repeatedStages.map((stage) => stage.id), ['Q1_Role01', 'Q1_Role02']);
  assert.deepEqual(repeatedStages.map((stage) => stage.display_name), [repeatedName, '別の調査段階']);
  assert.deepEqual(JSON.parse(JSON.stringify(repeatedStages)), repeatedStages);
});

test('increases request identity monotonically and makes only the newest Core plan current', () => {
  const task = taskFixture();
  task.workflow.request_count = 4;
  const planned = installDesignedWorkflow(task, {
    workflow: { roles: [{ role: 'researcher', display_name: 'Research' }] },
  }, { maxWorkflowRoles: 2, createRequestId: () => 'b'.repeat(32) });
  assert.equal(planned.workflow.request_count, 5);
  assert.equal(planned.workflow.stages[1].id, 'Q5_Role01');
  assert.equal(planned.workflow.stages[2].id, 'Q5_Report');
  assert.equal(planned.core_request_goal, 'Inspect a sample');
});

test('retains historical stages still referenced by saved state when installing the next plan', () => {
  const task = taskFixture();
  const oldReporter = {
    id: 'Q1_Report', role: 'reporter', display_name: '報告者',
    allowed_next_stages: ['Complete'], default_next: 'Complete', transitions: [{ next: 'Complete' }],
  };
  const oldRole = {
    id: 'Q1_Role01', role: 'researcher', display_name: '調査',
    allowed_next_stages: ['Q1_Report'], default_next: 'Q1_Report', transitions: [{ next: 'Q1_Report' }],
  };
  task.workflow.stages.push(oldRole, oldReporter);
  task.workflow.request_count = 1;
  const planned = installDesignedWorkflow(task, {
    workflow: { roles: [{ role: 'executor', display_name: '実装' }] },
  }, {
    maxWorkflowRoles: 2,
    state: { history: [{ phase: 'Q1_Role01' }], results: { Q1_Role01: { result: 'saved' } } },
    createRequestId: () => 'e'.repeat(32),
  });
  assert.deepEqual(planned.workflow.stages.map((stage) => stage.id), [
    'Core', 'Q1_Role01', 'Q1_Report', 'Q2_Role01', 'Q2_Report',
  ]);
  assert.deepEqual(task.workflow.stages.map((stage) => stage.id), [
    'Core', 'Q1_Role01', 'Q1_Report',
  ]);
});

test('rejects inconsistent request counters that would reuse a retained stage ID', () => {
  const task = taskFixture();
  task.workflow.stages.push({
    id: 'Q1_Role01', role: 'researcher', display_name: 'Old research',
    allowed_next_stages: ['Q1_Report'], default_next: 'Q1_Report', transitions: [{ next: 'Q1_Report' }],
  }, {
    id: 'Q1_Report', role: 'reporter', display_name: '報告者',
    allowed_next_stages: ['Complete'], default_next: 'Complete', transitions: [{ next: 'Complete' }],
  });
  const before = structuredClone(task);
  assert.throws(() => installDesignedWorkflow(task, {
    workflow: { roles: [{ role: 'executor', display_name: '実装' }] },
  }, {
    maxWorkflowRoles: 2,
    state: { history: [{ phase: 'Q1_Role01' }], results: { Q1_Role01: {} } },
    createRequestId: () => 'f'.repeat(32),
  }), /collide/i);
  assert.deepEqual(task, before);
});

test('rejects oversized, unavailable, or system-role plans before changing the task', () => {
  const cases = [
    [{ roles: [{ role: 'researcher' }, { role: 'researcher' }] }, { maxWorkflowRoles: 1 }, /exceeds/],
    [{ roles: [{ role: 'unknown' }] }, { maxWorkflowRoles: 2 }, /not available/],
    [{ roles: [{ role: 'core' }] }, { maxWorkflowRoles: 2 }, /not available/],
    [{ roles: [{ role: 'reporter' }] }, { maxWorkflowRoles: 2 }, /not available/],
  ];
  for (const [workflow, options, expected] of cases) {
    const task = taskFixture();
    const before = structuredClone(task);
    assert.throws(() => installDesignedWorkflow(task, { workflow }, {
      ...options, createRequestId: () => 'c'.repeat(32),
    }), expected);
    assert.deepEqual(task, before);
  }
});

test('requires a unique Reporter definition, a valid ID provider, and a requestable workflow bound', () => {
  const coreResult = { workflow: { roles: [{ role: 'researcher', display_name: 'Research' }] } };
  const noReporter = taskFixture();
  noReporter.roles = noReporter.roles.filter((role) => role.id !== 'reporter');
  assert.throws(() => installDesignedWorkflow(noReporter, coreResult, {
    maxWorkflowRoles: 2, createRequestId: () => 'd'.repeat(32),
  }), /reporter/i);
  assert.throws(() => installDesignedWorkflow(taskFixture(), coreResult, {
    maxWorkflowRoles: 0, createRequestId: () => 'd'.repeat(32),
  }), /maximum/i);
  assert.throws(() => installDesignedWorkflow(taskFixture(), coreResult, {
    maxWorkflowRoles: 2, createRequestId: () => 'invalid',
  }), /request ID/i);
});

test('resolves declared dynamic and conditional transitions without inventing a target', () => {
  const workflow = {
    terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    stages: [{ id: 'Research', role: 'researcher' }],
  };
  assert.equal(resolveWorkflowTransition(workflow, {
    id: 'Router', dynamic_transition_field: 'next_stage', allowed_next_stages: ['Research', 'AwaitUser'],
  }, { next_stage: 'Research' }), 'Research');
  assert.throws(() => resolveWorkflowTransition(workflow, {
    id: 'Router', dynamic_transition_field: 'next_stage', allowed_next_stages: ['Research'],
  }, { next_stage: 'Execute' }), /unmatched/i);
  const conditional = { id: 'Review', transitions: [
      { field: 'approved', equals: true, next: 'Complete' },
      { next: 'ReplanCore' },
    ], default_next: 'Research' };
  assert.equal(resolveWorkflowTransition(workflow, conditional, { approved: true }), 'Complete');
  assert.equal(resolveWorkflowTransition(workflow, conditional, { approved: false }), 'ReplanCore');
  assert.equal(resolveWorkflowTransition(workflow, { id: 'Fallback', transitions: [
    { field: 'approved', equals: true, next: 'Complete' },
  ], default_next: 'Research' }, { approved: false }), 'Research');
});

test('records results by stage ID, increments configured cycles, and ends after Reporter', () => {
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    stages: [{ id: 'Q1_Report', role: 'reporter' }] };
  const state = { cycle: 2, phase: 'Q1_Role01', results: {}, history: [] };
  const firstStage = { id: 'Q1_Role01', role: 'improver', increment_cycle: true, default_next: 'Q1_Report', transitions: [{ next: 'Q1_Report' }] };
  const updated = nextWorkflowState(state, workflow, firstStage, { result: 'worked' });
  assert.equal(updated.results.Q1_Role01.result, 'worked');
  assert.equal(updated.cycle, 3);
  assert.equal(updated.phase, 'Q1_Report');
  const reporterStage = getWorkflowStage({ stages: [
    firstStage, { id: 'Q1_Report', role: 'reporter' },
  ] }, 'Q1_Report');
  assert.equal(reporterStage.role, 'reporter');
  assert.equal(nextWorkflowState(updated, workflow, reporterStage, { response_text: 'Done' }).phase, 'Complete');
});

test('静的遷移と既定遷移も許可先と定義済み段階に限定する', () => {
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    stages: [{ id: 'Review', role: 'reviewer' }] };
  const stage = { id: 'Work', allowed_next_stages: ['Review', 'AwaitUser', 'Complete'] };
  assert.equal(resolveWorkflowTransition(workflow, { ...stage, transitions: [{ next: 'Review' }] }, {}), 'Review');
  assert.equal(resolveWorkflowTransition(workflow, { ...stage, default_next: 'AwaitUser' }, {}), 'AwaitUser');
  assert.throws(() => resolveWorkflowTransition(workflow, { ...stage, transitions: [{ next: 'Complete' }],
    allowed_next_stages: ['Review'] }, {}), /unmatched/i);
  assert.throws(() => resolveWorkflowTransition(workflow, { id: 'Work', default_next: 'Missing' }, {}), /unknown stage/i);
  assert.throws(() => resolveWorkflowTransition(workflow, { ...stage,
    transitions: [{ field: 'ok', equals: true, next: 'Missing' }] }, { ok: true }), /unmatched/i);
});

test('条件遷移は欠落値や型の異なる値を一致とみなさない', () => {
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', stages: [] };
  const stage = { id: 'Review', allowed_next_stages: ['Complete', 'AwaitUser'], transitions: [
    { field: 'approved', equals: true, next: 'Complete' },
  ], default_next: 'AwaitUser' };
  assert.equal(resolveWorkflowTransition(workflow, stage, { approved: true }), 'Complete');
  assert.equal(resolveWorkflowTransition(workflow, stage, { approved: 'true' }), 'AwaitUser');
  assert.equal(resolveWorkflowTransition(workflow, stage, {}), 'AwaitUser');
});

test('不正な遷移定義を無条件遷移として扱わない', () => {
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', stages: [] };
  for (const definition of [
    { transitions: [{ field: '', equals: true, next: 'Complete' }] },
    { transitions: [{ field: 'approved', next: 'Complete' }] },
    { transitions: [{ equals: true, next: 'Complete' }] },
    { transitions: [null] },
    { transitions: 'Complete', default_next: 'Complete' },
    { dynamic_transition_field: '', allowed_next_stages: ['Complete'] },
    { dynamic_transition_field: null, default_next: 'Complete' },
  ]) {
    const stage = { id: 'Review', ...definition };
    assert.throws(() => assertWorkflowStageTransitions(workflow, stage), /transition/i);
    assert.throws(() => resolveWorkflowTransition(workflow, stage, {}), /transition/i);
  }
  const stage = { id: 'Review', transitions: [{ field: 'approved', equals: null, next: 'Complete' }], default_next: 'AwaitUser' };
  assert.doesNotThrow(() => assertWorkflowStageTransitions(workflow, stage));
  assert.equal(resolveWorkflowTransition(workflow, stage, { approved: null }), 'Complete');
  assert.equal(resolveWorkflowTransition(workflow, stage, {}), 'AwaitUser');
});

test('再計画は明示された新しい所見と残予算がある場合に限る', () => {
  const workflow = { max_core_replans_per_query: 2 };
  const result = { verified: false, replan_requested: true, findings: ['不足'], evidence: ['観測結果'] };
  const state = { core_replans_this_query: 1, core_replan_history_start: 0,
    history: [{ replan_trigger: true, result }] };
  assert.equal(shouldReplanAfterVerification(state, workflow, result), false);
  assert.equal(shouldReplanAfterVerification({ ...state, core_replan_history_start: 1 }, workflow, result), true);
  assert.equal(shouldReplanAfterVerification({ ...state, core_replans_this_query: 2 }, workflow,
    { ...result, findings: ['別の不足'] }), false);
  assert.equal(shouldReplanAfterVerification({ history: [] }, workflow, { ...result, replan_requested: false }), false);
  assert.equal(shouldReplanAfterVerification({ history: [] }, workflow, { ...result, findings: [] }), false);
  assert.equal(shouldReplanAfterVerification({ history: [] }, workflow, { ...result, evidence: [] }), false);
});

test('再計画済みの証拠を言い換えた所見では再計画せず、新しい証拠と所見を必要とする', () => {
  const workflow = { max_core_replans_per_query: 3 };
  const previous = { verified: false, replan_requested: true, findings: ['不足'], evidence: ['検査A失敗'] };
  const state = { core_replans_this_query: 1, core_replan_history_start: 0,
    history: [{ replan_trigger: true, result: previous }] };
  assert.equal(shouldReplanAfterVerification(state, workflow, {
    ...previous, findings: ['別の説明'], evidence: [' 検査A失敗 '],
  }), false);
  assert.equal(shouldReplanAfterVerification(state, workflow, {
    ...previous, findings: ['別の説明'], evidence: ['検査A失敗', '検査B失敗'],
  }), true);
  assert.equal(shouldReplanAfterVerification(state, workflow, {
    ...previous, evidence: ['検査B失敗'],
  }), false);
  const missingHistoryEvidence = { ...state, history: [{ replan_trigger: true, result: { findings: ['不足'] } }] };
  assert.equal(shouldReplanAfterVerification(missingHistoryEvidence, workflow, {
    ...previous, findings: ['別の説明'], evidence: ['検査B失敗'],
  }), false);
  assert.equal(shouldReplanAfterVerification({ ...missingHistoryEvidence, core_replan_history_start: 1 }, workflow, previous), true);
});
