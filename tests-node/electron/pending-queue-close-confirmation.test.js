import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmPendingQueueDiscard } from '../../src/electron/pending-queue-close-confirmation.js';

test('順番待ち破棄確認は全セッションへの影響を伝え、取消を既定にする', () => {
  const owner = {};
  for (const locale of ['ja', 'en']) {
    let options;
    let response = 0;
    const dialog = { showMessageBoxSync(window, config) {
      assert.equal(window, owner);
      options = config;
      return response;
    } };
    assert.equal(confirmPendingQueueDiscard({ dialog, owner, locale }), false);
    assert.equal(options.defaultId, 0);
    assert.equal(options.cancelId, 0);
    assert.equal(options.buttons.length, 2);
    assert.match(options.detail, locale === 'ja' ? /すべてのセッション/u : /all sessions/u);
    response = 1;
    assert.equal(confirmPendingQueueDiscard({ dialog, owner, locale }), true);
    response = -1;
    assert.equal(confirmPendingQueueDiscard({ dialog, owner, locale }), false);
  }
});
