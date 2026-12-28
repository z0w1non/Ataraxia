import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedVoicevoxRuntime } from '../src/composition/voicevox-runtime.js';
import { createVoicevoxHttpPort, createVoicevoxSpeakerListPort, createVoicevoxMorphableTargetsPort } from '../src/platform/voicevox-http-port.js';
import { joinSpeechWaves } from '../src/domain/speech-plan.js';

if (process.platform !== 'win32' || process.argv[2] !== '--run-approved-voicevox-morph') throw new Error('明示実行が必要です。');
const signal = AbortSignal.timeout(10 * 60 * 1000);
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async () => false, checkCapacity: async () => { throw new Error('取得は禁止されています。'); } });
const runtime = createManagedVoicevoxRuntime({ installer });
const result = { requests: 0 };
try {
  const origin = await runtime.origin({ signal }), url = new URL(origin);
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('接続先が不正です。');
  const styles = await createVoicevoxSpeakerListPort({ origin })({ signal });
  if (!styles.length) throw new Error('読み上げスタイルがありません。');
  const targets = await createVoicevoxMorphableTargetsPort({ origin })(styles[0].id, { signal });
  const target = styles.find(style => style.id !== styles[0].id && targets.includes(style.id));
  if (!target) throw new Error('変換可能なスタイルの組がありません。');
  result.requests++;
  const bytes = await createVoicevoxHttpPort({ origin })({ text: '声質変換の合成試験です。', speaker: styles[0].id,
    morph: { target: target.id, rate: 0.5 } }, { signal });
  const wave = joinSpeechWaves([{ bytes, pauseMs: 0 }]);
  result.bytes = wave.length; result.valid = true;
} catch (error) {
  result.failure = { name: error.name, message: String(error.message).slice(0, 200) }; process.exitCode = 1;
} finally {
  await runtime.close();
  await writeFile(path.resolve('runtime/approved-voicevox-morph-' + randomUUID() + '.json'), JSON.stringify(result, null, 2), { flag: 'wx' });
  console.log(JSON.stringify(result));
}
