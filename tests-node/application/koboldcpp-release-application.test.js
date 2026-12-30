import test from 'node:test';
import assert from 'node:assert/strict';
import { createKoboldCppReleaseApplication } from '../../src/application/koboldcpp-release-application.js';

const digest = 'a'.repeat(64);
const release = { tag_name: 'v1.2.3', assets: [{ name: 'koboldcpp.exe', browser_download_url: 'https://github.com/LostRuins/koboldcpp/releases/download/v1/koboldcpp.exe', digest: `sha256:${digest}` }] };

test('配置済み実行物が公式ハッシュと一致すると取得せず台帳を保存する', async () => {
  let saved;
  const app = createKoboldCppReleaseApplication({ getLatestRelease: async () => release,
    inspectLocalAsset: async () => digest, downloadAndVerify: async () => { throw new Error('unexpected download'); },
    saveInstallation: async record => { saved = record; } });
  const result = await app.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: 'runtime' });
  assert.deepEqual(saved, result);
  assert.equal(result.sha256, digest);
});

test('fetches official release, verifies staged bytes and atomically installs the selected executable', async () => {
  const events = [];
  const app = createKoboldCppReleaseApplication({
    getLatestRelease: async () => { events.push('release'); return release; },
    downloadAndVerify: async (asset, destination) => { events.push(['download', asset.name, destination]); return digest; },
    saveInstallation: async (value) => events.push(['save', value]),
  });
  const result = await app.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: 'runtime/koboldcpp' });
  assert.deepEqual(result, { releaseTag: 'v1.2.3', assetName: 'koboldcpp.exe', sha256: digest });
  assert.deepEqual(events.map((event) => Array.isArray(event) ? event[0] : event), ['release', 'download', 'save']);
});

test('does not download or persist when the release manifest is unsafe or target metadata is invalid', async () => {
  let downloads = 0; let saves = 0;
  const app = createKoboldCppReleaseApplication({ getLatestRelease: async () => release,
    downloadAndVerify: async () => { downloads += 1; return digest; }, saveInstallation: async () => { saves += 1; } });
  await assert.rejects(app.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: '' }));
  const bad = createKoboldCppReleaseApplication({ getLatestRelease: async () => ({ ...release, assets: [{ ...release.assets[0], digest: '' }] }),
    downloadAndVerify: async () => { downloads += 1; }, saveInstallation: async () => { saves += 1; } });
  await assert.rejects(bad.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: 'safe' }));
  assert.equal(downloads, 0); assert.equal(saves, 0);
});

test('rejects a mismatch between verified bytes and the published checksum without saving installation state', async () => {
  let saves = 0;
  const app = createKoboldCppReleaseApplication({ getLatestRelease: async () => release,
    downloadAndVerify: async () => 'b'.repeat(64), saveInstallation: async () => { saves += 1; } });
  await assert.rejects(app.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: 'safe' }));
  assert.equal(saves, 0);
});

test('serializes installation requests and releases the guard after completion', async () => {
  let releaseLookup; let lookupStarted; let lookups = 0;
  const started = new Promise((resolve) => { lookupStarted = resolve; });
  const app = createKoboldCppReleaseApplication({
    getLatestRelease: async () => {
      lookups += 1;
      if (lookups === 1) { lookupStarted(); await new Promise((resolve) => { releaseLookup = resolve; }); }
      return release;
    },
    downloadAndVerify: async () => digest, saveInstallation: async () => {},
  });
  const first = app.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: 'target' });
  await started;
  const secondRejected = await app.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: 'target' })
    .then(() => false, () => true);
  releaseLookup(); await first;
  assert.equal(secondRejected, true);
  await app.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: 'target' });
});

test('cancelling installation aborts the binary download and never saves an installation manifest', async () => {
  const controller = new AbortController(); let downloadStarted; let saves = 0;
  const started = new Promise((resolve) => { downloadStarted = resolve; });
  const app = createKoboldCppReleaseApplication({
    getLatestRelease: async ({ signal }) => { assert.equal(signal, controller.signal); return release; },
    downloadAndVerify: async (_asset, _destination, { signal }) => new Promise((_resolve, reject) => {
      assert.equal(signal, controller.signal); downloadStarted();
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
    saveInstallation: async () => { saves += 1; },
  });
  const installing = app.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda',
    destinationDirectory: 'target', signal: controller.signal });
  await started;
  const reason = new Error('cancelled by user'); controller.abort(reason);
  await assert.rejects(installing, (error) => error === reason);
  assert.equal(saves, 0);
});

test('取得ポートの複合処理と導入記録の保存を区別して状態を通知する', async () => {
  const statuses = [];
  let app;
  app = createKoboldCppReleaseApplication({
    onStatusChanged: status => { statuses.push(status); throw new Error('observer failure'); },
    getLatestRelease: async () => {
      assert.equal(app.getStatus().phase, 'release_metadata');
      return release;
    },
    downloadAndVerify: async () => {
      assert.deepEqual(app.getStatus(), { state: 'acquiring', phase: 'download_verify_install', reason: null });
      return digest;
    },
    saveInstallation: async () => { assert.deepEqual(app.getStatus(), { state: 'installing', phase: 'save_manifest', reason: null }); },
  });
  assert.deepEqual(app.getStatus(), { state: 'idle', phase: null, reason: null });
  await app.installLatest({ platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: 'target' });
  assert.deepEqual(statuses.map(({ state, phase }) => [state, phase]), [
    ['acquiring', 'release_metadata'], ['acquiring', 'download_verify_install'],
    ['verifying', 'validate_checksum'], ['installing', 'save_manifest'], ['available', null],
  ]);
  assert.equal(Object.isFrozen(app.getStatus()), true);
});

test('取消と失敗を区別し、次の取得で状態を更新する', async () => {
  const controller = new AbortController();
  const options = { platform: 'win32', arch: 'x64', build: 'cuda', destinationDirectory: 'target' };
  let failing = true;
  const app = createKoboldCppReleaseApplication({ getLatestRelease: async () => release,
    downloadAndVerify: async () => { if (failing) return 'b'.repeat(64); return digest; }, saveInstallation: async () => {} });
  await assert.rejects(app.installLatest(options));
  assert.deepEqual(app.getStatus(), { state: 'failed', phase: null, reason: 'installation_failed' });
  controller.abort(new Error('cancelled'));
  await assert.rejects(app.installLatest({ ...options, signal: controller.signal }));
  assert.deepEqual(app.getStatus(), { state: 'failed', phase: null, reason: 'cancelled' });
  failing = false;
  await app.installLatest(options);
  assert.deepEqual(app.getStatus(), { state: 'available', phase: null, reason: null });
});
