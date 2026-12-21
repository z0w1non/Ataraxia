import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoreWorkflowReviewPacket } from '../support/core-workflow-review-packet.js';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { loadCoreWorkflowCorpus } from '../support/core-workflow-corpus.js';
import { isWorkflowWorkRoleId } from '../../src/domain/workflow-model.js';

const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
const availableRoles = contracts.generic_agent.roles.map(({ id }) => id).filter(isWorkflowWorkRoleId);
const createPacket = (corpus, draft) => createCoreWorkflowReviewPacket(corpus, draft, { availableRoles });
const loadDevelopmentCorpus = async () => (await loadCoreWorkflowCorpus()).map(({ name, benchmark }) => ({
  name, benchmark: { ...benchmark, cases: benchmark.cases.filter(({ split }) => split === 'development') },
})).filter(({ benchmark }) => benchmark.cases.length);

test('登録済み保留候補はレビュー対象の原文と内容ハッシュに一致する', async () => {
  const read = (name) => readFile(new URL('../../tests/data/' + name, import.meta.url), 'utf8');
  const hash = (text) => createHash('sha256').update(text).digest('hex');
  const index = JSON.parse(await read('core-reviews/index.json'));
  const source = await read(index.source_file);
  assert.equal(hash(source), index.source_sha256);
  const draft = JSON.parse(source);
  const promoted = JSON.parse(await read('core-workflow-reviewed-holdout-2026-12.json'));
  assert.equal(index.reviews.length, draft.cases.length);
  for (const item of promoted.cases) {
    const candidate = draft.cases.find(({ id }) => id === item.id);
    const review = index.reviews.find(({ id }) => id === item.independent_review.evidence);
    assert.ok(candidate && review && review.reason);
    const { split, independent_review, ...original } = item;
    assert.equal(split, 'held_out');
    assert.deepEqual(original, candidate);
    assert.equal(review.case_id, item.id);
    assert.equal(review.reviewer, independent_review.reviewer);
    assert.equal(review.decision, 'approved');
  }
});

test('レビュー補助は類似する開発依頼と一致語を順位付きで示し承認しない', () => {
  const corpus = [{ name: 'dev', benchmark: { cases: [
    { id: 'dev-z', split: 'development', goal: 'Policy access library review' },
    { id: 'dev-a', split: 'development', goal: 'Review library access policy changes' },
    { id: 'dev-b', split: 'development', goal: 'Calculate solar power output' },
  ] } }];
  const draft = { schema_version: 1, cases: [{ id: 'candidate', author: 'author', semantic_category: 'library',
    language: 'en', intent: 'review', goal: 'Review library access policy', expected_roles: ['reviewer'] }] };
  const packet = createPacket(corpus, draft);
  const matches = packet.candidates[0].lexical_comparison.matches;
  assert.equal(packet.status, 'unreviewed');
  assert.equal(matches[0].id, 'dev-z');
  assert.equal(matches[0].similarity, 1);
  assert.ok(matches[0].shared_units.includes('library'));
  assert.equal(matches.some(({ id }) => id === 'dev-b'), false);
  assert.equal(packet.candidates[0].lexical_comparison.independent_review_verified, false);
});

test('候補の期待ロールは作業ロール契約に存在する必要がある', () => {
  const corpus = [{ name: 'dev', benchmark: { cases: [{ id: 'dev', split: 'development', goal: '既存' }] } }];
  const candidate = { id: 'new', author: 'author', semantic_category: 'museum', language: 'ja',
    intent: 'plan', goal: '新しい計画', expected_roles: ['planner'] };
  const create = (roles) => createCoreWorkflowReviewPacket(corpus,
    { schema_version: 1, cases: [{ ...candidate, expected_roles: roles }] }, { availableRoles: ['planner'] });
  assert.equal(create(['planner']).status, 'unreviewed');
  for (const roles of [[], ['unknown'], ['core'], ['planner', 'planner'], ['PLANNER']]) {
    assert.throws(() => create(roles), /candidate/u);
  }
});

test('候補の機械ヒントも実際の作業ロール契約に限定する', () => {
  const corpus = [{ name: 'dev', benchmark: { cases: [{ id: 'dev', split: 'development', goal: '既存' }] } }];
  const candidate = { id: 'new', author: 'author', semantic_category: 'museum', language: 'ja',
    intent: 'plan', goal: '新しい計画', expected_roles: ['planner'] };
  const create = (hint_roles) => createCoreWorkflowReviewPacket(corpus,
    { schema_version: 1, cases: [{ ...candidate, hint_roles }] }, { availableRoles: ['planner'] });
  assert.equal(create([]).status, 'unreviewed');
  assert.equal(create(['planner']).status, 'unreviewed');
  for (const hints of [['core'], ['unknown'], ['planner', 'planner'], 'planner']) {
    assert.throws(() => create(hints), /candidate/u);
  }
});

test('独立レビュー用の候補と開発集合を提示し、未レビューを承認扱いしない', () => {
  const corpus = [{ name: 'development', benchmark: { cases: [
    { id: 'dev-1', split: 'development', goal: '既存の説明', intent: 'information' },
  ] } }];
  const draft = { schema_version: 1, cases: [{ id: 'candidate-1', author: 'author-a',
    semantic_category: 'museum-access', language: 'ja', intent: 'plan', goal: '博物館の案内計画を立てる。',
    expected_roles: ['planner'] }] };
  const packet = createPacket(corpus, draft);
  assert.equal(packet.status, 'unreviewed');
  assert.equal(packet.candidates[0].proposed_case.split, 'held_out');
  assert.equal(packet.candidates[0].proposed_case.independent_review, undefined);
  assert.match(packet.candidates[0].case_sha256, /^[0-9a-f]{64}$/u);
  assert.deepEqual(packet.development_reference.map(({ id, goal }) => [id, goal]), [['dev-1', '既存の説明']]);
  assert.equal(packet.uncategorized_development_count, 1);
  assert.throws(() => createPacket(corpus, { ...draft, cases: [
    { ...draft.cases[0], goal: ' 既存の説明 ' },
  ] }), /overlap/u);
  assert.throws(() => createPacket(corpus, { ...draft, cases: [
    { ...draft.cases[0], author: '' },
  ] }), /candidate/u);
});

test('独立レビュー候補は開発集合と分離され、未承認のまま内容ハッシュを生成できる', async () => {
  const draft = JSON.parse(await readFile(new URL('../../tests/data/core-review-candidates/initial-2026-12.json', import.meta.url), 'utf8'));
  const corpus = await loadDevelopmentCorpus();
  const packet = createPacket(corpus, draft);
  assert.equal(packet.status, 'unreviewed');
  assert.equal(packet.candidates.length, 12);
  assert.equal(new Set(packet.candidates.map(({ proposed_case }) => proposed_case.language)).size, 2);
  assert.equal(packet.uncategorized_development_count, 0);
  assert.ok(packet.candidates.every(({ proposed_case }) => proposed_case.split === 'held_out' && !proposed_case.independent_review));
  assert.deepEqual(createPacket(corpus, draft).candidates, packet.candidates);
});

test('差替候補は既存IDを保持し、開発全件との比較を未承認のまま生成する', async () => {
  const readDraft = async (name) => JSON.parse(await readFile(
    new URL('../../tests/data/core-review-candidates/' + name, import.meta.url), 'utf8'));
  const [initial, revised, replacements, corpus] = await Promise.all([
    readDraft('initial-2026-12.json'), readDraft('revised-2026-12.json'),
    readDraft('replacements-2026-12.json'), loadDevelopmentCorpus(),
  ]);
  const ids = [...initial.cases, ...revised.cases, ...replacements.cases].map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  const packet = createPacket(corpus, replacements);
  assert.equal(packet.status, 'unreviewed');
  assert.equal(packet.candidates.length, 6);
  const developmentCount = corpus.flatMap(({ benchmark }) => benchmark.cases)
    .filter(({ split }) => split === 'development').length;
  for (const candidate of packet.candidates) {
    assert.equal(candidate.proposed_case.independent_review, undefined);
    assert.equal(candidate.lexical_comparison.independent_review_verified, false);
    assert.equal(candidate.lexical_comparison.compared_count, developmentCount);
    assert.ok(candidate.lexical_comparison.matches.length > 0);
    assert.ok(candidate.proposed_case.expected_roles.every((role) => availableRoles.includes(role)));
  }
});

test('改訂候補は対訳を重複登録せず各ロールと言語を含む未承認の集合を作る', async () => {
  const draft = JSON.parse(await readFile(new URL('../../tests/data/core-review-candidates/revised-2026-12.json', import.meta.url), 'utf8'));
  const packet = createPacket(await loadDevelopmentCorpus(), draft);
  assert.equal(packet.status, 'unreviewed');
  assert.equal(packet.candidates.length, 12);
  const languages = new Map(), roles = new Map();
  for (const { proposed_case: candidate } of packet.candidates) {
    languages.set(candidate.language, (languages.get(candidate.language) ?? 0) + 1);
    for (const role of candidate.expected_roles) roles.set(role, (roles.get(role) ?? 0) + 1);
    assert.equal(candidate.independent_review, undefined);
  }
  assert.deepEqual([...languages.values()].sort(), [6, 6]);
  assert.equal(roles.size, 6);
  assert.ok([...roles.values()].every((count) => count === 2));
});
