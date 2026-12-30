import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createLlamaCppReleaseAsset, selectLlamaCppRelease } from '../../src/domain/llama-cpp-release.js';
import { createLlamaCppLaunchPlan } from '../../src/domain/llama-cpp-launch.js';
import { createLlamaCppInstallationApplication } from '../../src/application/llama-cpp-installation.js';
import { createLocalBackendRouter } from '../../src/application/local-backend-router.js';
import { createKoboldCppProcessApplication } from '../../src/application/koboldcpp-process-application.js';
import { createWindowsZipInventoryExtractor } from '../../src/platform/windows-zip-inventory-extraction.js';

const record = { tag: 'b12345', build: 'vulkan', bytes: 123456, sha256: 'a'.repeat(64) };
const asset = createLlamaCppReleaseAsset(record);
const release = { tag_name: record.tag, assets: [{ name: 'llama-b12345-bin-win-vulkan-x64.zip',
  size: record.bytes, digest: `sha256:${record.sha256}`, browser_download_url: asset.url }] };

test('保存済みの公式情報で手動配置を照合し、取得せずに導入先を復元する', async () => {
  const calls = [];
  const app = createLlamaCppInstallationApplication({ pathApi: path.win32,
    readRecord: async () => record, saveRecord: async () => { throw new Error('unexpected save'); },
    getRelease: async () => { throw new Error('network forbidden'); },
    createRuntime: resolve => Object.assign(async () => { throw new Error('download forbidden'); }, {
      inspect: async () => null, reconcile: async id => {
        calls.push(resolve(id).sha256); return { directory: 'C:/runtime/manual' };
      }
    }) });
  assert.deepEqual(await app.inspect('vulkan'), { executablePath: 'C:\\runtime\\manual\\llama-server.exe', releaseTag: 'b12345' });
  assert.deepEqual(calls, [record.sha256]);
});

test('official release selection rejects altered URLs and missing checksums', () => {
  assert.deepEqual(selectLlamaCppRelease([{ tag_name: 'v1.2.0' }, release], 'vulkan'), asset);
  for (const change of [{ browser_download_url: 'https://example.com/file.zip' }, { digest: '' }, { size: 0 }]) {
    assert.throws(() => selectLlamaCppRelease([{ ...release, assets: [{ ...release.assets[0], ...change }] }], 'vulkan'));
  }
  assert.throws(() => createLlamaCppReleaseAsset({ ...record, tag: '../bad' }));
});

test('Windows ZIP extraction rejects unsupported platforms before accessing files', async () => {
  const extract = createWindowsZipInventoryExtractor({ platform: 'linux' });
  await assert.rejects(extract('/archive.zip', '/destination', 1024));
});

test('launch uses the active profile, loopback, model roots and selected build', () => {
  const settings = { active_connection_profile_id: 'llama', connection_profiles: [{ id: 'llama', local_backend: 'llama-cpp', host: '127.0.0.1',
    port: 8080, protocol: 'openai-chat-completions', token_count_request_format: 'llama-cpp', model_id: 'local' }],
  paths: { model_file: 'C:/models/test.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, llama_cpp: { build: 'vulkan' } };
  const plan = createLlamaCppLaunchPlan({ settings, executablePath: 'C:/runtime/llama-server.exe', pathApi: path.win32 });
  assert.deepEqual(plan.args, ['--model', 'C:\\models\\test.gguf', '--host', '127.0.0.1', '--port', '8080',
    '--alias', 'local', '--ctx-size', '8192', '--n-gpu-layers', '99']);
  const explicit = structuredClone(settings);
  explicit.connection_profiles[0].local_backend = 'llama-cpp';
  explicit.connection_profiles[0].token_count_request_format = 'messages';
  assert.deepEqual(createLlamaCppLaunchPlan({ settings: explicit, executablePath: 'C:/runtime/llama-server.exe', pathApi: path.win32 }), plan);
  explicit.connection_profiles[0].local_backend = 'external';
  assert.throws(() => createLlamaCppLaunchPlan({ settings: explicit, executablePath: 'C:/runtime/llama-server.exe', pathApi: path.win32 }),
    { code: 'LLAMA_PROFILE_INVALID' });
  assert.throws(() => createLlamaCppLaunchPlan({ settings: { ...settings, paths: { ...settings.paths, model_file: '../bad.gguf' } },
    executablePath: 'C:/runtime/llama-server.exe', pathApi: path.win32 }));
  settings.connection_profiles[0].host = '0.0.0.0';
  assert.throws(() => createLlamaCppLaunchPlan({ settings, executablePath: 'C:/runtime/llama-server.exe', pathApi: path.win32 }));
});

test('llama startup reports specific invalid settings before spawning and logs the failure phase', async () => {
  const base = { active_connection_profile_id: 'llama', connection_profiles: [{ id: 'llama', local_backend: 'llama-cpp', host: '127.0.0.1',
    port: 8080, protocol: 'openai-chat-completions', token_count_request_format: 'llama-cpp', model_id: 'local' }],
  paths: { model_file: 'C:/models/test.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 } };
  const cases = [
    [{ ...base, active_connection_profile_id: 'other' }, 'LLAMA_PROFILE_INVALID'],
    [{ ...base, request_parameters: { context_size: 0 } }, 'LLAMA_CONTEXT_INVALID'],
    [{ ...base, paths: { ...base.paths, model_file: '' } }, 'LLAMA_MODEL_REQUIRED'],
    [{ ...base, paths: { ...base.paths, model_file: '../outside.gguf' } }, 'LLAMA_MODEL_PATH_INVALID'],
    [{ ...base, paths: { ...base.paths, model_file: 'C:/models/test.bin' } }, 'LLAMA_MODEL_FORMAT_INVALID'],
    [{ ...base, llama_cpp: { build: 'invalid' } }, 'LLAMA_BUILD_INVALID'],
    [{ ...base, llama_cpp: { startup_parameters: [{ name: 'host' }] } }, 'LLAMA_PARAMETERS_INVALID'],
  ];
  for (const [settings, code] of cases) {
    const logs = [];
    let spawned = false;
    const app = createKoboldCppProcessApplication({ pathApi: path.win32, createLaunchPlan: createLlamaCppLaunchPlan,
      getInstallation: async () => ({ executablePath: 'C:/runtime/llama-server.exe' }),
      getSettings: async () => settings, getModelDirectory: async () => 'C:/models',
      startProcess: async () => { spawned = true; }, waitUntilReady: async () => {}, stopProcess: async () => {},
      writeLog: async entry => logs.push(entry) });
    await assert.rejects(app.start(), error => error.startupFailure?.validationIssue === code, code);
    assert.equal(spawned, false);
    assert.equal(logs.at(-1).phase, 'preparation');
    assert.equal(logs.at(-1).errorCode, code);
    assert.equal(logs.at(-1).startupFailure.validationIssue, code);
  }
});

test('llama.cpp additional arguments preserve managed launch settings and reject overrides', () => {
  const valid = [{ name: 'threads', value: 4 }, { name: 'no-webui' }];
  assert.equal(isValidLlamaCppStartupParameters(valid), true);
  for (const name of ['host', 'port', 'model', 'ctx_size', 'n-gpu-layers', 'hf-repo', 'rpc']) {
    assert.equal(isValidLlamaCppStartupParameters([{ name }]), false, name);
  }
  assert.equal(isValidLlamaCppStartupParameters([{ name: 'threads' }, { name: 'THREADS' }]), false);
  assert.equal(isValidLlamaCppStartupParameters([{ name: 'threads', value: null }]), false);
  const settings = { active_connection_profile_id: 'llama', connection_profiles: [{ id: 'llama', local_backend: 'llama-cpp', host: '127.0.0.1',
    port: 8080, protocol: 'openai-chat-completions', token_count_request_format: 'llama-cpp', model_id: 'local' }],
  paths: { model_file: 'C:/models/test.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 },
    llama_cpp: { build: 'cpu', startup_parameters: valid } };
  const plan = createLlamaCppLaunchPlan({ settings, executablePath: 'C:/runtime/llama-server.exe', pathApi: path.win32 });
  assert.deepEqual(plan.args.slice(-3), ['--threads', '4', '--no-webui']);
  settings.llama_cpp.startup_parameters = [{ name: 'host', value: '0.0.0.0' }];
  assert.throws(() => createLlamaCppLaunchPlan({ settings, executablePath: 'C:/runtime/llama-server.exe', pathApi: path.win32 }));
});

test('installation persists only after verified activation and can inspect without network', async () => {
  const events = [];
  let saved;
  const app = createLlamaCppInstallationApplication({ pathApi: path.win32,
    getRelease: async () => { events.push('release'); return asset; }, readRecord: async () => saved,
    saveRecord: async (_build, value) => { events.push('save'); saved = value; },
    createRuntime: resolve => Object.assign(async id => { assert.deepEqual(resolve(id), asset); events.push('activate');
      return { directory: 'C:/runtime/version' }; }, { inspect: async id => { assert.deepEqual(resolve(id), asset);
      return { directory: 'C:/runtime/version' }; } }),
  });
  assert.deepEqual(await app.install('vulkan'), { executablePath: 'C:\\runtime\\version\\llama-server.exe', releaseTag: 'b12345' });
  assert.deepEqual(events, ['release', 'activate', 'save']);
  assert.equal((await app.inspect('vulkan')).releaseTag, 'b12345');
  await assert.rejects(app.inspect('../bad'));
});

test('router prevents simultaneous owned backends and routes generation to the owner', async () => {
  const events = [];
  function backend(id) {
    let state = 'stopped';
    return { getStatus: () => ({ state }), getLifecycleStatus: () => ({ state: state === 'running' ? 'waiting' : state }),
      getOwnedEndpoint: () => state === 'running' ? { host: '127.0.0.1', port: 8080 } : null,
      start: async () => { state = 'running'; events.push(`start ${id}`); return { state }; },
      stop: async () => { state = 'stopped'; events.push(`stop ${id}`); return { state }; },
      beginGeneration: () => { events.push(`generate ${id}`); return () => {}; }, recover: async () => {} };
  }
  const router = createLocalBackendRouter({ backends: { koboldcpp: backend('kobold'), 'llama-cpp': backend('llama') }, getPreferred: () => 'koboldcpp' });
  await router.raw.start('llama-cpp');
  await assert.rejects(router.raw.start('koboldcpp'), { code: 'BACKEND_OPERATION_PENDING' });
  router.raw.beginGeneration()();
  await router.raw.stop();
  await router.raw.start('koboldcpp');
  assert.deepEqual(events, ['start llama', 'generate llama', 'stop llama', 'start kobold']);
});

test('router releases ownership after a synchronous start failure', async () => {
  const preferred = { getLifecycleStatus: () => 'preferred', getStatus: () => ({ state: 'stopped' }) };
  const failing = { getStatus: () => ({ state: 'stopped' }), start() { throw new Error('start failed'); },
    getLifecycleStatus: () => 'failed' };
  const router = createLocalBackendRouter({ backends: { preferred, failing }, getPreferred: () => 'preferred' });
  await assert.rejects(router.raw.start('failing'), /start failed/u);
  assert.equal(router.raw.getLifecycleStatus(), 'preferred');
});

test('router shares a pending start and retains ownership until stop and start settle', async () => {
  let finishStart, finishStop, starts = 0, stops = 0;
  const first = { getStatus: () => ({ state: 'stopped' }),
    start() { starts++; return new Promise(resolve => { finishStart = resolve; }); },
    stop() { stops++; return new Promise(resolve => { finishStop = resolve; }); } };
  const second = { getStatus: () => ({ state: 'stopped' }), start: async () => 'second' };
  const router = createLocalBackendRouter({ backends: { first, second }, getPreferred: () => 'first' });
  const a = router.raw.start('first'), b = router.raw.start('first');
  assert.equal(starts, 1);
  const stopping = router.raw.stop('first');
  assert.equal(stops, 1); finishStop();
  await Promise.resolve();
  await assert.rejects(router.raw.start('second'), { code: 'BACKEND_OPERATION_PENDING' });
  finishStart('first');
  assert.deepEqual(await Promise.all([a, b, stopping]), ['first', 'first', undefined]);
  assert.equal(await router.raw.start('second'), 'second');
});

test('router stops a backend that finishes starting after an early stop', async () => {
  let state = 'stopped', finishStart, stops = 0;
  const backend = { getStatus: () => ({ state }),
    start: () => new Promise(resolve => { finishStart = () => { state = 'running'; resolve(); }; }),
    stop: async () => { stops++; state = 'stopped'; } };
  const router = createLocalBackendRouter({ backends: { backend }, getPreferred: () => 'backend' });
  const starting = router.raw.start(), stopping = router.raw.stop();
  finishStart(); await Promise.all([starting, stopping]);
  assert.equal(state, 'stopped'); assert.equal(stops, 2);
});

test('shutdown joins an in-flight stop and prevents another backend from starting', async () => {
  let state = 'stopped', finishStop, stops = 0;
  const first = { getStatus: () => ({ state }), start: async () => { state = 'running'; },
    stop: () => { stops++; return new Promise(resolve => { finishStop = () => { state = 'stopped'; resolve(); }; }); } };
  const second = { getStatus: () => ({ state: 'stopped' }), start: async () => {} };
  const router = createLocalBackendRouter({ backends: { first, second }, getPreferred: () => 'second' });
  await router.raw.start('first');
  const stopping = router.raw.stop('first');
  const shutdown = router.raw.shutdown();
  await assert.rejects(router.raw.start('second'), { code: 'BACKEND_OPERATION_PENDING' });
  finishStop();
  await Promise.all([stopping, shutdown]);
  assert.equal(stops, 1);
  await router.raw.shutdown();
});

test('stopping an inactive backend cannot interfere with shutdown of the owner', async () => {
  let state = 'stopped', otherStops = 0, ownerStops = 0;
  const first = { getStatus: () => ({ state }), start: async () => { state = 'running'; },
    stop: async () => { ownerStops++; state = 'stopped'; } };
  const second = { getStatus: () => ({ state: 'stopped' }), stop: async () => { otherStops++; } };
  const router = createLocalBackendRouter({ backends: { first, second }, getPreferred: () => 'second' });
  await router.raw.start('first');
  await router.raw.stop('second');
  await router.raw.shutdown();
  assert.equal(otherStops, 0);
  assert.equal(ownerStops, 1);
});

test('shutdown cancels a pending start and does not restart after it settles', async () => {
  let state = 'starting', finishStart, stops = 0;
  const backend = { getStatus: () => ({ state }),
    start: () => new Promise(resolve => { finishStart = resolve; }),
    stop: async () => { stops++; state = 'stopped'; } };
  const router = createLocalBackendRouter({ backends: { backend }, getPreferred: () => 'backend' });
  const starting = router.raw.start();
  const shutdown = router.raw.shutdown();
  await assert.rejects(router.raw.start(), { code: 'BACKEND_OPERATION_PENDING' });
  finishStart();
  await Promise.all([starting, shutdown]);
  assert.equal(state, 'stopped');
  assert.equal(stops, 1);
});

test('stopping an inactive backend during another start or stop is harmless', async () => {
  let state = 'starting', finishStart, finishStop, inactiveStops = 0;
  const active = { getStatus: () => ({ state }),
    start: () => new Promise(resolve => { finishStart = resolve; }),
    stop: () => new Promise(resolve => { finishStop = () => { state = 'stopped'; resolve(); }; }) };
  const inactive = { getStatus: () => ({ state: 'stopped' }), stop: async () => { inactiveStops++; } };
  const router = createLocalBackendRouter({ backends: { active, inactive }, getPreferred: () => 'inactive' });
  const starting = router.raw.start('active');
  await router.raw.stop('inactive');
  const stopping = router.raw.stop('active');
  await router.raw.stop('inactive');
  finishStart();
  finishStop();
  await Promise.all([starting, stopping, router.raw.shutdown()]);
  assert.equal(inactiveStops, 0);
  assert.equal(state, 'stopped');
});

test('shutdown reports a stop failure without permitting a new start', async () => {
  let state = 'stopped';
  const backend = { getStatus: () => ({ state }), start: async () => { state = 'running'; },
    stop: async () => { throw Error('stop failed'); } };
  const router = createLocalBackendRouter({ backends: { backend }, getPreferred: () => 'backend' });
  await router.raw.start();
  await assert.rejects(router.raw.shutdown(), /stop failed/u);
  await assert.rejects(router.raw.start(), { code: 'BACKEND_OPERATION_PENDING' });
});
import { isValidLlamaCppStartupParameters } from '../../src/domain/llama-cpp-startup-parameters.js';
