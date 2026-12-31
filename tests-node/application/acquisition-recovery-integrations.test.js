import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createAcquisitionRecovery } from '../../src/application/acquisition-recovery.js';
import { createTextModelAcquisition } from '../../src/application/text-model-acquisition.js';
import { createResumableKoboldCppDownload } from '../../src/composition/resumable-koboldcpp-download.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

test('再起動したテキスト取得は固定候補を照合し、明示された登録だけを復元する', async () => {
  const model = { repository: 'sample/model', file: 'sample.gguf', bytes: 10, sha256: 'a'.repeat(64),
    url: 'https://huggingface.co/sample/model/resolve/fixed/sample.gguf' };
  const identity = JSON.stringify([model.url, model.sha256, model.bytes, 'models']);
  let data = { version: 1, records: [{ key: 'text:' + model.sha256, kind: 'text', identity,
    origin: 'https://huggingface.co', state: 'running', attempts: 1, nextAttempt: 0,
    payload: { repository: model.repository, file: model.file, sha256: model.sha256, select: true } }] };
  const recovery = createAcquisitionRecovery({ read: async () => data, write: async value => { data = value; } });
  const calls = [];
  createTextModelAcquisition({ recovery, catalog: [model], inspect: async () => assert.fail('catalog is pinned'),
    getDirectory: () => 'models', createId: () => 'id', checkSpace: async () => true, observeResources: async () => ({}),
    download: async candidate => { calls.push(candidate.file); }, onRecoveredInstalled: async value => calls.push(value.file) });
  await recovery.resume();
  assert.deepEqual(calls, ['sample.gguf', 'sample.gguf']);
  assert.deepEqual(data.records, []);
});

test('KoboldCpp は所有部分から範囲取得し、検証後に実行先へ配置する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const magic = process.platform === 'win32' ? '4d5a' : process.platform === 'linux' ? '7f454c46' : 'cffaedfe';
    const bytes = Buffer.concat([Buffer.from(magic, 'hex'), Buffer.from('synthetic executable')]);
    const asset = { name: 'koboldcpp.exe', tagName: 'synthetic', bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      url: 'https://github.com/LostRuins/koboldcpp/releases/download/synthetic/koboldcpp.exe' };
    let attempt = 0;
    const download = createResumableKoboldCppDownload({ root: path.join(isolated.root, 'managed'), pathApi: createNodePathAdapter().pathApi,
      checkCapacity: async () => ({ status: 'available' }),
      fetchImpl: async (_url, options) => {
        if (++attempt === 1) {
          let sent = false;
          return new Response(new ReadableStream({ pull(controller) {
            if (!sent) { sent = true; controller.enqueue(bytes.subarray(0, 5)); }
            else controller.error(Object.assign(new Error('interrupted'), { code: 'ECONNRESET' }));
          } }));
        }
        assert.equal(options.headers.range, 'bytes=5-');
        return new Response(bytes.subarray(5), { status: 206,
          headers: { 'content-range': 'bytes 5-' + (bytes.length - 1) + '/' + bytes.length } });
      } });
    const destination = path.join(isolated.root, 'runtime');
    await assert.rejects(download(asset, destination));
    assert.equal(await download(asset, destination), asset.sha256);
    assert.deepEqual(await readFile(path.join(destination, asset.name)), bytes);
    assert.equal(attempt, 2);
  } finally { isolated.cleanup(); }
});
