import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeGuiSuiteSelection } from './gui-suite-selection.js';

test('共有GUI選択は明示suiteと実在するテストだけを順序どおり受け取る', () => {
  const options = { suiteId: 'gui-a', testFiles: ['a.test.js', 'b.test.js'] };
  assert.deepEqual(decodeGuiSuiteSelection(JSON.stringify({ suiteId: 'gui-a', files: ['b.test.js', 'a.test.js'] }), options),
    ['b.test.js', 'a.test.js']);
  for (const value of ['{}', '{"suiteId":"gui-b","files":["a.test.js"]}',
    '{"suiteId":"gui-a","files":["../a.test.js"]}', '{"suiteId":"gui-a","files":["a.test.js","a.test.js"]}']) {
    assert.throws(() => decodeGuiSuiteSelection(value, options));
  }
  assert.equal(decodeGuiSuiteSelection(undefined, options), null);
});
