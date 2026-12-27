import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createFfmpegMediaProcessing } from '../../src/platform/ffmpeg-media-processing.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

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
