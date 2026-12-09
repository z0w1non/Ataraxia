import test from 'node:test';
import assert from 'node:assert/strict';
import { createKoboldCppBuildSelectionApplication } from '../../src/application/koboldcpp-build-selection-application.js';

test('composes portable GPU information with deterministic build selection and explicit overrides', async () => {
  let probes = 0;
  const app = createKoboldCppBuildSelectionApplication({ readVideoControllerNames: async () => { probes += 1; return ['AMD Radeon', 'NVIDIA GeForce']; } });
  assert.deepEqual(await app.selectBuild('auto'), { requested_build: 'auto', build: 'cuda',
    video_controller_names: ['AMD Radeon', 'NVIDIA GeForce'], detection_succeeded: true });
  assert.deepEqual(await app.selectBuild('oldpc'), { requested_build: 'oldpc', build: 'oldpc',
    video_controller_names: [], detection_succeeded: true });
  assert.equal(probes, 1);
});

test('hardware probe failure uses deterministic no-CUDA fallback without surfacing machine details', async () => {
  const app = createKoboldCppBuildSelectionApplication({ readVideoControllerNames: async () => { throw new Error('private provider detail'); } });
  assert.deepEqual(await app.selectBuild('auto'), { requested_build: 'auto', build: 'nocuda',
    video_controller_names: [], detection_succeeded: false });
});

test('rejects unsupported build before touching the hardware port', async () => {
  let calls = 0;
  const app = createKoboldCppBuildSelectionApplication({ readVideoControllerNames: async () => { calls += 1; return []; } });
  await assert.rejects(app.selectBuild('invalid'));
  assert.equal(calls, 0);
});
