import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { createFfmpegMediaProcessing, splitVideoGuideFrames } from '../../src/platform/ffmpeg-media-processing.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('動画ガイド実測入口は合成素材と所有領域を使用する', async () => {
  const source = await readFile(new URL('../../scripts/verify-video-transform-ffmpeg.js', import.meta.url), 'utf8');
  assert.match(source, /testsrc2=/u); assert.match(source, /isolated\.cleanup\(\)/u);
  assert.match(source, /readVideoGuide\(/u);
});

test('動画ガイドの PNG 列は寸法・個数・完全性を検査する', () => {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), size = Buffer.alloc(4), checksum = Buffer.alloc(4);
    size.writeUInt32BE(data.length); checksum.writeUInt32BE(crc32(body)); return Buffer.concat([size, body, checksum]);
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 2;
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from([0, 10, 20, 30]))), chunk('IEND', Buffer.alloc(0))]);
  const frames = Buffer.concat(Array(9).fill(png)), settings = { frames: 9, width: 1, height: 1 };
  assert.equal(splitVideoGuideFrames(frames, settings).length, 9);
  assert.throws(() => splitVideoGuideFrames(frames.subarray(0, -1), settings));
  assert.throws(() => splitVideoGuideFrames(frames, { ...settings, width: 2 }));
  assert.throws(() => splitVideoGuideFrames(Buffer.concat([frames, png]), settings));
});

test('FFmpeg変換は固定引数と所有出力を使い、失敗時に清掃する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = isolated.root, ffmpeg = path.join(root, 'ffmpeg.exe'), ffprobe = path.join(root, 'ffprobe.exe');
    const input = path.join(root, 'input.wav'), calls = [];
    for (const file of [ffmpeg, ffprobe, input]) await writeFile(file, 'synthetic');
    const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: root, run: async (exe, args) => {
      calls.push({ exe, args });
      if (exe === ffprobe) return { stdout: JSON.stringify({ streams: [{ codec_type: 'audio' }] }) };
      await writeFile(args.at(-1), 'converted', { flag: 'wx' });
      return { stdout: '' };
    } });
    const { operation, metadata } = await processing.convert(input, 'flac');
    assert.equal(metadata.streams[0].codec_type, 'audio');
    assert.equal(await readFile(operation.file, 'utf8'), 'converted');
    assert.deepEqual(calls[0].args.slice(0, 10), ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error',
      '-protocol_whitelist', 'file,pipe', '-f', 'wav', '-i']);
    await assert.rejects(processing.convert(input, '../../bad'));
    await assert.rejects(processing.release({ ...operation }));
    await processing.release(operation);
    await assert.rejects(processing.release(operation));
    const failing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: root, run: async () => { throw new Error('failure'); } });
    await assert.rejects(failing.convert(input, 'mp3'), /failure/u);
    const controller = new AbortController(); controller.abort();
    await assert.rejects(processing.convert(input, 'mp3', { signal: controller.signal }));
    assert.equal(calls.length, 2);
  } finally { isolated.cleanup(); }
});

test('動画編集は映像と音声の時間を揃え、出力照合に失敗したら清掃する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = isolated.root, ffmpeg = path.join(root, 'ffmpeg.exe'), ffprobe = path.join(root, 'ffprobe.exe');
    const input = path.join(root, 'input.mp4'), calls = [];
    for (const file of [ffmpeg, ffprobe, input]) await writeFile(file, 'synthetic');
    let invalid = false;
    const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: root, run: async (exe, args) => {
      calls.push({ exe, args });
      if (exe === ffprobe) {
        const source = args.at(-1) === input;
        return { stdout: JSON.stringify({ streams: [{ codec_type: 'video', width: source ? 1920 : 1280,
          height: source ? 1080 : 720, duration: source ? '12' : invalid ? '9' : '3' }] }) };
      }
      await writeFile(args.at(-1), 'edited', { flag: 'wx' });
      return { stdout: '' };
    } });
    const edit = { start: 2, end: 8, speed: 2, crop: { x: 20, y: 40, width: 1280, height: 720 } };
    const { operation } = await processing.editVideo(input, edit);
    const command = calls.find(call => call.exe === ffmpeg).args;
    assert.equal(command[command.indexOf('-vf') + 1], 'trim=start=2:end=8,setpts=(PTS-STARTPTS)/2,crop=1280:720:20:40');
    assert.equal(command[command.indexOf('-af') + 1], 'atrim=start=2:end=8,asetpts=PTS-STARTPTS,atempo=2');
    assert.deepEqual(command.flatMap((arg, index) => arg === '-map' ? [command[index + 1]] : []), ['0:v:0', '0:a:0?']);
    await processing.release(operation);
    invalid = true;
    await assert.rejects(processing.editVideo(input, edit), /metadata/u);
    await assert.rejects(processing.editVideo(input, { end: 20 }));
  } finally { isolated.cleanup(); }
});

test('動画フレームは固定時刻で抽出し所有一時出力を清掃する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = isolated.root, ffmpeg = path.join(root, 'ffmpeg.exe'), ffprobe = path.join(root, 'ffprobe.exe');
    const input = path.join(root, 'input.mp4'); let command;
    for (const file of [ffmpeg, ffprobe, input]) await writeFile(file, 'synthetic');
    const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: root, run: async (exe, args) => {
      if (exe === ffprobe) return { stdout: JSON.stringify({ streams: [{ codec_type: 'video' }] }) };
      command = args; await writeFile(args.at(-1), 'synthetic frame', { flag: 'wx' }); return { stdout: '' };
    } });
    assert.equal((await processing.readVideoFrame(input, 2)).toString(), 'synthetic frame');
    assert.equal(command[command.indexOf('-ss') + 1], '2');
    await assert.rejects(readFile(command.at(-1)), { code: 'ENOENT' });
    await assert.rejects(processing.readVideoFrame(input, -1));
  } finally { isolated.cleanup(); }
});

test('動画の輝度標本は固定形式で取得し不完全な出力を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = isolated.root, ffmpeg = path.join(root, 'ffmpeg.exe'), ffprobe = path.join(root, 'ffprobe.exe');
    const input = path.join(root, 'input.mp4');
    for (const file of [ffmpeg, ffprobe, input]) await writeFile(file, 'synthetic');
    let command, size = 4096;
    const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: root, run: async (_exe, args, options) => {
      command = args; assert.equal(options.encoding, 'buffer'); return { stdout: Buffer.alloc(size) };
    } });
    assert.equal((await processing.readMotionSample(input, 2)).length, 4096);
    assert.equal(command[command.indexOf('-vf') + 1], 'scale=64:64,format=gray');
    size = 12;
    await assert.rejects(processing.readMotionSample(input, 2), /sample/u);
    await assert.rejects(processing.readMotionSample(input, -1));
  } finally { isolated.cleanup(); }
});

test('字幕の表示区間はローカルの固定引数で取得し過大な結果を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = isolated.root, ffmpeg = path.join(root, 'ffmpeg.exe'), ffprobe = path.join(root, 'ffprobe.exe');
    const input = path.join(root, 'input.mp4');
    for (const file of [ffmpeg, ffprobe, input]) await writeFile(file, 'synthetic');
    let command, packets = [{ stream_index: 2, pts_time: '1', duration_time: '2', size: '8' }];
    const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: root, run: async (exe, args, options) => {
      assert.equal(exe, ffprobe); command = args; assert.equal(options.timeout, 30000);
      return { stdout: JSON.stringify({ packets }) };
    } });
    assert.deepEqual(await processing.readSubtitlePackets(input), packets);
    assert.equal(command[command.indexOf('-select_streams') + 1], 's');
    assert.equal(command[command.indexOf('-protocol_whitelist') + 1], 'file,pipe');
    packets = Array(5001).fill({});
    await assert.rejects(processing.readSubtitlePackets(input), /subtitle packets/u);
    await assert.rejects(processing.readSubtitlePackets('https://example.com/video.mp4'));
  } finally { isolated.cleanup(); }
});

test('動画の音声活動は固定PCM形式で取得し不正な出力を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = isolated.root, ffmpeg = path.join(root, 'ffmpeg.exe'), ffprobe = path.join(root, 'ffprobe.exe');
    const input = path.join(root, 'input.mp4');
    for (const file of [ffmpeg, ffprobe, input]) await writeFile(file, 'synthetic');
    let command, size = 16000;
    const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: root, run: async (exe, args, options) => {
      assert.equal(exe, ffmpeg); command = args;
      assert.equal(options.encoding, 'buffer'); assert.equal(options.timeout, 30000);
      return { stdout: Buffer.alloc(size) };
    } });
    assert.equal((await processing.readVideoAudioActivity(input)).length, size);
    assert.equal(command[command.indexOf('-protocol_whitelist') + 1], 'file,pipe');
    assert.equal(command[command.indexOf('-ar') + 1], '8000');
    assert.equal(command[command.indexOf('-t') + 1], '121');
    size = 1;
    await assert.rejects(processing.readVideoAudioActivity(input), /sample/u);
    await assert.rejects(processing.readVideoAudioActivity('https://example.com/video.mp4'));
  } finally { isolated.cleanup(); }
});

test('字幕本文は固定のローカル引数で抽出し過大な結果を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = isolated.root, ffmpeg = path.join(root, 'ffmpeg.exe'), ffprobe = path.join(root, 'ffprobe.exe');
    const input = path.join(root, 'input.mp4');
    for (const file of [ffmpeg, ffprobe, input]) await writeFile(file, 'synthetic');
    let command, stdout = '字幕';
    const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: root, run: async (exe, args, options) => {
      assert.equal(exe, ffmpeg); command = args; assert.equal(options.timeout, 30000); return { stdout };
    } });
    assert.equal(await processing.readSubtitleText(input), '字幕');
    assert.equal(command[command.indexOf('-map') + 1], '0:s:0');
    assert.equal(command[command.indexOf('-protocol_whitelist') + 1], 'file,pipe');
    stdout = 'a'.repeat(16001);
    await assert.rejects(processing.readSubtitleText(input), /subtitle text/u);
    await assert.rejects(processing.readSubtitleText('https://example.com/video.mp4'));
  } finally { isolated.cleanup(); }
});
