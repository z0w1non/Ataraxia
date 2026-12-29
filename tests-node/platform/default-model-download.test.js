import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { readFile, realpath, readdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';
import { createDefaultModelDownloadPort } from '../../src/platform/default-model-download.js';
import { prepareResumableTextModelStage } from '../../src/platform/resumable-text-model-stage.js';

const bytes = Buffer.from('GGUF synthetic model');
const model = { file: 'test.gguf', url: 'https://huggingface.co/example/model/resolve/main/test.gguf',
  sha256: createHash('sha256').update(bytes).digest('hex') };

test('所有する部分取得は取消後に範囲取得で再開し、検証後だけ確定する', async () => {
  const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
  try {
    const target = { ...model, bytes: bytes.length }, controller = new AbortController();
    const interrupted = createDefaultModelDownloadPort({ prepareStage: prepareResumableTextModelStage,
      fetchImpl: async () => new Response(bytes.subarray(0, 5)) });
    await assert.rejects(interrupted(target, workspace.path, { signal: controller.signal, validateGguf: true,
      onProgress: () => controller.abort() }), { name: 'AbortError' });
    let range;
    const resumed = createDefaultModelDownloadPort({ prepareStage: prepareResumableTextModelStage,
      fetchImpl: async (_url, options) => {
        range = options.headers.Range;
        return new Response(bytes.subarray(5), { status: 206, headers: { 'Content-Range': `bytes 5-${bytes.length - 1}/${bytes.length}` } });
      } });
    assert.equal(await resumed(target, workspace.path, { validateGguf: true }), 'installed');
    assert.equal(range, 'bytes=5-');
    assert.deepEqual(await readFile(path.join(workspace.path, model.file)), bytes);
    assert.deepEqual((await readdir(workspace.path)).filter(name => name.startsWith('.ataraxia-gguf-')), []);
  } finally { await removeOwnedWorkspace(workspace, true); }
});

test('部分取得の指紋不一致では所有領域だけを片付け既存ファイルを保持する', async () => {
  const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
  try {
    const foreign = path.join(workspace.path, '.ataraxia-gguf-not-owned');
    await writeFile(foreign, 'keep', { flag: 'wx' });
    const download = createDefaultModelDownloadPort({ prepareStage: prepareResumableTextModelStage,
      fetchImpl: async () => new Response(Buffer.alloc(bytes.length, 'x').fill('GGUF', 0, 4)) });
    await assert.rejects(download({ ...model, bytes: bytes.length }, workspace.path, { validateGguf: true }), /SHA-256/u);
    assert.equal(await readFile(foreign, 'utf8'), 'keep');
    assert.deepEqual((await readdir(workspace.path)).filter(name => name.startsWith('.ataraxia-gguf-')), ['.ataraxia-gguf-not-owned']);
  } finally { await removeOwnedWorkspace(workspace, true); }
});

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

test('任意 GGUF は公開指紋の有無と形式・容量を確認してから確定する', async () => {
  const events = [];
  const download = createDefaultModelDownloadPort({ fetchImpl: async () => new Response(bytes),
    prepareStage: async () => ({ write: async () => {}, commit: async () => events.push('commit'),
      discard: async () => events.push('discard') }) });
  const custom = { ...model, sha256: null, bytes: bytes.length };
  await assert.rejects(download(custom, 'synthetic', { validateGguf: true }));
  const progress = [];
  assert.equal(await download(custom, 'synthetic', { validateGguf: true, allowUnverified: true,
    onProgress: value => progress.push(value) }), 'installed');
  assert.deepEqual(events, ['commit', 'discard']);
  assert.equal(progress.at(-1).received, bytes.length);
  const invalid = createDefaultModelDownloadPort({ fetchImpl: async () => new Response('NOPE'),
    prepareStage: async () => ({ write: async () => {}, commit: async () => events.push('bad'),
      discard: async () => events.push('discard') }) });
  await assert.rejects(invalid({ ...custom, bytes: 4 }, 'synthetic', { validateGguf: true, allowUnverified: true }), /GGUF/u);
  assert.equal(events.includes('bad'), false);
  await assert.rejects(download({ ...custom, bytes: bytes.length + 1 }, 'synthetic',
    { validateGguf: true, allowUnverified: true }), /容量/u);
});
