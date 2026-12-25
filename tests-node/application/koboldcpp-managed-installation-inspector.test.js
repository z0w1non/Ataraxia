import test from 'node:test';
import assert from 'node:assert/strict';
import { createKoboldCppManagedInstallationInspector } from '../../src/application/koboldcpp-managed-installation-inspector.js';

const sha256 = 'a'.repeat(64);
const manifest = { releaseTag: 'v1', assetName: 'koboldcpp.exe', sha256 };
const make = (overrides = {}) => createKoboldCppManagedInstallationInspector({
  readManifest: async () => manifest,
  resolveExecutable: async () => 'C:/managed/koboldcpp.exe',
  hashFile: async () => sha256,
  ...overrides,
});

test('検証済みの公式資産だけを利用可能として返す', async () => {
  const calls = [];
  const inspect = make({ resolveExecutable: async name => { calls.push(name); return 'C:/managed/koboldcpp.exe'; },
    hashFile: async file => { calls.push(file); return sha256.toUpperCase(); } });
  assert.deepEqual(await inspect(), { condition: 'available', installation: { ...manifest, executablePath: 'C:/managed/koboldcpp.exe' } });
  assert.deepEqual(calls, ['koboldcpp.exe', 'C:/managed/koboldcpp.exe']);
});

test('未導入、破損、修復が必要な状態を区別する', async () => {
  const absent = Object.assign(new Error('missing'), { code: 'ENOENT' });
  for (const readManifest of [async () => null, async () => { throw absent; }]) {
    assert.deepEqual(await make({ readManifest })(), { condition: 'uninstalled', installation: null });
  }
  for (const value of [{ ...manifest, assetName: '../koboldcpp.exe' }, { ...manifest, sha256: '' },
    { ...manifest, releaseTag: '\n' }, { ...manifest, assetName: 'unofficial.exe' }]) {
    let resolved = false;
    const inspect = make({ readManifest: async () => value, resolveExecutable: async () => { resolved = true; } });
    assert.equal((await inspect()).condition, 'corrupt');
    assert.equal(resolved, false);
  }
  assert.equal((await make({ readManifest: async () => { throw new SyntaxError('invalid JSON'); } })()).condition, 'corrupt');
  assert.equal((await make({ resolveExecutable: async () => null })()).condition, 'repair_required');
  assert.equal((await make({ hashFile: async () => { throw absent; } })()).condition, 'repair_required');
  assert.equal((await make({ hashFile: async () => 'b'.repeat(64) })()).condition, 'corrupt');
  assert.equal((await make({ hashFile: async () => { throw Object.assign(new Error('link'), { code: 'UNSAFE_FILE' }); } })()).condition, 'corrupt');
});

test('権限エラーと取消を未導入や破損に置き換えない', async () => {
  const denied = Object.assign(new Error('denied'), { code: 'EACCES' });
  await assert.rejects(make({ readManifest: async () => { throw denied; } })(), error => error === denied);
  await assert.rejects(make({ hashFile: async () => { throw denied; } })(), error => error === denied);
  const controller = new AbortController();
  const cancelled = new Error('cancelled');
  const inspect = make({ hashFile: async () => { controller.abort(cancelled); return sha256; } });
  await assert.rejects(inspect({ signal: controller.signal }), error => error === cancelled);
  await assert.rejects(inspect({ signal: controller.signal }), error => error === cancelled);
});
