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
