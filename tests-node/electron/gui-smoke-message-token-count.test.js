import test from 'node:test';
import assert from 'node:assert/strict';
import { countBodyTokensFromContextMenu } from '../../src/electron/gui-smoke-message-token-count.js';

test('前の計測結果を次の計測完了として扱わない', async () => {
  const status = { textContent: '単独メッセージ: 5 トークン' };
  let dispatched = false;
  const action = { dataset: { tokenCountSourceKind: 'role_result' }, click() {
    assert.equal(status.textContent, '');
    queueMicrotask(() => { status.textContent = '単独メッセージ: 7 トークン'; });
  } };
  const target = { dispatchEvent: () => { dispatched = true; },
    closest: () => ({ querySelector: () => action }) };
  const result = await countBodyTokensFromContextMenu(target, 'role_result', {
    document: { querySelector: () => status }, MouseEvent: class {},
    waitForDom: async (predicate) => {
      assert.equal(predicate(), false);
      await Promise.resolve();
      return predicate();
    },
  });
  assert.equal(dispatched, true);
  assert.equal(result.resultShown, true);
  assert.equal(result.result, '単独メッセージ: 7 トークン');
});
