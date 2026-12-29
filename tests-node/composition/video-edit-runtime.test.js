import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createVideoEditRuntime } from '../../src/composition/video-edit-runtime.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('動画編集の構成は許可された素材から派生動画と記録を保存する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = isolated.root, ffmpeg = path.join(root, 'ffmpeg.exe'), ffprobe = path.join(root, 'ffprobe.exe');
    const input = path.join(root, 'input.mp4');
    const video = Buffer.from('\x00\x00\x00\x18ftypisomsynthetic', 'binary');
    for (const file of [ffmpeg, ffprobe]) await writeFile(file, 'synthetic');
    await writeFile(input, video);
    let allowed = true, revokeDuringEdit = false;
    const runtime = createVideoEditRuntime({ ffmpeg, ffprobe, outputRoot: root, videoRoot: path.join(root, 'videos'),
      canRead: async () => allowed, run: async (exe, args) => {
        if (exe === ffprobe) return { stdout: JSON.stringify({ streams: [{ codec_type: 'video', width: 320, height: 240,
          duration: args.at(-1).endsWith('output.mp4') ? '2' : '4' }] }) };
        await writeFile(args.at(-1), Buffer.concat([video, Buffer.from('edited')]), { flag: 'wx' });
        if (revokeDuringEdit) allowed = false;
        return { stdout: '' };
      } });
    await assert.rejects(runtime.importVideo(input + '.txt'), /MP4/u);
    const source = await runtime.importVideo(input);
    const result = await runtime.edit({ source, edit: { start: 1, end: 3 } });
    const saved = await runtime.storage.read(result);
    assert.equal((await readFile(saved.path)).subarray(-6).toString(), 'edited');
    const manifest = JSON.parse(await readFile(path.join(root, 'videos', result.id + '.json'), 'utf8'));
    const { streams, ...sourceReference } = source;
    assert.equal(streams[0].duration, '4');
    assert.deepEqual(manifest.parent, sourceReference);
    const before = (await readdir(path.join(root, 'videos'))).sort();
    revokeDuringEdit = true;
    await assert.rejects(runtime.edit({ source, edit: { start: 1, end: 3 } }), /authorized/u);
    assert.deepEqual((await readdir(path.join(root, 'videos'))).sort(), before);
    allowed = false;
    await assert.rejects(runtime.edit({ source, edit: {} }), /authorized/u);
  } finally { isolated.cleanup(); }
});
