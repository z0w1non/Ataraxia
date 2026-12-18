import test from 'node:test';
import assert from 'node:assert/strict';
import { createRetrievalReviewPacket, verifyRetrievalReview } from '../../scripts/evaluate-workspace-retrieval.js';

test('検索評価レビューは固定した両集合と全件の独立確認を要求する', () => {
  const development = { sha256: 'a'.repeat(64), fixture: { files: [{ path: 'a', content: 'one' }],
    cases: [{ id: 'd', query: 'one', relevant_paths: ['a'] }] } };
  const holdout = { sha256: 'b'.repeat(64), fixture: { author: 'author', files: [{ path: 'b', content: 'two' }],
    cases: [{ id: 'h', query: 'two', relevant_paths: ['b'] }] } };
  const packet = createRetrievalReviewPacket(development, holdout);
  assert.equal(packet.status, 'unreviewed');
  assert.equal(Object.hasOwn(packet.candidate.cases[0], 'relevant_paths'), false);
  assert.throws(() => verifyRetrievalReview(packet.review_template, development, holdout));
  const review = { ...packet.review_template, reviewer: 'reviewer', independent_attestation: true,
    development_reviewed_ids: ['d'], cases: [{ id: 'h', relevant_paths: ['b'], overlap_ids: [], rationale: '二を問う資料が存在する' }] };
  assert.equal(verifyRetrievalReview(review, development, holdout).attestation_valid, true);
  for (const patch of [{ reviewer: 'author' }, { development_reviewed_ids: [] }, { holdout_sha256: 'c'.repeat(64) },
    { cases: [{ ...review.cases[0], overlap_ids: ['d'] }] }, { cases: [{ ...review.cases[0], relevant_paths: [] }] }]) {
    assert.throws(() => verifyRetrievalReview({ ...review, ...patch }, development, holdout));
  }
});
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { evaluateWorkspaceRetrieval, auditRetrievalEvaluationSplits, diagnoseRetrievalThresholds } from '../../src/domain/workspace-retrieval-evaluation.js';
import { runWorkspaceRetrievalEvaluation, auditWorkspaceRetrievalEvaluation, measureRetrievalResources } from '../../scripts/evaluate-workspace-retrieval.js';

test('保留集合の履歴と改訂候補は別の内容ハッシュを保持する', async () => {
  for (const [name, expected] of [
    ['holdout', '7de0169eb311554377cf55d135e26d9a424fa08093920d4fab56fce89f21ec08'],
    ['holdout-candidate-2026-12', '234ec4839856026987137c88851351c38a714966f651e2b7c079a2c5e9c5719e'],
  ]) {
    const text = await readFile(new URL(`../../tests/data/rag-retrieval/${name}.json`, import.meta.url), 'utf8');
    assert.equal(createHash('sha256').update(text.replace(/\r\n/gu, '\n')).digest('hex'), expected);
  }
});

test('閾値診断は誤棄却と誤取得を分離し設定を変更しない', async () => {
  const calls = [];
  const result = await diagnoseRetrievalThresholds({
    cases: [{ id: 'positive', query: 'a', relevant_paths: ['a'] }, { id: 'negative', query: 'b', relevant_paths: [] }],
    thresholds: [0.2, 0.8], retrieveScores: async (query) => {
      calls.push(query);
      return query === 'a' ? [{ path: 'a', similarity: 0.7 }] : [{ path: 'x', similarity: 0.3 }];
    },
  });
  assert.deepEqual(calls, ['a', 'b']);
  assert.deepEqual(result.thresholds.map(({ false_rejections, false_acceptances }) =>
    [false_rejections, false_acceptances]), [[0, 1], [1, 0]]);
  assert.equal(result.independent_review_verified, false);
});

test('開発集合は日本語と英語の正例・負例を含み独立確認済みとしない', async () => {
  const fixture = JSON.parse(await readFile(new URL('../../tests/data/rag-retrieval/development.json', import.meta.url), 'utf8'));
  assert.equal(fixture.independent_review_verified, false);
  for (const language of ['ja', 'en']) {
    const cases = fixture.cases.filter((item) => item.language === language);
    assert.ok(cases.filter((item) => item.relevant_paths.length > 0).length >= 3);
    assert.ok(cases.filter((item) => item.relevant_paths.length === 0).length >= 3);
  }
});

test('資源測定は注入した時刻・CPU・メモリ差分を検索結果と分離して記録する', async () => {
  const ticks = [10, 17];
  const rss = [100, 120];
  const measured = await measureRetrievalResources(async () => ({ count: 2 }), {
    now: () => ticks.shift(), cpuUsage: (before) => before ? { user: 2000, system: 500 } : { user: 10, system: 5 },
    memoryUsage: () => ({ rss: rss.shift() }), resourceUsage: () => ({ maxRSS: 9 }),
  });
  assert.deepEqual(measured, { result: { count: 2 }, elapsed_ms: 7, cpu_ms: 2.5,
    rss_before_bytes: 100, rss_after_bytes: 120, process_max_rss_kib: 9 });
});

test('評価集合は表記差のある重複と未確認の独立性を区別する', () => {
  const development = { files: [{ path: 'a', content: 'First text' }],
    cases: [{ id: 'a', query: '  RESET  Theme ' }] };
  const holdout = { files: [{ path: 'b', content: 'first  text' }],
    cases: [{ id: 'b', query: 'reset theme' }] };
  const overlap = auditRetrievalEvaluationSplits(development, holdout);
  assert.equal(overlap.exact_query_overlaps, 1);
  assert.equal(overlap.source_content_overlaps, 1);
  assert.equal(overlap.independent_review_verified, false);
  assert.equal(overlap.mechanically_separated, false);
  const separated = auditRetrievalEvaluationSplits(development, {
    files: [{ path: 'b', content: 'Different source' }], cases: [{ id: 'b', query: 'other query' }],
  });
  assert.equal(separated.mechanically_separated, true);
  assert.equal(separated.independent_review_verified, false);
});

test('実評価集合の機械的分離を検査しても独立レビュー済みとは判定しない', async () => {
  const audit = await auditWorkspaceRetrievalEvaluation();
  assert.equal(audit.mechanically_separated, true);
  assert.equal(audit.independent_review_verified, false);
  assert.ok(audit.development_sha256 !== audit.holdout_sha256);
});

test('検索評価は再現率、逆順位、引用の正否をケースごとに区別する', async () => {
  const cases = [{ id: 'one', query: 'restore', relevant_paths: ['a.md', 'b.md'] },
    { id: 'none', query: 'absent', relevant_paths: [] }];
  const files = [{ path: 'a.md', content: 'alpha', sha256: 'alpha' }, { path: 'b.md', content: 'beta', sha256: 'beta' }];
  const result = await evaluateWorkspaceRetrieval({ cases, files, k: 2, hashText: (s) => s,
    retrieve: async (query) => query === 'restore' ? [{ path: 'b.md', line_start: 1, line_end: 1,
      source_sha256: 'beta', content_sha256: 'beta', content: 'beta' },
    { path: 'a.md', line_start: 1, line_end: 1, source_sha256: 'wrong', content_sha256: 'alpha', content: 'alpha' }] : [] });
  assert.equal(result.cases[0].recall, 1);
  assert.equal(result.cases[0].reciprocal_rank, 1);
  assert.equal(result.cases[0].citations_valid, 1);
  assert.equal(result.cases[0].citations_checked, 2);
  assert.equal(result.cases[1].recall, null);
  assert.equal(result.mean_recall, 1);
  assert.equal(result.mean_reciprocal_rank, 1);
  assert.equal(result.citation_accuracy, 0.5);
});

test('原本ハッシュが本文と一致しない評価資料は検索前に拒否する', async () => {
  let called = false;
  await assert.rejects(evaluateWorkspaceRetrieval({ cases: [{ id: 'a', query: 'q', relevant_paths: ['a'] }],
    files: [{ path: 'a', content: 'changed', sha256: 'original' }], k: 1, hashText: String,
    retrieve: async () => { called = true; return []; } }), /source/u);
  assert.equal(called, false);
});

test('検索評価は未知の正解パス、重複ID、不正な上限を拒否する', async () => {
  const options = { files: [], cases: [{ id: 'x', query: 'q', relevant_paths: ['missing'] }],
    k: 1, hashText: String, retrieve: async () => [] };
  await assert.rejects(evaluateWorkspaceRetrieval(options));
  await assert.rejects(evaluateWorkspaceRetrieval({ ...options, cases: [], k: 0 }));
  await assert.rejects(evaluateWorkspaceRetrieval({ ...options, cases: [{ id: 'x', query: 'q', relevant_paths: [] },
    { id: 'x', query: 'q', relevant_paths: [] }] }));
});

test('正解資料のない質問への誤取得を独立した指標で検出する', async () => {
  const result = await evaluateWorkspaceRetrieval({ cases: [{ id: 'none', query: 'unknown', relevant_paths: [] }],
    files: [{ path: 'a', content: 'alpha', sha256: 'alpha' }], k: 1, hashText: String,
    retrieve: async () => [{ path: 'a', content: 'alpha', source_sha256: 'alpha', content_sha256: 'alpha',
      line_start: 1, line_end: 1 }] });
  assert.equal(result.cases[0].no_answer_correct, false);
  assert.deepEqual(result.no_answer_accuracy, { correct: 0, total: 1, accuracy: 0 });
  assert.equal(result.mean_recall, null);
});

test('開発集合と保留集合を実際の検索器で別々に測定する', async () => {
  const development = await runWorkspaceRetrievalEvaluation('development');
  const holdout = await runWorkspaceRetrievalEvaluation('holdout');
  assert.notEqual(development.fixture_sha256, holdout.fixture_sha256);
  assert.ok(development.cases.every((item) => !holdout.cases.some((other) => other.id === item.id)));
  for (const result of [development, holdout]) {
    assert.equal(result.mode, 'bm25');
    // 保留集合の検索品質は測定値として扱い、完全再現を前提にしない。
    const positive = result.cases.filter((item) => item.recall !== null);
    assert.equal(result.mean_recall, positive.reduce((sum, item) => sum + item.recall, 0) / positive.length);
    assert.equal(result.mean_reciprocal_rank, 1);
    assert.equal(result.citation_accuracy, 1);
    assert.deepEqual(result.cases.find((item) => item.id.endsWith('none')).ranked_paths, []);
    assert.ok(result.elapsed_ms >= 0 && result.cpu_ms >= 0 && result.process_max_rss_kib > 0);
  }
  await assert.rejects(runWorkspaceRetrievalEvaluation('../outside'));
});
