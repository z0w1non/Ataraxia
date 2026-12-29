import test from 'node:test';
import assert from 'node:assert/strict';
import { selectGuiSmokeFeatures } from './gui-test-runner.js';
import { allowGuiPureReuse } from './incremental-test-reuse.js';

test('GUI純粋再利用は差分の明示GUI通常suiteだけに許可する', () => {
  const options = { requested: true, suiteId: 'gui-foundation', partition: 'regular', audit: false };
  assert.equal(allowGuiPureReuse(options), true);
  for (const change of [{ requested: false }, { suiteId: 'all' }, { partition: 'links' }, { audit: true }]) {
    assert.equal(allowGuiPureReuse({ ...options, ...change }), false);
  }
});

test('モデル設定専用の変更を設定検証へ割り当て、削除と共有変更は全件へ戻す', () => {
  const model = 'src/electron/model-parameter-fields.js';
  assert.deepEqual(selectGuiSmokeFeatures([model]), ['settings']);
  assert.equal(selectGuiSmokeFeatures([model], { deletedPaths: [model] }), null);
  assert.equal(selectGuiSmokeFeatures([model, 'src/electron/project-ui.js']), null);
});

test('設定専用スモークの変更は一度だけ設定検証を選び、共有補助は全件へ戻す', () => {
  const drawers = 'src/electron/gui-smoke-settings-drawers.js';
  const policy = 'src/electron/gui-smoke-command-policy.js';
  const media = 'src/electron/gui-smoke-media.js';
  assert.deepEqual(selectGuiSmokeFeatures([drawers, drawers]), ['settings-layout']);
  assert.deepEqual(selectGuiSmokeFeatures([drawers, policy, drawers]), ['settings']);
  assert.deepEqual(selectGuiSmokeFeatures([media, drawers]), ['settings-layout', 'media']);
  assert.equal(selectGuiSmokeFeatures([drawers], { deletedPaths: [drawers] }), null);
  assert.equal(selectGuiSmokeFeatures([drawers, 'src/electron/gui-smoke-state-wait.js']), null);
});
