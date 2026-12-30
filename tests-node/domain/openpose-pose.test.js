import test from 'node:test';
import assert from 'node:assert/strict';
import { validateOpenPosePeople, openPoseJoints } from '../../src/domain/openpose-pose.js';

test('OpenPose は名前付きの正規化座標を検証し入力を複製する', () => {
  const people = [{ neck: [0.5, 0.3], rightShoulder: [0.4, 0.3], leftWrist: null }];
  const checked = validateOpenPosePeople(people);
  assert.equal(openPoseJoints.length, 18);
  assert.deepEqual(checked, people);
  assert.notEqual(checked[0].neck, people[0].neck);
  assert.throws(() => validateOpenPosePeople([{ neck: [0.5, 0.3] }]));
  assert.throws(() => validateOpenPosePeople([{ neck: [0.5, 0.3], unknown: [0.4, 0.3] }]));
});
