import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('GPU 実測の入口は明示実行と固定の読み取り照会に限定する', async () => {
  const script = await readFile(new URL('../../scripts/verify-local-media-capacity.js', import.meta.url), 'utf8');
  assert.ok(script.includes('--nvidia-query') && script.includes("process.platform !== 'win32'"));
  assert.ok(script.includes("'System32'") && script.includes('createApprovedNvidiaCapacityQuery'));
  assert.ok(script.includes('mediaGenerated: false') && script.includes('observations !== phases.length'));
});
