import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectModelParameterMirror } from '../../src/electron/gui-smoke-model-parameters.js';

test('生成パラメータの共有検査は表示版と非表示版に接続される', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok([...main.matchAll(/inspectModelParameterMirror\.toString\(\)/gu)].length >= 2);
  assert.match(main, /!result\.modelParameterMirror\?\.passed/u);
});

test('生成パラメータ検査は入力イベントで内部状態を照合し元の入力へ戻す', () => {
  const previous = globalThis.document;
  const fields = new Map();
  const state = {};
  const names = ['context_size', 'max_tokens', 'temperature', 'top_p', 'top_k', 'presence_penalty', 'frequency_penalty', 'repetition_penalty', 'seed', 'stop'];
  for (const name of names) {
    state[name] = name === 'stop' ? [] : 1;
    const field = { value: name === 'stop' ? '' : '1', dispatchEvent(event) {
      if (event.type === 'input') {
        if (name !== 'stop' && field.value === '') return;
        state[name] = name === 'stop' ? field.value.split('\n').filter(Boolean) : Number(field.value);
        fields.get('#model-request-parameters').value = JSON.stringify(state);
      }
    } };
    fields.set('#model-parameter-' + name, field);
    fields.set('#model-parameter-' + name + '-range', field);
  }
  fields.set('#model-request-parameters', { value: JSON.stringify(state) });
  fields.set('#model-thinking-enabled', { checked: false, dispatchEvent() {} });
  fields.set('#model-parameter-seed-auto', { click() {
    const seed = fields.get('#model-parameter-seed');
    seed.value = '-1';
    seed.dispatchEvent({ type: 'input' });
  } });
  try {
    globalThis.document = { querySelector: (selector) => fields.get(selector) };
    const result = inspectModelParameterMirror();
    assert.equal(result.passed, true);
    assert.equal(result.restored, true);
    assert.equal(result.invalidInputRejected, true);
    assert.equal(fields.get('#model-parameter-seed').value, '1');
    assert.equal(fields.get('#model-parameter-stop').value, '');
  } finally { globalThis.document = previous; }
});
