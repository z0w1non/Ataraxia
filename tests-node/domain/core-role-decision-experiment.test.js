import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecisionSchema, convertCoreDecision } from '../../scripts/core-role-decision-experiment.js';

test('Coreの位置判断はカタログの順序と独立して作業列へ変換する', () => {
  const roles = [{ id: 'custom', display_name: '独自' }, { id: 'execute', display_name: '実行' }, { id: 'check', display_name: '確認' }];
  const schema = createDecisionSchema(roles, 3);
  assert.deepEqual(schema.properties.positions.required, ['custom', 'execute', 'check']);
  const result = convertCoreDecision({ result: '設計', role_text: '設計', clarification_questions: [],
    positions: { custom: 0, execute: 1, check: 2 } }, roles, 3);
  assert.deepEqual(result.workflow.roles, [{ role: 'execute', display_name: '実行' }, { role: 'check', display_name: '確認' }]);
  assert.throws(() => convertCoreDecision({ positions: { custom: 1, execute: 1, check: 0 } }, roles, 3), { code: 'WORKFLOW_INVALID' });
  assert.throws(() => convertCoreDecision({ positions: { custom: 1, execute: 0, check: 0 }, clarification_questions: [{}] }, roles, 3),
    { code: 'WORKFLOW_INVALID' });
  assert.throws(() => createDecisionSchema([{ id: '__proto__' }], 3));
});
