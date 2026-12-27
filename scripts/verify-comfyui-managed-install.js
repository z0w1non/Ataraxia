import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { createFfmpegMediaProcessing } from '../src/platform/ffmpeg-media-processing.js';

// 明示実行時だけ公式配布物を取得する。展開した実行物は起動しない。
const assets = { '--download-comfyui': 'comfyui-nvidia', '--download-ffmpeg': 'ffmpeg-windows',
  '--verify-ffmpeg-conversion': 'ffmpeg-windows' };
const id = assets[process.argv.slice(2).join(' ')];
if (process.platform !== 'win32' || process.arch !== 'x64' || !id) throw new Error('Windows x64 で明示実行してください。');
const isolated = createTestUserDataEnvironment(process.cwd());
try {
  const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
    readGpuInventory: async () => ({ status: 'unknown', devices: [] })
  }) });
  const install = createManagedAssetRuntime({ root: path.join(isolated.root, 'assets'),
    authorize: async asset => asset.id === id && ['0.50.0', '9.0.2'].includes(asset.version), checkCapacity });
  const installed = await install(id);
  const reused = await install(id);
  if (installed.directory !== reused.directory) throw new Error('検証済み資産が再利用されませんでした。');
  if (process.argv[2] === '--verify-ffmpeg-conversion') {
    const bin = path.join(installed.directory, 'ffmpeg-9.0.2-essentials_build', 'bin');
    const processing = createFfmpegMediaProcessing({ ffmpeg: path.join(bin, 'ffmpeg.exe'),
      ffprobe: path.join(bin, 'ffprobe.exe'), outputRoot: isolated.root });
    // 1 秒の無音 PCM を生成し、音声モデルや外部入力を使わず変換を確認する。
    const wav = Buffer.alloc(44 + 16000);
    wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28);
    wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(16000, 40);
    const input = path.join(isolated.root, 'silence.wav');
    await writeFile(input, wav, { flag: 'wx' });
    const flac = await processing.convert(input, 'flac');
    try {
      if (flac.metadata.streams[0]?.codec_name !== 'flac') throw new Error('FLAC 変換結果が不正です。');
      const restored = await processing.convert(flac.operation.file, 'wav');
      try {
        if (restored.metadata.streams[0]?.codec_name !== 'pcm_s16le') throw new Error('PCM 変換結果が不正です。');
      } finally { await processing.release(restored.operation); }
    } finally { await processing.release(flac.operation); }
  }
  console.log(JSON.stringify({ id: installed.id, version: installed.version, verified: true, reused: true }));
} finally {
  try { isolated.cleanup(); }
  catch (error) { throw new Error('所有一時領域を清掃できませんでした。残存先 ' + isolated.root, { cause: error }); }
}
