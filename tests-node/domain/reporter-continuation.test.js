import test from 'node:test';
import assert from 'node:assert/strict';
import { enterReporterContinuation } from '../../src/domain/reporter-continuation.js';

function inputs() {
  return {
    task: { workflow: { terminal_state: 'Complete', stages: [
      { id: 'Research', role: 'researcher' }, { id: 'FinalReport', role: 'reporter' },
    ] } },
    state: { phase: 'Complete', history: [
      { phase: 'Research', role: 'researcher', status: 'complete', result: { result: 'done' } },
      { phase: 'FinalReport', role: 'reporter', status: 'complete', result: { response_text: '回答済み' } },
    ], results: {} },
  };
}

test('re-enters only the unique completed Reporter stage with a final answer', () => {
  const { task, state } = inputs();
  const result = enterReporterContinuation(task, state);
  assert.equal(result.phase, 'FinalReport');
  assert.deepEqual(result.history, state.history);
  assert.notEqual(result.history, state.history);
  assert.equal(state.phase, 'Complete');
});

test('re-enters the completed final Reporter when the workflow has earlier Reporter stages', () => {
  const { task, state } = inputs();
  task.workflow.stages.splice(1, 0, { id: 'DraftReport', role: 'reporter' });
  state.history.splice(1, 0, { phase: 'DraftReport', role: 'reporter', status: 'complete', result: { response_text: '下書き' } });
  const result = enterReporterContinuation(task, state);
  assert.equal(result.phase, 'FinalReport');
});

test('rejects invalid continuation states without mutating them', () => {
  for (const mutate of [
    ({ state }) => { state.phase = 'Research'; },
    ({ state }) => { state.history.at(-1).phase = 'Research'; },
    ({ state }) => { state.history.at(-1).status = 'failed'; },
    ({ state }) => { state.history.at(-1).result.response_text = '  '; },
    ({ state }) => { state.history.pop(); },
  ]) {
    const value = inputs();
    mutate(value);
    const before = structuredClone(value.state);
    assert.throws(() => enterReporterContinuation(value.task, value.state), { code: 'REPORTER_CONTINUATION_UNAVAILABLE' });
    assert.deepEqual(value.state, before);
  }
});
