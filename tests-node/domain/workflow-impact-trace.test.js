import test from 'node:test';
import assert from 'node:assert/strict';
import { traceWorkflowImpact } from '../../scripts/workflow-impact-trace.js';

test('関数と設定の参照元から逆依存テストを追跡し動的参照を未確定にする', () => {
  const sources = new Map([
    ['src/domain/calc.js', 'export function calculate() { return settings.retry_limit; }'],
    ['src/application/use.js', "import { calculate } from '../domain/calc.js'; calculate();"],
    ['tests-node/use.test.js', "import '../src/application/use.js';"],
    ['src/application/dynamic.js', 'export const get = (key) => settings[key];'],
  ]);
  const result = traceWorkflowImpact({ sources, changedPath: 'src/domain/calc.js', symbols: ['calculate', 'retry_limit'] });
  assert.ok(result.references.some((entry) => entry.path === 'src/application/use.js' && entry.symbol === 'calculate'));
  assert.deepEqual(result.tests, ['tests-node/use.test.js']);
  assert.deepEqual(result.unresolved, ['src/application/dynamic.js']);
  assert.equal(result.complete, false);
});

test('未登録の変更元や不正な識別子を完全な追跡としない', () => {
  assert.throws(() => traceWorkflowImpact({ sources: new Map(), changedPath: 'missing', symbols: ['x'] }));
  assert.throws(() => traceWorkflowImpact({ sources: new Map([['x', '']]), changedPath: 'x', symbols: ['a.*'] }));
  const missing = traceWorkflowImpact({ sources: new Map([['src/a.js', 'export const a = 1;']]),
    changedPath: 'src/a.js', symbols: ['absent'] });
  assert.deepEqual(missing.missing_symbols, ['absent']);
  assert.equal(missing.complete, false);
});
