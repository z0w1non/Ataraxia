import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { createManagedAssetRuntime } from '../../src/composition/managed-asset-runtime.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const data = Buffer.from('synthetic model bytes');
const asset = { id: 'sample', version: '1', url: 'https://assets.example.test/model',
  hosts: ['assets.example.test'], sha256: sha(data), bytes: data.length, expandedBytes: data.length,
  format: 'file', entry: 'model.bin', magic: '73796e', platforms: [process.platform], license: 'synthetic' };

test('管理資産は許可と各段階の容量判定後に検証済み版だけを切り替える', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'managed');
    const phases = [];
    let permitted = false, fetches = 0, capacity = 'available';
    const install = createManagedAssetRuntime({ root, resolveAsset: async () => asset,
      authorize: async () => permitted,
      checkCapacity: async ({ phase }) => { phases.push(phase); return { status: capacity }; },
      fetchImpl: async () => { fetches++; return new Response(data); } });
    await assert.rejects(install('sample'), { code: 'ASSET_APPROVAL_REQUIRED' });
    assert.equal(fetches, 0);
    permitted = true; capacity = 'insufficient';
    await assert.rejects(install('sample'), { code: 'MEDIA_CAPACITY_UNAVAILABLE' });
    assert.equal(fetches, 0);
    capacity = 'available';
    const installed = await install('sample');
    assert.deepEqual(await readFile(path.join(installed.directory, 'model.bin')), data);
    const pointer = await readFile(path.join(root, 'active-sample.json'), 'utf8');
    assert.equal(JSON.parse(pointer).sha256, asset.sha256);
    assert.deepEqual(phases, ['acquisition', 'acquisition', 'extraction']);
    assert.deepEqual(await install('sample'), installed);
    assert.equal(fetches, 1);
    const refreshed = await install('sample', { repair: true });
    assert.notEqual(refreshed.directory, installed.directory);
    assert.equal(fetches, 2);
    assert.deepEqual(await readFile(path.join(installed.directory, 'model.bin')), data);
    const refreshedPointer = await readFile(path.join(root, 'active-sample.json'), 'utf8');
    await writeFile(path.join(refreshed.directory, 'model.bin'), 'synthetic corruption');
    capacity = 'insufficient';
    await assert.rejects(install('sample'), { code: 'MEDIA_CAPACITY_UNAVAILABLE' });
    assert.equal(await readFile(path.join(root, 'active-sample.json'), 'utf8'), refreshedPointer);
    capacity = 'available';
    const repaired = await install('sample');
    assert.notEqual(repaired.directory, installed.directory);
    assert.deepEqual(await readFile(path.join(repaired.directory, 'model.bin')), data);
    assert.ok((await readdir(root)).every(name => !name.startsWith('stage-')));
  } finally { isolated.cleanup(); }
});

test('中断した所有ステージだけを範囲応答から再開し、破損時は旧版を保持する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'managed');
    let attempt = 0, range;
    const install = createManagedAssetRuntime({ root, resolveAsset: async () => asset, authorize: async () => true,
      checkCapacity: async () => ({ status: 'available' }), fetchImpl: async (_url, options) => {
        if (++attempt === 1) {
          let sent = false;
          return new Response(new ReadableStream({ pull(controller) {
            if (!sent) { sent = true; controller.enqueue(data.subarray(0, 5)); }
            else controller.error(new Error('synthetic interruption'));
          } }));
        }
        range = options.headers.range;
        return new Response(data.subarray(5), { status: 206,
          headers: { 'content-range': 'bytes 5-' + (data.length - 1) + '/' + data.length } });
      } });
    let resumeId;
    await assert.rejects(install('sample', { keepPartial: true }), error => { resumeId = error.resumeId; return Boolean(resumeId); });
    assert.equal(await install.partial('sample'), resumeId);
    const reopened = createManagedAssetRuntime({ root, resolveAsset: async () => asset, authorize: async () => true,
      checkCapacity: async () => ({ status: 'available' }) });
    assert.equal(await reopened.partial('sample'), resumeId);
    const result = await install('sample', { resumeId });
    assert.equal(range, 'bytes=5-');
    assert.deepEqual(await readFile(path.join(result.directory, 'model.bin')), data);
    assert.ok((await readdir(root)).every(name => !name.startsWith('stage-')));
    assert.equal(await reopened.partial('sample'), null);
  } finally { isolated.cleanup(); }
});

test('一時的なHTTP障害と範囲未対応では所有部分を保持し、誤った範囲は拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'managed');
    let attempt = 0, resumeId;
    const install = createManagedAssetRuntime({ root, resolveAsset: async () => asset, authorize: async () => true,
      checkCapacity: async () => ({ status: 'available' }), fetchImpl: async (_url, options) => {
        attempt++;
        if (attempt === 1) {
          let sent = false;
          return new Response(new ReadableStream({ pull(controller) {
            if (!sent) { sent = true; controller.enqueue(data.subarray(0, 5)); }
            else controller.error(new Error('interrupted'));
          } }));
        }
        assert.equal(options.headers.range, 'bytes=5-');
        if (attempt === 2) return new Response('unavailable', { status: 503 });
        if (attempt === 3) return new Response(data, { status: 200 });
        return new Response(data.subarray(5), { status: 206,
          headers: { 'content-range': 'bytes 4-' + (data.length - 1) + '/' + data.length } });
      } });
    await assert.rejects(install('sample', { keepPartial: true }), error => { resumeId = error.resumeId; return Boolean(resumeId); });
    for (const code of ['ASSET_HTTP_UNAVAILABLE', 'ASSET_RANGE_UNAVAILABLE']) {
      await assert.rejects(install('sample', { resumeId, keepPartial: true }), { code, resumeId });
      assert.equal(await install.partial('sample'), resumeId);
    }
    await assert.rejects(install('sample', { resumeId, keepPartial: true }), { code: 'ASSET_INTEGRITY_FAILED' });
    assert.equal(await install.partial('sample'), null);
    assert.ok(!(await readdir(root)).some(name => name.startsWith('active-')));
  } finally { isolated.cleanup(); }
});

test('不正な配布元、パス、ハッシュと未所有ステージを拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    for (const override of [{ url: 'http://assets.example.test/model' }, { entry: '../escape' },
      { sha256: '0'.repeat(64) }]) {
      const install = createManagedAssetRuntime({ root: path.join(isolated.root, 'managed'),
        resolveAsset: async () => ({ ...asset, ...override }), authorize: async () => true,
        checkCapacity: async () => ({ status: 'available' }), fetchImpl: async () => new Response(data) });
      await assert.rejects(install('sample'), { code: 'ASSET_INTEGRITY_FAILED' });
    }
    const install = createManagedAssetRuntime({ root: path.join(isolated.root, 'managed'),
      resolveAsset: async () => asset, authorize: async () => true, checkCapacity: async () => ({ status: 'available' }),
      fetchImpl: async () => { throw new Error('unexpected fetch'); } });
    await assert.rejects(install('sample', { resumeId: 'not-owned' }), { code: 'ASSET_INTEGRITY_FAILED' });
  } finally { isolated.cleanup(); }
});

test('許可外への転送を追跡せず、取消後は切替を行わない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    let calls = 0;
    const root = path.join(isolated.root, 'managed');
    const install = createManagedAssetRuntime({ root, resolveAsset: async () => asset, authorize: async () => true,
      checkCapacity: async () => ({ status: 'available' }), fetchImpl: async () => {
        calls++;
        return new Response(null, { status: 302, headers: { location: 'https://outside.example.test/asset' } });
      } });
    await assert.rejects(install('sample'), { code: 'ASSET_INTEGRITY_FAILED' });
    assert.equal(calls, 1);
    const controller = new AbortController(); controller.abort();
    await assert.rejects(install('sample', { signal: controller.signal }));
    assert.ok(!(await readdir(root)).some(name => name.startsWith('active-') || name.startsWith('stage-')));
  } finally { isolated.cleanup(); }
});

test('7z の展開台帳を検証し、改変された版は再取得して切り替える', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'managed');
    const archive = { ...asset, format: '7z', requiredFiles: ['main.py'], expandedBytes: 1024 };
    let extracts = 0;
    const install = createManagedAssetRuntime({ root, resolveAsset: async () => archive, authorize: async () => true,
      checkCapacity: async () => ({ status: 'available' }), fetchImpl: async () => new Response(data),
      extract7z: async (_archive, destination) => {
        extracts++; await writeFile(path.join(destination, 'main.py'), 'synthetic source');
      } });
    const first = await install('sample');
    assert.deepEqual(await install('sample'), first);
    // 表示用は必須ファイルと台帳を確認し、完全検証は余分なファイルも検出する。
    const extra = path.join(first.directory, 'unexpected.txt');
    await writeFile(extra, 'synthetic extra');
    assert.deepEqual(await install.inspect('sample', { statusOnly: true }), first);
    await assert.rejects(install.inspect('sample', { reportIntegrity: true }), { code: 'ASSET_INTEGRITY_FAILED' });
    await rm(extra);
    await writeFile(path.join(first.directory, 'main.py'), 'modified');
    const repaired = await install('sample');
    assert.notEqual(first.directory, repaired.directory);
    assert.equal(extracts, 2);
    assert.equal(await readFile(path.join(repaired.directory, 'main.py'), 'utf8'), 'synthetic source');
  } finally { isolated.cleanup(); }
});
import { createSerializedAssetExtraction } from '../../src/composition/managed-asset-runtime.js';

test('展開だけを直列化し失敗後も次の展開を進める', async () => {
  const serialize = createSerializedAssetExtraction();
  let release;
  const first = new Promise(resolve => { release = resolve; });
  const events = [];
  const gate = async ({ phase, operation }) => { events.push(phase); return operation(); };
  const a = serialize(gate, { phase: 'extraction', operation: async () => { await first; throw new Error('failed'); } });
  const rejected = assert.rejects(a);
  const b = serialize(gate, { phase: 'extraction', operation: async () => 'done' });
  await serialize(gate, { phase: 'acquisition', operation: async () => {} });
  assert.deepEqual(events, ['acquisition', 'extraction']);
  release(); await rejected;
  assert.equal(await b, 'done');
  assert.deepEqual(events, ['acquisition', 'extraction', 'extraction']);
});
