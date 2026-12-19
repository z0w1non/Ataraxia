import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyEmbeddingModelFile, readEmbeddingQualityProfile, runEmbeddingQualityLane, runDevelopmentThresholdDiagnostic,
  runDevelopmentHybridThresholdDiagnostic, runReviewedEmbeddingQualityLane, parseEmbeddingQualityArguments } from '../../scripts/evaluate-rag-embeddings.js';
import { readRetrievalFixture, createRetrievalReviewPacket } from '../../scripts/evaluate-workspace-retrieval.js';

test('埋め込み評価はレビュー対象のハッシュと確認範囲を通信前に照合する', async () => {
  const [development, holdout] = await Promise.all(['development', 'holdout'].map(readRetrievalFixture));
  const packet = createRetrievalReviewPacket(development, holdout);
  const review = { ...packet.review_template, reviewer: 'synthetic-test-reviewer', independent_attestation: true,
    development_reviewed_ids: development.fixture.cases.map(({ id }) => id),
    cases: holdout.fixture.cases.map(({ id, relevant_paths }) => ({ id, relevant_paths, overlap_ids: [], rationale: 'Synthetic test rationale.' })) };
  const profile = readEmbeddingQualityProfile({ ATARAXIA_EMBEDDING_MODEL_ID: 'test',
    ATARAXIA_EMBEDDING_MODEL_SHA256: 'a'.repeat(64), ATARAXIA_EMBEDDING_PORT: '5001' });
  let calls = 0;
  const embed = async (_profile, texts) => { calls++; return texts.map(() => [1, 1]); };
  await assert.rejects(runReviewedEmbeddingQualityLane({ profile, embed, reviewText: JSON.stringify({ ...review, holdout_sha256: 'b'.repeat(64) }) }));
  assert.equal(calls, 0);
  const result = await runReviewedEmbeddingQualityLane({ profile, embed, reviewText: JSON.stringify(review), mode: 'hybrid' });
  assert.ok(calls > 0);
  assert.equal(result.review_attestation.attestation_valid, true);
  assert.equal(result.review_attestation.holdout_sha256, result.splits[1].fixture_sha256);
  assert.equal(result.independent_review_verified, false);
});

test('埋め込み評価の引数はレビューと開発専用診断の混在や重複を拒否する', () => {
  assert.deepEqual(parseEmbeddingQualityArguments(['--hybrid', '--review', 'review.json']),
    { mode: 'hybrid', diagnostic: null, reviewPath: 'review.json' });
  assert.deepEqual(parseEmbeddingQualityArguments(['--diagnose-hybrid']),
    { mode: 'embeddings', diagnostic: '--diagnose-hybrid', reviewPath: null });
  for (const args of [['--review'], ['--review', '--hybrid'], ['--hybrid', '--hybrid'],
    ['--diagnose', '--review', 'review.json'], ['--diagnose', '--diagnose-hybrid'], ['--unknown']]) {
    assert.throws(() => parseEmbeddingQualityArguments(args));
  }
});

test('埋め込みモデルのファイルハッシュ不一致を通信前に拒否する', async () => {
  const path = process.platform === 'win32' ? 'C:\\models\\test.gguf' : '/models/test.gguf';
  const expected = 'a'.repeat(64);
  assert.equal(await verifyEmbeddingModelFile(path, expected, async () => expected), true);
  await assert.rejects(verifyEmbeddingModelFile(path, expected, async () => 'b'.repeat(64)), /hash mismatch/u);
  await assert.rejects(verifyEmbeddingModelFile('relative.gguf', expected, async () => expected), /absolute/u);
});

test('統合閾値診断は実検索を比較し埋め込みを質問ごとに一度だけ計算する', async () => {
  const profile = readEmbeddingQualityProfile({ ATARAXIA_EMBEDDING_MODEL_ID: 'test',
    ATARAXIA_EMBEDDING_MODEL_SHA256: 'a'.repeat(64), ATARAXIA_EMBEDDING_PORT: '5001' });
  let calls = 0;
  const report = await runDevelopmentHybridThresholdDiagnostic({ profile, thresholds: [0.2, 0.9],
    embed: async (_profile, texts) => { calls++; return texts.map(() => [1, 0]); } });
  assert.equal(report.split, 'development');
  assert.equal(report.product_settings_changed, false);
  assert.equal(report.independent_review_verified, false);
  assert.equal(calls, report.case_count);
  assert.deepEqual(report.thresholds.map((entry) => entry.threshold), [0.2, 0.9]);
  assert.ok(report.thresholds.every((entry) => entry.no_answer_accuracy.total === 10));
  assert.ok(report.thresholds.every((entry) => entry.semantic_required.no_answer_accuracy.total === 10));
  await assert.rejects(runDevelopmentHybridThresholdDiagnostic({ profile, split: 'holdout', embed: async () => [] }));
  await assert.rejects(runDevelopmentHybridThresholdDiagnostic({ profile, thresholds: [2], embed: async () => [] }));
});

test('閾値診断は開発集合だけを一度採点し製品設定を変更しない', async () => {
  const profile = readEmbeddingQualityProfile({ ATARAXIA_EMBEDDING_MODEL_ID: 'test',
    ATARAXIA_EMBEDDING_MODEL_SHA256: 'a'.repeat(64), ATARAXIA_EMBEDDING_PORT: '5001' });
  let calls = 0;
  const report = await runDevelopmentThresholdDiagnostic({ profile, thresholds: [0.2, 0.8],
    embed: async (_profile, texts) => { calls++; return texts.map(() => [1, 0]); } });
  assert.equal(report.split, 'development');
  assert.equal(report.independent_review_verified, false);
  assert.equal(report.product_settings_changed, false);
  assert.equal(calls, report.samples.length);
  assert.equal(report.thresholds.length, 2);
  await assert.rejects(runDevelopmentThresholdDiagnostic({ profile, splits: ['holdout'], embed: async () => [] }));
});

test('埋め込み評価は明示モデル識別とループバック接続先を要求する', () => {
  const env = { ATARAXIA_EMBEDDING_MODEL_ID: 'synthetic-model', ATARAXIA_EMBEDDING_MODEL_SHA256: 'a'.repeat(64),
    ATARAXIA_EMBEDDING_PORT: '5001' };
  assert.equal(readEmbeddingQualityProfile(env).host, '127.0.0.1');
  for (const patch of [{ ATARAXIA_EMBEDDING_MODEL_ID: '' }, { ATARAXIA_EMBEDDING_MODEL_SHA256: '' },
    { ATARAXIA_EMBEDDING_PORT: '0' }, { ATARAXIA_EMBEDDING_HOST: 'example.com' }]) {
    assert.throws(() => readEmbeddingQualityProfile({ ...env, ...patch }));
  }
  assert.throws(() => readEmbeddingQualityProfile({}));
});

test('合成集合の評価は注入した埋め込みを使用し測定結果と識別情報を保持する', async () => {
  const profile = readEmbeddingQualityProfile({ ATARAXIA_EMBEDDING_MODEL_ID: 'test',
    ATARAXIA_EMBEDDING_MODEL_SHA256: 'a'.repeat(64), ATARAXIA_EMBEDDING_PORT: '5001' });
  const calls = [];
  const report = await runEmbeddingQualityLane({ profile, splits: ['development'],
    embed: async (_profile, texts) => { calls.push(texts); return texts.map(() => [1, 1]); } });
  assert.ok(calls.length > 0);
  assert.equal(report.model.identity_sha256, 'a'.repeat(64));
  assert.equal(report.splits[0].mode, 'local_embeddings');
  assert.ok(report.splits[0].fixture_sha256);
  assert.equal(report.independent_review_verified, false);
  await assert.rejects(runEmbeddingQualityLane({ profile, splits: ['development'], embed: async () => { throw new Error('offline'); } }), /offline/u);
});

test('統合検索の評価は実際のハイブリッド経路を明示し、不正な方式を拒否する', async () => {
  const profile = readEmbeddingQualityProfile({ ATARAXIA_EMBEDDING_MODEL_ID: 'test',
    ATARAXIA_EMBEDDING_MODEL_SHA256: 'a'.repeat(64), ATARAXIA_EMBEDDING_PORT: '5001' });
  const options = { profile, splits: ['development'], embed: async (_profile, texts) => texts.map(() => [1, 1]) };
  const report = await runEmbeddingQualityLane({ ...options, mode: 'hybrid' });
  assert.equal(report.splits[0].mode, 'local_hybrid');
  assert.ok(report.splits[0].cases.length > 0);
  await assert.rejects(runEmbeddingQualityLane({ ...options, mode: 'unknown' }), /Invalid embedding quality lane/u);
});
