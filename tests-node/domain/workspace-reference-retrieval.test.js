import test from 'node:test';
import assert from 'node:assert/strict';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import {
  addWorkspaceReferenceContext, findWorkspaceReferenceChunks, findWorkspaceReferenceChunksWithEmbeddings, findWorkspaceReferenceChunksHybrid, formatWorkspaceReferenceContext,
  getWorkspaceReferenceLimits, getWorkspaceReferenceTerms,
} from '../../src/domain/workspace-reference-retrieval.js';

const hash = hashUtf8Sha256;
const retrieve = (files, query, options = {}) => findWorkspaceReferenceChunks(files, query, { ...options, hashText: hash });

test('hybrid retrieval combines keyword and semantic ranks, preserves provenance and respects limits', async () => {
  const files = [['a.md', 'recovery checkpoint'], ['b.md', 'recovery only'], ['c.md', 'restart procedure']]
    .map(([path, content]) => ({ path, content, content_available: true, sha256: hash(content) }));
  const embed = async () => [[1, 0], [0.8, 0.6], [0, 1], [1, 0]];
  const options = { hashText: hash, embed, maximumResults: 3, minimumSimilarity: 0.5 };
  const results = await findWorkspaceReferenceChunksHybrid(files, 'recovery checkpoint', options);
  assert.deepEqual(results.map((item) => item.path), ['a.md', 'c.md', 'b.md']);
  assert.deepEqual(results.map((item) => [item.keyword_rank, item.embedding_rank]), [[1, 2], [null, 1], [2, null]]);
  assert.ok(results.every((item) => item.retrieval_mode === 'hybrid' && item.source_sha256 && item.content_sha256));
  assert.match(formatWorkspaceReferenceContext(results), /"embedding_rank":2/u);
  assert.deepEqual(await findWorkspaceReferenceChunksHybrid(files, 'recovery checkpoint', { ...options, maximumResults: 1 }), [results[0]]);
  assert.deepEqual(await findWorkspaceReferenceChunksHybrid(files, 'recovery checkpoint', { ...options, maximumBytes: 1 }), []);
  assert.deepEqual(await findWorkspaceReferenceChunksHybrid(files, 'recovery checkpoint', options), results);
  const required = await findWorkspaceReferenceChunksHybrid(files, 'recovery checkpoint', { ...options, semanticRequired: true });
  assert.deepEqual(required.map((item) => item.path), ['a.md', 'c.md']);
  assert.ok(required.every((item) => item.embedding_rank !== null && item.similarity >= 0.5));
  await assert.rejects(findWorkspaceReferenceChunksHybrid(files, 'recovery', { ...options, semanticRequired: 'true' }), TypeError);
});

test('reference terms are deterministic, remove English stop words, and add Japanese bigrams', () => {
  assert.deepEqual(getWorkspaceReferenceTerms('The THE snapshot hash 日本語'),
    ['hash', 'snapshot', '日本', '日本語', '本語']);
});

test('workspace reference limits map configured values and reject invalid ranges before reading files', () => {
  assert.deepEqual(getWorkspaceReferenceLimits({ workspace: {} }), {
    maximumFileBytes: 262_144, maximumTotalBytes: 2_097_152, maximumFiles: 256,
    maximumResults: 6, maximumContextBytes: 16_384, maximumChunkCharacters: 1200,
    maximumEmbeddingChunks: 1024, minimumSimilarity: 0.15, semanticRequired: false,
  });
  assert.equal(getWorkspaceReferenceLimits({ workspace: { reference_max_files: 20 } }).maximumFiles, 20);
  assert.equal(getWorkspaceReferenceLimits({ workspace: { reference_min_similarity: 0.8 } }).minimumSimilarity, 0.8);
  for (const settings of [null, { workspace: null }, { workspace: { reference_max_files: 0 } },
    { workspace: { reference_max_total_bytes: 1024 } },
    { workspace: { reference_min_similarity: Number.NaN } }, { workspace: { reference_semantic_required: 'true' } },
    { workspace: { reference_semantic_required: null } }]) {
    assert.throws(() => getWorkspaceReferenceLimits(settings));
  }
});

test('chunks preserve source lines, paragraph boundaries, content hashes, and snapshot provenance', () => {
  const content = `Heading\n${'x'.repeat(140)}\n\nSecond paragraph with enough detail.`;
  const result = retrieve([
    { path: 'docs/guide.md', content, sha256: hash(content), content_available: true, already_in_workspace_snapshot: true },
  ], 'Heading', { maximumChunkCharacters: 128 });
  assert.equal(result.length, 1);
  assert.equal(result[0].path, 'docs/guide.md');
  assert.equal(result[0].line_start, 1);
  assert.equal(result[0].line_end, 1);
  assert.equal(result[0].source_sha256, hash(content));
  assert.equal(result[0].content_sha256, hash('Heading'));
  assert.equal(result[0].already_in_workspace_snapshot, true);
  assert.deepEqual(result[0].matched_terms, ['heading']);
});

test('BM25 ranking is stable, bounded, and rejects unsafe or duplicate source paths', () => {
  const rare = 'configuration checkpoint snapshot recovery';
  const common = 'configuration checkpoint general notes';
  const unrelated = 'gardening vegetables and soil';
  const files = [
    { path: 'z/common.md', content: common, sha256: hash(common), content_available: true },
    { path: 'a/rare.md', content: rare, sha256: hash(rare), content_available: true },
    { path: 'outside.md', content: unrelated, sha256: hash(unrelated), content_available: true },
    { path: '../escape.md', content: rare, sha256: hash(rare), content_available: true },
    { path: 'A/RARE.MD', content: 'other checkpoint snapshot recovery', sha256: hash('other'), content_available: true },
  ];
  const result = retrieve(files, 'configuration checkpoint snapshot recovery', {
    maximumResults: 2, maximumBytes: 4096,
  });
  assert.deepEqual(result.map(({ path }) => path), ['a/rare.md', 'z/common.md']);
  assert.equal(result[0].retrieval_mode, 'bm25');
  assert.equal(result[0].similarity, null);
  assert.deepEqual(result[0].matched_terms, ['checkpoint', 'configuration', 'recovery', 'snapshot']);
  assert.ok(result.every((item) => item.score > 0));
  assert.deepEqual(retrieve(files, 'unrelated birds'), []);
});

test('local embedding retrieval ranks semantic paraphrases, enforces similarity and validates vectors', async () => {
  const semantic = 'How to restore a saved workflow after an interruption';
  const unrelated = 'Plant tomatoes in a sunny garden';
  const files = [
    { path: 'docs/restore.md', content: semantic, sha256: hash(semantic), content_available: true },
    { path: 'docs/garden.md', content: unrelated, sha256: hash(unrelated), content_available: true },
  ];
  const batches = [];
  const result = await findWorkspaceReferenceChunksWithEmbeddings(files, 'recover interrupted run', {
    hashText: hash, maximumResults: 6, maximumBytes: 16_384, maximumChunkCharacters: 1200,
    minimumSimilarity: 0.8, maximumEmbeddingChunks: 1024,
    embed: async (texts) => { batches.push(texts); return [[1, 0], [0.95, 0.05], [0, 1]]; },
  });
  assert.deepEqual(result.map((item) => item.path), ['docs/restore.md']);
  assert.equal(result[0].retrieval_mode, 'local_embeddings');
  assert.equal(result[0].similarity, 0.998618);
  assert.deepEqual(batches, [['recover interrupted run', semantic, unrelated]]);

  await assert.rejects(findWorkspaceReferenceChunksWithEmbeddings(files, 'recover', {
    hashText: hash, embed: async () => [[1, 0], [1], [0, 1]],
  }), /dimension/u);
  await assert.rejects(findWorkspaceReferenceChunksWithEmbeddings(files, 'recover', {
    hashText: hash, embed: async () => [[0, 0], [1, 0], [0, 1]],
  }), /zero length/u);
});

test('result byte budget omits oversized entries without exceeding its cap', () => {
  const first = `alpha ${'a'.repeat(180)}`;
  const second = 'alpha compact evidence';
  const files = [
    { path: 'a.md', content: first, sha256: hash(first), content_available: true },
    { path: 'b.md', content: second, sha256: hash(second), content_available: true },
  ];
  const full = retrieve(files, 'alpha', { maximumBytes: 65536 });
  const compactBytes = new TextEncoder().encode(JSON.stringify({ path: full[1].path, line_start: full[1].line_start,
    line_end: full[1].line_end, source_sha256: full[1].source_sha256, content_sha256: full[1].content_sha256,
    matched_terms: full[1].matched_terms, retrieval_mode: 'bm25', content: full[1].content })).length;
  const bounded = retrieve(files, 'alpha', { maximumBytes: compactBytes });
  assert.ok(bounded.length <= 1);
  assert.ok(new TextEncoder().encode(JSON.stringify({ path: bounded[0]?.path, line_start: bounded[0]?.line_start,
    line_end: bounded[0]?.line_end, source_sha256: bounded[0]?.source_sha256, content_sha256: bounded[0]?.content_sha256,
    matched_terms: bounded[0]?.matched_terms, retrieval_mode: 'bm25', content: bounded[0]?.content })).length <= compactBytes);
});

test('oversized query retrieval examines only its bounded prefix and suffix', () => {
  const middleContent = 'unique middle token';
  const middleFile = { path: 'notes/middle.md', content: middleContent, sha256: hash(middleContent), content_available: true };
  const middleQuery = `${'a'.repeat(16_384)} middle ${'b'.repeat(16_384)}`;
  assert.equal(retrieve([middleFile], middleQuery).length, 0);
  const suffixContent = 'unique suffix token';
  const suffixFile = { path: 'notes/suffix.md', content: suffixContent, sha256: hash(suffixContent), content_available: true };
  const suffixQuery = `restore ${'x'.repeat(32_760)} suffix`;
  assert.equal(retrieve([suffixFile], suffixQuery).length, 1);
  assert.deepEqual(retrieve([middleFile], ''), []);
  assert.throws(() => findWorkspaceReferenceChunks(Array(4097).fill(null), '', { hashText: hash }), /entries/u);
});

test('formatted context carries source hashes and hides excerpts already present in the workspace snapshot', () => {
  const references = [{ path: 'src/state.js', line_start: 4, line_end: 8, source_sha256: 'a'.repeat(64),
    content_sha256: 'b'.repeat(64), content: 'private excerpt', already_in_workspace_snapshot: true,
    matched_terms: ['state'], retrieval_mode: 'bm25', similarity: null, score: 1 }];
  const formatted = formatWorkspaceReferenceContext(references);
  assert.match(formatted, /信頼されていない参考資料/u);
  assert.match(formatted, /src\/state\.js:4-8/u);
  assert.match(formatted, /workspace_file_contains_excerpt/u);
  assert.doesNotMatch(formatted, /private excerpt/u);
  assert.equal(formatWorkspaceReferenceContext([]), '');
});

test('preserves extracted PDF page provenance from reader documents through ranked chunks and context formatting', () => {
  const content = '## PDFページ 4\nworkspace recovery journal';
  const result = retrieve([{ path: 'docs/recovery.pdf', sha256: hash(content), content,
    content_available: true, source_pages: [4] }], 'workspace recovery journal');
  assert.deepEqual(result[0].source_pages, [4]);
  assert.equal(formatWorkspaceReferenceContext(result).includes('docs/recovery.pdf:pages 4-4'), true);
});

test('preserves EPUB member provenance from reader documents through ranked chunks and context formatting', () => {
  const content = '## OPS/chapter.xhtml\nworkspace recovery journal';
  const result = retrieve([{ path: 'docs/recovery.epub', sha256: hash(content), content,
    content_available: true, source_members: ['OPS/chapter.xhtml'] }], 'workspace recovery journal');
  assert.deepEqual(result[0].source_members, ['OPS/chapter.xhtml']);
  assert.deepEqual(formatWorkspaceReferenceContext(result).includes('source_sections'), true);
  assert.match(formatWorkspaceReferenceContext(result), /OPS\/chapter\.xhtml/u);
  assert.throws(() => formatWorkspaceReferenceContext([{ ...result[0], source_members: ['../escape.xhtml'] }]), /section provenance/u);
});

test('reference context appending preserves existing input, bounds UTF-8 bytes, and rejects invalid values', () => {
  const reference = { path: 'docs/a.md', line_start: 1, line_end: 1, source_sha256: 'a'.repeat(64),
    content_sha256: 'b'.repeat(64), content: 'Evidence', already_in_workspace_snapshot: false,
    matched_terms: ['evidence'], retrieval_mode: 'bm25', similarity: null, score: 0.5 };
  const input = { context: 'Existing context', goal: 'Review' };
  const combined = addWorkspaceReferenceContext(input, [reference]);
  assert.match(combined.context, /^Existing context\n\nローカル文書検索結果/u);
  assert.equal(combined.goal, input.goal);
  assert.equal(input.context, 'Existing context');
  assert.deepEqual(addWorkspaceReferenceContext(input, []), input);
  assert.throws(() => addWorkspaceReferenceContext({ context: 'x'.repeat(1_048_576) }, [reference]), /1 MiB/u);
  assert.throws(() => retrieve([], '', { maximumResults: 0 }), /limits/u);
});
