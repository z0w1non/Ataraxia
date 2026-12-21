import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPackageTimestamp, packageWithLockedOutputFallback } from '../../src/platform/electron-package-fallback.js';

test('配布先の時刻は年月日時分秒を指定形式で表す', () => {
  assert.equal(formatPackageTimestamp(new Date(2026, 0, 2, 3, 4, 5)), '202601020304_05');
});

test('使用中の標準出力だけを別の保存先で再試行する', async () => {
  const calls = [];
  const busy = Object.assign(new Error('busy'), { code: 'EBUSY' });
  const result = await packageWithLockedOutputFallback({
    enabled: true, packageStandard: async () => { throw busy; },
    packageSeparate: async () => { calls.push('separate'); return ['separate']; },
  });
  assert.deepEqual(result, ['separate']);
  assert.deepEqual(calls, ['separate']);
  for (const [enabled, code] of [[false, 'EBUSY'], [true, 'EACCES']]) {
    await assert.rejects(packageWithLockedOutputFallback({
      enabled, packageStandard: async () => { throw Object.assign(new Error(code), { code }); },
      packageSeparate: async () => { throw new Error('unexpected retry'); },
    }), { code });
  }
});
