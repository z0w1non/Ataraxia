import test from 'node:test';
import assert from 'node:assert/strict';
import { isKoboldCppStartupStage, koboldCppStartupStages } from '../../src/domain/koboldcpp-startup-diagnostics.js';

test('起動段階の診断は固定した識別子だけを許可する', () => {
  assert.deepEqual(koboldCppStartupStages, ['model_loading', 'backend_initialization', 'server_starting', 'api_ready']);
  for (const stage of koboldCppStartupStages) assert.equal(isKoboldCppStartupStage(stage), true);
  for (const value of [null, undefined, '', 'private output', '__proto__', {}, 1]) {
    assert.equal(isKoboldCppStartupStage(value), false);
  }
  assert.equal(Object.isFrozen(koboldCppStartupStages), true);
});
