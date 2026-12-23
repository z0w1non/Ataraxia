import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { createWorkspaceReferenceIndexApplication } from '../src/application/workspace-reference-index-application.js';
import { findWorkspaceReferenceChunks, formatWorkspaceReferenceContext } from '../src/domain/workspace-reference-retrieval.js';
import { hashUtf8Sha256 as hashText } from '../src/platform/node-sha256.js';

const sourcePaths = [
  'src/domain/reporter-evidence.js', 'src/application/role-execution-application.js',
  'src/domain/workspace-reference-retrieval.js', 'src/application/workspace-reference-index-application.js',
  'src/domain/workspace-artifact-contract.js', 'src/domain/verification-criteria.js',
];
const sourceQueries = [
  { query: 'REPORTER_VERIFIED_RESULT_MISSING assertVerifiedCommandResult', required: ['src/domain/reporter-evidence.js'] },
  { query: 'buildWorkspaceReferenceChunks getChunks', required: ['src/application/workspace-reference-index-application.js', 'src/domain/workspace-reference-retrieval.js'] },
  { query: 'checkArtifactQuoteEvidence artifact-quote', required: ['src/domain/workspace-artifact-contract.js'] },
];

// 許可した製品ソースだけを読み、本文は計測結果に含めない。
export async function evaluateWorkspaceRetrievalSources({ countTokens, readSource } = {}) {
  if (typeof readSource !== 'function') throw new TypeError('A source reader is required.');
  const files = [];
  for (const path of sourcePaths) {
    const content = await readSource(path);
    files.push({ path, content, sha256: hashText(content), content_available: true });
  }
  const baseline = JSON.stringify(files.map(({ path, content }) => ({ path, content })));
  const count = async (text) => {
    if (!countTokens) return null;
    const value = await countTokens(text);
    if (!Number.isSafeInteger(value) || value < 0) throw new TypeError('Invalid measured token count.');
    return value;
  };
  const baselineTokens = await count(baseline);
  const cases = [];
  for (const { query, required } of sourceQueries) {
    const start = performance.now();
    const results = findWorkspaceReferenceChunks(files, query, { hashText, maximumResults: 6, maximumBytes: 16_384, maximumChunkCharacters: 1200 });
    const context = formatWorkspaceReferenceContext(results);
    const elapsedMs = performance.now() - start;
    const paths = new Set(results.map((item) => item.path));
    cases.push({ query, required, retrieved_paths: [...paths], missing_required: required.filter((path) => !paths.has(path)).length,
      baseline_bytes: Buffer.byteLength(baseline), context_bytes: Buffer.byteLength(context),
      baseline_measured_tokens: baselineTokens, measured_tokens: await count(context), elapsed_ms: elapsedMs,
      stale_results: results.filter((item) => files.find((file) => file.path === item.path)?.sha256 !== item.source_sha256).length });
  }
  return { cases };
}

// 合成資料だけを使い、全取得と関連取得の内容量、欠落、失効を比較する。
export async function evaluateWorkspaceRetrievalCases({ countTokens } = {}) {
  if (countTokens !== undefined && typeof countTokens !== 'function') throw new TypeError('Invalid token counter.');
  const measure = async (text) => {
    if (!countTokens) return null;
    const count = await countTokens(text);
    if (!Number.isSafeInteger(count) || count < 0) throw new TypeError('Invalid measured token count.');
    return count;
  };
  const file = (path, content) => ({ path, content, sha256: hashText(content), content_available: true });
  const original = [file('recovery.md', 'checkpoint recovery procedure'),
    file('garden.md', 'gardening soil vegetables '.repeat(80))];
  const cases = [];
  for (const mode of ['unchanged', 'changed', 'deleted', 'denied']) {
    let saved;
    const index = createWorkspaceReferenceIndexApplication({ hashText, store: {
      read: async () => structuredClone(saved), write: async (_key, value) => { saved = structuredClone(value); },
    } });
    const request = { projectName: 'synthetic', sessionId: 'session-test', workspaceId: hashText('workspace'),
      maximumChunkCharacters: 1200, files: original };
    await index.getChunks(request);
    const files = mode === 'changed' ? [file('recovery.md', 'checkpoint recovery updated procedure'), original[1]]
      : mode === 'deleted' ? [original[1]] : mode === 'denied'
        ? [{ ...original[0], content_available: false }, original[1]] : original;
    const current = { ...request, files };
    const start = performance.now();
    const status = await index.getStatus(current);
    const indexedChunks = await index.getChunks(current);
    const results = findWorkspaceReferenceChunks(files, 'checkpoint recovery', { hashText, indexedChunks,
      maximumResults: 3, maximumBytes: 4096, maximumChunkCharacters: 1200 });
    const allowed = files.filter((item) => item.content_available);
    const required = ['unchanged', 'changed'].includes(mode) ? ['recovery.md'] : [];
    const retrieved = new Set(results.map((item) => item.path));
    const bytes = (value) => Buffer.byteLength(value, 'utf8');
    const context = formatWorkspaceReferenceContext(results);
    const baseline = JSON.stringify(allowed.map(({ path, content }) => ({ path, content })));
    const contextBytes = bytes(context);
    const elapsedMs = performance.now() - start;
    cases.push({ mode, index_state: status.state, baseline_bytes: allowed.reduce((sum, item) => sum + bytes(item.content), 0),
      retrieved_bytes: results.reduce((sum, item) => sum + bytes(item.content), 0), context_bytes: contextBytes,
      estimated_tokens: Math.ceil(contextBytes / 4), measured_tokens: await measure(context),
      baseline_measured_tokens: await measure(baseline),
      missing_required: required.filter((path) => !retrieved.has(path)).length,
      unrelated_bytes: results.filter((item) => !required.includes(item.path)).reduce((sum, item) => sum + bytes(item.content), 0),
      stale_results: results.filter((item) => allowed.some((source) => source.path === item.path && source.sha256 !== item.source_sha256)).length,
      denied_results: results.filter((item) => !allowed.some((source) => source.path === item.path)).length,
      elapsed_ms: elapsedMs });
  }
  return { cases };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`${JSON.stringify(await evaluateWorkspaceRetrievalCases())}\n`);
}
