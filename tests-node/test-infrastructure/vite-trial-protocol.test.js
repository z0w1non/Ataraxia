import test from 'node:test';
import assert from 'node:assert/strict';
import { createViteTrialSchedule, parseViteTrialResult } from '../../scripts/vite-trial-protocol.js';

test('比較順は逐次実行用に交替し、最低三組を確保する', () => {
  assert.deepEqual(createViteTrialSchedule().map(({ round, mode }) => `${round}:${mode}`),
    ['1:current', '1:vite', '2:vite', '2:current', '3:current', '3:vite']);
  assert.throws(() => createViteTrialSchedule(2));
});

test('測定出力の欠落・重複・不正値は成功にしない', () => {
  const result = { startup_ms: 1, css_update_ms: 2, js_update_ms: 3, build_ms: 4,
    gates: { offline_start: true, communication_restricted: true, public_scope_restricted: true } };
  const line = 'VITE_TRIAL_RESULT:' + JSON.stringify(result);
  assert.deepEqual(parseViteTrialResult('log\n' + line), result);
  for (const output of ['', line + '\n' + line, 'VITE_TRIAL_RESULT:{}',
    'VITE_TRIAL_RESULT:' + JSON.stringify({ ...result, css_update_ms: 0 })]) {
    assert.throws(() => parseViteTrialResult(output));
  }
});
