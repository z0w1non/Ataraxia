import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReactRuntime } from '../../scripts/build-react-runtime.js';

test('React配布用ビルドは本番定義を使い失敗時もバンドルを閉じる', async () => {
  const calls = [];
  await assert.rejects(buildReactRuntime({
    createDirectory: async (directory) => calls.push(['directory', directory]),
    createBundle: async (options) => {
      assert.equal(options.transform.define['process.env.NODE_ENV'], "'production'");
      assert.equal(options.platform, 'browser');
      return { write: async () => { throw new Error('書込失敗'); }, close: async () => calls.push(['close']) };
    },
  }), /書込失敗/u);
  assert.equal(calls[0][0], 'directory');
  assert.deepEqual(calls.at(-1), ['close']);
});
