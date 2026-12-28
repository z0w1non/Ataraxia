import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedVoicevoxRuntime } from '../src/composition/voicevox-runtime.js';
import { createVoicevoxHttpPort, createVoicevoxSpeakerListPort, createVoicevoxSingingPort,
  createVoicevoxSingingStylesPort } from '../src/platform/voicevox-http-port.js';
import { createSpeechGeneration } from '../src/application/speech-generation.js';
import { createMusicGeneration } from '../src/application/music-generation.js';
import { joinSpeechWaves } from '../src/domain/speech-plan.js';

if (process.platform !== 'win32' || process.argv[2] !== '--run-approved-voicevox') throw new Error('明示実行が必要です。');
const signal = AbortSignal.timeout(600000);
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async () => false, checkCapacity: async () => { throw new Error('取得は禁止されています。'); } });
const runtime = createManagedVoicevoxRuntime({ installer });
const results = {};
let stage = '起動';
try {
  const origin = await runtime.origin({ signal });
  stage = '話者一覧';
  const speakers = await createVoicevoxSpeakerListPort({ origin })({ signal });
  stage = '歌唱スタイル一覧';
  const styles = await createVoicevoxSingingStylesPort({ origin })({ signal });
  const secondSpeaker = speakers.find(speaker => speaker.name.split(' / ')[0] !== speakers[0]?.name.split(' / ')[0]);
  if (!speakers[0] || !secondSpeaker) throw new Error('複数話者がありません。');
  const generate = createSpeechGeneration({ synthesize: createVoicevoxHttpPort({ origin }), save: async x => x });
  stage = '複数話者合成';
  const speech = await generate([
    { text: 'これは音声生成の合成試験です。', speaker: speakers[0].id, pauseMs: 200 },
    { text: '別の話者の音声を確認します。', speaker: secondSpeaker.id, pauseMs: 0 }
  ], { signal, processing: { trimSilence: true, noiseGate: true, normalize: true } });
  joinSpeechWaves([{ bytes: speech.bytes, pauseMs: 0 }]);
  results.speech = { speakers: 2, bytes: speech.bytes.length, valid: true };
  const singer = styles.find(s => s.type === 'sing') ?? styles.find(s => s.type === 'singing_teacher');
  const decoder = styles.find(s => s.type === 'frame_decode');
  if (!singer || !decoder) throw new Error('歌唱スタイルがありません。');
  stage = '歌唱合成';
  const music = await createMusicGeneration({ sing: createVoicevoxSingingPort({ origin }), save: async x => x })({
    music: { prompt: 'synthetic evaluation', duration: 4, bpm: 100, key: 60, mode: 'major',
      style: 'acoustic', seed: 1, volume: 0.4, loop: true },
    vocal: { singer: singer.id, decoder: decoder.id, notes: [
      { key: null, frame_length: 15, lyric: '' }, { key: 60, frame_length: 45, lyric: 'ド' },
      { key: 62, frame_length: 45, lyric: 'レ' }, { key: null, frame_length: 15, lyric: '' }] }
  }, { signal });
  joinSpeechWaves([{ bytes: music.bytes, pauseMs: 0 }]);
  results.singing = { bytes: music.bytes.length, valid: true };
} catch (error) {
  results.failure = { stage, name: error.name, code: error.code ?? null, message: String(error.message).slice(0, 200) };
  process.exitCode = 1;
} finally {
  await runtime.close();
  await writeFile(path.resolve('runtime/approved-voicevox-evaluation-' + randomUUID() + '.json'), JSON.stringify(results, null, 2), { flag: 'wx' });
  console.log(JSON.stringify(results));
}
