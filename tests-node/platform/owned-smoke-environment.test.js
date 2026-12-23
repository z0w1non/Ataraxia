import test from 'node:test';
import assert from 'node:assert/strict';
import { runOwnedSmoke, UNCONFIRMED_PROCESS_EXIT_CODE } from '../owned-smoke-environment.js';

test('終了未確認の子プロセスがある場合は所有領域を残し場所を報告する', async () => {
  let cleaned = false;
  const messages = [];
  const failure = Object.assign(new Error('termination failed'), { code: 'PROCESS_TREE_TERMINATION_UNCONFIRMED' });
  await assert.rejects(runOwnedSmoke({ root: 'synthetic', createEnvironment: () => ({
    root: 'owned-synthetic', env: {}, cleanup() { cleaned = true; },
  }), run: async () => { throw failure; }, report: (message) => messages.push(message) }), (error) => error === failure);
  assert.equal(cleaned, false);
  assert.match(messages[0], /owned-synthetic/u);
});

test('終了確認後は成功・起動失敗の両方で清掃し清掃失敗を成功にしない', async () => {
  let cleaned = 0;
  const options = { root: 'synthetic', createEnvironment: () => ({
    root: 'owned-synthetic', env: { ISOLATED: 'yes' }, cleanup() { cleaned++; },
  }), run: async (_executable, _args, options) => {
    assert.equal(options.env.ISOLATED, 'yes'); return { code: 1 };
  } };
  assert.deepEqual(await runOwnedSmoke(options), { code: 1 });
  await assert.rejects(runOwnedSmoke({ ...options, run: async () => { throw new Error('launch failed'); } }), /launch failed/u);
  assert.equal(cleaned, 2);
  await assert.rejects(runOwnedSmoke({ ...options, createEnvironment: () => ({
    root: 'owned-synthetic', env: {}, cleanup() { throw new Error('cleanup failed'); },
  }) }), /cleanup failed/u);
});

test('子の終了未確認コードを受けた親も領域を保持する', async () => {
  let cleaned = false;
  const messages = [];
  const result = await runOwnedSmoke({ root: 'synthetic', createEnvironment: () => ({
    root: 'owned-parent', env: {}, cleanup() { cleaned = true; },
  }), run: async () => ({ code: UNCONFIRMED_PROCESS_EXIT_CODE }), report: (message) => messages.push(message) });
  assert.equal(result.code, UNCONFIRMED_PROCESS_EXIT_CODE);
  assert.equal(cleaned, false);
  assert.match(messages[0], /owned-parent/u);
});
