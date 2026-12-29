import test from 'node:test';
import assert from 'node:assert/strict';
import { createCpuMediaProcessRunner } from '../../src/composition/cpu-media-process-runner.js';

test('メディア CPU 枠は実行中の処理を数え、失敗と取消の後に解放する', async () => {
  let finish, entered;
  const started = new Promise(resolve => { entered = resolve; });
  const hold = new Promise(resolve => { finish = resolve; });
  const calls = [];
  const run = createCpuMediaProcessRunner({
    observe: () => ({ freeRam: 1024 ** 3, cpuSlots: 1, gpus: [] }),
    async run(file, args, options) {
      calls.push([file, args, options]);
      if (args[0] === 'hold') { entered(); await hold; }
      if (args[0] === 'fail') throw new Error('failed');
      return 'done';
    }
  });
  const first = run('ffmpeg', ['hold']);
  await started;
  const controller = new AbortController();
  const waiting = run('ffprobe', ['cancelled'], { signal: controller.signal });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1);
  controller.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
  const next = run('ffprobe', ['next']);
  finish();
  assert.equal(await first, 'done');
  assert.equal(await next, 'done');
  await assert.rejects(run('ffmpeg', ['fail']), /failed/u);
  await assert.rejects(run('ffmpeg', [], { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(await run('ffprobe', []), 'done');
  assert.equal(calls.length, 4);
});

test('外部のRAM不足は予約解放を待たずに拒否する', async () => {
  const run = createCpuMediaProcessRunner({ observe: () => ({ freeRam: 0, cpuSlots: 1, gpus: [] }),
    run: async () => { throw Error('must not run'); } });
  await assert.rejects(run('ffmpeg', []), { code: 'MEDIA_DEVICE_BUSY', reason: 'ram' });
});

test('実行失敗でも待機中のCPU処理を再開する', async () => {
  let rejectFirst, enter;
  const entered = new Promise(resolve => { enter = resolve; });
  const run = createCpuMediaProcessRunner({ observe: () => ({ freeRam: 1024 ** 3, cpuSlots: 1, gpus: [] }),
    async run(_file, args) {
      if (args[0] === 'first') {
        enter(); await new Promise((_resolve, reject) => { rejectFirst = reject; });
      }
      return args[0];
    } });
  const first = run('ffmpeg', ['first']);
  const failed = assert.rejects(first, /failed/u);
  await entered;
  const second = run('ffprobe', ['second']);
  await new Promise(resolve => setImmediate(resolve));
  rejectFirst(Error('failed'));
  await failed;
  assert.equal(await second, 'second');
});
