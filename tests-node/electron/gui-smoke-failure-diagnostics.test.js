import test from 'node:test';
import assert from 'node:assert/strict';
import { findFailedGuiSmokeChecks } from '../../src/electron/gui-smoke-feature-plan.js';

test('GUI受け入れ失敗は検査名だけを返し例外も失敗として扱う', () => {
  assert.deepEqual(findFailedGuiSmokeChecks([
    ['passed', () => false], ['failed', () => true], ['exception', () => { throw new Error('private'); }],
  ]), ['failed', 'exception']);
});
