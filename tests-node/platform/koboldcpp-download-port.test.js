import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import os from 'node:os';
import { lstat, mkdir, readFile, readFile as readMarker, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createKoboldCppDownloadPort } from '../../src/platform/koboldcpp-download-port.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

test('default install path comparison follows the injected platform path contract, not the host', async () => {
  const source = await readFile(new URL('../../src/platform/koboldcpp-download-port.js', import.meta.url), 'utf8');
  assert.match(source, /pathsEqual\s*=\s*\(actual, expected\)\s*=>\s*arePathsEqualForPlatform\(actual, expected, platform\)/u);
  assert.doesNotMatch(source, /pathsEqual\s*=\s*\(actual, expected\)\s*=>\s*process\.platform/u);
});

const bytes = Buffer.from('synthetic executable bytes');
const sha256 = createHash('sha256').update(bytes).digest('hex');
const asset = { name: 'koboldcpp-linux-x64', url: 'https://github.com/LostRuins/koboldcpp/releases/download/v1/koboldcpp-linux-x64', sha256 };
const response = (body, status = 200, headers = {}) => new Response(body, { status, headers });

test('streams an official release response into a staging writer, hashes it, applies executable mode and atomically installs', async () => {
  const events = []; const chunks = [];
  const port = createKoboldCppDownloadPort({
    fetchImpl: async (url, options) => { events.push(['fetch', url, options]); return response(new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } })); },
    createStageWriter: async (destinationDirectory, fileName) => {
      events.push(['stage', destinationDirectory, fileName]);
      return { write: async (chunk) => chunks.push(Buffer.from(chunk)), close: async () => {}, abort: async () => {} };
    },
    installVerifiedStage: async (destinationDirectory, fileName, id, mode) => { events.push(['install', destinationDirectory, fileName, id, Buffer.concat(chunks), mode]); },
    removeStage: async () => events.push(['remove']), createTemporaryId: () => '0f7b49bd-5570-4bdc-8da9-31ea6218571c',
  });
  assert.equal(await port(asset, 'runtime/koboldcpp'), sha256);
  assert.equal(events.find(([name]) => name === 'fetch')[2].redirect, 'manual');
  const installed = events.find(([name]) => name === 'install').slice(1);
  assert.equal(installed[0], path.resolve('runtime/koboldcpp'));
  assert.deepEqual(installed.slice(1), [asset.name, '0f7b49bd-5570-4bdc-8da9-31ea6218571c', bytes, 0o755]);
  assert.equal(events.some(([name]) => name === 'remove'), true);
});

test('follows only bounded HTTPS GitHub release redirects and rejects unsafe destinations before I/O', async () => {
  let requests = 0;
  const port = createKoboldCppDownloadPort({ fetchImpl: async (url) => {
    requests += 1;
    return requests === 1 ? response('', 302, { location: 'https://release-assets.githubusercontent.com/asset' }) : response(bytes);
  }, createStageWriter: async () => ({ write: async () => {}, close: async () => {}, abort: async () => {} }),
  installVerifiedStage: async () => {}, removeStage: async () => {}, createTemporaryId: () => '0f7b49bd-5570-4bdc-8da9-31ea6218571c' });
  assert.equal(await port(asset, 'target'), sha256); assert.equal(requests, 2);
  for (const unsafeAsset of [
    { ...asset, url: 'http://github.com/file' },
    { ...asset, url: 'https://user:pass@github.com/file' },
    { ...asset, url: 'https://attacker.invalid/file' },
    { ...asset, name: '../outside' },
    { ...asset, sha256: 'invalid' },
  ]) await assert.rejects(port(unsafeAsset, 'target'));
  assert.equal(requests, 2);
});

test('stops after the fixed redirect count and cleans the staged file', async () => {
  let requests = 0; let removed = 0;
  const port = createKoboldCppDownloadPort({ fetchImpl: async () => {
    requests += 1; return response('', 302, { location: 'https://release-assets.githubusercontent.com/asset' });
  }, createStageWriter: async () => ({ write: async () => {}, close: async () => {}, abort: async () => {} }),
  installVerifiedStage: async () => assert.fail('A redirect response cannot be installed'),
  removeStage: async () => { removed += 1; }, createTemporaryId: () => '0f7b49bd-5570-4bdc-8da9-31ea6218571c' });
  await assert.rejects(port(asset, 'target'), /redirect limit/i);
  assert.equal(requests, 6); assert.equal(removed, 1);
});

test('removes staging data and rejects checksum streams over the configured byte ceiling', async () => {
  let removed = 0; let installed = 0; const writes = [];
  const port = createKoboldCppDownloadPort({ maxBytes: 8, fetchImpl: async () => response(new ReadableStream({ start(controller) { controller.enqueue(Buffer.alloc(16)); controller.close(); } })),
    createStageWriter: async () => ({ write: async (chunk) => writes.push(chunk), close: async () => {}, abort: async () => {} }),
    installVerifiedStage: async () => { installed += 1; }, removeStage: async () => { removed += 1; }, createTemporaryId: () => '0f7b49bd-5570-4bdc-8da9-31ea6218571c' });
  await assert.rejects(port(asset, 'target'), /size/i);
  assert.equal(installed, 0); assert.equal(removed, 1); assert.ok(writes.length <= 1);
});

test('never installs a checksum mismatch and always removes the untrusted stage', async () => {
  let installed = 0; let removed = 0;
  const port = createKoboldCppDownloadPort({ fetchImpl: async () => response(bytes),
    createStageWriter: async () => ({ write: async () => {}, close: async () => {}, abort: async () => {} }),
    installVerifiedStage: async () => { installed += 1; }, removeStage: async () => { removed += 1; },
    createTemporaryId: () => '0f7b49bd-5570-4bdc-8da9-31ea6218571c' });
  await assert.rejects(port({ ...asset, sha256: 'b'.repeat(64) }, 'target'), /SHA-256/i);
  assert.equal(installed, 0); assert.equal(removed, 1);
});

test('aborts a pending binary request and removes its owned staging data when the caller cancels', async () => {
  const controller = new AbortController(); let requestStarted; let aborted = 0; let removed = 0;
  const started = new Promise((resolve) => { requestStarted = resolve; });
  const port = createKoboldCppDownloadPort({ fetchImpl: async (_url, { signal }) => new Promise((_resolve, reject) => {
    requestStarted(); signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }), createStageWriter: async () => ({ write: async () => {}, close: async () => {},
    abort: async () => { aborted += 1; } }), installVerifiedStage: async () => assert.fail('Cancelled download must not be installed.'),
  removeStage: async () => { removed += 1; }, createTemporaryId: () => '0f7b49bd-5570-4bdc-8da9-31ea6218571c' });
  const pending = port(asset, 'target', { signal: controller.signal });
  await started;
  const reason = new Error('cancelled by user'); controller.abort(reason);
  await assert.rejects(pending, (error) => error === reason);
  assert.equal(aborted, 1); assert.equal(removed, 1);
});

test('default filesystem adapter atomically installs synthetic bytes and leaves no staging file', async () => {
  const owner = randomUUID(); const tempRoot = path.join(os.tmpdir(), `ataraxia-koboldcpp-${owner}`);
  const markerName = '.ataraxia-test-owner'; const marker = `${owner}\n`;
  const basePaths = createNodePathAdapter({ platform: process.platform });
  const pathCalls = [];
  const pathApi = Object.freeze(Object.fromEntries(['resolve', 'normalize', 'join', 'dirname', 'basename'].map((operation) => [operation,
    (...segments) => { pathCalls.push(operation); return operation === 'normalize'
      ? path.normalize(segments[0]) : basePaths.pathApi[operation](...segments); }] )));
  await mkdir(tempRoot, { recursive: false }); await writeFile(path.join(tempRoot, markerName), marker, { flag: 'wx' });
  try {
    const installDirectory = path.join(tempRoot, 'runtime', 'koboldcpp');
    const port = createKoboldCppDownloadPort({ fetchImpl: async () => response(new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } })),
      createTemporaryId: () => owner, platform: process.platform, pathApi, pathsEqual: basePaths.pathsEqual });
    assert.equal(await port(asset, installDirectory), sha256);
    assert.deepEqual(new Set(pathCalls), new Set(['resolve', 'normalize', 'join', 'dirname', 'basename']));
    const installedBytes = await readFile(path.join(installDirectory, asset.name));
    assert.deepEqual(installedBytes, bytes);
    if (process.platform !== 'win32') assert.notEqual((await stat(path.join(installDirectory, asset.name))).mode & 0o111, 0);
    assert.deepEqual(await readdir(installDirectory), [asset.name]);
    const directoryInfo = await lstat(installDirectory);
    assert.equal(directoryInfo.isDirectory(), true); assert.equal(directoryInfo.isSymbolicLink(), false);
  } finally {
    const actual = await realpath(tempRoot); const relative = path.relative(await realpath(os.tmpdir()), actual);
    const info = await lstat(actual); const actualMarker = await readMarker(path.join(actual, markerName), 'utf8');
    assert.equal(path.basename(actual), `ataraxia-koboldcpp-${owner}`);
    assert.equal(relative.startsWith('..'), false); assert.equal(path.isAbsolute(relative), false);
    assert.equal(info.isDirectory(), true); assert.equal(info.isSymbolicLink(), false); assert.equal(actualMarker, marker);
    await rm(actual, { recursive: true, force: false });
  }
});

test('injected POSIX platform applies executable mode even on a Windows host', async () => {
  const owner = randomUUID(); const tempRoot = path.join(os.tmpdir(), `ataraxia-koboldcpp-${owner}`);
  const markerName = '.ataraxia-test-owner'; const marker = `${owner}\n`;
  await mkdir(tempRoot, { recursive: false }); await writeFile(path.join(tempRoot, markerName), marker, { flag: 'wx' });
  try {
    const installDirectory = path.join(tempRoot, 'runtime', 'koboldcpp');
    const modeChanges = [];
    const port = createKoboldCppDownloadPort({ platform: 'linux',
      pathApi: createNodePathAdapter({ platform: process.platform }).pathApi,
      pathsEqual: (actual, expected) => actual.toLowerCase() === expected.toLowerCase(),
      setExecutableMode: async (file, mode) => modeChanges.push({ file, mode }),
      fetchImpl: async () => response(new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } })),
      createTemporaryId: () => owner });
    assert.equal(await port(asset, installDirectory), sha256);
    assert.deepEqual(await readFile(path.join(installDirectory, asset.name)), bytes);
    assert.deepEqual(modeChanges, [{ file: path.join(installDirectory, `.${asset.name}.${owner}.download`), mode: 0o755 }]);
    assert.deepEqual(await readdir(installDirectory), [asset.name]);
  } finally {
    const actual = await realpath(tempRoot); const relative = path.relative(await realpath(os.tmpdir()), actual);
    const info = await lstat(actual); const actualMarker = await readMarker(path.join(actual, markerName), 'utf8');
    assert.equal(path.basename(actual), `ataraxia-koboldcpp-${owner}`);
    assert.equal(relative.startsWith('..'), false); assert.equal(path.isAbsolute(relative), false);
    assert.equal(info.isDirectory(), true); assert.equal(info.isSymbolicLink(), false); assert.equal(actualMarker, marker);
    await rm(actual, { recursive: true, force: false });
  }
});
