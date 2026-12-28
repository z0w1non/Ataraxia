import test from 'node:test';
import assert from 'node:assert/strict';
import { satisfiesImplicitInformationAnswer, evaluateImplicitWorkflow } from '../support/implicit-information-answer-contract.js';
import { readFile } from 'node:fs/promises';

test('implicit information answers accept Japanese causal paraphrases and reject incomplete or misleading answers', () => {
  const arithmetic = '2 + 2 = 4 というのは、二つの数量を合わせた合計だからです。';
  const material = '同じ 温度 なら 金属 の 熱 伝導率 が高く、手 から 熱 が移動します。木 は熱を伝えにくいため、金属を冷たく感じます。木も手から熱を受け取ります。';
  assert.equal(satisfiesImplicitInformationAnswer(arithmetic, 'arithmetic'), true);
  assert.equal(satisfiesImplicitInformationAnswer(material, 'material_perception'), true);
  assert.equal(satisfiesImplicitInformationAnswer('2 + 2 = 4。', 'arithmetic'), false);
  assert.equal(satisfiesImplicitInformationAnswer('ユーザーは答えを求めていました。2 + 2 = 4 は合計です。', 'arithmetic'), false);
  assert.equal(satisfiesImplicitInformationAnswer('同じ室温で金属は冷たく感じます。木は熱を奪わないからです。', 'material_perception'), false);
  assert.equal(satisfiesImplicitInformationAnswer('同じ室温でも金属は冷たく感じます。木の表面は乾いています。', 'material_perception'), false);
});

test('implicit information answer validator rejects unknown scenarios and non-text values', () => {
  assert.equal(satisfiesImplicitInformationAnswer('2 + 2 = 4。', 'other'), false);
  assert.equal(satisfiesImplicitInformationAnswer(null, 'arithmetic'), false);
  assert.equal(satisfiesImplicitInformationAnswer('   ', 'arithmetic'), false);
});

test('間接的な情報依頼はResearcherとReporterの実行、無変更、説明を要求する', () => {
  const answer = '2 + 2 = 4 は二つの数量を合わせた合計です。';
  const run = { scenario: 'arithmetic', before: [], after: [], executedRoles: ['core', 'researcher', 'reporter'],
    roleResults: [{ role: 'researcher', result: {} }, { role: 'reporter', result: { response_text: answer } }], responseText: answer };
  assert.equal(evaluateImplicitWorkflow(run), true);
  assert.equal(evaluateImplicitWorkflow({ ...run, executedRoles: ['core', 'researcher', 'answer'],
    roleResults: [run.roleResults[0], { ...run.roleResults[1], role: 'answer' }] }), true);
  assert.equal(evaluateImplicitWorkflow({ ...run, after: [{ path: 'answer.txt' }] }), false);
  assert.equal(evaluateImplicitWorkflow({ ...run, executedRoles: ['core', 'reporter'] }), false);
  assert.equal(evaluateImplicitWorkflow({ ...run, roleResults: [{ ...run.roleResults[0], commands_run: ['test'] }, run.roleResults[1]] }), false);
  assert.equal(evaluateImplicitWorkflow({ ...run, responseText: '4' }), false);
});

test('算術の間接依頼ベンチマークは旧依頼と期待ロールを保持する', async () => {
  const benchmark = JSON.parse(await readFile(new URL('../../tests/data/implicit-information-benchmark.json', import.meta.url), 'utf8'));
  const [item] = benchmark.cases;
  assert.equal(item.scenario, 'implicit_information');
  assert.deepEqual(item.expected_roles, ['researcher']);
  assert.ok(item.goal.includes('I keep circling back to why adding two and two gives four'));
});
