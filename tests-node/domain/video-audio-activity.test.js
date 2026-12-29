import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSubtitleAudioActivity } from '../../src/domain/video-audio-activity.js';

const streams = [
  { codec_type: 'audio', start_time: '2', duration: '2' },
  { codec_type: 'subtitle', index: 3, codec_name: 'mov_text' }
];
const cue = (start, duration, size = 10) => ({ stream_index: 3, pts_time: String(start), duration_time: String(duration), size });

test('字幕と音声活動の重なりは時刻基準と無音を区別する', () => {
  const pcm = new Uint8Array(8000 * 2 * 2);
  const data = new DataView(pcm.buffer);
  for (let i = 4000; i < 8000; i++) data.setInt16(i * 2, 1000, true);
  const result = inspectSubtitleAudioActivity(streams, [cue(2, 0.2), cue(2.5, 0.5), cue(3, 0.5), cue(4, 0, 2)], pcm);
  assert.equal(result.status, 'observed');
  assert.equal(result.count, 3);
  assert.equal(result.overlapping, 1);
  assert.match(result.evidence, /発話内容との一致は未判定/u);
});

test('音声活動の欠測、長さの不一致、不明な字幕を合格にしない', () => {
  const pcm = new Uint8Array(32000);
  assert.equal(inspectSubtitleAudioActivity([], [], pcm).status, 'not_present');
  assert.equal(inspectSubtitleAudioActivity(streams, [cue(2, 1)], null).status, 'indeterminate');
  assert.equal(inspectSubtitleAudioActivity(streams, [cue(2, 1)], pcm.subarray(0, 100)).status, 'indeterminate');
  assert.equal(inspectSubtitleAudioActivity(streams, [{ ...cue(2, 1), stream_index: 9 }], pcm).status, 'indeterminate');
  assert.equal(inspectSubtitleAudioActivity(streams, [cue(2, 0)], pcm).status, 'indeterminate');
  assert.equal(inspectSubtitleAudioActivity([{ ...streams[0], duration: '121' }, streams[1]], [cue(2, 1)], pcm).status, 'indeterminate');
  assert.equal(inspectSubtitleAudioActivity(streams, [cue(2, 1)], pcm).overlapping, 0);
});
