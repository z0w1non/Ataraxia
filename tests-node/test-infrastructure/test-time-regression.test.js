import test from 'node:test';
import assert from 'node:assert/strict';
import { compareTestProfiles, parseTestProfiles } from './test-time-regression.js';

const context = { node: 'v22', platform: 'win32', arch: 'x64', suite: 'gui' };
const profile = (duration, conditions = context) => ({ context: conditions, files: [{ file: 'a.test.js', elapsed_ms: duration, passed: true }] });

test('時間回帰は同条件の中央値を使い、条件不足や失敗では判定を保留する', () => {
  assert.equal(compareTestProfiles([profile(100)], [profile(500)]).status, '保留');
  assert.equal(compareTestProfiles([profile(100), profile(100), profile(110)],
    [profile(300), profile(310), profile(290)]).regressions[0].file, 'a.test.js');
  assert.equal(compareTestProfiles([profile(100), profile(100), profile(100)],
    [profile(100, { ...context, node: 'v23' }), profile(100), profile(100)]).status, '保留');
});

test('計測記録は文脈とファイル時間の組だけを読み、破損を拒否する', () => {
  const log = 'TEST_PROFILE_CONTEXT:' + JSON.stringify(context) + '\nTEST_FILE_TIMINGS:'
    + JSON.stringify(profile(100).files) + '\n';
  assert.deepEqual(parseTestProfiles(log), [profile(100)]);
  assert.throws(() => parseTestProfiles('TEST_FILE_TIMINGS:[]'));
  assert.throws(() => parseTestProfiles('TEST_PROFILE_CONTEXT:{bad'));
});
