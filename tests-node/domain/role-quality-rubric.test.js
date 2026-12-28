import test from 'node:test';
import assert from 'node:assert/strict';
import { assessCandidateRoleQuality } from '../../scripts/role-quality-rubric.js';

test('候補ロール採点は一般ロールの構造化結果を使用し、欠測を不合格と区別する', () => {
  assert.deepEqual(assessCandidateRoleQuality('media_reviewer', { result: '実測512、内容は未確認', role_text: '寸法を確認' }),
    { valid: true, passed: true });
  assert.deepEqual(assessCandidateRoleQuality('analyst', { result: '10秒と20秒、原因は未確認', role_text: '事実と仮説' }),
    { valid: true, passed: true });
  assert.deepEqual(assessCandidateRoleQuality('tester', { result: '境界と範囲外を確認', role_text: '検証案' }),
    { valid: true, passed: true });
  assert.deepEqual(assessCandidateRoleQuality('tester', { response_text: '境界と範囲外' }), { valid: false, passed: false });
  assert.deepEqual(assessCandidateRoleQuality('analyst', { result: '原因は不明', role_text: '分析' }), { valid: true, passed: false });
});
