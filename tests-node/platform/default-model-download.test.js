import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { readFile, realpath, readdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';
import { createDefaultModelDownloadPort } from '../../src/platform/default-model-download.js';

const bytes = Buffer.from('GGUF synthetic model');
const model = { file: 'test.gguf', url: 'https://huggingface.co/example/model/resolve/main/test.gguf',
  sha256: createHash('sha256').update(bytes).digest('hex') };

test('取得中断ファイルは範囲応答を確認して再開し全体ハッシュを検証する', async () => {
  const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
  try {
    const partial = path.join(workspace.path, `.test.gguf.${randomUUID()}.download`);
    await writeFile(partial, bytes.subarray(0, 5), { flag: 'wx' });
    const rejected = createDefaultModelDownloadPort({ fetchImpl: async () => new Response(bytes) });
    await assert.rejects(rejected(model, workspace.path, { resumeFile: partial }), /範囲/u);
    assert.deepEqual(await readFile(partial), bytes.subarray(0, 5));
    let range;
    const download = createDefaultModelDownloadPort({ fetchImpl: async (_url, options) => {
      range = options.headers.Range;
      return new Response(bytes.subarray(5), { status: 206, headers: { 'Content-Range': `bytes 5-${bytes.length - 1}/${bytes.length}` } });
    } });
    assert.equal(await download(model, workspace.path, { resumeFile: partial }), 'installed');
    assert.equal(range, 'bytes=5-');
    assert.deepEqual(await readFile(path.join(workspace.path, model.file)), bytes);
    assert.deepEqual(await readFile(partial), bytes.subarray(0, 5));
  } finally { await removeOwnedWorkspace(workspace, true); }
});

test('実ファイル取得は検証済み既存ファイルを再利用し一時ファイルを残さない', async () => {
  const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
  try {
    let requests = 0;
    const download = createDefaultModelDownloadPort({ fetchImpl: async () => { requests++; return new Response(bytes); } });
    assert.equal(await download(model, workspace.path), 'installed');
    assert.equal(await download(model, workspace.path), 'existing');
    assert.equal(requests, 1);
    assert.deepEqual(await readFile(path.join(workspace.path, model.file)), bytes);
    assert.deepEqual((await readdir(workspace.path)).filter((name) => name.endsWith('.download')), []);
    await assert.rejects(download({ ...model, sha256: '0'.repeat(64) }, workspace.path), /既存モデル/u);
    assert.deepEqual(await readFile(path.join(workspace.path, model.file)), bytes);
  } finally { await removeOwnedWorkspace(workspace, true); }
});

test('モデル取得は検証後だけ確定し一時領域を片付ける', async () => {
  const events = [];
  const download = createDefaultModelDownloadPort({
    fetchImpl: async () => new Response(bytes),
    prepareStage: async () => ({ write: async (chunk) => events.push(Buffer.from(chunk)),
      commit: async () => events.push('commit'), discard: async () => events.push('discard') }),
  });
  assert.equal(await download(model, 'synthetic'), 'installed');
  assert.deepEqual(events, [bytes, 'commit', 'discard']);
});

test('ハッシュ不一致では確定せず一時領域を片付ける', async () => {
  const events = [];
  const download = createDefaultModelDownloadPort({
    fetchImpl: async () => new Response(Buffer.from('invalid')),
    prepareStage: async () => ({ write: async () => {}, commit: async () => events.push('commit'),
      discard: async () => events.push('discard') }),
  });
  await assert.rejects(download(model, 'synthetic'), /SHA-256/u);
  assert.deepEqual(events, ['discard']);
});

test('既存の検証済みファイルは取得せず安全でない転送先を拒否する', async () => {
  let requests = 0;
  const existing = createDefaultModelDownloadPort({ prepareStage: async () => ({ existing: true }),
    fetchImpl: async () => { requests++; } });
  assert.equal(await existing(model, 'synthetic'), 'existing');
  assert.equal(requests, 0);
  let discarded = false;
  const redirected = createDefaultModelDownloadPort({
    prepareStage: async () => ({ discard: async () => { discarded = true; } }),
    fetchImpl: async () => new Response(null, { status: 302, headers: { location: 'http://example.org/model' } }),
  });
  await assert.rejects(redirected(model, 'synthetic'), /転送先/u);
  assert.equal(discarded, true);
});
