import { parseVideoSubtitles } from '../domain/video-edit.js';
import { compareSpeechTranscript } from './speech-quality-generation.js';
import { inspectSubtitleSpeechTiming } from '../domain/video-audio-activity.js';

// 8 kHz mono PCM を文字起こし Port の WAV 契約に変換する。
function waveFromPcm(pcm) {
  if (!(pcm instanceof Uint8Array) || !pcm.length || pcm.length % 2 || pcm.length > 8000 * 2 * 120) {
    throw new TypeError('Invalid video audio sample.');
  }
  const wave = new Uint8Array(44 + pcm.length), view = new DataView(wave.buffer);
  const put = (offset, text) => wave.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, wave.length - 8, true); put(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, pcm.length, true); wave.set(pcm, 44);
  return wave;
}

// 内容の一致は認識誤りの影響を受ける。字幕の表示時刻や口唇同期は判定しない。
export function createVideoSubtitleContentAssessment({ readText, readPcm, checkTranscription, transcribe } = {}) {
  if (![readText, readPcm, checkTranscription, transcribe].every(port => typeof port === 'function')) {
    throw new TypeError('Subtitle content ports are required.');
  }
  return async ({ path, streams }, { signal, verify } = {}) => {
    const unknown = () => ({ outcome: 'indeterminate', evidence: '字幕と発話の内容は確認できません。' });
    if (typeof verify !== 'function' || !Array.isArray(streams)) return unknown();
    const audio = streams.filter(stream => stream.codec_type === 'audio');
    const subtitles = streams.filter(stream => stream.codec_type === 'subtitle');
    const duration = Number(audio[0]?.duration);
    if (audio.length !== 1 || subtitles.length !== 1 || !Number.isFinite(duration) || duration <= 0 || duration > 120) return unknown();
    try {
      signal?.throwIfAborted();
      await verify();
      const cues = parseVideoSubtitles(await readText(path, { signal }));
      if (!cues.length) return unknown();
      signal?.throwIfAborted();
      await verify();
      const wave = waveFromPcm(await readPcm(path, { signal }));
      await verify(); await checkTranscription(); await verify();
      const transcript = await transcribe(wave, { signal, timestamps: true });
      await verify();
      const comparison = compareSpeechTranscript(cues.map(cue => cue.text).join(''),
        typeof transcript === 'string' ? transcript : transcript?.text);
      const sync = inspectSubtitleSpeechTiming(cues, comparison.outcome === 'pass' ? transcript?.segments : null, audio[0]);
      return { ...comparison, sync, evidence: comparison.evidence + ' ' + sync.evidence };
    } catch {
      signal?.throwIfAborted();
      // 権限取消や素材変更は欠測へ変換しない。
      await verify();
      return unknown();
    }
  };
}
