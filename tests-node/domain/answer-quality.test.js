import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAnswerQualityPatches, bindAnswerRequirements, createAnswerQualityRole, planAnswerQuality, renderRoleplayQualityPatches, segmentAnswer, validateAnswerQualityReview } from '../../src/domain/answer-quality.js';
import { resolveRoleGeneration } from '../../src/domain/generation-profiles.js';

test('役柄の修復は元の区間種別と区切りを使い、禁止された並びを拒否する', () => {
  const format = { dialogue_template: '「{text}」', narration_template: '*{text}*', separator: '\n',
    dialogue_policy: 'required', narration_policy: 'optional', order: { mode: 'exact', kinds: ['narration', 'dialogue'] } };
  const segments = [{ id: 'S1', kind: 'narration', text: '*示す*\n' }, { id: 'S2', kind: 'dialogue', text: '「誤り」' }];
  const failures = [{ id: 'check-1', segment_id: 'S2' }];
  assert.deepEqual(renderRoleplayQualityPatches({ patches: { 'check-1': '訂正' } }, failures, segments, format),
    { patches: { 'check-1': '「訂正」' }, kinds: { 'check-1': 'dialogue' } });
  assert.throws(() => renderRoleplayQualityPatches({ patches: { 'check-1': '追記' }, patch_kinds: { 'check-1': 'narration' } },
    [{ id: 'check-1', segment_id: '' }], segments, format), { code: 'ANSWER_QUALITY_PATCH_INVALID' });
  const role = createAnswerQualityRole('repair', [{ id: 'check-1', segment_id: '' }], segments, format);
  assert.deepEqual(role.output_schema.properties.patch_kinds.properties['check-1'].enum, ['dialogue', 'narration']);
});

test('品質検査の指示を判定対象の次元に限定する', () => {
  const segments = segmentAnswer('回答。');
  const content = createAnswerQualityRole('review', [{ id: 'a', dimension: 'content' }], segments);
  const format = createAnswerQualityRole('review', [{ id: 'b', dimension: 'format' }], segments);
  assert.match(content.purpose, /formatting defect alone cannot fail/u);
  assert.match(format.purpose, /Do not fail this check for factual or speaker issues/u);
});

test('会話を軽量に保ち、複合作業と役柄に検査を構成する', () => {
  assert.equal(planAnswerQuality({ interpretation: { modes: ['conversation'], criteria: ['自然に応答'] } }), null);
  assert.equal(planAnswerQuality({ interpretation: { modes: ['work'], answer_review: 'direct', criteria: ['計算'] } }), null);
  assert.ok(planAnswerQuality({ interpretation: { modes: ['work'], answer_review: 'direct', criteria: ['計算', '回答'] } }));
  assert.ok(planAnswerQuality({ interpretation: { modes: ['work'], answer_review: 'direct' }, hasConversationHistory: true }));
  assert.ok(planAnswerQuality({ interpretation: { modes: ['roleplay'] } }).checks.some(check => check.dimension === 'speaker'));
  const roleplay = planAnswerQuality({ interpretation: { modes: ['roleplay'], criteria: ['推測された条件'] } });
  assert.equal(roleplay.roleplayOnly, true);
  assert.deepEqual(roleplay.checks.map(check => check.dimension), ['content', 'speaker', 'format', 'constraint']);
  assert.doesNotMatch(roleplay.checks[0].instruction, /推測された条件/u);
  assert.equal(planAnswerQuality({ interpretation: { modes: ['work'], answer_review: 'individual', criteria: ['根拠'] } }).checks.length, 4);
  const plan = planAnswerQuality({ interpretation: { modes: ['work'], criteria: ['比較', '根拠', '比較'] },
    roleplay: { character: { name: '案内係' } } });
  assert.deepEqual(plan.checks.map(check => check.dimension), ['content', 'content', 'content', 'speaker', 'format', 'constraint']);
  const bound = bindAnswerRequirements(plan, ['比較を示す']);
  assert.deepEqual(bound.checks.map(check => check.dimension), ['content', 'content', 'speaker', 'format', 'constraint']);
  assert.match(bound.checks[1].instruction, /original current request/u);
});

test('独自ロールの生成方針とモデル別設定を優先順位どおり適用する', () => {
  const config = { model_id: 'local', generation_profiles: { enabled: true, roles: { custom: { top_p: 0.9 } },
    models: { local: { roles: { custom: { temperature: 0.3 } } } } } };
  const resolved = resolveRoleGeneration(config, { id: 'custom', generation_style: 'precise' }, { generation_style: 'expressive' });
  assert.deepEqual(resolved.override, { temperature: 0.3, top_p: 0.9 });
  assert.equal(config.override, undefined);
});

test('検査は区間IDを検証し、合格と失敗を分離する', () => {
  const checks = [{ id: 'a' }, { id: 'b' }];
  const segments = segmentAnswer('根拠。誤り。');
  const review = { result: '確認', checks: {
    a: { status: 'pass', segment_ids: ['S1'], feedback: '根拠を確認' },
    b: { status: 'fail', segment_ids: ['S2'], feedback: '訂正する' },
  } };
  const result = validateAnswerQualityReview(review, checks, segments);
  assert.deepEqual(result.protectedSegmentIds, ['S1']);
  assert.equal(result.failures[0].segment_id, 'S2');
  assert.throws(() => validateAnswerQualityReview({ ...review, checks: { a: review.checks.a } }, checks, segments));
  assert.throws(() => validateAnswerQualityReview(review, checks, segments.slice(0, 1)));
  const wholeAnswer = validateAnswerQualityReview({ ...review, checks: { ...review.checks,
    a: { ...review.checks.a, segment_ids: [] } } }, checks, segments);
  assert.deepEqual(wholeAnswer.protectedSegmentIds, ['S1', 'S2']);
  const multiple = validateAnswerQualityReview({ ...review, checks: { ...review.checks,
    b: { ...review.checks.b, segment_ids: ['S2', 'S2', 'S1'], feedback: '' } } }, checks, segments);
  assert.equal(multiple.failures[0].segment_id, 'S2');
  assert.ok(multiple.failures[0].feedback);
  assert.equal(segmentAnswer('改行。\n次の行。').map(segment => segment.text).join(''), '改行。\n次の行。');
});

test('部分修復は合格区間と無関係な本文を保持する', () => {
  const failures = [{ id: 'b', segment_id: 'S2' }];
  assert.equal(applyAnswerQualityPatches('根拠。誤り。結論。', { b: '訂正。' }, failures, ['S1']), '根拠。訂正。結論。');
  assert.throws(() => applyAnswerQualityPatches('根拠。誤り。', { b: '変更' }, failures, ['S2']));
  assert.throws(() => applyAnswerQualityPatches('根拠。誤り。', { a: '変更' }, failures, ['S1']));
  assert.equal(applyAnswerQualityPatches('根拠。', { b: '追記' }, [{ id: 'b', segment_id: '' }], ['S1']), '根拠。追記');
  assert.equal(applyAnswerQualityPatches('根拠。', { a: '追記1', b: '追記2' },
    [{ id: 'a', segment_id: '' }, { id: 'b', segment_id: '' }], ['S1']), '根拠。追記1\n追記2');
});
