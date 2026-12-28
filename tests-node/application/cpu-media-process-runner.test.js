import test from 'node:test';
import assert from 'node:assert/strict';
import { createCpuMediaProcessRunner } from '../../src/composition/cpu-media-process-runner.js';

test('媒体 CPU 枠は実行中の処理を数え、失敗と取消の後に解放する', async () => {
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
  await assert.rejects(run('ffprobe', []), { code: 'MEDIA_DEVICE_BUSY', reason: 'cpu' });
  finish();
  assert.equal(await first, 'done');
  await assert.rejects(run('ffmpeg', ['fail']), /failed/u);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(run('ffmpeg', [], { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(await run('ffprobe', []), 'done');
  assert.equal(calls.length, 3);
});
