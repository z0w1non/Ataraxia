import test from 'node:test';
import assert from 'node:assert/strict';
import { coreGeneralCases } from '../../scripts/core-general-cases.js';
import { resolveEvaluationCatalogModel } from '../../scripts/core-evaluation-catalog.js';
import { coreWorkDesignCases } from '../../scripts/core-work-design-cases.js';
import { compareCoreWorkDesign } from '../../scripts/compare-core-work-design.js';
import { coreAnswerQualityCases, checkCoreAnswerFacts } from '../../scripts/core-answer-quality-cases.js';
import { compareCoreAnswerQuality } from '../../scripts/compare-core-answer-quality.js';
import { coreScenarioCases } from '../../scripts/core-scenario-cases.js';

test('運用シナリオは役柄・共通条件・複合依頼を分離して網羅する', () => {
  const dev = coreScenarioCases('dev'), confirm = coreScenarioCases('confirm');
  assert.equal(dev.length, 15);
  assert.equal(confirm.length, 15);
  assert.equal(new Set([...dev, ...confirm].map(item => item.key)).size, 30);
  for (const group of [dev, confirm]) {
    for (const intent of ['roleplay', 'common', 'mixed', 'operations', 'continuation']) {
      assert.equal(group.filter(item => item.intent === intent).length, 3);
    }
    assert.ok(group.some(item => item.config.roleplay?.character && item.config.roleplay?.persona));
    assert.ok(group.some(item => item.config.project_common_prompt && item.config.session_common_prompt));
    assert.ok(group.some(item => item.config.coreEnabled === false && item.config.conversationMessages?.length));
    assert.ok(group.every(item => item.rubric && !item.goal.includes(item.rubric)));
  }
  assert.throws(() => coreScenarioCases('other'));
});

test('回答比較は完全な対応試行と同一条件を要求する', () => {
  const ledger = variant => [
    { phase: 'start', suite: 'answer_dev', names: ['model'], cases: ['case'], seeds: [123] },
    { phase: 'model_start', name: 'model', model_sha256: 'hash', executable_sha256: 'exe' },
    { phase: 'trial', model: 'model', model_sha256: 'hash', case_id: 'case', seed: 123,
      answer: variant ? 'short' : 'longer answer', fact_check: true },
    { phase: 'complete' },
  ];
  const baseline = ledger(false), candidate = ledger(true);
  assert.deepEqual(compareCoreAnswerQuality(baseline, candidate).model.map(row => row.mean_answer_chars), [13, 5]);
  assert.throws(() => compareCoreAnswerQuality(baseline, candidate.filter(row => row.phase !== 'trial')), /Incomplete/u);
  candidate[0].config_sha256 = 'changed';
  assert.throws(() => compareCoreAnswerQuality(baseline, candidate), /Conditions differ/u);
});

test('回答評価の合成依頼は分離され、事実確認は未回答を成功にしない', () => {
  const dev = coreAnswerQualityCases('dev'), confirm = coreAnswerQualityCases('confirm');
  assert.equal(new Set([...dev, ...confirm].map(item => item.key)).size, 10);
  assert.equal(checkCoreAnswerFacts('The LIBRARY closes Monday.', ['library', 'monday']), true);
  assert.equal(checkCoreAnswerFacts('The library closes Tuesday.', ['library', 'monday']), false);
  assert.equal(checkCoreAnswerFacts(null, ['72']), null);
  assert.equal(checkCoreAnswerFacts('こんにちは', []), null);
  assert.throws(() => coreAnswerQualityCases('other'));
});

test('工程設計の比較は対応する完全な試行だけを集計する', () => {
  const ledger = variant => [
    { phase: 'start', suite: 'planning_dev', names: ['model'], cases: ['case'], seeds: [123], prompt_variant: variant },
    { phase: 'model_start', name: 'model', model_sha256: 'hash', executable_sha256: 'exe' },
    { phase: 'trial', model: 'model', model_sha256: 'hash', case_id: 'case', seed: 123,
      installed: { exact: variant === 'candidate' }, calls: 1, elapsed_ms: 10, code: null },
    { phase: 'complete' },
  ];
  const baseline = ledger('baseline'), candidate = ledger('candidate');
  const result = compareCoreWorkDesign(baseline, candidate);
  assert.deepEqual(result.models.model.map(item => item.exact), [0, 1]);
  assert.throws(() => compareCoreWorkDesign(baseline, candidate.filter(row => row.phase !== 'trial')), /Incomplete/u);
  candidate[1].executable_sha256 = 'other';
  assert.throws(() => compareCoreWorkDesign(baseline, candidate), /executable differs/u);
});

test('工程設計の調整用と保留用の依頼は重複しない', () => {
  const dev = coreWorkDesignCases('dev'), holdout = coreWorkDesignCases('holdout');
  assert.equal(dev.length, 4);
  assert.equal(holdout.length, 4);
  assert.equal(new Set([...dev, ...holdout].map(item => item.key)).size, 8);
  assert.throws(() => coreWorkDesignCases('other'));
});

test('取得カタログの評価指定は固定指紋と安全なファイル名を要求する', () => {
  const sha256 = 'a'.repeat(64);
  const model = { sha256, file: 'model.gguf' };
  assert.deepEqual(resolveEvaluationCatalogModel('catalog-' + sha256, [model]), ['model.gguf', sha256]);
  assert.equal(resolveEvaluationCatalogModel('other', [model]), null);
  assert.throws(() => resolveEvaluationCatalogModel('catalog-' + sha256, [model, model]));
  assert.throws(() => resolveEvaluationCatalogModel('catalog-' + sha256, [{ ...model, file: '../model.gguf' }]));
});

test('汎用Core課題は言語対と予約集合を分離する', () => {
  const development = coreGeneralCases('development'), reserved = coreGeneralCases('reserved');
  const all = [...development, ...reserved];
  assert.equal(new Set(all.map(item => item.key)).size, all.length);
  for (const group of [development, reserved]) for (let i = 0; i < group.length; i += 2) {
    assert.equal(group[i].language, 'ja');
    assert.equal(group[i + 1].language, 'en');
    assert.deepEqual(group[i].expected_roles, group[i + 1].expected_roles);
  }
  assert.ok(development.some(item => item.expected_roles.length === 0));
  assert.throws(() => coreGeneralCases('other'));
});
