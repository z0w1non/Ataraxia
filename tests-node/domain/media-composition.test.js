import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMediaComposition } from '../../src/domain/media-composition.js';
import { createMediaCompositionApplication } from '../../src/application/media-composition.js';
import { reconcileMediaGoal } from '../../src/domain/media-goal.js';

const ref = (kind, last) => ({ kind, id: '12345678-1234-4234-8234-123456789ab' + last, sha256: last.repeat(64) });
const image = ref('image', 'a'), video = ref('video', 'b'), audio = ref('audio', 'c');
const plan = () => ({ width: 1280, height: 720, scenes: [{ source: image, duration: 10 },
  { source: video, start: 1, duration: 20 }], audio: [{ source: audio, start: 0, gain: 0.5 }],
  subtitles: [{ start: 0, end: 30, text: '合成字幕' }] });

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
