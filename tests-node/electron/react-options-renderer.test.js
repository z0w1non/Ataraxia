import test from 'node:test';
import assert from 'node:assert/strict';
import { createReactOptionsRenderer } from '../../src/electron/react-options-renderer.js';

test('選択肢を順序と無効状態を保持してReactへ渡し、空一覧で消去する', () => {
  const select = {};
  const renders = [];
  let roots = 0;
  let unmounts = 0;
  const renderer = createReactOptionsRenderer({
    createRoot(node) { assert.equal(node, select); roots++; return {
      render(elements) { renders.push(elements); }, unmount() { unmounts++; },
    }; },
    createElement(type, props, children) { return { type, props, children }; },
    flushSync(callback) { callback(); },
  });
  renderer.update(select, [{ value: 'a', label: 'Alpha', disabled: true, modelName: 'Alpha file' }, { value: 'b', label: 'Beta' }]);
  renderer.update(select, []);
  assert.equal(roots, 1);
  assert.deepEqual(renders[0].map(({ type, props, children }) => [type, props.value, props.disabled, children]),
    [['option', 'a', true, 'Alpha'], ['option', 'b', false, 'Beta']]);
  assert.equal(renders[0][0].props['data-model-name'], 'Alpha file');
  assert.deepEqual(renders[1], []);
  renderer.dispose(select);
  renderer.dispose(select);
  assert.equal(unmounts, 1);
});

test('重複値と不正な選択肢は描画前に拒否する', () => {
  const renderer = createReactOptionsRenderer({
    createRoot() { throw Error('描画してはいけない'); }, createElement() {}, flushSync() {},
  });
  assert.throws(() => renderer.update({}, [{ value: 'a', label: 'A' }, { value: 'a', label: 'B' }]), TypeError);
  assert.throws(() => renderer.update({}, [{ value: 'a' }]), TypeError);
});

