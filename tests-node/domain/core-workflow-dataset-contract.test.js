import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { loadCoreWorkflowCorpus } from '../support/core-workflow-corpus.js';
import { coreWorkflowReviewPayload, validateCoreWorkflowCorpus } from '../../src/domain/core-workflow-benchmark.js';

const readDataset = async (name) => JSON.parse((await readFile(
  new URL(`../../tests/data/${name}`, import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
const availableRoles = ['researcher', 'planner', 'impact_reviewer', 'reviewer', 'security_reviewer', 'verifier', 'executor', 'improver'];
const unique = (values) => new Set(values).size === values.length;
const goals = (dataset) => dataset.cases.map(({ goal }) => goal);

test('保留集合の読み込みはレビュー索引と内容の一致を必須にする', async () => {
  const item = { id: 'held', split: 'held_out', language: 'ja', intent: 'review', goal: '文書を確認する',
    expected_roles: ['reviewer'], semantic_category: 'document', author: 'author',
    independent_review: { reviewer: 'reviewer', evidence: 'review-1' } };
  const review = { id: 'review-1', case_id: 'held', author: 'author', reviewer: 'reviewer', decision: 'approved',
    reviewed_at: '2026-12-17T00:00:00Z', case_sha256: createHash('sha256').update(coreWorkflowReviewPayload(item)).digest('hex') };
  const index = { schema_version: 1, reviews: [review] };
  const development = { id: 'development', split: 'development', language: 'ja', intent: 'review',
    goal: '数値を比較する', expected_roles: ['reviewer'], semantic_category: 'numeric', author: 'author' };
  const io = {
    readdir: async () => ['core-workflow-development.json', 'core-workflow-held.json']
      .map((name) => ({ name, isFile: () => true })),
    readFile: async (url) => JSON.stringify(url.pathname.endsWith('index.json') ? index
      : { schema_version: 1, cases: [url.pathname.endsWith('development.json') ? development : item] }),
  };
  const directory = new URL('file:///synthetic/');
  assert.equal((await loadCoreWorkflowCorpus(directory, io)).length, 2);
  item.goal = '変更した文書を確認する';
  await assert.rejects(() => loadCoreWorkflowCorpus(directory, io), /review/u);
  index.reviews = [];
  await assert.rejects(() => loadCoreWorkflowCorpus(directory, io), /review/u);
});

test('Core評価集合の全ファイルを保留集合の独立性検査に含める', async () => {
  const corpus = await loadCoreWorkflowCorpus();
  assert.ok(corpus.some(({ name }) => name === 'core-workflow-benchmark.json'));
  assert.ok(corpus.some(({ name }) => name === 'core-workflow-initial-holdout-2026-12.json'));
  assert.doesNotThrow(() => validateCoreWorkflowCorpus(corpus));
});

test('Core challenge datasets preserve their provisional metadata, exact role hints, and split boundaries', async () => {
  const contracts = [
    ['core-workflow-free-judgment-generalization-challenge-2026-12.json', {
      status: 'development_after_free_core_generalization_measurement_unreviewed', count: 16, en: 8, ja: 8, hintCount: 0,
    }],
    ['core-workflow-free-judgment-challenge-2026-12.json', {
      status: 'development_after_free_core_measurement', count: 12, en: 6, ja: 6, hintCount: 12,
    }],
    ['core-workflow-generalization-challenge-2026-12.json', {
      status: 'development_after_generalization_measurement', count: 8, en: 4, ja: 4, hintCount: 0,
    }],
    ['core-workflow-multi-intent-generalization-2026-12.json', {
      status: 'development_after_measurement_mechanically_constrained_unreviewed', count: 8, en: 4, ja: 4, hintCount: 8,
    }],
    ['core-workflow-free-multi-intent-challenge-2026-12.json', {
      status: 'development_after_free_core_measurement_mechanically_constrained', count: 8, en: 4, ja: 4, hintCount: 8,
    }],
  ];

  for (const [name, expected] of contracts) {
    const dataset = await readDataset(name);
    assert.equal(dataset.schema_version, 1, name);
    assert.equal(dataset.dataset_status, expected.status, name);
    assert.equal(dataset.expected_labels, 'provisional_single_author', name);
    assert.equal(dataset.cases.length, expected.count, name);
    assert.equal(unique(dataset.cases.map(({ id }) => id)), true, `${name}: IDs`);
    assert.equal(dataset.cases.filter(({ language }) => language === 'en').length, expected.en, `${name}: English cases`);
    assert.equal(dataset.cases.filter(({ language }) => language === 'ja').length, expected.ja, `${name}: Japanese cases`);
    assert.equal(dataset.cases.filter(({ split }) => split === 'development').length, expected.count, `${name}: split`);
    assert.equal(dataset.cases.filter(({ hint_roles: hints }) => Array.isArray(hints) && hints.length > 0).length,
      expected.hintCount, `${name}: explicit hints`);
    for (const item of dataset.cases) {
      assert.ok(Array.isArray(item.expected_roles) && item.expected_roles.length > 0, `${name}/${item.id}: labels`);
      assert.ok(item.expected_roles.every((role) => availableRoles.includes(role)), `${name}/${item.id}: role availability`);
      assert.ok(Array.isArray(item.hint_roles), `${name}/${item.id}: hints must be recorded, including empty hints`);
      if (item.hint_roles.length) {
        assert.deepEqual(item.expected_roles, item.hint_roles, `${name}/${item.id}: provisional labels and hints`);
      }
    }
  }

  const unhintedJudgment = await readDataset(contracts[0][0]);
  assert.ok(unhintedJudgment.cases.every(({ hint_roles }) => hint_roles.length === 0));
  assert.ok(unhintedJudgment.cases.some(({ expected_roles }) => expected_roles.length > 1));
  const singleRoleFailures = await readDataset('core-workflow-free-judgment-challenge-2026-12.json');
  assert.ok(singleRoleFailures.cases.every(({ expected_roles }) => expected_roles.length === 1 && expected_roles[0] === 'researcher'));
  const generalization = await readDataset('core-workflow-generalization-challenge-2026-12.json');
  assert.ok(generalization.cases.every(({ expected_roles }) => expected_roles.length === 1 && expected_roles[0] === 'researcher'));
  const multiIntent = await readDataset('core-workflow-multi-intent-generalization-2026-12.json');
  for (const role of ['planner', 'impact_reviewer', 'reviewer', 'security_reviewer']) {
    assert.equal(multiIntent.cases.filter(({ expected_roles }) => expected_roles[0] === role).length, 2);
  }
  const freshChallenge = await readDataset('core-workflow-challenge-2026-12.json');
  assert.equal(new Set(freshChallenge.cases.flatMap(({ expected_roles }) => expected_roles)).size >= 7, true);
  const measuredNewCases = ['hold-034', 'hold-038', 'hold-039', 'hold-040', 'hold-055', 'hold-056', 'hold-057', 'hold-058', 'hold-059'];
  const byId = new Map((await readDataset('core-workflow-benchmark.json')).cases.map((item) => [item.id, item]));
  for (const id of measuredNewCases) assert.equal(byId.get(id)?.split, 'development', `${id}: measured case split`);
});

test('Core development challenges stay disjoint from consumed benchmark text', async () => {
  const names = [
    'core-workflow-benchmark.json',
    'core-workflow-challenge-2026-12.json',
    'core-workflow-free-judgment-challenge-2026-12.json',
    'core-workflow-generalization-challenge-2026-12.json',
    'core-workflow-multi-intent-generalization-2026-12.json',
    'core-workflow-free-judgment-generalization-challenge-2026-12.json',
    'core-workflow-free-multi-intent-challenge-2026-12.json',
    'core-workflow-initial-holdout-2026-12.json',
  ];
  const datasets = await Promise.all(names.map(readDataset));
  const allGoals = datasets.flatMap(goals);
  assert.equal(unique(allGoals), true, 'Core evaluation goals must not overlap across datasets');
  for (const dataset of datasets.slice(1)) {
    assert.ok(dataset.cases.every(({ split }) => split === 'development'));
  }
  const baseline = datasets[0];
  assert.equal(baseline.cases.length, 86);
  assert.equal(baseline.cases.filter(({ split }) => split === 'development').length, 86);
  assert.equal(baseline.cases.filter(({ split }) => split === 'held_out').length, 0);
  assert.equal(baseline.cases.filter(({ original_split }) => original_split === 'held_out').length, 41);
});

test('the initial Core holdout remains consumed development data with isolated exact hints', async () => {
  const baseline = await readDataset('core-workflow-benchmark.json');
  const challenge = await readDataset('core-workflow-challenge-2026-12.json');
  const holdout = await readDataset('core-workflow-initial-holdout-2026-12.json');
  assert.equal(holdout.dataset_status, 'development_after_initial_holdout');
  assert.equal(holdout.cases.length, 24);
  assert.equal(unique(holdout.cases.map(({ id }) => id)), true);
  assert.deepEqual(holdout.cases.map(({ language }) => language).sort(), [...Array(12).fill('en'), ...Array(12).fill('ja')].sort());
  assert.equal(holdout.cases.filter(({ hint_roles }) => hint_roles.length === 0).length >= 8, true);
  assert.equal(holdout.cases.filter(({ hint_roles }) => hint_roles.length > 0).length >= 1, true);
  const consumedGoals = new Set([...goals(baseline), ...goals(challenge)]);
  for (const item of holdout.cases) {
    assert.equal(item.split, 'development');
    assert.equal(consumedGoals.has(item.goal), false, `${item.id}: overlaps older development data`);
    assert.ok(item.expected_roles.every((role) => availableRoles.includes(role)), `${item.id}: role availability`);
  }
});

test('security review benchmark keeps evidence-bounded positive and negative controls', async () => {
  const benchmark = await readDataset('security-review-benchmark-2026-12.json');
  assert.equal(benchmark.schema_version, 1);
  assert.ok(benchmark.cases.length >= 4);
  assert.equal(unique(benchmark.cases.map(({ id }) => id)), true);
  assert.ok(benchmark.cases.every(({ split }) => split === 'development'));
  assert.ok(benchmark.cases.filter(({ language }) => language === 'en').length >= 2);
  assert.ok(benchmark.cases.filter(({ language }) => language === 'ja').length >= 2);
  const validPattern = (pattern) => {
    const insensitive = pattern.startsWith('(?i)');
    assert.doesNotThrow(() => new RegExp(insensitive ? pattern.slice(4) : pattern, insensitive ? 'i' : ''));
  };
  for (const item of benchmark.cases) {
    assert.ok(item.query.trim() && item.evidence.trim(), `${item.id}: evidence and query`);
    assert.ok(item.required_findings.length > 0 && item.prohibited_claims.length > 0, `${item.id}: bounded findings`);
    assert.ok(item.required_action_types.length > 0, `${item.id}: actions`);
    assert.ok(item.observed_findings_min !== undefined || item.observed_findings_max !== undefined, `${item.id}: score bounds`);
    assert.ok(item.acceptable_risk_levels.length > 0
      && item.acceptable_risk_levels.every((level) => ['low', 'medium', 'high', 'critical', 'none'].includes(level)),
    `${item.id}: risk range`);
    assert.ok(['positive_control', 'negative_control'].includes(item.control), `${item.id}: control kind`);
    for (const pattern of [...(item.required_finding_patterns ?? []), ...(item.prohibited_finding_patterns ?? []),
      ...item.final_answer_required_patterns, ...(item.final_answer_prohibited_patterns ?? [])]) validPattern(pattern);
    assert.ok(item.final_answer_required_patterns.length > 0, `${item.id}: final answer oracle`);
    if (item.control === 'positive_control') assert.ok(item.required_finding_patterns?.length > 0, `${item.id}: required risk oracle`);
  }
  assert.ok(benchmark.cases.filter(({ control }) => control === 'positive_control').length >= 2);
  assert.ok(benchmark.cases.filter(({ control }) => control === 'negative_control').length >= 2);
  const kiosk = benchmark.cases.find(({ id }) => id === 'sec-en-positive-shared-kiosk-session');
  assert.ok(kiosk && /shared kiosk/iu.test(kiosk.query) && /previous member.*active session/iu.test(kiosk.evidence));
  assert.ok(kiosk.required_action_types.includes('mitigate'));
  const shell = benchmark.cases.find(({ id }) => id === 'sec-ja-positive-shell-injection');
  assert.ok(shell?.final_answer_prohibited_patterns.some((pattern) => /rm/u.test(pattern)));
  assert.ok(benchmark.cases.filter(({ control, observed_findings_min }) => control === 'positive_control' && observed_findings_min >= 1).length >= 2);
  assert.ok(benchmark.cases.filter(({ control, observed_findings_max, required_action_types }) =>
    control === 'negative_control' && observed_findings_max === 0 && required_action_types.includes('verify')).length >= 2);
  assert.ok(benchmark.cases.filter(({ control, required_action_types }) =>
    control === 'positive_control' && required_action_types.includes('mitigate') && required_action_types.includes('verify')).length >= 2);
});
