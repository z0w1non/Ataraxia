import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { hashBytesSha256 } from '../../src/platform/node-sha256.js';
import { buildWorkspaceArtifactPreviewItems, decodeWorkspaceArtifactPreviewContent } from '../../src/domain/workspace-artifact-preview.js';

const hash = (text) => createHash('sha256').update(text).digest('hex');

function snapshot(stage, files, { candidateId = '', queryIndex = 2, queryHash = 'a'.repeat(64) } = {}) {
  return {
    manifest: { snapshot_stage: stage, session_id: 'session-1', query_entry_index: queryIndex,
      query_sha256: queryHash, response_candidate_id: candidateId,
      workspace_files: files.map(({ path, content }) => ({ path, sha256: hash(content), byte_length: Buffer.byteLength(content) })) },
    workspace_files: files.map(({ path, content }) => ({ relative_path: path, sha256: hash(content),
      byte_length: Buffer.byteLength(content), source_path: `${hash(content)}.blob` })),
  };
}

test('一致するbase/completed snapshotから新規・変更したpreview可能ファイルを決定的に列挙する', () => {
  const base = snapshot('base', [{ path: 'same.md', content: 'same' }, { path: 'changed.txt', content: 'old' },
    { path: 'removed.md', content: 'removed' }]);
  const completed = snapshot('completed', [{ path: 'new.json', content: '{"ok":true}' },
    { path: 'changed.txt', content: 'new' }, { path: 'same.md', content: 'same' }], { candidateId: 'b'.repeat(32) });

  assert.deepEqual(buildWorkspaceArtifactPreviewItems(base, completed, { pathApi: path.posix }), [
    { relative_path: 'changed.txt', sha256: hash('new'), byte_length: 3, previewable: true, unavailable_reason: '' },
    { relative_path: 'new.json', sha256: hash('{"ok":true}'), byte_length: 11, previewable: true, unavailable_reason: '' },
  ]);
});

test('大文字小文字を区別しないpathで更新を照合し、非対応形式と上限超過を本文なしで示す', () => {
  const base = snapshot('base', [{ path: 'Report.MD', content: 'old' }]);
  const completed = snapshot('completed', [{ path: 'report.md', content: 'updated' },
    { path: 'image.png', content: 'synthetic' }, { path: 'large.txt', content: '12345' }], { candidateId: 'c'.repeat(32) });

  assert.deepEqual(buildWorkspaceArtifactPreviewItems(base, completed, { maximumBytes: 4, pathApi: path.posix }).map((item) => [
    item.relative_path, item.previewable, item.unavailable_reason,
  ]), [['image.png', false, 'unsupported_format'], ['large.txt', false, 'too_large'], ['report.md', false, 'too_large']]);
});

test('snapshotの段階・request・candidateが一致しなければ拒否する', () => {
  const base = snapshot('base', []);
  const completed = snapshot('completed', [], { candidateId: 'd'.repeat(32) });
  assert.throws(() => buildWorkspaceArtifactPreviewItems(base, { ...completed,
    manifest: { ...completed.manifest, query_entry_index: 3 } }, { pathApi: path.posix }), /snapshot.*match/i);
  assert.throws(() => buildWorkspaceArtifactPreviewItems(base, { ...completed,
    manifest: { ...completed.manifest, response_candidate_id: '' } }, { pathApi: path.posix }), /completed snapshot/i);
  assert.throws(() => buildWorkspaceArtifactPreviewItems({ ...base,
    manifest: { ...base.manifest, snapshot_stage: 'checkpoint' } }, completed, { pathApi: path.posix }), /base snapshot/i);
});

test('安全でないpath・重複path・manifestとblob参照の不一致を拒否する', () => {
  const base = snapshot('base', []);
  const unsafe = snapshot('completed', [{ path: '../secret.txt', content: 'x' }], { candidateId: 'e'.repeat(32) });
  assert.throws(() => buildWorkspaceArtifactPreviewItems(base, unsafe, { pathApi: path.posix }), /unsafe path/i);
  const duplicate = snapshot('completed', [{ path: 'a.txt', content: 'x' }, { path: 'A.TXT', content: 'y' }], { candidateId: 'e'.repeat(32) });
  assert.throws(() => buildWorkspaceArtifactPreviewItems(base, duplicate, { pathApi: path.posix }), /duplicate/i);
  const mismatched = snapshot('completed', [{ path: 'a.txt', content: 'x' }], { candidateId: 'e'.repeat(32) });
  mismatched.workspace_files[0].sha256 = 'f'.repeat(64);
  assert.throws(() => buildWorkspaceArtifactPreviewItems(base, mismatched, { pathApi: path.posix }), /source.*manifest/i);
});

test('POSIX blob pathではbackslashをbasenameの区切りとして扱わない', () => {
  const base = snapshot('base', []);
  const completed = snapshot('completed', [{ path: 'result.txt', content: 'safe' }], { candidateId: 'f'.repeat(32) });
  completed.workspace_files[0].source_path = `/tmp/untrusted\\${hash('safe')}.blob`;

  assert.throws(() => buildWorkspaceArtifactPreviewItems(base, completed, { pathApi: path.posix }), /source.*manifest/i);
});

test('本文読込は長さ・SHA-256・UTF-8・制御文字を検証し、BOMだけ除去する', () => {
  const content = '\uFEFFhello\r\nworld';
  const descriptor = { previewable: true, sha256: hash(content), byte_length: Buffer.byteLength(content) };
  assert.equal(decodeWorkspaceArtifactPreviewContent(descriptor, Buffer.from(content), hashBytesSha256), 'hello\r\nworld');
  assert.throws(() => decodeWorkspaceArtifactPreviewContent(descriptor, Buffer.from('changed'), hashBytesSha256), /length/i);
  assert.throws(() => decodeWorkspaceArtifactPreviewContent({ ...descriptor, sha256: '0'.repeat(64) }, Buffer.from(content), hashBytesSha256), /hash/i);
  const invalidUtf8 = Buffer.from([0xc3, 0x28]);
  assert.throws(() => decodeWorkspaceArtifactPreviewContent({ previewable: true,
    sha256: hash(invalidUtf8), byte_length: invalidUtf8.length }, invalidUtf8, hashBytesSha256), /UTF-8/i);
  const control = Buffer.from('a\u0000b');
  assert.throws(() => decodeWorkspaceArtifactPreviewContent({ previewable: true,
    sha256: hash(control), byte_length: control.length }, control, hashBytesSha256), /control/i);
  assert.throws(() => decodeWorkspaceArtifactPreviewContent({ ...descriptor, previewable: false }, Buffer.from(content), hashBytesSha256), /not eligible/i);
  assert.throws(() => decodeWorkspaceArtifactPreviewContent(descriptor, Buffer.from(content)), /SHA-256 byte port/i);
  assert.equal(hashBytesSha256(Buffer.from(content)), hash(content));
  assert.throws(() => hashBytesSha256('text'), /byte array/i);
  assert.doesNotMatch(readFileSync(new URL('../../src/domain/workspace-artifact-preview.js', import.meta.url), 'utf8'), /node:crypto/u);
});
