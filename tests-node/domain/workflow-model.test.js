import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWorkflowStage,
  installDesignedWorkflow,
  nextWorkflowState,
  resolveWorkflowTransition,
} from '../../src/domain/workflow-model.js';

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

test('rejects empty, oversized, unavailable, or system-role plans before changing the task', () => {
  const cases = [
    [{ roles: [] }, { maxWorkflowRoles: 2 }, /between 1 and/],
    [{ roles: [{ role: 'researcher' }, { role: 'researcher' }] }, { maxWorkflowRoles: 1 }, /between 1 and/],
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
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore' };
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
