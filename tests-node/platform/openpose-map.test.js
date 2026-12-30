import test from 'node:test';
import assert from 'node:assert/strict';
import { renderOpenPoseMap } from '../../src/platform/openpose-map.js';
import { validateGeneratedPng } from '../../src/platform/validate-generated-png.js';
import { validateOpenPosePeople } from '../../src/domain/openpose-pose.js';

test('OpenPose の骨格を検証可能な PNG 制御画像へ変換する', () => {
  const people = [{ nose: [0.5, 0.2], neck: [0.5, 0.3], rightShoulder: [0.4, 0.3],
    rightElbow: [0.3, 0.2], rightWrist: [0.3, 0.1] }];
  const png = renderOpenPoseMap(people, 768, 1024);
  assert.deepEqual(validateGeneratedPng(png), { format: 'png', width: 768, height: 1024 });
  assert.deepEqual(renderOpenPoseMap(people, 768, 1024), png);
  assert.throws(() => renderOpenPoseMap(people, 65, 1024));
  assert.throws(() => validateOpenPosePeople([{ nose: [2, 0], neck: [0.5, 0.3] }]));
  assert.throws(() => validateOpenPosePeople([{ unknown: [0, 0] }]));
  assert.throws(() => validateOpenPosePeople([]));
});
