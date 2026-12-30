import test from 'node:test';
import { defaultMediaExportSettings, mediaExportArguments, validateMediaExportSettings } from '../../src/domain/media-export-settings.js';

test('媒体別の書き出し形式と品質を検証し安全なエンコーダー引数へ変換する', () => {
  for (const [kind, format, expected] of [
    ['image', 'jpeg', 'mjpeg'], ['image', 'webp', 'libwebp'], ['image', 'png', 'png'],
    ['video', 'mp4', 'libx264'], ['video', 'webm', 'libvpx-vp9'],
    ['audio', 'wav', 'pcm_s24le'], ['audio', 'mp3', 'libmp3lame'], ['music', 'flac', 'flac'],
  ]) {
    const settings = { ...defaultMediaExportSettings(kind), format, bitDepth: 24 };
    assert.ok(mediaExportArguments(kind, settings).includes(expected));
  }
  assert.ok(mediaExportArguments('video', { format: 'mp4', width: 1280, height: 720, fps: 30, quality: 90 })
    .includes('scale=1280:720'));
  for (const settings of [{ format: 'mp4' }, { quality: 101 }, { width: 128 }, { width: 65, height: 64 },
    { fps: 1000 }, { format: '../../x' }, { extra: '-y' }]) {
    assert.throws(() => validateMediaExportSettings('image', settings));
  }
});
import assert from 'node:assert/strict';
import { validateMediaComposition, replaceCompositionScene, replaceCompositionAudio } from '../../src/domain/media-composition.js';
import { createMediaCompositionApplication } from '../../src/application/media-composition.js';
import { reconcileMediaGoal } from '../../src/domain/media-goal.js';

const ref = (kind, last) => ({ kind, id: '12345678-1234-4234-8234-123456789ab' + last, sha256: last.repeat(64) });
const image = ref('image', 'a'), video = ref('video', 'b'), audio = ref('audio', 'c');
const plan = () => ({ width: 1280, height: 720, scenes: [{ source: image, duration: 10 },
  { source: video, start: 1, duration: 20 }], audio: [{ source: audio, start: 0, gain: 0.5 }],
  subtitles: [{ start: 0, end: 30, text: '合成字幕' }] });

test('音声差し替えは選択トラックの時刻と音量、他の素材を保持する', () => {
  const original = plan();
  const replacement = ref('audio', 'd');
  const updated = replaceCompositionAudio(original, 0, replacement);
  assert.deepEqual(updated.audio, [{ source: replacement, start: 0, gain: 0.5 }]);
  assert.deepEqual(updated.scenes, original.scenes.map(scene => ({ ...scene, start: scene.start ?? 0 })));
  assert.deepEqual(updated.subtitles, original.subtitles);
  assert.deepEqual(original, plan());
  for (const index of [-1, 1, 0.5, NaN]) assert.throws(() => replaceCompositionAudio(original, index, replacement));
  assert.throws(() => replaceCompositionAudio(original, 0, image));
});

test('選択場面だけを差し替え、尺と音声と字幕を保持する', () => {
  const original = plan();
  const updated = replaceCompositionScene(original, 1, image, 8);
  assert.deepEqual(updated.scenes, [{ source: image, start: 0, duration: 10 }, { source: image, start: 0, duration: 20 }]);
  assert.deepEqual(updated.audio, original.audio);
  assert.deepEqual(updated.subtitles, original.subtitles);
  assert.deepEqual(original, plan());
  assert.equal(replaceCompositionScene(original, 0, video, 2).scenes[0].start, 2);
  for (const index of [-1, 2, 0.5, NaN]) assert.throws(() => replaceCompositionScene(original, index, image));
  assert.throws(() => replaceCompositionScene(original, 0, audio));
  assert.throws(() => replaceCompositionScene(original, 0, video, -1));
});

test('30秒の合成は素材、時刻、寸法と字幕を検証する', () => {
  assert.equal(validateMediaComposition(plan()).duration, 30);
  for (const change of [
    p => { p.width = 1279; }, p => { p.scenes[0].start = 1; }, p => { p.scenes[0].source = audio; },
    p => { p.scenes[1].duration = 121; }, p => { p.audio[0].gain = 3; },
    p => { p.audio[0].start = 30; }, p => { p.subtitles[0].end = 31; },
    p => { p.scenes[0].path = 'outside'; }, p => { p.scenes[0].source = { ...image, id: '../file' }; }
  ]) { const value = plan(); change(value); assert.throws(() => validateMediaComposition(value)); }
});

test('合成は全素材を事前照合し、取消後は保存せず一時成果だけを解放する', async () => {
  const events = []; let revoked = false;
  const render = createMediaCompositionApplication({
    async readAuthorized(source) { events.push('read'); if (revoked) throw new Error('revoked'); return { sha256: source.sha256 }; },
    async compose() { events.push('compose'); revoked = true; return { operation: { file: 'owned' } }; },
    async save() { events.push('save'); return video; }, async release() { events.push('release'); }
  });
  await assert.rejects(render(plan()), /revoked/u);
  assert.deepEqual(events, ['read', 'read', 'read', 'compose', 'read', 'release']);
});

test('目標は依存、重複成果、停止、再試行予算を照合する', () => {
  const request = { prompt: 'synthetic' };
  const goal = { mode: 'active', maxJobs: 3, items: [
    { id: 'first', kind: 'image', request, dependsOn: [], jobId: 'job-a' },
    { id: 'second', kind: 'image', request, dependsOn: ['first'], jobId: 'job-b' },
    { id: 'third', kind: 'audio', request, dependsOn: ['second'] }
  ] };
  const jobs = ['job-a', 'job-b'].map(id => ({ id, status: 'completed', request, result: image }));
  let result = reconcileMediaGoal(goal, jobs, [image]);
  assert.deepEqual(result.entries.map(x => x.status), ['complete', 'unverified', 'blocked']);
  jobs[1].result = ref('image', 'b'); jobs[1].attempt = 2;
  result = reconcileMediaGoal(goal, jobs, [image, jobs[1].result]);
  assert.deepEqual(result.entries.map(x => x.status), ['complete', 'complete', 'budget']);
  goal.mode = 'stopped';
  assert.equal(reconcileMediaGoal(goal, jobs, [image, jobs[1].result]).entries[2].status, 'paused');
  goal.items[0].dependsOn = ['second']; assert.throws(() => reconcileMediaGoal(goal, jobs));
});

test('参照編集の依頼は検証済み依存画像の ID と一致する場合だけ完了する', () => {
  const first = { id: 'first', kind: 'image', dependsOn: [], request: { prompt: 'first' }, jobId: 'job-a' };
  const second = { id: 'second', kind: 'image', dependsOn: ['first'], referenceFrom: 'first',
    request: { prompt: 'second', parentId: null, edit: { mode: 'reference', denoise: 0.3 } }, jobId: 'job-b' };
  const goal = { mode: 'active', maxJobs: 2, items: [first, second] };
  const other = ref('image', 'b');
  const jobs = [{ id: 'job-a', status: 'completed', request: first.request, result: image },
    { id: 'job-b', status: 'completed', request: { ...second.request, parentId: image.id }, result: other }];
  assert.equal(reconcileMediaGoal(goal, jobs, [image, other]).complete, true);
  jobs[1].request.parentId = other.id;
  assert.equal(reconcileMediaGoal(goal, jobs, [image, other]).entries[1].status, 'unverified');
  assert.equal(reconcileMediaGoal(goal, jobs, [other]).entries[1].status, 'unverified');
});
