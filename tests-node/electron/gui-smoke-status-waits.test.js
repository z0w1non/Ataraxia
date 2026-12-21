import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectModelComparison } from '../../src/electron/gui-smoke-conversation-checks.js';
import { inspectResponseRefinement } from '../../src/electron/gui-smoke-response-refinement.js';

test('候補保存と復元は選択名ではなく操作結果の状態欄を待つ', () => {
  for (const inspect of [inspectModelComparison, inspectResponseRefinement]) {
    const source = inspect.toString();
    assert.doesNotMatch(source, /#selected-session'\)\.textContent\s*(?:!==|\.includes)/u);
    assert.match(source, /#project-status/u);
  }
});

test('保存済み回答の比較取消は固定時間を待たず閉状態と保存結果を照合する', () => {
  const source = inspectModelComparison.toString();
  assert.doesNotMatch(source, /saved-response-cancel'\)\?\.click\(\);\s*await new Promise\(\(resolve\) => setTimeout\(resolve, 30\)\)/u);
  assert.match(source, /!savedComparisonDialog\?\.open/u);
  assert.match(source, /cancelledComparison = await window\.ataraxia\.conversation\.get/u);
});
