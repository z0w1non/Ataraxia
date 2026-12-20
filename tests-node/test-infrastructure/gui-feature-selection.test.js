import test from 'node:test';
import assert from 'node:assert/strict';
import { selectGuiSmokeFeatures } from './gui-test-runner.js';

test('モデル設定専用の変更を設定検証へ割り当て、削除と共有変更は全件へ戻す', () => {
  const model = 'src/electron/model-parameter-fields.js';
  assert.deepEqual(selectGuiSmokeFeatures([model]), ['settings']);
  assert.equal(selectGuiSmokeFeatures([model], { deletedPaths: [model] }), null);
  assert.equal(selectGuiSmokeFeatures([model, 'src/electron/project-ui.js']), null);
});
