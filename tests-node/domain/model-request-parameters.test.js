import test from 'node:test';
import assert from 'node:assert/strict';
import { MODEL_REQUEST_PARAMETER_RULES, validateModelRequestParameters } from '../../src/domain/model-request-parameters.js';

test('共有Domain規則を全数値欄の下限・上限・stepに適用する', () => {
  const expected = {
    context_size: [1024, 16384, 256], max_tokens: [1, 16384, 1], temperature: [0, 2, 0.01],
    top_p: [0, 1, 0.01], top_k: [0, 200, 1], presence_penalty: [-2, 2, 0.01],
    frequency_penalty: [-2, 2, 0.01], repetition_penalty: [0, 2, 0.01], seed: [-1, 2147483647, 1],
  };
  assert.deepEqual(Object.keys(MODEL_REQUEST_PARAMETER_RULES), Object.keys(expected));
  for (const [name, [min, max, step]] of Object.entries(expected)) {
    assert.deepEqual(MODEL_REQUEST_PARAMETER_RULES[name], { min, max, step });
    assert.equal(validateModelRequestParameters({ [name]: min })[name], min);
    assert.equal(validateModelRequestParameters({ [name]: max })[name], max);
    assert.equal(validateModelRequestParameters({ [name]: min + step })[name], min + step);
    assert.throws(() => validateModelRequestParameters({ [name]: min + step / 2 }), RangeError);
    assert.throws(() => validateModelRequestParameters({ [name]: min - step }), RangeError);
    assert.throws(() => validateModelRequestParameters({ [name]: max + step }), RangeError);
  }
});

test('全数値パラメータでNaNと正負Infinityを拒否する', () => {
  for (const name of Object.keys(MODEL_REQUEST_PARAMETER_RULES)) {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      assert.throws(() => validateModelRequestParameters({ [name]: value }), TypeError,
        `${name} must reject ${String(value)}`);
    }
  }
});

test('stop欄は文字列配列で保持し、未定義のscalar parameterも維持する', () => {
  const input = { stop: ['END', 'HALT'], custom_flag: true, vendor_value: 12 };
  assert.deepEqual(validateModelRequestParameters(input), input);
  assert.throws(() => validateModelRequestParameters({ stop: ['END', 2] }), TypeError);
});
