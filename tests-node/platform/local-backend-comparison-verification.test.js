import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('承認済み実測入口は固定資産、所有接続、永続台帳と回数制限を要求する', async () => {
  const [text, image] = await Promise.all(['verify-approved-text-evaluation', 'verify-approved-sdxl-generation']
    .map(name => readFile(new URL('../../scripts/' + name + '.js', import.meta.url), 'utf8')));
  for (const source of [text, image]) {
    assert.match(source, /open\(ledger, 'wx'\)/u);
    assert.match(source, /AbortSignal\.timeout|controller\.abort/u);
    assert.match(source, /finally[\s\S]+stop/u);
  }
  assert.match(text, /calls >= 60/u);
  assert.match(text, /127\.0\.0\.1/u);
  assert.match(text, /inspect\(\{ port, pid:/u);
  assert.match(text, /validateSessionGoalControlOutput/u);
  assert.match(image, /calls >= 3/u);
  assert.match(image, /COPYFILE_EXCL/u);
  assert.match(image, /await digest\(target\) !== expected/u);
});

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
  assert.match(source, /--completed-evidence-3/u);
  assert.match(source, /calls >= maxCalls/u);
  assert.match(source, /validateSessionGoalControlOutput/u);
  assert.match(source, /finally[\s\S]+stopProcess/u);
});
