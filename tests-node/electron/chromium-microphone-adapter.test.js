import test from 'node:test';
import assert from 'node:assert/strict';
import { createChromiumMicrophoneAdapter } from '../../src/electron/chromium-microphone-adapter.js';

function fakeEnvironment({ sampleRate = 48_000, rejectPermission = false, setupFailure = false,
  captureTimeout = false, deferredPermission = false, suspended = false, resumeFailure = false } = {}) {
  let stoppedTracks = 0; let closed = false; let connected = 0;
  let timeoutCallback;
  let resolvePermission;
  let permissionRequests = 0;
  let resumes = 0;
  const processor = { connect() { connected += 1; }, disconnect() {} };
  const source = { connect() { connected += 1; }, disconnect() {} };
  const context = { sampleRate, destination: {}, createMediaStreamSource: () => source,
    createScriptProcessor: () => processor, close: async () => { closed = true; },
    ...(suspended ? { state: 'suspended', async resume() {
      resumes++; if (resumeFailure) throw new Error('resume failed'); this.state = 'running';
    } } : {}) };
  const stream = { getTracks: () => [{ stop() { stoppedTracks += 1; } }] };
  const permission = deferredPermission ? new Promise((resolve) => { resolvePermission = resolve; }) : undefined;
  const adapter = createChromiumMicrophoneAdapter({
    mediaDevices: { async getUserMedia() { permissionRequests += 1; if (rejectPermission) throw new Error('denied'); return permission ?? stream; } },
    audioContextFactory: () => { if (setupFailure) throw new Error('unsupported'); return context; },
    setTimeoutImpl: (callback) => { timeoutCallback = callback; return captureTimeout ? callback : 1; },
    clearTimeoutImpl: () => {},
  });
  const callback = (values) => {
    const input = { numberOfChannels: 1, getChannelData: () => Float32Array.from(values) };
    processor.onaudioprocess({ inputBuffer: input });
  };
  return { adapter, emit: callback, expire: () => timeoutCallback?.(),
    grantPermission: () => resolvePermission?.(stream),
    state: () => ({ stoppedTracks, closed, connected,
      ...(deferredPermission ? { permissionRequests } : {}), ...(suspended ? { resumes } : {}) }) };
}

test('停止中のAudioContextを再開してから録音し再開失敗時は資源を解放する', async () => {
  const active = fakeEnvironment({ suspended: true });
  await active.adapter.start();
  assert.equal(active.state().resumes, 1);
  active.emit([0.25, 0.5, 0.25]);
  await active.adapter.stop();
  const failed = fakeEnvironment({ suspended: true, resumeFailure: true });
  await assert.rejects(failed.adapter.start(), /resume failed/u);
  assert.deepEqual(failed.state(), { stoppedTracks: 1, closed: true, connected: 0, resumes: 1 });
});

test('captures microphone input and returns an in-memory 16 kHz mono PCM WAV with cleaned tracks', async () => {
  const fixture = fakeEnvironment();
  await fixture.adapter.start();
  assert.equal(fixture.adapter.isRecording, true);
  fixture.emit(Array.from({ length: 480 }, (_, index) => Math.sin(index / 10) * 0.6));
  const wav = await fixture.adapter.stop();
  assert.ok(wav instanceof Blob);
  assert.equal(wav.type, 'audio/wav');
  const bytes = Buffer.from(await wav.arrayBuffer());
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  assert.equal(bytes.readUInt32LE(24), 16_000);
  assert.equal(bytes.readUInt16LE(22), 1);
  assert.equal(bytes.readUInt16LE(34), 16);
  assert.ok(bytes.length > 44);
  assert.deepEqual(fixture.state(), { stoppedTracks: 1, closed: true, connected: 2 });
});

test('最初の音声サンプルを一度だけ通知する', async () => {
  const fixture = fakeEnvironment();
  let ready = 0;
  await fixture.adapter.start({ onFirstSample: () => ready++ });
  fixture.emit([]);
  assert.equal(ready, 0);
  fixture.emit([0]);
  fixture.emit([0, 1]);
  assert.equal(ready, 1);
  await fixture.adapter.stop();
});

test('rejects a second recording and releases media resources after permission or audio setup failure', async () => {
  const denied = fakeEnvironment({ rejectPermission: true });
  await assert.rejects(denied.adapter.start());
  const setupFailure = fakeEnvironment({ setupFailure: true });
  await assert.rejects(setupFailure.adapter.start());
  assert.equal(setupFailure.state().stoppedTracks, 1);
  const active = fakeEnvironment();
  await active.adapter.start();
  await assert.rejects(active.adapter.start());
  await assert.rejects(active.adapter.stop(), RangeError);
  assert.deepEqual(active.state(), { stoppedTracks: 1, closed: true, connected: 2 });
});

test('rejects reentrant microphone start while the Chromium permission prompt is pending', async () => {
  const fixture = fakeEnvironment({ deferredPermission: true });
  const firstStart = fixture.adapter.start();
  const secondStart = fixture.adapter.start().then(() => false, () => true);
  fixture.grantPermission();
  await firstStart;
  const secondStartRejected = await secondStart;
  fixture.emit(new Array(480).fill(0.25));
  await fixture.adapter.stop();
  assert.equal(secondStartRejected, true);
  assert.deepEqual(fixture.state(), { stoppedTracks: 1, closed: true, connected: 2, permissionRequests: 1 });
});

test('automatically finalizes at the configured duration and delivers the bounded WAV in memory', async () => {
  const fixture = fakeEnvironment({ captureTimeout: true });
  let delivered;
  await fixture.adapter.start({ onLimit: async (wav) => { delivered = wav; } });
  fixture.emit(new Array(480).fill(0.2));
  fixture.expire();
  for (let attempt = 0; attempt < 20 && !delivered; attempt += 1) await new Promise((resolve) => setImmediate(resolve));
  assert.ok(delivered instanceof Blob);
  assert.equal(delivered.type, 'audio/wav');
  assert.equal(fixture.adapter.isRecording, false);
  assert.deepEqual(fixture.state(), { stoppedTracks: 1, closed: true, connected: 2 });
});
