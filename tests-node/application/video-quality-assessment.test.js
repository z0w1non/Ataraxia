import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoQualityAssessment, inspectVideoStreamTiming, inspectVideoSubtitleTiming, inspectVideoSubtitleCues } from '../../src/application/video-quality-assessment.js';

test('字幕表示区間は空パケット、重複、範囲外と欠測を区別する', async () => {
  const streams = [{ codec_type: 'video', start_time: '0', duration: '10', width: 640, height: 480 },
    { index: 2, codec_type: 'subtitle', codec_name: 'mov_text' }];
  const packet = (pts, duration, size = 8) => ({ stream_index: 2, pts_time: String(pts), duration_time: String(duration), size: String(size) });
  const packets = [packet(0, 1, 2), packet(1, 2), packet(4, 2)];
  assert.equal(inspectVideoSubtitleCues(streams, packets).status, 'pass');
  assert.equal(inspectVideoSubtitleCues(streams, packets).count, 2);
  assert.equal(inspectVideoSubtitleCues(streams, [...packets, packet(5, 1)]).status, 'improve');
  assert.equal(inspectVideoSubtitleCues(streams, [packet(9, 2)]).status, 'improve');
  assert.equal(inspectVideoSubtitleCues(streams, []).status, 'indeterminate');
  const source = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const assess = createVideoQualityAssessment({ readAuthorized: async () => ({ path: 'verified.mp4', sha256: source.sha256 }),
    probe: async () => ({ streams }), readSubtitlePackets: async () => packets, readFrame: async () => Buffer.alloc(1),
    checkVision: async () => {}, evaluateFrame: async () => ({ outcome: 'pass', evidence: 'synthetic' }) });
  assert.equal((await assess({ source, description: 'scene' })).status, 'pass');
});

test('字幕の時刻範囲は映像外と欠測を区別し発話同期を断定しない', async () => {
  const video = { codec_type: 'video', start_time: '0', duration: '10' };
  const subtitle = { codec_type: 'subtitle', start_time: '1', duration: '8' };
  assert.equal(inspectVideoSubtitleTiming([video]).status, 'not_present');
  assert.equal(inspectVideoSubtitleTiming([video, subtitle]).status, 'pass');
  assert.equal(inspectVideoSubtitleTiming([video, { ...subtitle, duration: '10' }]).status, 'improve');
  assert.equal(inspectVideoSubtitleTiming([video, { ...subtitle, duration: undefined }]).status, 'indeterminate');
  const source = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const assess = createVideoQualityAssessment({ readAuthorized: async () => ({ path: 'verified.mp4', sha256: source.sha256 }),
    probe: async () => ({ streams: [{ ...video, width: 640, height: 480 }, { ...subtitle, duration: '10' }] }),
    readFrame: async () => Buffer.alloc(1), checkVision: async () => {},
    evaluateFrame: async () => ({ outcome: 'pass', evidence: 'synthetic' }) });
  const result = await assess({ source, description: 'scene' });
  assert.equal(result.status, 'improve'); assert.equal(result.subtitles.status, 'improve');
});

test('動画の輝度変化は欠測を区別し動作の意味や口唇同期を断定しない', async () => {
  const samples = [0, 128, 255].map(value => Buffer.alloc(4096, value));
  const source = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  let index = 0;
  const assess = createVideoQualityAssessment({ readAuthorized: async () => ({ path: 'verified.mp4', sha256: source.sha256 }),
    probe: async () => ({ streams: [{ codec_type: 'video', width: 640, height: 480, duration: '10' }] }),
    readFrame: async () => Buffer.alloc(1), readMotionSample: async () => samples[index++],
    checkVision: async () => {}, evaluateFrame: async () => ({ outcome: 'pass', evidence: 'synthetic' }) });
  const result = await assess({ source, description: 'scene' });
  assert.equal(result.motion.status, 'observed');
  assert.equal(result.lipSync, 'indeterminate');
});

test('動画と音声の時刻境界は欠測と差を区別する', () => {
  const video = { codec_type: 'video', start_time: '0', duration: '10' };
  const audio = { codec_type: 'audio', start_time: '0', duration: '10' };
  assert.equal(inspectVideoStreamTiming([video]).status, 'not_present');
  assert.equal(inspectVideoStreamTiming([video, audio]).status, 'pass');
  assert.equal(inspectVideoStreamTiming([video, { ...audio, start_time: undefined }]).status, 'indeterminate');
  assert.equal(inspectVideoStreamTiming([video, { ...audio, duration: '9' }]).status, 'improve');
});

test('動画品質は許可済み素材の固定時刻を評価し欠測を合格にしない', async () => {
  const source = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const times = []; let checks = 0;
  const assess = createVideoQualityAssessment({
    readAuthorized: async () => ({ path: 'verified.mp4', sha256: source.sha256 }),
    probe: async () => ({ streams: [{ codec_type: 'video', width: 640, height: 480, duration: '10' }] }),
    checkVision: async () => { checks++; },
    readFrame: async (_path, seconds) => { times.push(seconds); return new Uint8Array(12); },
    evaluateFrame: async () => times.length === 2 ? null : { outcome: 'pass', evidence: 'synthetic' }
  });
  const result = await assess({ source, description: 'synthetic scene' });
  assert.deepEqual(times, [1, 5, 9]); assert.equal(checks, 1); assert.equal(result.status, 'indeterminate');
  await assert.rejects(assess({ source, description: '' }));
  const denied = createVideoQualityAssessment({ readAuthorized: async () => ({ sha256: 'b'.repeat(64) }),
    probe: async () => { throw new Error('must not probe'); }, readFrame: async () => {},
    checkVision: async () => {}, evaluateFrame: async () => {} });
  await assert.rejects(denied({ source, description: 'scene' }), /integrity/u);
});

test('動画品質は評価中の参照取消後にフレームを送信しない', async () => {
  const source = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  let allowed = true, evaluated = 0;
  const assess = createVideoQualityAssessment({
    readAuthorized: async () => { if (!allowed) throw Error('revoked'); return { path: 'verified.mp4', sha256: source.sha256 }; },
    probe: async () => ({ streams: [{ codec_type: 'video', width: 640, height: 480, duration: '10' }] }),
    readFrame: async () => { allowed = false; return new Uint8Array(12); }, checkVision: async () => {},
    evaluateFrame: async () => { evaluated++; return { outcome: 'pass', evidence: 'synthetic' }; }
  });
  await assert.rejects(assess({ source, description: 'scene' }), /revoked/u);
  assert.equal(evaluated, 0);
});

test('動画品質は評価結果を返す前にも素材の変更を拒否する', async () => {
  const source = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  let changed = false, frames = 0;
  const assess = createVideoQualityAssessment({
    readAuthorized: async () => ({ path: 'verified.mp4', sha256: changed ? 'b'.repeat(64) : source.sha256 }),
    probe: async () => ({ streams: [{ codec_type: 'video', width: 640, height: 480, duration: '10' }] }),
    readFrame: async () => { frames++; return new Uint8Array(12); }, checkVision: async () => {},
    evaluateFrame: async () => { changed = true; return { outcome: 'pass', evidence: 'synthetic' }; }
  });
  await assert.rejects(assess({ source, description: 'scene' }), /integrity/u);
  assert.equal(frames, 1);
});
