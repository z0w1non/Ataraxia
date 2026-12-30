import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { createRemoteMediaJournal } from '../../src/platform/remote-media-journal.js';
import { createRemoteMediaHttpPort } from '../../src/platform/remote-media-http-port.js';
import { createMediaGoalStorage } from '../../src/platform/media-goal-storage.js';
import { createFfmpegMediaComposition } from '../../src/platform/ffmpeg-media-composition.js';
import { createFfmpegVideoFrames } from '../../src/platform/ffmpeg-video-frames.js';
import { createFfmpegMediaExport } from '../../src/platform/ffmpeg-media-export.js';

test('媒体書き出しは検証後だけ保存し、失敗時も所有領域を清掃する', async () => {
  const env = createTestUserDataEnvironment(process.cwd());
  try {
    const executable = path.join(env.root, 'synthetic.exe'), destination = path.join(env.root, 'result.mp3');
    await writeFile(executable, 'fixture');
    const calls = [];
    let allowed = true;
    const exportMedia = createFfmpegMediaExport({ ffmpeg: executable, ffprobe: executable, outputRoot: env.root,
      run: async (_command, args) => {
        calls.push(args);
        if (args.includes('-nostdin')) { await writeFile(args.at(-1), 'encoded'); return {}; }
        return { stdout: JSON.stringify({ streams: [{ codec_type: 'audio', codec_name: 'mp3', sample_rate: '48000', channels: 2 }] }) };
      } });
    const source = { bytes: new Uint8Array(16) };
    assert.equal(await exportMedia('audio', source, { format: 'mp3', bitrate: 256 }, destination,
      { authorize: async () => { if (!allowed) throw new Error('revoked'); } }), 'result.mp3');
    assert.ok(calls[0].includes('256k'));
    assert.equal(await readFile(destination, 'utf8'), 'encoded');
    await assert.rejects(exportMedia('audio', source, { format: 'mp3' }, destination));
    allowed = false;
    await assert.rejects(exportMedia('audio', source, { format: 'mp3' }, path.join(env.root, 'other.mp3'),
      { authorize: async () => { throw new Error('revoked'); } }), /revoked/u);
    assert.equal((await readdir(env.root)).some(name => name.startsWith('ataraxia-export-')), false);
  } finally { await env.cleanup(); }
});

test('実動画と音声の統合入口は固定資産と期限付き所有領域を要求する', async () => {
  const source = await readFile('scripts/verify-approved-trailer-integration.js', 'utf8');
  for (const pattern of [/--evaluate-real-trailer/u, /--verify-local-trailer-cpu/u, /AbortSignal\.timeout\(cpuOnly \? 240000 : 480000\)/u, /authorize: async \(\) => false/u,
    /createManagedVideoGeneration/u, /createManagedVoicevoxRuntime/u, /composition\.render/u,
    /manager\.close\(\)/u, /voice\.close\(\)/u, /isolated\.cleanup\(\)/u]) assert.match(source, pattern);
});

test('メディアアダプターは所有領域と版を照合し、不正操作を拒否して清掃する', async () => {
  const env = createTestUserDataEnvironment(process.cwd());
  try {
    const journal = createRemoteMediaJournal({ root: path.join(env.root, 'journal') });
    const state = { id: '12345678-1234-4234-8234-123456789abc', origin: 'https://example.com',
      maxCostMinor: 10, currency: 'USD', fingerprint: 'a'.repeat(64) };
    await journal.save(state); assert.deepEqual(await journal.read(state.id), state);
    await assert.rejects(journal.save(state)); await assert.rejects(journal.read('../outside'));
    const goal = createMediaGoalStorage({ directory: env.root });
    const plan = { mode: 'paused', maxJobs: 0, items: [] };
    assert.equal(await goal.read(), null);
    assert.equal((await goal.save(plan, 0)).revision, 1);
    await assert.rejects(goal.save(plan, 0)); assert.equal((await goal.read()).revision, 1);
    let calls = 0;
    const http = createRemoteMediaHttpPort({ allowedOrigins: ['https://example.com'], fetchImpl: async () => {
      calls++; return Response.json({ status: 'ok' });
    } });
    await assert.rejects(http.lookup({ origin: 'https://other.example', id: state.id }));
    assert.equal(calls, 0); assert.deepEqual(await http.lookup({ origin: state.origin, id: state.id }), { status: 'ok' });
    const executable = path.join(env.root, 'synthetic.exe'); await writeFile(executable, 'fixture');
    const frames = createFfmpegVideoFrames({ ffmpeg: executable, ffprobe: executable, outputRoot: env.root });
    const operation = await frames.begin({ width: 256, height: 256, frames: 9 });
    await assert.rejects(frames.finish(operation)); await frames.release(operation);
    await assert.rejects(frames.release(operation));
    const composition = createFfmpegMediaComposition({ ffmpeg: executable, ffprobe: executable, outputRoot: env.root });
    const ref = { kind: 'image', id: state.id, sha256: state.fingerprint };
    await assert.rejects(composition.compose({ width: 640, height: 360, scenes: [{ source: ref, duration: 1 }] }, [{ sha256: 'b'.repeat(64) }]));
    assert.equal((await readdir(env.root)).some(name => name.startsWith('ataraxia-composition-')), false);
  } finally { await env.cleanup(); }
});

test('メディアの合成は音声の指定音量と開始時刻を適用し、出力ピークを制限する', async () => {
  const env = createTestUserDataEnvironment(process.cwd());
  try {
    const executable = path.join(env.root, 'synthetic.exe');
    await writeFile(executable, 'fixture');
    let filter;
    const composition = createFfmpegMediaComposition({ ffmpeg: executable, ffprobe: executable, outputRoot: env.root,
      run: async (_command, args) => {
        if (args.includes('-filter_complex')) {
          filter = args[args.indexOf('-filter_complex') + 1];
          await writeFile(args.at(-1), 'synthetic output');
          return {};
        }
        return { stdout: JSON.stringify({ streams: [{ codec_type: 'video', width: 640, height: 360, duration: '1' },
          { codec_type: 'audio' }], format: { duration: '1' } }) };
      } });
    const ref = kind => ({ kind, id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) });
    const image = ref('image'), audio = ref('audio');
    const result = await composition.compose({ width: 640, height: 360, scenes: [{ source: image, duration: 1 }],
      audio: [{ source: audio, start: 0.2, gain: 2 }, { source: audio, start: 0, gain: 1 }] },
    [image, audio, audio].map(source => ({ sha256: source.sha256, bytes: new Uint8Array(16) })));
    assert.match(filter, /volume=2,adelay=200:all=1/u);
    assert.match(filter, /amix=inputs=2:normalize=0,alimiter=limit=0\.85:level=0:latency=1/u);
    await composition.release(result.operation);
  } finally { await env.cleanup(); }
});

test('メディアの合成は尺を確認できない入力と出力を拒否して所有領域を清掃する', async () => {
  const env = createTestUserDataEnvironment(process.cwd());
  try {
    const executable = path.join(env.root, 'synthetic.exe'), videoFile = path.join(env.root, 'input.mp4');
    await writeFile(executable, 'fixture'); await writeFile(videoFile, 'fixture');
    const ref = kind => ({ kind, id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) });
    let renders = 0;
    const composition = createFfmpegMediaComposition({ ffmpeg: executable, ffprobe: executable, outputRoot: env.root,
      run: async (_command, args) => {
        if (args.includes('-filter_complex')) { renders++; await writeFile(args.at(-1), 'output'); return {}; }
        return { stdout: JSON.stringify({ streams: [{ codec_type: 'video', width: 640, height: 360, duration: 'N/A' }] }) };
      } });
    const plan = { width: 640, height: 360, scenes: [{ source: ref('video'), duration: 1 }] };
    await assert.rejects(composition.compose(plan, [{ path: videoFile, sha256: 'a'.repeat(64) }]), /Scene exceeds/u);
    assert.equal(renders, 0);
    plan.scenes[0].source = ref('image');
    await assert.rejects(composition.compose(plan, [{ bytes: new Uint8Array(12), sha256: 'a'.repeat(64) }]), /output does not match/u);
    assert.equal(renders, 1);
    assert.equal((await readdir(env.root)).some(name => name.startsWith('ataraxia-composition-')), false);
  } finally { env.cleanup(); }
});

test('動画実測入口は明示実行と固定資産、期限、所有領域を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-approved-ltx-generation.js', import.meta.url), 'utf8');
  for (const guard of ['--run-approved-ltx', 'deadline', 'installer.inspect', 'createTestUserDataEnvironment', 'isolated.cleanup']) {
    assert.ok(source.includes(guard), guard);
  }
});

test('声質変換実測入口は既存資産と一件の期限付き合成を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-approved-voicevox-morph.js', import.meta.url), 'utf8');
  for (const guard of ['--run-approved-voicevox-morph', 'AbortSignal.timeout', 'authorize: async () => false',
    'result.requests++', 'runtime.close()', 'createVoicevoxMorphableTargetsPort']) assert.ok(source.includes(guard), guard);
});

test('動画変換実測入口は一件の期限付き実行と所有領域を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-approved-video-transform.js', import.meta.url), 'utf8');
  assert.match(source, /reason: error\.reason/u);
  assert.match(source, /gpu_state: assessment\.gpu_state/u);
  assert.match(source, /--run-approved-video-transform-renewed/u);
  assert.match(source, /ATARAXIA_EVAL_DEADLINE_MS/u);
  assert.ok(source.indexOf('if (renewed)') < source.indexOf("open(ledger, 'wx')"));
  for (const guard of ['--run-approved-video-transform', "open(ledger, 'wx')", '1200000', 'authorize: async () => false',
    'installer.inspect', 'manager.close()', 'isolated.cleanup()']) assert.ok(source.includes(guard), guard);
});

test('VOICEVOX実測入口は明示実行と所有バックエンドを要求する', async () => {
  const source = await readFile('scripts/verify-approved-voicevox.js', 'utf8');
  for (const pattern of [/--run-approved-voicevox/u, /createManagedVoicevoxRuntime/u, /AbortSignal.timeout/u,
    /authorize: async \(\) => false/u, /runtime.close/u]) assert.match(source, pattern);
});

test('複数話者実測入口は明示実行と期限付き所有領域を要求する', async () => {
  const source = await readFile('scripts/verify-local-speech-segments.js', 'utf8');
  for (const guard of ['--verify-local-speech', 'AbortSignal.timeout(180000)', 'authorize: async () => false',
    'runtime.close()', 'isolated.cleanup()', 'insertedPauseMs']) assert.ok(source.includes(guard), guard);
});
