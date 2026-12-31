import test from 'node:test';
import assert from 'node:assert/strict';
import { connectMusic } from '../../src/electron/music-ui.js';
import { connectVideoEditing } from '../../src/electron/video-edit-ui.js';
import { connectVideoGeneration, loadVideoSourcePages } from '../../src/electron/video-generation-ui.js';
import { connectMediaComposition } from '../../src/electron/media-composition-ui.js';
import { videoGenerationNegative } from '../../src/domain/comfy-video-workflow.js';

test('動画参照一覧は全ページを読み、不整合や重複を拒否する', async () => {
  const records = Array.from({ length: 201 }, (_, i) => ({ id: String(i) })), offsets = [];
  const result = await loadVideoSourcePages(async (offset = 0) => {
    offsets.push(offset); return records.slice(offset, offset + 100);
  }, 100);
  assert.deepEqual(offsets, [0, 100, 200]); assert.deepEqual(result, records);
  await assert.rejects(loadVideoSourcePages(async () => [{ id: 'same' }, { id: 'same' }], 50), /changed/u);
  await assert.rejects(loadVideoSourcePages(async () => null, 100), /Invalid/u);
  await assert.rejects(loadVideoSourcePages(async () => [], 0), /Invalid/u);
  const exact = await loadVideoSourcePages(async (offset = 0) => records.slice(offset, Math.min(200, offset + 100)), 100);
  assert.equal(exact.length, 200);
});

function syntheticControls(prefix, names) {
  const elements = new Map(names.map(name => [prefix + name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); },
    removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...items) { this.children = items; this.value = items[0]?.value ?? ''; } }]));
  return { get: name => elements.get(prefix + name), document: { querySelector: key => elements.get(key), createElement: () => ({}) } };
}

test('Wan の選択は非対応操作を無効にし生成条件へモデルを含める', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['model', 'form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status']);
  let request;
  const dispose = connectVideoGeneration({ document, format: key => key, api: {
    images: async () => [], videos: async () => [], run: async value => { request = value; return {}; }, cancel() {}
  } });
  try {
    for (const [key, value] of Object.entries({ prompt: 'Synthetic', width: '512', height: '320', frames: '17', steps: '8', seed: '123', cfg: '3' })) get(key).value = value;
    get('transform').checked = true; get('end-image').value = 'old';
    get('model').value = 'wan22-ti2v-5b'; get('model').listeners.get('change')();
    assert.equal(get('transform').checked, false);
    assert.equal(get('transform').disabled, true);
    assert.equal(get('lip-sync').disabled, true);
    assert.equal(get('end-image').value, '');
    await get('form').listeners.get('submit')({ preventDefault() {} });
    assert.equal(request.modelId, 'wan22-ti2v-5b');
  } finally { dispose(); }
});

test('動画モデルの変更は既定値だけを切り替え、手動設定を保持する', () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['model', 'form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status']);
  for (const [key, value] of Object.entries({ width: 512, height: 320, frames: 17, steps: 8, cfg: 3 })) get(key).value = String(value);
  const dispose = connectVideoGeneration({ document, format: key => key, api: {
    images: async () => [], videos: async () => [], run: async () => {}, cancel() {}
  } });
  try {
    get('model').value = 'wan22-ti2v-5b'; get('model').listeners.get('change')();
    for (const [key, value] of Object.entries({ width: 768, height: 512, frames: 33, steps: 20, cfg: 5 })) {
      assert.equal(get(key).value, String(value));
    }
    assert.equal(get('negative').value, videoGenerationNegative('wan22-ti2v-5b'));
    get('width').value = '640';
    get('negative').value = 'custom';
    get('model').value = ''; get('model').listeners.get('change')();
    assert.equal(get('width').value, '640');
    assert.equal(get('negative').value, 'custom');
  } finally { dispose(); }
});

test('動画ジョブの読取が遅い場合は次の周期を重ねず結果を表示する', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status', 'jobs', 'retry']);
  let tick, finish, calls = 0, cancelled;
  const dispose = connectVideoGeneration({ document, format: key => key,
    scheduleInterval: callback => { tick = callback; return 42; }, cancelInterval: id => { cancelled = id; },
    api: { images: async () => [], videos: async () => [], audios: async () => [], run: async () => {}, cancel() {},
      async jobs() {
        if (++calls === 1) return [{ id: 'job', status: 'running' }];
        return new Promise(resolve => { finish = () => resolve([{ id: 'job', status: 'completed' }]); });
      } } });
  try {
    await get('load').listeners.get('click')();
    const first = tick();
    await tick();
    assert.equal(calls, 2);
    finish(); await first;
    assert.match(get('jobs').children[0].textContent, /gui_generated_job_completed/u);
    assert.equal(cancelled, 42);
  } finally { dispose(); }
});

test('動画を新規登録したら以前の失敗ジョブから新しいジョブに切り替える', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status', 'jobs', 'retry']);
  let submitted = false;
  const dispose = connectVideoGeneration({ document, format: key => key,
    scheduleInterval: () => 42, cancelInterval() {},
    api: { images: async () => [], videos: async () => [], run: async () => {}, cancel() {},
      jobs: async () => submitted ? [{ id: 'old', status: 'failed' }, { id: 'new', status: 'queued' }] : [{ id: 'old', status: 'failed' }],
      enqueue: async () => { submitted = true; return { id: 'new', status: 'queued' }; } } });
  try {
    for (const [key, value] of Object.entries({ prompt: 'Synthetic', width: '512', height: '320', frames: '17', steps: '8', seed: '123', cfg: '3' })) get(key).value = value;
    await get('load').listeners.get('click')();
    assert.equal(get('jobs').value, 'old');
    await get('form').listeners.get('submit')({ preventDefault() {} });
    assert.equal(get('jobs').value, 'new');
  } finally { dispose(); }
});

test('動画ジョブの読取失敗後は再試行でき、画面破棄後の応答を反映しない', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status', 'jobs', 'retry']);
  let tick, finish, calls = 0, cancelled = 0;
  const dispose = connectVideoGeneration({ document, format: key => key,
    scheduleInterval: callback => { tick = callback; return 42; }, cancelInterval: id => { cancelled = id; },
    api: { images: async () => [], videos: async () => [], audios: async () => [], run: async () => {}, cancel() {},
      async jobs() {
        if (++calls === 1) return [{ id: 'job', status: 'running' }];
        if (calls === 2) throw Error('temporary');
        return new Promise(resolve => { finish = () => resolve([{ id: 'job', status: 'completed' }]); });
      } } });
  await get('load').listeners.get('click')();
  const previous = get('jobs').children[0].textContent;
  await tick();
  const pending = tick();
  dispose(); finish(); await pending;
  assert.equal(calls, 3);
  assert.equal(cancelled, 42);
  assert.equal(get('jobs').children[0].textContent, previous);
});

test('動画ジョブ画面は中断した項目だけを明示再試行する', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status', 'jobs', 'retry']);
  let retried;
  const dispose = connectVideoGeneration({ document, format: key => key, api: {
    images: async () => [], videos: async () => [], audios: async () => [],
    jobs: async () => [{ id: 'job1', status: retried ? 'completed' : 'interrupted' }],
    retry: async id => { retried = id; return { kind: 'video' }; }, run: async () => {}, cancel() {}
  } });
  assert.equal(get('retry').disabled, true);
  await get('load').listeners.get('click')();
  assert.equal(get('retry').disabled, false);
  await get('retry').listeners.get('click')();
  assert.equal(retried, 'job1'); assert.equal(get('retry').disabled, true);
  dispose();
});

test('動画ジョブは開始時刻と進捗がある場合に経過と推定残り時間を表示する', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status', 'jobs', 'retry']);
  const dispose = connectVideoGeneration({ document, format: key => key, api: {
    images: async () => [], videos: async () => [], audios: async () => [],
    jobs: async () => [{ id: 'job', status: 'running', started: new Date(Date.now() - 10000).toISOString(), progress: 25 },
      { id: 'failed', status: 'failed', error: 'MEDIA_CAPACITY_UNAVAILABLE' }],
    run: async () => {}, cancel() {}
  } });
  await get('load').listeners.get('click')();
  const label = get('jobs').children[0].textContent;
  assert.match(label, /gui_generated_job_elapsed/u);
  assert.match(label, /gui_generated_job_remaining/u);
  assert.match(get('jobs').children[1].textContent, /gui_generated_failure_capacity/u);
  dispose();
});

test('動画画面は生成完了を待たずに追加し、選択ジョブを取り消せる', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status', 'jobs', 'retry']);
  for (const [key, value] of Object.entries({ prompt: 'sample', negative: '', width: 512, height: 320, frames: 17,
    steps: 8, seed: 1, cfg: 3 })) get(key).value = String(value);
  const submitted = [], cancelled = [];
  const dispose = connectVideoGeneration({ document, format: key => key, api: {
    images: async () => [], videos: async () => [],
    jobs: async () => submitted.map((_, i) => ({ id: 'job' + i, status: 'queued' })),
    enqueue: async request => { submitted.push(request); return { id: 'job' + (submitted.length - 1) }; },
    cancelJob: async id => { cancelled.push(id); }, run: async () => { throw Error('unexpected'); }, cancel() {}
  } });
  try {
    const submit = () => get('form').listeners.get('submit')({ preventDefault() {} });
    await submit(); await submit();
    assert.equal(submitted.length, 2); assert.equal(get('cancel').disabled, false);
    assert.equal(get('jobs').value, 'job1');
    get('jobs').value = 'job0'; get('jobs').listeners.get('change')();
    get('cancel').listeners.get('click')();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(cancelled, ['job0']);
  } finally { dispose(); }
});

test('動画生成画面は選択した開始・終了画像と条件だけを送る', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video', 'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status']);
  const image = { kind: 'image', id: 'sample', sha256: 'a'.repeat(64) };
  let request;
  const dispose = connectVideoGeneration({ document, format: key => key, api: { images: async () => [image], videos: async () => [],
    run: async value => { request = value; return { kind: 'video' }; }, cancel() {} } });
  for (const [key, value] of Object.entries({ prompt: 'sample', width: '512', height: '320', frames: '17', steps: '8', seed: '123', cfg: '3' })) get(key).value = value;
  await get('load').listeners.get('click')();
  get('end-image').value = image.id;
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(request.image, null); assert.deepEqual(request.endImage, image); assert.equal(request.frames, 17);
  dispose(); assert.equal(get('form').listeners.size, 0);
});

test('動画の生成条件復元は参照素材を解除して送信を行わない', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video', 'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'reuse', 'run', 'cancel', 'status']);
  const settings = { prompt: 'Synthetic', negative: '', width: 512, height: 320, frames: 17, steps: 8, seed: 123, cfg: 3 };
  const video = { kind: 'video', id: 'sample', sha256: 'a'.repeat(64), settings };
  let calls = 0;
  const dispose = connectVideoGeneration({ document, format: key => key, api: { images: async () => [],
    videos: async () => [video], run: async () => { calls++; }, cancel() {} } });
  await get('load').listeners.get('click')();
  get('video').value = video.id; get('video').listeners.get('change')();
  assert.equal(get('reuse').disabled, false);
  get('image').value = 'previous'; get('reuse').listeners.get('click')();
  assert.equal(get('prompt').value, 'Synthetic'); assert.equal(get('seed').value, '123');
  assert.equal(get('image').value, ''); assert.equal(get('video').value, ''); assert.equal(calls, 0);
  dispose();
});

test('動画の再利用は許可済みの元画像と音声を復元し、取消済み素材の再利用を無効にする', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'reuse', 'run', 'cancel', 'status']);
  const image = { kind: 'image', id: 'image', sha256: 'a'.repeat(64) };
  const audio = { kind: 'audio', id: 'audio', sha256: 'b'.repeat(64) };
  const settings = { prompt: 'Synthetic', negative: '', width: 512, height: 320, frames: 17, steps: 8, seed: 123, cfg: 1 };
  const clips = [{ id: 'available', sha256: 'c'.repeat(64), settings, lipSync: true, sourcesAvailable: true, sources: { image, audio } },
    { id: 'revoked', sha256: 'd'.repeat(64), settings, lipSync: true, sourcesAvailable: false }];
  let request;
  const dispose = connectVideoGeneration({ document, format: key => key, api: { images: async () => [image], audios: async () => [audio],
    videos: async () => clips, run: async value => { request = value; return {}; }, cancel() {} } });
  await get('load').listeners.get('click')();
  get('video').value = 'revoked'; get('video').listeners.get('change')();
  assert.equal(get('reuse').disabled, true);
  get('video').value = 'available'; get('video').listeners.get('change')();
  get('reuse').listeners.get('click')();
  assert.equal(get('image').value, image.id); assert.equal(get('audio').value, audio.id); assert.equal(get('lip-sync').checked, true);
  assert.equal(request, undefined);
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(request.image, image); assert.deepEqual(request.lipSync, { audio });
  dispose();
});

test('動画変換の条件復元は生成結果ではなく元動画を選ぶ', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'reuse', 'run', 'cancel', 'status']);
  const source = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const settings = { prompt: 'Synthetic', negative: '', width: 512, height: 320, frames: 17, steps: 8, seed: 123, cfg: 3 };
  const result = { kind: 'video', id: 'result', sha256: 'b'.repeat(64), settings, sourcesAvailable: true,
    sources: { video: source }, transform: { start: 2, strength: 0.65 } };
  let request;
  const dispose = connectVideoGeneration({ document, format: key => key, api: { images: async () => [],
    videos: async () => [result, source], run: async value => { request = value; return {}; }, cancel() {} } });
  await get('load').listeners.get('click')();
  get('video').value = result.id; get('video').listeners.get('change')();
  get('reuse').listeners.get('click')();
  assert.equal(get('video').value, source.id); assert.equal(get('transform').checked, true);
  assert.equal(get('start').value, '2'); assert.equal(request, undefined);
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(request.transform, { source, start: 2, strength: 0.65 });
  dispose();
});

test('動画変換画面は選択動画と開始時刻と強さを明示して送る', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video', 'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status']);
  const video = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  let request;
  const dispose = connectVideoGeneration({ document, format: key => key, api: { images: async () => [], videos: async () => [video],
    run: async value => { request = value; return video; }, cancel() {} } });
  for (const [key, value] of Object.entries({ prompt: 'sample', width: '512', height: '320', frames: '17', steps: '8', seed: '123', cfg: '3', start: '2', strength: '0.65' })) get(key).value = value;
  await get('load').listeners.get('click')();
  get('transform').checked = true; get('transform').listeners.get('change')();
  assert.equal(get('run').disabled, true);
  get('video').value = video.id; get('video').listeners.get('change')();
  assert.equal(get('run').disabled, false); assert.equal(get('image').disabled, true);
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(request.transform, { source: video, start: 2, strength: 0.65 });
  assert.equal(request.continueVideo, null); dispose();
});

test('口唇同期画面は画像と管理音声を選択して固定設定で送る', async () => {
  const { get, document } = syntheticControls('#video-generation-',
    ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video',
      'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status']);
  const image = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const audio = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abd', sha256: 'b'.repeat(64) };
  let request;
  const dispose = connectVideoGeneration({ document, format: key => key, api: { images: async () => [image], audios: async () => [audio],
    videos: async () => [], run: async value => { request = value; return {}; }, cancel() {} } });
  for (const [key, value] of Object.entries({ prompt: 'Synthetic', width: '512', height: '320', frames: '17', seed: '123' })) get(key).value = value;
  get('lip-sync').checked = true; get('lip-sync').listeners.get('change')();
  assert.equal(get('run').disabled, true);
  await get('load').listeners.get('click')();
  get('image').value = image.id; get('audio').value = audio.id; get('audio').listeners.get('change')();
  assert.equal(get('run').disabled, false);
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(request.lipSync, { audio }); assert.deepEqual(request.image, image);
  assert.equal(request.cfg, 1); assert.equal(request.steps, 8); assert.equal(request.continueVideo, null);
  dispose();
});

test('メディアの合成画面は素材を計画に追加して字幕を送る', async () => {
  const { get, document } = syntheticControls('#media-composition-',
    ['storyboard', 'manuscript', 'manuscript-seconds', 'manuscript-backend', 'manuscript-speaker', 'draft', 'story-prompt', 'generate-scene', 'generate-remaining', 'story-scene', 'prepare', 'load', 'source', 'duration', 'start', 'gain', 'scene', 'scene-number', 'replace-scene', 'audio-number', 'replace-audio', 'audio', 'subtitles', 'plan', 'run', 'cancel', 'status']);
  const image = { kind: 'image', id: 'sample', sha256: 'a'.repeat(64), label: 'Sample' };
  let request;
  const dispose = connectMediaComposition({ document, format: key => key, api: { prepare: async () => null, list: async () => [image],
    run: async value => { request = value; return true; }, cancel() {} } });
  get('plan').value = '{"width":640,"height":360,"scenes":[],"audio":[]}';
  get('duration').value = '2'; get('start').value = '1'; get('gain').value = '1';
  await get('load').listeners.get('click')();
  get('scene').listeners.get('click')();
  get('subtitles').value = '1\n00:00:00,000 --> 00:00:01,000\n字幕';
  await get('run').listeners.get('click')();
  assert.equal(request.plan.scenes.length, 1); assert.equal(request.plan.scenes[0].start, 0);
  assert.equal(request.plan.subtitles[0].text, '字幕');
  dispose(); assert.equal(get('run').listeners.size, 0);
});

test('メディアの合成画面は選択した場面だけを差し替え、音声準備を再実行しない', async () => {
  const { get, document } = syntheticControls('#media-composition-',
    ['storyboard', 'manuscript', 'manuscript-seconds', 'manuscript-backend', 'manuscript-speaker', 'draft', 'story-prompt', 'generate-scene', 'generate-remaining', 'story-scene', 'prepare', 'load', 'source', 'duration', 'start', 'gain', 'scene', 'scene-number', 'replace-scene', 'audio-number', 'replace-audio', 'audio', 'subtitles', 'plan', 'run', 'cancel', 'status']);
  const image = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const video = { kind: 'video', id: '12345678-1234-4234-8234-123456789abd', sha256: 'b'.repeat(64) };
  const audio = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abe', sha256: 'c'.repeat(64) };
  let request;
  const dispose = connectMediaComposition({ document, format: key => key, api: {
    list: async () => [video], prepare: async () => { throw new Error('Unexpected generation'); },
    run: async value => { request = value; return true; }, cancel() {} } });
  get('plan').value = JSON.stringify({ width: 640, height: 360, scenes: [{ source: image, duration: 2 }, { source: image, duration: 3 }],
    audio: [{ source: audio, start: 0, gain: 1 }] });
  get('subtitles').value = '1\n00:00:00,000 --> 00:00:01,000\n字幕';
  get('scene-number').value = '2'; get('start').value = '1';
  await get('load').listeners.get('click')();
  get('replace-scene').listeners.get('click')();
  await get('run').listeners.get('click')();
  assert.equal(request.plan.scenes[0].source.id, image.id);
  assert.deepEqual(request.plan.scenes[1], { source: video, start: 1, duration: 3 });
  assert.deepEqual(request.plan.audio, [{ source: audio, start: 0, gain: 1 }]);
  assert.equal(request.plan.subtitles[0].text, '字幕');
  const before = get('plan').value; get('scene-number').value = '9';
  get('replace-scene').listeners.get('click')(); assert.equal(get('plan').value, before);
  dispose();
});

test('メディアの合成画面は選択音声だけを差し替え、配置と音量を保つ', async () => {
  const { get, document } = syntheticControls('#media-composition-',
    ['storyboard', 'manuscript', 'manuscript-seconds', 'manuscript-backend', 'manuscript-speaker', 'draft', 'story-prompt', 'generate-scene', 'generate-remaining', 'story-scene', 'prepare', 'load', 'source', 'duration', 'start', 'gain', 'scene', 'scene-number', 'replace-scene', 'audio-number', 'replace-audio', 'audio', 'subtitles', 'plan', 'run', 'cancel', 'status']);
  const image = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const old = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abd', sha256: 'b'.repeat(64) };
  const replacement = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abe', sha256: 'c'.repeat(64) };
  const dispose = connectMediaComposition({ document, format: key => key, api: {
    list: async () => [replacement], prepare: async () => { throw new Error('Unexpected generation'); },
    run: async () => true, cancel() {} } });
  get('plan').value = JSON.stringify({ width: 640, height: 360, scenes: [{ source: image, duration: 5 }],
    audio: [{ source: old, start: 1, gain: 0.5 }, { source: old, start: 2, gain: 0.7 }] });
  get('audio-number').value = '2';
  await get('load').listeners.get('click')();
  assert.equal(get('replace-audio').disabled, false);
  get('replace-audio').listeners.get('click')();
  const result = JSON.parse(get('plan').value);
  assert.deepEqual(result.audio, [{ source: old, start: 1, gain: 0.5 }, { source: replacement, start: 2, gain: 0.7 }]);
  const before = get('plan').value;
  get('audio-number').value = '3'; get('replace-audio').listeners.get('click')();
  assert.equal(get('plan').value, before);
  dispose();
});

test('動画編集画面は素材未選択で保存を無効にし切り抜き欄を閉じる', () => {
  const listeners = new Set();
  const elements = Object.fromEntries(['form', 'select', 'refresh', 'source', 'submit', 'cancel', 'reveal', 'crop', 'crop-fields',
    'status', 'start', 'end', 'speed', 'x', 'y', 'width', 'height'].map(key => ['#video-edit-' + key, {
      addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn)
    }]));
  const ui = connectVideoEditing({ document: { querySelector: key => elements[key] }, api: {}, format: key => key });
  assert.equal(elements['#video-edit-submit'].disabled, true);
  assert.equal(elements['#video-edit-crop-fields'].hidden, true);
  assert.equal(elements['#video-edit-width'].disabled, true);
  ui.dispose(); assert.equal(listeners.size, 0);
});

test('字幕原稿は選択動画の編集後の尺に配分し、不正時は既存の字幕を保持する', async () => {
  const names = ['form', 'select', 'refresh', 'source', 'submit', 'cancel', 'reveal', 'crop', 'crop-fields', 'status',
    'start', 'end', 'speed', 'x', 'y', 'width', 'height', 'subtitles', 'subtitle-script', 'subtitle-generate'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
    dispatchEvent() {}, replaceChildren(...items) { this.value = items[0]?.value ?? ''; } }]));
  const get = name => elements.get(name);
  const ui = connectVideoEditing({ document: { querySelector: key => get(key.replace('#video-edit-', '')), createElement: () => ({}) },
    api: { list: async (...args) => ({ records: await (async () => [{ id: 'video', name: 'Video', streams: [{ codec_type: 'video', width: 640, height: 360, duration: 12 }] }])(...args), nextOffset: null }) },
    format: key => key });
  await get('refresh').listeners.get('click')();
  get('start').value = '2'; get('end').value = '10'; get('speed').value = '2';
  get('subtitle-script').value = '一\n二'; get('subtitle-script').listeners.get('input')();
  assert.equal(get('subtitle-generate').disabled, false);
  get('subtitle-generate').listeners.get('click')();
  assert.match(get('subtitles').value, /00:00:02,000 --> 00:00:04,000/u);
  const previous = get('subtitles').value;
  get('subtitle-script').value = '<invalid>';
  get('subtitle-generate').listeners.get('click')();
  assert.equal(get('subtitles').value, previous);
  assert.equal(get('status').textContent, 'gui_video_edit_subtitles_invalid');
  ui.dispose();
});

test('動画の編集条件は参照できる派生元にだけ復元する', async () => {
  const names = ['form', 'select', 'refresh', 'source', 'submit', 'cancel', 'reveal', 'crop', 'crop-fields',
    'status', 'start', 'end', 'speed', 'x', 'y', 'width', 'height', 'reuse', 'subtitles', 'use-ranges', 'ranges', 'range-fields'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...items) { this.value = items[0]?.value ?? ''; } }]));
  const get = name => elements.get(name);
  const parent = { id: 'parent', name: 'Original' };
  const child = { id: 'child', name: 'Edited', parent, edit: { start: 2, end: 7, speed: 2, crop: { x: 0, y: 2, width: 4, height: 6 },
    subtitles: [{ start: 0, end: 1, text: '字幕' }] } };
  let submitted;
  const ui = connectVideoEditing({ document: { querySelector: key => elements.get(key.replace('#video-edit-', '')), createElement: () => ({}) },
    api: { list: async (...args) => ({ records: await (async () => [parent, child])(...args), nextOffset: null }), run: async request => { submitted = request; return null; } }, format: key => key });
  await get('refresh').listeners.get('click')();
  get('source').value = 'child'; get('source').listeners.get('change')();
  assert.equal(get('reuse').disabled, false);
  get('reuse').listeners.get('click')();
  assert.equal(get('source').value, 'parent'); assert.equal(get('start').value, '2');
  assert.equal(get('end').value, '7'); assert.equal(get('speed').value, '2');
  assert.equal(get('crop').checked, true); assert.equal(get('height').value, '6');
  assert.match(get('subtitles').value, /00:00:00,000 --> 00:00:01,000\n字幕/u);
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(submitted.edit.subtitles, child.edit.subtitles);
  submitted = null; get('subtitles').value = 'invalid';
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(submitted, null); assert.equal(get('status').textContent, 'gui_video_edit_subtitles_invalid');
  get('subtitles').value = ''; get('use-ranges').checked = true; get('ranges').value = '2-3\n0-1';
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(submitted.edit.ranges, [{ start: 2, end: 3 }, { start: 0, end: 1 }]);
  assert.equal(submitted.edit.start, undefined);
  ui.dispose();
});

test('楽曲画面は指定条件と歌唱楽譜を明示操作で送る', async () => {
  const { get, document } = syntheticControls('#music-', ['form', 'status', 'prompt', 'duration', 'bpm', 'key', 'mode', 'style',
    'seed', 'volume', 'loop', 'stems', 'part', 'vocal', 'score', 'singer', 'decoder', 'styles', 'cancel', 'submit']);
  let request;
  const dispose = connectMusic({ document, format: x => x, api: { generate: async x => { request = x; return {}; },
    styles: async () => [], cancel() {} } });
  get('part').value = 'mix';
  for (const [key, value] of Object.entries({ prompt: 'test', duration: '4', bpm: '100', key: '60', mode: 'major', style: 'ambient',
    seed: '1', volume: '0.5', score: '[{"key":60,"frame_length":45,"lyric":"ド"}]', singer: '1', decoder: '2' })) get(key).value = value;
  get('vocal').checked = true;
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(request.music.duration, 4); assert.equal(request.vocal.singer, 1);
  assert.equal(request.vocal.notes[0].lyric, 'ド'); dispose(); assert.equal(get('form').listeners.size, 0);
});

test('楽曲パートの再利用は選択パートを復元して歌唱を無効にする', async () => {
  const { get, document } = syntheticControls('#music-', ['form', 'status', 'prompt', 'duration', 'bpm', 'key', 'mode', 'style',
    'seed', 'volume', 'loop', 'stems', 'part', 'vocal', 'score', 'singer', 'decoder', 'styles', 'cancel', 'submit']);
  let request;
  const dispose = connectMusic({ document, format: x => x, api: { generate: async x => { request = x; return {}; }, styles: async () => [], cancel() {} } });
  get('prompt').focus = () => {};
  dispose.restoreRecipe({ kind: 'music', stem: 'bass', settings: { prompt: 'sample', duration: 4, bpm: 100, key: 60,
    mode: 'major', style: 'ambient', seed: 1, volume: 0.5, loop: false, vocal: null } });
  assert.equal(get('part').value, 'bass'); assert.equal(get('vocal').disabled, true); assert.equal(get('stems').checked, true);
  await get('form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(request.part, 'bass'); assert.equal(request.vocal, null); dispose();
});

test('絵コンテ画面は選択素材を追加し準備結果を合成画面へ反映する', async () => {
  const { get, document } = syntheticControls('#media-composition-',
    ['storyboard', 'manuscript', 'manuscript-seconds', 'manuscript-backend', 'manuscript-speaker', 'draft', 'story-prompt', 'generate-scene', 'generate-remaining', 'story-scene', 'prepare', 'load', 'source', 'duration', 'start', 'gain', 'scene', 'scene-number', 'replace-scene', 'audio-number', 'replace-audio', 'audio', 'subtitles', 'plan', 'run', 'cancel', 'status']);
  const image = { kind: 'image', id: 'sample', sha256: 'a'.repeat(64), label: 'Sample' };
  let request;
  const dispose = connectMediaComposition({ document, format: key => key, api: {
    list: async () => [image], run: async () => true, cancel() {},
    prepare: async value => { request = value; return { width: 640, height: 360, scenes: [], audio: [],
      subtitles: [{ start: 0, end: 1, text: '字幕' }] }; }
  } });
  get('storyboard').value = '{"width":640,"height":360,"scenes":[]}';
  get('duration').value = '1'; get('start').value = '1';
  await get('load').listeners.get('click')();
  get('story-scene').listeners.get('click')();
  get('story-scene').listeners.get('click')();
  assert.equal(JSON.parse(get('storyboard').value).scenes[1].start, 0);
  await get('prepare').listeners.get('click')();
  assert.equal(request.script.scenes[0].source.id, image.id);
  assert.match(get('subtitles').value, /字幕/u);
  dispose();
});

test('原稿から場面を追加し説明と選択素材を順に割り当てる', async () => {
  const { get, document } = syntheticControls('#media-composition-',
    ['storyboard', 'manuscript', 'manuscript-seconds', 'manuscript-backend', 'manuscript-speaker', 'draft', 'story-prompt', 'generate-scene', 'generate-remaining', 'story-scene', 'prepare', 'load', 'source', 'duration', 'start', 'gain', 'scene', 'scene-number', 'replace-scene', 'audio-number', 'replace-audio', 'audio', 'subtitles', 'plan', 'run', 'cancel', 'status']);
  let promptValue, focused = false, request;
  const prompt = { value: '', dispatchEvent() { promptValue = this.value; }, focus() { focused = true; } };
  const query = document.querySelector;
  document.querySelector = key => key === '#generated-image-prompt' ? prompt : query(key);
  const image = { kind: 'image', id: 'sample', sha256: 'a'.repeat(64) };
  const dispose = connectMediaComposition({ document, format: key => key, api: {
    list: async () => [image], run: async () => true, cancel() {}, prepare: async value => { request = value; return null; }
  } });
  get('storyboard').value = '{"width":640,"height":360,"scenes":[]}';
  get('manuscript').value = '映像：港\nナレーション：出航します。\n\n帰港します。';
  get('manuscript-seconds').value = '30'; get('manuscript-backend').value = 'windows';
  get('manuscript-speaker').value = '3'; get('start').value = '0';
  get('draft').listeners.get('click')();
  assert.equal(JSON.parse(get('storyboard').value).scenes.length, 2);
  get('story-prompt').listeners.get('click')(); assert.equal(promptValue, '港'); assert.equal(focused, true);
  prompt.value = 'Existing prompt'; focused = false;
  get('story-prompt').listeners.get('click')(); assert.equal(prompt.value, 'Existing prompt'); assert.equal(focused, false);
  await get('load').listeners.get('click')();
  get('story-scene').listeners.get('click')();
  await get('prepare').listeners.get('click')();
  assert.equal(request.script.scenes[0].source.id, image.id);
  assert.equal(request.script.scenes[0].narration.text, '出航します。');
  assert.equal(request.script.scenes[0].narration.backend, 'windows');
  assert.equal(request.script.scenes[1].source, null);
  dispose();
});

test('場面画像は確認済み生成結果だけを変更されていない絵コンテに割り当てる', async () => {
  const { get, document } = syntheticControls('#media-composition-',
    ['storyboard', 'manuscript', 'manuscript-seconds', 'manuscript-backend', 'manuscript-speaker', 'draft', 'story-prompt', 'generate-scene', 'generate-remaining', 'story-scene', 'prepare', 'load', 'source', 'duration', 'start', 'gain', 'scene', 'scene-number', 'replace-scene', 'audio-number', 'replace-audio', 'audio', 'subtitles', 'plan', 'run', 'cancel', 'status']);
  const image = { kind: 'image', id: 'sample', sha256: 'a'.repeat(64), label: 'Sample' };
  let request, change = false, cancelled = false;
  const dispose = connectMediaComposition({ document, format: key => key, createOperationId: () => 'operation',
    getSceneRequest: prompt => ({ prompt }), cancelScene: async () => {},
    generateScene: async input => { request = input; if (change) get('storyboard').value += ' '; return { cancelled, result: { id: image.id } }; },
    api: { list: async () => [image], run: async () => true, cancel() {}, prepare: async () => null } });
  const original = JSON.stringify({ width: 640, height: 360, scenes: [{ source: null, description: '港', duration: 2 }] });
  get('storyboard').value = original;
  await get('generate-scene').listeners.get('click')();
  assert.deepEqual(request, { id: 'operation', request: { prompt: '港' } });
  assert.deepEqual(JSON.parse(get('storyboard').value).scenes[0].source, { kind: 'image', id: image.id, sha256: image.sha256 });
  change = true; get('storyboard').value = original;
  await get('generate-scene').listeners.get('click')();
  assert.equal(get('storyboard').value, original + ' ');
  assert.equal(get('status').textContent, 'gui_storyboard_generated_unassigned');
  change = false; cancelled = true; get('storyboard').value = original;
  await get('generate-scene').listeners.get('click')();
  assert.equal(get('storyboard').value, original);
  dispose();
});

test('未割当場面を順に生成し、取消時は割当済み場面を保持する', async () => {
  const { get, document } = syntheticControls('#media-composition-',
    ['storyboard', 'manuscript', 'manuscript-seconds', 'manuscript-backend', 'manuscript-speaker', 'draft', 'story-prompt', 'generate-scene', 'generate-remaining', 'story-scene', 'prepare', 'load', 'source', 'duration', 'start', 'gain', 'scene', 'scene-number', 'replace-scene', 'audio-number', 'replace-audio', 'audio', 'subtitles', 'plan', 'run', 'cancel', 'status']);
  const images = [1, 2, 3, 4].map(n => ({ kind: 'image', id: 'image-' + n, sha256: String(n).repeat(64), label: 'sample' }));
  let calls = 0, release, secondStarted, cancelledId;
  const second = new Promise(resolve => { secondStarted = resolve; });
  const dispose = connectMediaComposition({ document, format: key => key, createOperationId: () => 'operation-' + calls,
    getSceneRequest: prompt => ({ prompt }), cancelScene: async id => { cancelledId = id; },
    generateScene: async () => {
      const index = calls++;
      if (index === 1) { secondStarted(); await new Promise(resolve => { release = resolve; }); }
      return { cancelled: false, result: { id: images[index].id } };
    }, api: { list: async () => images, run: async () => true, cancel() {}, prepare: async () => null } });
  get('storyboard').value = JSON.stringify({ scenes: ['港', '森', '空'].map(description => ({ source: null, description, duration: 2 })) });
  const operation = get('generate-remaining').listeners.get('click')();
  await second;
  get('cancel').listeners.get('click')(); release(); await operation;
  const scenes = JSON.parse(get('storyboard').value).scenes;
  assert.equal(scenes[0].source.id, 'image-1');
  assert.equal(scenes[1].source, null); assert.equal(scenes[2].source, null);
  assert.equal(calls, 2); assert.equal(cancelledId, 'operation-1');
  await get('generate-remaining').listeners.get('click')();
  assert.deepEqual(JSON.parse(get('storyboard').value).scenes.map(scene => scene.source.id), ['image-1', 'image-3', 'image-4']);
  dispose();
});
