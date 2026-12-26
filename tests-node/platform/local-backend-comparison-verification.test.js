import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('実測入口は承認済み固定資産、直列実行、回数と時間の上限を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-local-backend-comparison.js', import.meta.url), 'utf8');
  assert.match(source, /--run-approved/u);
  assert.match(source, /calls >= 30/u);
  assert.match(source, /AbortSignal\.timeout\(3600000\)/u);
  assert.match(source, /127\.0\.0\.1/u);
  assert.match(source, /inspectPort/u);
  assert.match(source, /finally[\s\S]+stopProcess/u);
});

test('目標実測入口は残り回数と構造化応答の検証を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-local-goal-and-settings.js', import.meta.url), 'utf8');
  assert.match(source, /--remaining-approved-6/u);
  assert.match(source, /calls >= 6/u);
  assert.match(source, /validateSessionGoalControlOutput/u);
  assert.match(source, /finally[\s\S]+stopProcess/u);
});
