import test from 'node:test';
import assert from 'node:assert/strict';
import { describeVideoRecord, formatVideoSubtitles, generateVideoSubtitles, parseVideoRanges, parseVideoSubtitles, validateVideoEdit } from '../../src/domain/video-edit.js';

test('字幕原稿の各行を編集後の尺に配分し、入力と時刻を検査する', () => {
  const cues = generateVideoSubtitles('一二\n\n三四五六', 3);
  assert.deepEqual(cues, [{ start: 0, end: 1, text: '一二' }, { start: 1, end: 3, text: '三四五六' }]);
  assert.deepEqual(parseVideoSubtitles(formatVideoSubtitles(cues)), cues);
  assert.deepEqual(generateVideoSubtitles('one\r\ntwo', 0.003).at(-1).end, 0.003);
  for (const [text, duration] of [['', 2], ['a', 0], ['a\nb', 0.001], ['<b>x</b>', 1], ['a', Infinity], ['a', 86401]]) {
    assert.throws(() => generateVideoSubtitles(text, duration));
  }
});

test('動画一覧の条件は許可された値だけを表示する', () => {
  assert.deepEqual(describeVideoRecord({ edit: { start: 2, speed: 1, filter: 'unsafe', crop: { x: 0, y: 0, width: 4, height: 4 } },
    streams: [{ codec_type: 'video', codec_name: 'h264', width: 4, height: 4, duration: '2.5', filename: 'private' },
      { codec_type: 'data', filename: 'private' }] }), {
    edit: { start: 2, speed: 1, crop: { x: 0, y: 0, width: 4, height: 4 } },
    streams: [{ codec_type: 'video', codec_name: 'h264', width: 4, height: 4, duration: 2.5 }]
  });
});

test('字幕は編集後の時刻で検証し、保存した SRT を再利用できる', () => {
  const cues = [{ start: 0.125, end: 1.5, text: '一行目\n二行目' }, { start: 1.5, end: 2, text: '次' }];
  assert.deepEqual(parseVideoSubtitles(formatVideoSubtitles(cues)), cues);
  assert.deepEqual(describeVideoRecord({ edit: { subtitles: cues } }).edit.subtitles, cues);
  const source = { duration: 8, width: 320, height: 240 };
  assert.deepEqual(validateVideoEdit({ start: 2, end: 6, speed: 2, subtitles: cues }, source).subtitles, cues);
  for (const subtitles of [[{ start: 0, end: 2.1, text: '範囲外' }], [{ start: 0, end: 1, text: '<b>文字</b>' }],
    [{ start: 0, end: 1, text: '一' }, { start: 0.5, end: 1.5, text: '重複' }], [{ start: 0, end: 0.0001, text: '精度' }]]) {
    assert.throws(() => validateVideoEdit({ start: 2, end: 6, speed: 2, subtitles }, source));
  }
  assert.throws(() => parseVideoSubtitles('1\n00:99:00,000 --> 00:00:01,000\n不正'));
});

test('動画の複数範囲は指定順に結合し、範囲外と時刻指定の競合を拒否する', () => {
  const ranges = parseVideoRanges('2-3.5\n0-1');
  const source = { duration: 4, width: 320, height: 240 };
  assert.deepEqual(ranges, [{ start: 2, end: 3.5 }, { start: 0, end: 1 }]);
  assert.equal(validateVideoEdit({ ranges, speed: 2 }, source).duration, 1.25);
  assert.deepEqual(describeVideoRecord({ edit: { ranges } }).edit.ranges, ranges);
  assert.throws(() => validateVideoEdit({ ranges, start: 0 }, source));
  assert.throws(() => validateVideoEdit({ ranges: [{ start: 3, end: 5 }] }, source));
  assert.throws(() => parseVideoRanges('0-1;bad'));
});

test('解像度と補間は寸法、元フレーム率、処理量を検証する', () => {
  const source = { duration: 10, width: 320, height: 240, fps: 25 };
  const plan = validateVideoEdit({ scale: { width: 640, height: 480 }, fps: 50 }, source);
  assert.equal(plan.width, 640); assert.equal(plan.fps, 50);
  assert.deepEqual(describeVideoRecord({ edit: plan }).edit.scale, { width: 640, height: 480 });
  for (const edit of [{ fps: 25 }, { fps: 120 }, { scale: { width: 641, height: 480 } },
    { scale: { width: 3840, height: 3840 } }, { end: 121, fps: 50 }]) {
    assert.throws(() => validateVideoEdit(edit, source));
  }
  assert.throws(() => validateVideoEdit({ fps: 50 }, { ...source, duration: 121 }));
});

test('動画編集は範囲と速度と偶数寸法の切り抜きを検証する', () => {
  const source = { duration: 12, width: 1920, height: 1080 };
  assert.deepEqual(validateVideoEdit({ start: 2, end: 8, speed: 2, crop: { x: 20, y: 40, width: 1280, height: 720 } }, source),
    { start: 2, end: 8, speed: 2, crop: { x: 20, y: 40, width: 1280, height: 720 }, duration: 3, width: 1280, height: 720 });
  for (const edit of [{ start: -1 }, { end: 13 }, { start: 4, end: 4 }, { speed: NaN }, { speed: 5 },
    { crop: { x: 1, y: 0, width: 100, height: 100 } }, { crop: { x: 1000, y: 0, width: 1000, height: 100 } },
    { filter: 'arbitrary' }]) assert.throws(() => validateVideoEdit(edit, source));
  assert.throws(() => validateVideoEdit({}, { ...source, duration: Infinity }));
});
