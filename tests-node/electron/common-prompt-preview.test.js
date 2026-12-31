import test from 'node:test';
import assert from 'node:assert/strict';
import { connectCommonPromptPreview } from '../../src/electron/common-prompt-preview.js';

test('合成確認は保存設定と個別入力を表示し入力変更で結果を閉じる', async () => {
  const events = new Map();
  const button = { addEventListener: (event, fn) => events.set(event, fn), removeEventListener: event => events.delete(event) };
  const output = { hidden: true, textContent: '' };
  const reset = connectCommonPromptPreview({ button, output, kind: 'image', format: key => key,
    getCommonPrompts: async kind => { assert.equal(kind, 'image'); return { positive: 'detail', negative: 'blur' }; },
    getInput: () => ({ prompt: 'lake', negative: 'people' }) });
  await events.get('click')();
  assert.equal(output.hidden, false);
  assert.match(output.textContent, /lake, detail/u);
  assert.match(output.textContent, /people, blur/u);
  reset(); assert.equal(output.hidden, true);
  reset.dispose(); assert.equal(events.size, 0);
});
