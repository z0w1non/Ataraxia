import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoSubtitleContentAssessment } from '../../src/application/video-subtitle-content-assessment.js';
import { inspectSubtitleSpeechTiming } from '../../src/domain/video-audio-activity.js';

const streams = [{ codec_type: 'audio', duration: '2' }, { codec_type: 'subtitle' }];
const text = '1\n00:00:00,000 --> 00:00:01,000\nこんにちは。\n';

test('字幕と発話の内容を明示評価し時刻同期は未判定とする', async () => {
  const events = [];
  let transcript = 'こんにちは';
  const assess = createVideoSubtitleContentAssessment({
    readText: async () => text, readPcm: async () => new Uint8Array(16000),
    checkTranscription: async () => { events.push('check'); },
    transcribe: async wave => {
      events.push('transcribe');
      const view = new DataView(wave.buffer);
      assert.equal(view.getUint32(24, true), 8000);
      assert.equal(view.getUint32(40, true), 16000);
      return transcript;
    }
  });
  const verify = async () => { events.push('verify'); };
  const result = await assess({ path: 'synthetic.mp4', streams }, { verify });
  assert.equal(result.outcome, 'pass'); assert.equal(result.sync.status, 'indeterminate');
  assert.deepEqual(events, ['verify', 'verify', 'verify', 'check', 'verify', 'transcribe', 'verify']);
  transcript = '別の発話';
  assert.equal((await assess({ path: 'synthetic.mp4', streams }, { verify })).outcome, 'improve');
});

test('字幕抽出中に参照を取り消した場合は音声抽出を開始しない', async () => {
  let revoked = false, pcmReads = 0;
  const assess = createVideoSubtitleContentAssessment({
    readText: async () => { revoked = true; return text; },
    readPcm: async () => { pcmReads++; return new Uint8Array(20); },
    checkTranscription: async () => {}, transcribe: async () => ''
  });
  const verify = async () => { if (revoked) throw Error('revoked'); };
  await assert.rejects(assess({ path: 'synthetic.mp4', streams }, { verify }), /revoked/u);
  assert.equal(pcmReads, 0);
});

test('字幕と認識区間が対応する場合だけ時刻差を評価する', () => {
  const cues = [{ start: 1, end: 2, text: 'こんにちは。' }, { start: 3, end: 4, text: 'またね。' }];
  const audio = { start_time: '1', duration: '5' };
  const segments = [{ start: 0, end: 1, text: 'こんにちは' }, { start: 2, end: 3, text: 'またね' }];
  assert.equal(inspectSubtitleSpeechTiming(cues, segments, audio).status, 'pass');
  assert.equal(inspectSubtitleSpeechTiming([{ ...cues[0], start: 0 }, cues[1]], segments, audio).status, 'improve');
  assert.equal(inspectSubtitleSpeechTiming(cues, [{ start: 0, end: 3, text: 'こんにちはまたね' }], audio).status, 'indeterminate');
  assert.equal(inspectSubtitleSpeechTiming(cues, [{ ...segments[0], start: null }, segments[1]], audio).status, 'indeterminate');
  assert.equal(inspectSubtitleSpeechTiming(cues, segments, { ...audio, start_time: null }).status, 'indeterminate');
});

test('字幕評価は複数ストリームと欠測を判定不能にし取消後に送信しない', async () => {
  let sent = 0, revoked = false;
  const assess = createVideoSubtitleContentAssessment({
    readText: async () => text, readPcm: async () => new Uint8Array(20),
    checkTranscription: async () => { revoked = true; }, transcribe: async () => { sent++; return ''; }
  });
  const verify = async () => { if (revoked) throw Error('revoked'); };
  assert.equal((await assess({ path: 'x', streams: [...streams, streams[1]] }, { verify })).outcome, 'indeterminate');
  await assert.rejects(assess({ path: 'x', streams }, { verify }), /revoked/u);
  assert.equal(sent, 0);
});
