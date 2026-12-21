import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { createWorkspaceReferenceIndexApplication } from '../src/application/workspace-reference-index-application.js';
import { findWorkspaceReferenceChunks, formatWorkspaceReferenceContext } from '../src/domain/workspace-reference-retrieval.js';
import { hashUtf8Sha256 as hashText } from '../src/platform/node-sha256.js';

// 合成資料だけを使い、全取得と関連取得の内容量、欠落、失効を比較する。
export async function evaluateWorkspaceRetrievalCases() {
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
    const contextBytes = bytes(formatWorkspaceReferenceContext(results));
    cases.push({ mode, index_state: status.state, baseline_bytes: allowed.reduce((sum, item) => sum + bytes(item.content), 0),
      retrieved_bytes: results.reduce((sum, item) => sum + bytes(item.content), 0), context_bytes: contextBytes,
      estimated_tokens: Math.ceil(contextBytes / 4), measured_tokens: null,
      missing_required: required.filter((path) => !retrieved.has(path)).length,
      unrelated_bytes: results.filter((item) => !required.includes(item.path)).reduce((sum, item) => sum + bytes(item.content), 0),
      stale_results: results.filter((item) => allowed.some((source) => source.path === item.path && source.sha256 !== item.source_sha256)).length,
      denied_results: results.filter((item) => !allowed.some((source) => source.path === item.path)).length,
      elapsed_ms: performance.now() - start });
  }
  return { cases };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`${JSON.stringify(await evaluateWorkspaceRetrievalCases())}\n`);
}
