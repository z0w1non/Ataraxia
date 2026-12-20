import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectKoboldCppProcessLifecycle } from '../../src/electron/gui-smoke-koboldcpp-lifecycle.js';

test('KoboldCppの検査は共有トグルの起動・停止状態を使用する', () => {
  const source = inspectKoboldCppProcessLifecycle.toString();
  assert.match(source, /#koboldcpp-toggle/u);
  assert.doesNotMatch(source, /#koboldcpp-(start|stop)'/u);
});
