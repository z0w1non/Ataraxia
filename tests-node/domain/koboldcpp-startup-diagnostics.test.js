import test from 'node:test';
import assert from 'node:assert/strict';
import { isKoboldCppStartupStage, koboldCppStartupStages, sanitizeKoboldCppReadinessProbes } from '../../src/domain/koboldcpp-startup-diagnostics.js';

test('起動段階の診断は固定した識別子だけを許可する', () => {
  assert.deepEqual(koboldCppStartupStages, ['model_loading', 'backend_initialization', 'server_starting', 'api_ready']);
  for (const stage of koboldCppStartupStages) assert.equal(isKoboldCppStartupStage(stage), true);
  for (const value of [null, undefined, '', 'private output', '__proto__', {}, 1]) {
    assert.equal(isKoboldCppStartupStage(value), false);
  }
  assert.equal(Object.isFrozen(koboldCppStartupStages), true);
});

test('準備診断は既知の接続先と有界な数値・状態だけを保持する', () => {
  const valid = { route: '/api/v1/model', elapsedMs: 12, statusCode: 200, outcome: 'ready', body: 'private' };
  assert.deepEqual(sanitizeKoboldCppReadinessProbes([valid, { ...valid, route: 'https://example.invalid' }]),
    [{ route: '/api/v1/model', elapsedMs: 12, statusCode: 200, outcome: 'ready' }]);
  for (const invalid of [{ elapsedMs: -1 }, { elapsedMs: Infinity }, { elapsedMs: 180_001 }, { outcome: 'private' }]) {
    assert.deepEqual(sanitizeKoboldCppReadinessProbes([{ ...valid, ...invalid }]), []);
  }
  assert.equal(sanitizeKoboldCppReadinessProbes([{ ...valid, statusCode: 'private' }])[0].statusCode, null);
});
