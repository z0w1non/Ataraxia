import test from 'node:test';
import assert from 'node:assert/strict';
import { createReactTextRenderer } from '../../src/electron/react-text-renderer.js';
import { loadReactRuntime } from '../../src/electron/react-runtime-loader.js';

test('Reactの独立領域は同期更新し、破棄後の更新と二重破棄を防ぐ', () => {
  const element = {};
  const calls = [];
  const view = createReactTextRenderer(element, {
    createRoot(target) {
      assert.equal(target, element);
      return { render: (value) => calls.push(['render', value]), unmount: () => calls.push(['unmount']) };
    },
    flushSync(callback) { calls.push(['flush']); callback(); },
  });
  view.update('選択A');
  view.update('選択B');
  view.dispose();
  view.dispose();
  assert.throws(() => view.update('破棄後'), /破棄/u);
  assert.deepEqual(calls, [['flush'], ['render', '選択A'], ['flush'], ['render', '選択B'], ['unmount']]);
});

test('描画先と依存の欠落および文字列以外の更新を拒否する', () => {
  assert.throws(() => createReactTextRenderer(null, {}), TypeError);
  const view = createReactTextRenderer({}, { createRoot: () => ({ render() {}, unmount() {} }), flushSync: (fn) => fn() });
  assert.throws(() => view.update(null), TypeError);
  view.dispose();
});

test('ローカル描画環境の読込失敗を通知し一時スクリプトを除去する', async () => {
  let script, removed = 0;
  const document = { createElement: () => ({ remove: () => removed++ }), head: { append: (node) => { script = node; } } };
  const scope = { ataraxiaReact: { createRoot() {}, createElement() {}, createPortal() {}, flushSync() {}, mountInitialControls() {},
    mountSettingsControls() {}, mountSettingsPages() {}, mountComposer() {} } };
  const success = loadReactRuntime({ document, scope, source: 'file:///runtime.js' });
  assert.equal(script.src, 'file:///runtime.js');
  script.onload();
  assert.equal(await success, scope.ataraxiaReact);
  const failure = loadReactRuntime({ document, scope, source: 'file:///runtime.js' });
  script.onerror();
  await assert.rejects(failure, /読み込めません/u);
  assert.equal(removed, 2);
});
