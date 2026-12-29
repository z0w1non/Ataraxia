import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaQualityRetry } from '../../src/application/media-quality-retry.js';

const policy = { maxAttempts: 3, maxElapsedMs: 100, maxResourceUnits: 3 };
const check = outcome => ({ outcome, evidence: 'synthetic', score: 0.5 });
test('品質再生成は改善可能な場合だけ予算内で再試行し、根拠と最良候補を返す', async () => {
  let calls = 0, time = 0;
  const run = createMediaQualityRetry({ now: () => time++, validateRequest: value => value,
    generate: async value => ({ artifact: value, resourceUnits: 1 }),
    inspect: async () => check('pass'), evaluate: async () => check(++calls === 2 ? 'pass' : 'improve'),
    revise: async value => value + 1 });
  const result = await run(1, policy);
  assert.equal(result.status, 'pass'); assert.equal(result.best.artifact, 2);
  assert.equal(result.candidates.length, 2); assert.equal(result.resourceUsed, 2);
});

test('品質再生成は判定不能・上限・取消を成功として扱わない', async () => {
  let calls = 0;
  const ports = { now: () => 0, validateRequest: value => value,
    generate: async value => { calls++; return { artifact: value, resourceUnits: 1 }; },
    inspect: async () => check('pass'), evaluate: async () => check('improve'), revise: async value => value + 1 };
  assert.equal((await createMediaQualityRetry(ports)(1, { ...policy, maxResourceUnits: 2 })).status, 'limit');
  assert.equal(calls, 2);
  const unknown = createMediaQualityRetry({ ...ports, inspect: async () => check('indeterminate'),
    evaluate: async () => { throw new Error('must not evaluate'); } });
  assert.equal((await unknown(1, policy)).status, 'indeterminate');
  await assert.rejects(createMediaQualityRetry(ports)(1, policy, { signal: AbortSignal.abort() }));
  await assert.rejects(createMediaQualityRetry({ ...ports, generate: async () => ({ artifact: 1, resourceUnits: 4 }) })(1, policy), /budget/u);
});

test('期限で処理を中断した場合は確認済み候補を返し、利用者の取消は伝播する', async () => {
  const deadline = new AbortController(), user = new AbortController();
  let calls = 0;
  const run = createMediaQualityRetry({ now: () => 0, validateRequest: value => value,
    generate: async (value, { signal }) => {
      if (++calls === 2) { deadline.abort(); signal.throwIfAborted(); }
      return { artifact: value, resourceUnits: 1 };
    }, inspect: async () => check('pass'), evaluate: async () => check('improve'), revise: async value => value + 1 });
  const result = await run(1, policy, { signal: user.signal, deadline: deadline.signal });
  assert.equal(result.status, 'limit');
  assert.equal(result.best.artifact, 1);
  user.abort();
  await assert.rejects(run(1, policy, { signal: user.signal, deadline: deadline.signal }));
});

test('時間予算は進行中の生成にも取消を通知する', async () => {
  let aborted = false;
  const run = createMediaQualityRetry({ now: () => 0, validateRequest: value => value,
    generate: async (_value, { signal }) => {
      await new Promise((resolve, reject) => {
        const guard = setTimeout(() => reject(new Error('時間予算が通知されませんでした。')), 1000);
        signal.addEventListener('abort', () => { clearTimeout(guard); aborted = true; resolve(); }, { once: true });
      });
      signal.throwIfAborted();
    }, inspect: async () => check('pass'), evaluate: async () => check('pass'), revise: async value => value });
  const result = await run(1, { ...policy, maxElapsedMs: 25 });
  assert.equal(aborted, true);
  assert.equal(result.status, 'limit');
  assert.equal(result.best, null);
});
