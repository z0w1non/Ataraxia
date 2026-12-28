import test from 'node:test';
import assert from 'node:assert/strict';
import { connectTemporarySessionView } from '../../src/electron/temporary-session-ui.js';

test('一時セッションを閉じると接続中の起動元へフォーカスを戻す', async () => {
  const element = () => ({ addEventListener() {}, removeEventListener() {}, focus() {} });
  let focused = 0, leaves = 0;
  const target = { isConnected: true, focus() { focused++; } };
  const view = connectTemporarySessionView({
    api: { open: async () => ({ id: 'temp', messages: { messages: [] } }), close: async () => {} },
    form: element(), input: element(), submit: element(), stop: element(),
    closeButton: element(), regenerateButton: element(), enter() {}, render() {},
    leave() { leaves++; }, notify() {}
  });
  await view.open(null, false, target);
  await view.close();
  assert.equal(focused, 1);
  target.isConnected = false;
  await view.open(null, true, target);
  await view.close();
  assert.equal(focused, 1);
  await view.open(null, false, { ...target, isConnected: true });
  await view.close(false);
  assert.equal(focused, 1);
  assert.equal(leaves, 3);
  view.dispose();
});
