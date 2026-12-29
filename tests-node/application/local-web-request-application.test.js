import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalWebRequestApplication } from '../../src/application/local-web-request-application.js';

const id = '123e4567-e89b-42d3-a456-426614174000';
function fixture() {
  let time = 100000, finish, calls = 0, progress, signal;
  const app = createLocalWebRequestApplication({
    now: () => time, authorize: async ({ project, session }) => project === 'p' && session === 's',
    run: ({ request, signal: s, onWorkflowProgress }) => {
      calls++; signal = s; progress = onWorkflowProgress;
      return new Promise((resolve, reject) => {
        finish = resolve;
        s.addEventListener('abort', () => reject(s.reason), { once: true });
      });
    },
  });
  const input = { project: 'p', session: 's', id, issuedAt: time, request: 'hello' };
  return { app, input, advance: (n) => { time += n; }, finish: (value) => finish(value),
    calls: () => calls, signal: () => signal, progress: (value) => progress(value) };
}
test('同じ依頼の再送と再接続は実行を重複させない', async () => {
  const f = fixture();
  await Promise.all([f.app.submit(f.input), f.app.submit(f.input)]);
  assert.equal(f.calls(), 1);
  f.progress({ phase: 'executor', secret: 'private' });
  assert.doesNotMatch(JSON.stringify(f.app.get(f.input)), /private/u);
  await assert.rejects(f.app.submit({ ...f.input, request: 'changed' }));
  f.finish({ answer: 'done' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.app.get(f.input).status, 'completed');
});
test('別セッション、期限切れ、未知の操作は副作用なしで拒否する', async () => {
  const f = fixture();
  await assert.rejects(f.app.submit({ ...f.input, session: 'other' }));
  await assert.rejects(f.app.submit({ ...f.input, command: 'anything' }));
  f.advance(60001);
  await assert.rejects(f.app.submit(f.input));
  assert.equal(f.calls(), 0);
  assert.throws(() => f.app.cancel({ ...f.input, session: 'other' }));
});
test('取消は所有セッションだけに許可し終了状態を再接続で取得する', async () => {
  const f = fixture();
  await f.app.submit(f.input);
  assert.throws(() => f.app.cancel({ ...f.input, session: 'other' }));
  assert.equal(f.signal().aborted, false);
  f.app.cancel(f.input);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.app.get(f.input).status, 'cancelled');
  assert.equal(f.signal().aborted, true);
});

test('非同期の所有確認中に端末権限が失効した場合は実行しない', async () => {
  let authorize, allowed = true, calls = 0;
  const app = createLocalWebRequestApplication({ now: () => 100000,
    authorize: () => new Promise(resolve => { authorize = resolve; }),
    run: () => { calls++; } });
  const pending = app.submit({ project: 'p', session: 's', id, issuedAt: 100000, request: 'hello' },
    { isAuthorized: () => allowed });
  allowed = false;
  authorize(true);
  await assert.rejects(pending);
  assert.equal(calls, 0);
  await app.dispose();
});

test('実行中に端末権限が失効した場合は進捗がなくても停止する', async () => {
  let allowed = true, signal;
  const app = createLocalWebRequestApplication({ now: () => 100000, authorize: async () => true,
    run: ({ signal: current }) => {
      signal = current;
      return new Promise((_, reject) => current.addEventListener('abort', () => reject(current.reason), { once: true }));
    } });
  const input = { project: 'p', session: 's', id, issuedAt: 100000, request: 'hello' };
  await app.submit(input, { isAuthorized: () => allowed });
  allowed = false;
  let timeout;
  try {
    await Promise.race([new Promise(resolve => signal.addEventListener('abort', resolve, { once: true })),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Authorization check timed out.')), 3500); })]);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(app.get(input).status, 'cancelled');
  } finally { clearTimeout(timeout); await app.dispose(); }
});

test('完了直前の権限失効を成功として記録しない', async () => {
  let allowed = true, finish;
  const app = createLocalWebRequestApplication({ now: () => 100000, authorize: async () => true,
    run: () => new Promise(resolve => { finish = resolve; }) });
  const input = { project: 'p', session: 's', id, issuedAt: 100000, request: 'hello' };
  await app.submit(input, { isAuthorized: () => allowed });
  allowed = false; finish({ complete: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.get(input).status, 'cancelled'); await app.dispose();
});
