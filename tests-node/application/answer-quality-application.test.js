import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareAnswerQualityPlan, reviewAndRepairAnswer } from '../../src/application/answer-quality-application.js';
import { planAnswerQuality } from '../../src/domain/answer-quality.js';
import { createRoleExecutionApplication } from '../../src/application/role-execution-application.js';
import { createSessionTaskRoleDefinitions } from '../../src/application/session-task-template.js';
import { readConfigurationSection } from '../configuration-fixture.js';

const plan = { checks: [{ id: 'check-1', dimension: 'content', instruction: '根拠' },
  { id: 'check-2', dimension: 'format', instruction: '形式' }], roleplay: '', conditions: '' };
const review = (checks, pass) => ({ result: '確認', checks: Object.fromEntries(checks.map(({ id }) => [id,
  id === 'check-1' ? { status: 'pass', segment_ids: ['S1'], feedback: '根拠を確認' }
    : { status: pass ? 'pass' : 'fail', segment_ids: ['S2'], feedback: pass ? '訂正を確認' : '訂正する' }])) });
const requirements = () => ({ result: '確認', requirements: ['根拠'] });

test('役柄だけの回答は要件を再生成せず原文から個別検査を構成する', async () => {
  const plan = planAnswerQuality({ interpretation: { modes: ['roleplay'], criteria: ['推測'] } });
  const prepared = await prepareAnswerQualityPlan({ plan, executeRole: async () => { throw new Error('Unexpected call'); } });
  assert.equal(prepared.prepared, true);
  assert.deepEqual(prepared.checks.map(check => check.dimension), ['content', 'speaker', 'format', 'constraint']);
});

test('新規タスクのロールは明示した生成方針を保持し、不正な値を拒否する', async () => {
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  contracts.generic_agent.roles[0].generation_style = 'precise';
  const roles = createSessionTaskRoleDefinitions({ roleContracts: contracts, locale: {} });
  assert.equal(roles[0].generation_style, 'precise');
  contracts.generic_agent.roles[0].generation_style = 'unknown';
  assert.throws(() => createSessionTaskRoleDefinitions({ roleContracts: contracts, locale: {} }));
});

test('合格済み本文を保持して失敗箇所を修復し再検査する', async () => {
  const calls = [], assessments = [];
  const executeRole = async args => {
    calls.push(args);
    if (args.role.id === 'answer_quality_requirements') return requirements();
    if (args.role.id === 'answer_quality_review') return review(args.input.checks, args.input.answer.includes('訂正'));
    assert.deepEqual(args.input.failures.map(item => item.id), ['check-2']);
    assert.deepEqual(args.input.protected_segment_ids, ['S1']);
    return { result: '修復', patches: { 'check-2': '訂正。' } };
  };
  assert.equal(await reviewAndRepairAnswer({ executeRole, answer: '根拠。誤り。', request: '依頼', plan, config: {},
    onAnswerQuality: value => assessments.push(value) }), '根拠。訂正。');
  assert.deepEqual(calls.map(call => call.role.id), ['answer_quality_requirements', ...Array(3).fill('answer_quality_review'),
    'answer_quality_repair', ...Array(3).fill('answer_quality_review')]);
  assert.deepEqual(assessments.map(item => item.repair_attempts), [0, 1]);
  assert.deepEqual(assessments[0].checks.map(item => item.status), ['pass', 'fail', 'fail']);
  assert.deepEqual(assessments[1].checks.map(item => item.status), ['pass', 'pass', 'pass']);
});

test('修復後も不合格なら成功とせず、試行を制限する', async () => {
  let calls = 0;
  const executeRole = async ({ role, input }) => {
    calls++;
    if (role.id === 'answer_quality_requirements') return requirements();
    if (role.id === 'answer_quality_review') return review(input.checks, false);
    return { result: '修復', patches: { 'check-2': input.answer.includes('誤り') ? '訂正。' : '誤り。' } };
  };
  await assert.rejects(reviewAndRepairAnswer({ executeRole, answer: '根拠。誤り。', request: '依頼', plan, config: {} }),
    { code: 'ANSWER_QUALITY_UNRESOLVED' });
  assert.equal(calls, 12);
});

test('合格区間と失敗箇所が重なる場合は本文を保持して不足分を追加する', async () => {
  let repaired = false;
  const executeRole = async ({ role, input }) => {
    if (role.id === 'answer_quality_requirements') return requirements();
    if (role.id === 'answer_quality_review') {
      const id = input.checks[0].id;
      return { result: '確認', checks: { [id]: {
        status: id === 'check-2' && !repaired ? 'fail' : 'pass', segment_ids: ['S1'], feedback: '確認結果',
      } } };
    }
    assert.equal(input.failures[0].segment_id, '');
    repaired = true;
    return { result: '追加', patches: { 'check-2': '不足分。' } };
  };
  assert.equal(await reviewAndRepairAnswer({ executeRole, answer: '保持する。', request: '依頼', plan, config: {} }), '保持する。不足分。');
});

test('回答ロールの実行経路で検査と修復を行う', async () => {
  const calls = [], assessments = [];
  let repaired = false;
  const executeRole = createRoleExecutionApplication({ resolveSystemPrompt: async role => role.purpose,
    monotonicNow: () => 0, sendCompletion: async (_config, request) => {
      const name = request.response_format.json_schema.name;
      calls.push(name);
      let response;
      if (name === 'answer_response') response = { result: '完了', role_text: '回答', response_text: '根拠。誤り。' };
      else if (name === 'answer_quality_requirements_response') {
        assert.ok(request.messages.some(message => typeof message.content === 'string'
          && message.content.includes('プロジェクト条件') && message.content.includes('エージェント条件')));
        response = requirements();
      }
      else if (name === 'answer_quality_review_response') {
        const ids = Object.keys(request.response_format.json_schema.schema.properties.checks.properties);
        response = { result: '確認', checks: Object.fromEntries(ids.map(id => [id, {
          status: id === 'check-2' && !repaired ? 'fail' : 'pass',
          segment_ids: [id === 'check-2' ? 'S2' : 'S1'], feedback: '訂正する',
        }])) };
      } else if (name === 'answer_quality_repair_response') {
        repaired = true;
        response = { result: '修復', patches: { 'check-2': '訂正。' } };
      }
      else throw new Error('Unexpected role.');
      return { choices: [{ message: { content: JSON.stringify(response) } }] };
    } });
  const role = { id: 'answer', purpose: 'Answer the request.', system_prompt: '',
    input_schema: { type: 'object', additionalProperties: false, required: ['goal'], properties: { goal: { type: 'string' } } },
    output_schema: { type: 'object', additionalProperties: false, required: ['result', 'role_text', 'response_text'],
      properties: { result: { type: 'string' }, role_text: { type: 'string' }, response_text: { type: 'string' } } } };
  const result = await executeRole({ role, input: { goal: '比較して根拠を示す',
    interpretation: { modes: ['work'], criteria: ['根拠', '比較'] } }, qualityReview: true,
    config: { project_common_prompt: 'プロジェクト条件', agent_common_prompt: 'エージェント条件' },
    onAnswerQuality: value => assessments.push(value) });
  assert.equal(result.response_text, '根拠。訂正。');
  assert.deepEqual(calls, ['answer_quality_requirements_response', 'answer_response', ...Array(4).fill('answer_quality_review_response'),
    'answer_quality_repair_response', ...Array(4).fill('answer_quality_review_response')]);
  assert.deepEqual(assessments.map(item => item.repair_attempts), [0, 1]);
});
