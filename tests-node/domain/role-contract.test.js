import test from 'node:test';
import assert from 'node:assert/strict';
import { assertRoleDefinition } from '../../src/domain/role-contract.js';

test('独自ロールも共通の入出力契約を満たし、不正な定義は拒否する', () => {
  const role = { id: 'custom_analysis', purpose: '合成資料を調べる',
    input_schema: { type: 'object', properties: {} },
    output_schema: { type: 'object', properties: { result: { type: 'string' } }, required: ['result'] } };
  assert.doesNotThrow(() => assertRoleDefinition(role));
  for (const change of [{ id: undefined }, { id: '../custom' }, { purpose: '' }, { input_schema: null },
    { output_schema: { type: 'object', properties: { result: { type: 'number' } }, required: ['result'] } }]) {
    assert.throws(() => assertRoleDefinition({ ...role, ...change }), /role definition/u);
  }
});
