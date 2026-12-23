import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeLiveSystemLoad } from '../support/live-system-load.js';

test('実測負荷は同一CPU構成の区間全体を記録しプロセスへ帰属しない', () => {
  const before = { cpu_count: 4, idle: 100, total: 200 };
  const after = { cpu_count: 4, idle: 160, total: 300 };
  assert.deepEqual(summarizeLiveSystemLoad(before, after), { cpu_count: 4, busy_fraction: 0.4, scope: 'system-wide' });
  assert.equal(summarizeLiveSystemLoad(before, { ...after, cpu_count: 8 }), null);
  assert.equal(summarizeLiveSystemLoad(before, { ...after, idle: 250 }), null);
  assert.equal(summarizeLiveSystemLoad(before, before), null);
  assert.equal(summarizeLiveSystemLoad(null, after), null);
});
