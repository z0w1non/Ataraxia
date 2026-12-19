import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { evaluateWorkspaceRetrieval, auditRetrievalEvaluationSplits } from '../src/domain/workspace-retrieval-evaluation.js';
import { findWorkspaceReferenceChunks } from '../src/domain/workspace-reference-retrieval.js';

const hash = (value) => createHash('sha256').update(value).digest('hex');

// RSSとCPUはプロセス全体の値。並行処理の影響を含む。
export async function measureRetrievalResources(operation, {
  now = () => performance.now(), cpuUsage = (before) => process.cpuUsage(before),
  memoryUsage = () => process.memoryUsage(), resourceUsage = () => process.resourceUsage(),
} = {}) {
  const start = now();
  const cpu = cpuUsage();
  const memoryBefore = memoryUsage().rss;
  const result = await operation();
  const usage = cpuUsage(cpu);
  const memoryAfter = memoryUsage().rss;
  const elapsed = now() - start;
  return { result, elapsed_ms: elapsed, cpu_ms: (usage.user + usage.system) / 1000,
    rss_before_bytes: memoryBefore, rss_after_bytes: memoryAfter, process_max_rss_kib: resourceUsage().maxRSS };
}

async function readFixture(split) {
  if (!['development', 'holdout'].includes(split)) throw new TypeError('Specify development or holdout.');
  const filename = split === 'holdout' ? 'holdout-candidate-2026-12' : split;
  const text = await readFile(new URL(`../tests/data/rag-retrieval/${filename}.json`, import.meta.url), 'utf8');
  const fixture = JSON.parse(text);
  if (fixture.name !== split) throw new TypeError('Fixture split does not match.');
  return { fixture, sha256: hash(text) };
}

export { readFixture as readRetrievalFixture };

// 候補と開発集合の内容を固定し、意味判断はレビュー担当者へ渡す。
export function createRetrievalReviewPacket(development, holdout) {
  for (const split of [development, holdout]) {
    if (!/^[a-f0-9]{64}$/u.test(split?.sha256 ?? '') || !Array.isArray(split?.fixture?.files)
        || !Array.isArray(split.fixture.cases) || !split.fixture.cases.length) throw new TypeError('Invalid review fixture.');
    const paths = new Set(split.fixture.files.map((file) => file.path));
    const ids = new Set(split.fixture.cases.map((item) => item.id));
    if (paths.size !== split.fixture.files.length || ids.size !== split.fixture.cases.length
        || split.fixture.files.some((file) => typeof file.path !== 'string' || !file.path || typeof file.content !== 'string')
        || split.fixture.cases.some((item) => typeof item.id !== 'string' || !item.id || typeof item.query !== 'string'
          || !item.query.trim() || !Array.isArray(item.relevant_paths)
          || new Set(item.relevant_paths).size !== item.relevant_paths.length || item.relevant_paths.some((path) => !paths.has(path)))) {
      throw new TypeError('Invalid review cases.');
    }
  }
  if (typeof holdout.fixture.author !== 'string' || !holdout.fixture.author.trim()) throw new TypeError('Candidate author is required.');
  const separation = auditRetrievalEvaluationSplits(development.fixture, holdout.fixture);
  if (!separation.mechanically_separated) throw new TypeError('Review sets overlap mechanically.');
  return { schema_version: 1, status: 'unreviewed', candidate_author: holdout.fixture.author,
    development_sha256: development.sha256, holdout_sha256: holdout.sha256, separation,
    development_reference: development.fixture, candidate: { files: holdout.fixture.files,
      cases: holdout.fixture.cases.map(({ id, language, query }) => ({ id, language, query })) },
    review_template: { schema_version: 1, development_sha256: development.sha256, holdout_sha256: holdout.sha256,
      reviewer: '', independent_attestation: false, development_reviewed_ids: [],
      cases: holdout.fixture.cases.map(({ id }) => ({ id, relevant_paths: null, overlap_ids: null, rationale: '' })) },
    instructions: '開発集合全件との意味的重複と候補資料の正解・無回答を確認し、各判断の理由を記録する。独立した確認者が署名相当の申告を行う。' };
}

// 確認者の申告と内容の整合性を検査する。本人性や独立性そのものは認証しない。
export function verifyRetrievalReview(review, development, holdout) {
  const packet = createRetrievalReviewPacket(development, holdout);
  const normalize = (value) => typeof value === 'string' ? value.normalize('NFKC').trim().toLowerCase() : '';
  const sameSet = (left, right) => Array.isArray(left) && left.length === right.length
    && new Set(left).size === left.length && right.every((item) => left.includes(item));
  if (review?.schema_version !== 1 || review.development_sha256 !== packet.development_sha256
      || review.holdout_sha256 !== packet.holdout_sha256 || !normalize(review.reviewer)
      || normalize(review.reviewer) === normalize(packet.candidate_author) || review.independent_attestation !== true
      || !sameSet(review.development_reviewed_ids, development.fixture.cases.map(({ id }) => id))
      || !Array.isArray(review.cases) || !sameSet(review.cases.map((item) => item?.id), holdout.fixture.cases.map(({ id }) => id))) {
    throw new TypeError('Independent review attestation or coverage is incomplete.');
  }
  for (const candidate of holdout.fixture.cases) {
    const item = review.cases.find(({ id }) => id === candidate.id);
    if (!sameSet(item.relevant_paths, candidate.relevant_paths) || !Array.isArray(item.overlap_ids)
        || item.overlap_ids.length || !normalize(item.rationale)) throw new TypeError('Candidate review disagrees or has overlap: ' + candidate.id);
  }
  return { attestation_valid: true, reviewer: review.reviewer, development_sha256: packet.development_sha256,
    holdout_sha256: packet.holdout_sha256, reviewed_cases: review.cases.length,
    scope: '申告内容と集合の整合性。確認者の本人性・実際の独立性は別途確認する。' };
}

export async function auditWorkspaceRetrievalEvaluation() {
  const [development, holdout] = await Promise.all(['development', 'holdout'].map(readFixture));
  return { ...auditRetrievalEvaluationSplits(development.fixture, holdout.fixture),
    development_sha256: development.sha256, holdout_sha256: holdout.sha256 };
}

export async function runWorkspaceRetrievalEvaluation(split) {
  const { fixture, sha256 } = await readFixture(split);
  const files = fixture.files.map((file) => ({ ...file, sha256: hash(file.content), content_available: true }));
  const { result, ...resources } = await measureRetrievalResources(() => evaluateWorkspaceRetrieval({ cases: fixture.cases, files, k: 5, hashText: hash,
    retrieve: (query, sources, k) => findWorkspaceReferenceChunks(sources, query, { hashText: hash,
      maximumResults: k, maximumBytes: 16_384, maximumChunkCharacters: 1200 }) }));
  return { split, fixture_sha256: sha256, mode: 'bm25', ...resources, ...result };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv[2] === '--review-packet' && process.argv.length === 3) {
      const [development, holdout] = await Promise.all(['development', 'holdout'].map(readFixture));
      console.log(JSON.stringify(createRetrievalReviewPacket(development, holdout), null, 2));
    } else if (process.argv[2] === '--verify-review' && process.argv.length === 4) {
      const [development, holdout, review] = await Promise.all([
        readFixture('development'), readFixture('holdout'), readFile(process.argv[3], 'utf8').then(JSON.parse),
      ]);
      console.log(JSON.stringify(verifyRetrievalReview(review, development, holdout), null, 2));
    } else if (process.argv[2] === '--audit' && process.argv.length === 3) {
      const audit = await auditWorkspaceRetrievalEvaluation();
      console.log(JSON.stringify(audit, null, 2));
      if (!audit.mechanically_separated) process.exitCode = 1;
    } else {
      if (process.argv.length > 3) throw new TypeError('Unknown evaluation arguments.');
      const splits = process.argv[2] ? [process.argv[2]] : ['development', 'holdout'];
      const results = [];
      for (const split of splits) results.push(await runWorkspaceRetrievalEvaluation(split));
      console.log(JSON.stringify(results, null, 2));
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
