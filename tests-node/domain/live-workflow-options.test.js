import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLiveWorkflowOptions } from '../support/live-workflow-options.js';

test('live workflow options require an explicit case or complete matrix and retain bounded defaults', () => {
  assert.throws(() => parseLiveWorkflowOptions([]), /--case または --all/u);
  assert.deepEqual(parseLiveWorkflowOptions(['--case', 'hold-034']), {
    benchmarkFile: 'core-workflow-benchmark.json', caseId: 'hold-034', allCases: false,
    repetitions: 1, warmupCount: 0, retryLimit: 1, seed: 42, temperature: 0, maxTokens: 1024, answerScenario: '', diagnosticFailRole: '',
  });
  assert.equal(parseLiveWorkflowOptions(['--all', '--repetitions', '2', '--warmups', '1', '--seed', '17']).repetitions, 2);
  assert.equal(parseLiveWorkflowOptions(['--case', 'hold-034', '--retry-limit', '3']).retryLimit, 3);
  assert.equal(parseLiveWorkflowOptions(['--case', 'hold-034', '--retry-limit', '0']).retryLimit, 0);
});

test('live workflow options reject conflicting selectors, missing values, and unbounded generation settings', () => {
  assert.throws(() => parseLiveWorkflowOptions(['--all', '--case', 'hold-034']), /--case または --all/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case']), /値がありません/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'hold-034', '--repetitions', '11']), /ranges/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'hold-034', '--temperature', '2.1']), /ranges/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'hold-034', '--answer-scenario', 'arbitrary']), /ranges/u);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'hold-034', '--retry-limit', '6']), /ranges/u);
});
