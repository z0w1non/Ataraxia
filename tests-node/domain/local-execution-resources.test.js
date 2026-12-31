import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { selectLlamaExecutionBuild, planLocalExecutionResources, applyKoboldExecutionResources, estimateGpuOffloadBytes } from '../../src/domain/local-execution-resources.js';
import { createLlamaCppLaunchPlan } from '../../src/domain/llama-cpp-launch.js';

test('GPU見積もりは実際の末尾層と全層外重みを含み、不明な形状を拒否する', () => {
  const shape = { layerBytes: [10, 20, 30], otherBytes: 7 };
  assert.equal(estimateGpuOffloadBytes(shape, 1, 5), 42);
  assert.equal(estimateGpuOffloadBytes(shape, 0, 5), 12);
  assert.equal(estimateGpuOffloadBytes(shape, -1, 5), 72);
  assert.equal(estimateGpuOffloadBytes({ ...shape, layerBytes: [0] }, 1, 5), null);
  assert.equal(estimateGpuOffloadBytes(null, 1, 5), null);
});

test('automatic build requires hardware and loader evidence; explicit selection wins', () => {
  assert.equal(selectLlamaExecutionBuild('auto', { hardwareGpu: true, vulkanLoader: true }).build, 'vulkan');
  for (const observation of [{}, { hardwareGpu: true }, { vulkanLoader: true }]) {
    assert.equal(selectLlamaExecutionBuild('auto', observation).build, 'cpu');
  }
  assert.deepEqual(selectLlamaExecutionBuild('vulkan'), { build: 'vulkan', reason: 'explicit' });
  assert.throws(() => selectLlamaExecutionBuild('invalid'));
});

test('resource tuning bounds batches and preserves explicit arguments', () => {
  assert.deepEqual(planLocalExecutionResources({ availableThreads: 1, freeRam: 2 * 1024 ** 3 }),
    { threads: 1, batch: 64, microbatch: 64 });
  assert.deepEqual(planLocalExecutionResources({}), {});
  const settings = { startup_parameters: [{ name: 'batchsize', value: 512 }, { name: 'threads', value: 0 }] };
  const tuned = applyKoboldExecutionResources(settings, { availableThreads: 8, freeRam: 6 * 1024 ** 3 });
  assert.deepEqual(tuned.startup_parameters, [...settings.startup_parameters, { name: 'ubatchsize', value: 128 }]);
  assert.equal(settings.startup_parameters.length, 2);
  const small = applyKoboldExecutionResources({ startup_parameters: [{ name: 'batchsize', value: 32 }] },
    { freeRam: 16 * 1024 ** 3 });
  assert.equal(small.startup_parameters.find(item => item.name === 'ubatchsize').value, 32);
  const unknown = applyKoboldExecutionResources(settings, {});
  assert.deepEqual(unknown.startup_parameters, settings.startup_parameters);
});

test('llama automatic GPU fitting and explicit startup parameters coexist', () => {
  const settings = { active_connection_profile_id: 'local', connection_profiles: [{ id: 'local', local_backend: 'llama-cpp',
    host: '127.0.0.1', port: 8080, protocol: 'openai-chat-completions', model_id: 'local' }],
  paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 4096 },
  llama_cpp: { build: 'vulkan', startup_parameters: [{ name: 'threads', value: 3 }] } };
  const plan = createLlamaCppLaunchPlan({ settings, executablePath: 'C:/runtime/llama-server.exe', pathApi: path.win32,
    automaticResources: true, resourceObservation: { availableThreads: 12, freeRam: 3 * 1024 ** 3 } });
  assert.equal(plan.args[plan.args.indexOf('--n-gpu-layers') + 1], 'auto');
  assert.equal(plan.args[plan.args.indexOf('--threads') + 1], '3');
  assert.equal(plan.args[plan.args.indexOf('--batch-size') + 1], '64');
  assert.equal(plan.args.filter(arg => arg === '--threads').length, 1);
});
