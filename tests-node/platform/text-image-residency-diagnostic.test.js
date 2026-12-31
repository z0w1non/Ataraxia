import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('常駐診断は明示実行と期限、既存資産の読取と所有プロセスの解放を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-text-image-residency.js', import.meta.url), 'utf8');
  for (const guard of ["'--run-local'", "'--run-legacy-intent'", "'--run-resident'", 'AbortSignal.timeout(900000)',
    'fetchImpl: forbidden', 'authorize: forbidden', 'await manager?.close()', 'await backend.stop()', 'isolated.cleanup()']) {
    assert.ok(source.includes(guard), guard);
  }
  assert.match(source, /local_backend !== 'llama-cpp'/u);
  assert.match(source, /127\.0\.0\.1/u);
});
