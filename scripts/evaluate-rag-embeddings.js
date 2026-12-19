import { readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { evaluateWorkspaceRetrieval, diagnoseRetrievalThresholds } from '../src/domain/workspace-retrieval-evaluation.js';
import { evaluateHybridWorkspaceRetrieval } from '../src/domain/workspace-hybrid-evaluation.js';
import { findWorkspaceReferenceChunksWithEmbeddings } from '../src/domain/workspace-reference-retrieval.js';
import { createWorkspaceEmbeddingPort } from '../src/platform/workspace-embedding-port.js';
import { readRetrievalFixture, verifyRetrievalReview } from './evaluate-workspace-retrieval.js';

const hash = (value) => createHash('sha256').update(value).digest('hex');

async function hashModelFile(file) {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest('hex');
}

export async function verifyEmbeddingModelFile(file, expected, hashFile = hashModelFile) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || !/^[a-f0-9]{64}$/u.test(expected ?? '')) {
    throw new TypeError('An absolute model path and SHA-256 are required.');
  }
  if (await hashFile(file) !== expected) throw new Error('Embedding model hash mismatch.');
  return true;
}

export function readEmbeddingQualityProfile(env) {
  const id = env.ATARAXIA_EMBEDDING_MODEL_ID;
  const sha256 = env.ATARAXIA_EMBEDDING_MODEL_SHA256;
  const portText = env.ATARAXIA_EMBEDDING_PORT;
  if ((env.ATARAXIA_EMBEDDING_HOST !== undefined && env.ATARAXIA_EMBEDDING_HOST !== '127.0.0.1')
      || typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/u.test(id)
      || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(sha256)
      || typeof portText !== 'string' || !/^[1-9]\d{0,4}$/u.test(portText) || Number(portText) > 65535) {
    throw new TypeError('Embedding quality lane requires a model ID, declared SHA-256 and a 127.0.0.1 port.');
  }
  return { host: '127.0.0.1', port: Number(portText), embedding_model_id: id, embedding_path: '/v1/embeddings',
    identity_sha256: sha256 };
}

// 統合検索にはキーワード経路もあるため、埋め込みの閾値だけから無回答を推定しない。
export async function runDevelopmentHybridThresholdDiagnostic(options = {}) {
  const { profile, embed, thresholds = [0.15, 0.35, 0.55, 0.75, 0.85, 0.95] } = options;
  if (Object.hasOwn(options, 'splits') || Object.hasOwn(options, 'split') || typeof embed !== 'function'
      || !Array.isArray(thresholds) || !thresholds.length || new Set(thresholds).size !== thresholds.length
      || thresholds.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new TypeError('Hybrid threshold diagnostics require development-only thresholds and an embedding port.');
  }
  const validated = readEmbeddingQualityProfile({ ATARAXIA_EMBEDDING_HOST: profile?.host,
    ATARAXIA_EMBEDDING_PORT: String(profile?.port ?? ''), ATARAXIA_EMBEDDING_MODEL_ID: profile?.embedding_model_id,
    ATARAXIA_EMBEDDING_MODEL_SHA256: profile?.identity_sha256 });
  if (profile?.embedding_path !== validated.embedding_path) throw new TypeError('Invalid embedding path.');
  const text = await readFile(new URL('../tests/data/rag-retrieval/development.json', import.meta.url), 'utf8');
  const fixture = JSON.parse(text);
  if (fixture.name !== 'development') throw new TypeError('Invalid development fixture.');
  const files = fixture.files.map((file) => ({ ...file, sha256: hash(file.content), content_available: true }));
  const signal = AbortSignal.timeout(120_000);
  const cache = new Map();
  const cachedEmbed = (texts) => {
    const key = JSON.stringify(texts);
    if (!cache.has(key)) cache.set(key, Promise.resolve().then(() => embed(validated, texts, { signal })));
    return cache.get(key);
  };
  const results = [];
  for (const threshold of thresholds) {
    const common = { cases: fixture.cases, files, k: 5, hashText: hash,
      embed: cachedEmbed, minimumSimilarity: threshold };
    const result = await evaluateHybridWorkspaceRetrieval(common);
    const semanticRequired = await evaluateHybridWorkspaceRetrieval({ ...common, semanticRequired: true });
    results.push({ threshold, ...result, semantic_required: semanticRequired });
  }
  return { schema_version: 1, split: 'development', fixture_sha256: hash(text), case_count: fixture.cases.length,
    model: { id: validated.embedding_model_id, identity_sha256: validated.identity_sha256,
      identity_verification: 'operator_declared' }, independent_review_verified: false,
    product_settings_changed: false, thresholds: results };
}

export async function runDevelopmentThresholdDiagnostic(options = {}) {
  const { profile, embed, thresholds = [0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95] } = options;
  if (Object.hasOwn(options, 'splits') || Object.hasOwn(options, 'split') || typeof embed !== 'function') {
    throw new TypeError('Threshold diagnostics use the development split only and require an embedding port.');
  }
  const validated = readEmbeddingQualityProfile({ ATARAXIA_EMBEDDING_HOST: profile?.host,
    ATARAXIA_EMBEDDING_PORT: String(profile?.port ?? ''), ATARAXIA_EMBEDDING_MODEL_ID: profile?.embedding_model_id,
    ATARAXIA_EMBEDDING_MODEL_SHA256: profile?.identity_sha256 });
  if (profile?.embedding_path !== validated.embedding_path) throw new TypeError('Invalid embedding path.');
  const text = await readFile(new URL('../tests/data/rag-retrieval/development.json', import.meta.url), 'utf8');
  const fixture = JSON.parse(text);
  if (fixture.name !== 'development') throw new TypeError('Invalid development fixture.');
  const files = fixture.files.map((file) => ({ ...file, sha256: hash(file.content), content_available: true }));
  const signal = AbortSignal.timeout(120_000);
  const result = await diagnoseRetrievalThresholds({ cases: fixture.cases, thresholds,
    retrieveScores: (query) => findWorkspaceReferenceChunksWithEmbeddings(files, query, {
      hashText: hash, maximumResults: 32, maximumBytes: 262_144, minimumSimilarity: 0,
      embed: (texts) => embed(validated, texts, { signal }),
    }) });
  return { schema_version: 1, split: 'development', fixture_sha256: hash(text),
    model: { id: validated.embedding_model_id, identity_sha256: validated.identity_sha256,
      identity_verification: 'operator_declared' }, candidate_limit: 32, product_settings_changed: false, ...result };
}

export async function runEmbeddingQualityLane({ profile, splits = ['development', 'holdout'], embed, mode = 'embeddings',
  now = () => performance.now(), cpuUsage = (before) => process.cpuUsage(before),
  memoryUsage = () => process.memoryUsage().rss } = {}) {
  const validated = readEmbeddingQualityProfile({ ATARAXIA_EMBEDDING_HOST: profile?.host,
    ATARAXIA_EMBEDDING_PORT: String(profile?.port ?? ''), ATARAXIA_EMBEDDING_MODEL_ID: profile?.embedding_model_id,
    ATARAXIA_EMBEDDING_MODEL_SHA256: profile?.identity_sha256 });
  if (profile?.embedding_path !== validated.embedding_path || !Array.isArray(splits) || !splits.length
      || new Set(splits).size !== splits.length || splits.some((split) => !['development', 'holdout'].includes(split))
      || !['embeddings', 'hybrid'].includes(mode) || typeof embed !== 'function') throw new TypeError('Invalid embedding quality lane.');
  const results = [];
  const signal = AbortSignal.timeout(120_000);
  for (const split of splits) {
    const filename = split === 'holdout' ? 'holdout-candidate-2026-12' : split;
    const text = await readFile(new URL(`../tests/data/rag-retrieval/${filename}.json`, import.meta.url), 'utf8');
    const fixture = JSON.parse(text);
    if (fixture.name !== split) throw new TypeError('Embedding fixture split mismatch.');
    const files = fixture.files.map((file) => ({ ...file, sha256: hash(file.content), content_available: true }));
    const start = now(), cpu = cpuUsage(), rss = memoryUsage();
    const embeddingPort = (texts) => embed(validated, texts, { signal });
    const common = { cases: fixture.cases, files, k: 5, hashText: hash };
    const result = mode === 'hybrid'
      ? await evaluateHybridWorkspaceRetrieval({ ...common, embed: embeddingPort })
      : await evaluateWorkspaceRetrieval({ ...common,
        retrieve: (query, sources, k) => findWorkspaceReferenceChunksWithEmbeddings(sources, query, {
          hashText: hash, maximumResults: k, embed: embeddingPort,
        }) });
    const usage = cpuUsage(cpu);
    results.push({ split, fixture_sha256: hash(text), mode: mode === 'hybrid' ? 'local_hybrid' : 'local_embeddings', elapsed_ms: now() - start,
      cpu_ms: (usage.user + usage.system) / 1000, rss_before_bytes: rss, rss_after_bytes: memoryUsage(), ...result });
  }
  return { schema_version: 1, model: { id: validated.embedding_model_id, identity_sha256: validated.identity_sha256,
    identity_verification: 'operator_declared' }, endpoint: `http://127.0.0.1:${validated.port}/v1/embeddings`,
    independent_review_verified: false, splits: results };
}

// 申告を実際の評価集合に結び付け、通信前に全件の確認範囲を検査する。
export async function runReviewedEmbeddingQualityLane({ reviewText, ...options } = {}) {
  if (typeof reviewText !== 'string' || !reviewText.trim()) throw new TypeError('A review JSON is required.');
  const review = JSON.parse(reviewText);
  const [development, holdout] = await Promise.all(['development', 'holdout'].map(readRetrievalFixture));
  const attestation = verifyRetrievalReview(review, development, holdout);
  if (Object.hasOwn(options, 'splits')) throw new TypeError('Reviewed evaluation requires both fixed splits.');
  const result = await runEmbeddingQualityLane(options);
  const hashes = new Map(result.splits.map(({ split, fixture_sha256 }) => [split, fixture_sha256]));
  if (hashes.get('development') !== attestation.development_sha256
      || hashes.get('holdout') !== attestation.holdout_sha256) throw new Error('Evaluation fixtures changed during review.');
  return { ...result, review_attestation: { ...attestation, review_sha256: hash(reviewText) } };
}

export function parseEmbeddingQualityArguments(args) {
  let mode = 'embeddings', diagnostic = null, reviewPath = null, hybrid = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--hybrid' && !hybrid) { hybrid = true; mode = 'hybrid'; }
    else if (['--diagnose', '--diagnose-hybrid'].includes(arg) && diagnostic === null) diagnostic = arg;
    else if (arg === '--review' && reviewPath === null && typeof args[index + 1] === 'string'
        && args[index + 1].trim() && !args[index + 1].startsWith('--')) reviewPath = args[++index];
    else throw new TypeError('Unknown or repeated evaluation option.');
  }
  if (diagnostic && (hybrid || reviewPath)) throw new TypeError('Diagnostics cannot use hybrid or review options.');
  return { mode, diagnostic, reviewPath };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { mode, diagnostic, reviewPath } = parseEmbeddingQualityArguments(process.argv.slice(2));
    const profile = readEmbeddingQualityProfile(process.env);
    const reviewText = reviewPath ? await readFile(reviewPath, 'utf8') : null;
    const modelFile = process.env.ATARAXIA_EMBEDDING_MODEL_FILE;
    const fileVerified = modelFile !== undefined
      ? await verifyEmbeddingModelFile(modelFile, profile.identity_sha256) : false;
    const port = createWorkspaceEmbeddingPort();
    const report = diagnostic === '--diagnose' ? await runDevelopmentThresholdDiagnostic({ profile, embed: port })
      : diagnostic === '--diagnose-hybrid' ? await runDevelopmentHybridThresholdDiagnostic({ profile, embed: port })
      : reviewText !== null ? await runReviewedEmbeddingQualityLane({ profile, embed: port, mode, reviewText })
      : await runEmbeddingQualityLane({ profile, embed: port, mode });
    report.model.file_hash_verified = fileVerified;
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ schema_version: 1, result: 'failed', error: error.message }));
    process.exitCode = 1;
  }
}
