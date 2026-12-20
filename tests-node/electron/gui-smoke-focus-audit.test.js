import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createGuiSmokeFocusAudit } from '../../src/electron/gui-smoke-focus-audit.js';

test('非表示GUIはフォーカス取得を記録し監査終了後に購読を解除する', () => {
  const window = new EventEmitter();
  window.isFocused = () => false;
  const audit = createGuiSmokeFocusAudit(window);
  assert.deepEqual(audit.snapshot(), { initiallyFocused: false, focusCount: 0 });
  window.emit('focus');
  assert.deepEqual(audit.snapshot(), { initiallyFocused: false, focusCount: 1 });
  audit.dispose();
  window.emit('focus');
  assert.equal(audit.snapshot().focusCount, 1);
});
