import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveKoboldCppBuildSelection } from '../../src/domain/koboldcpp-build-selection.js';

test('automatic build selection chooses CUDA only when detected names identify NVIDIA hardware', () => {
  assert.deepEqual(resolveKoboldCppBuildSelection({ requestedBuild: 'auto',
    videoControllerNames: ['AMD Radeon', 'NVIDIA GeForce RTX'] }),
  { requested_build: 'auto', build: 'cuda', video_controller_names: ['AMD Radeon', 'NVIDIA GeForce RTX'], detection_succeeded: true });
  assert.equal(resolveKoboldCppBuildSelection({ requestedBuild: 'auto', videoControllerNames: ['AMD Radeon'] }).build, 'nocuda');
  assert.equal(resolveKoboldCppBuildSelection({ requestedBuild: 'auto', videoControllerNames: ['Quadro'] }).build, 'cuda');
});

test('unavailable hardware uses no-CUDA fallback and explicit builds ignore detected devices', () => {
  assert.deepEqual(resolveKoboldCppBuildSelection({ requestedBuild: 'auto', detectionSucceeded: false }),
    { requested_build: 'auto', build: 'nocuda', video_controller_names: [], detection_succeeded: false });
  assert.deepEqual(resolveKoboldCppBuildSelection({ requestedBuild: 'oldpc', videoControllerNames: ['NVIDIA'], detectionSucceeded: false }),
    { requested_build: 'oldpc', build: 'oldpc', video_controller_names: [], detection_succeeded: true });
});

test('rejects unsupported build selections and malformed detection data', () => {
  assert.throws(() => resolveKoboldCppBuildSelection({ requestedBuild: 'auto-cuda' }));
  assert.throws(() => resolveKoboldCppBuildSelection({ requestedBuild: 'auto', videoControllerNames: ['NVIDIA', 7] }));
  assert.throws(() => resolveKoboldCppBuildSelection({ requestedBuild: 'auto', detectionSucceeded: 'yes' }));
});
