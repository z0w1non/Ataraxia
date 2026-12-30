import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { negativeRoleCases } from '../../scripts/negative-role-quality-cases.js';

test('未測定課題の実測は固定資産と期限と所有接続を照合する', async () => {
  const source = await readFile(new URL('../../scripts/verify-unmeasured-role-cases.js', import.meta.url), 'utf8');
  assert.match(source, /open\(ledger, 'wx'\)/u);
  assert.match(source, /Date\.parse\('2026-12-27T16:54:41Z'\)/u);
  assert.match(source, /inspect\(\{ port, pid:/u);
  assert.match(source, /stopProcess/u);
  assert.match(source, /kind === 'positive' && \(round === 0 \|\| id === 'tester'\)\) continue/u);
  assert.match(source, /recorded\.has/u);
  assert.equal(Object.keys(negativeRoleCases).length, 24);
  for (const [prompt, patterns] of Object.values(negativeRoleCases)) {
    assert.ok(prompt.length > 0 && patterns.length > 0 && patterns.every(pattern => pattern instanceof RegExp));
  }
});

test('追加実測入口は承認上限と所有資産を照合する', async () => {
  const [image, edits, text, retry] = await Promise.all(['verify-approved-image-assets', 'verify-renewed-sdxl-edits',
    'verify-renewed-text-evaluation', 'verify-retry-invalid-role-pairs'].map(name =>
    readFile(new URL('../../scripts/' + name + '.js', import.meta.url), 'utf8')));
  for (const source of [image, edits, text, retry]) {
    assert.match(source, /open\(ledger, 'wx'\)/u);
    assert.match(source, /finally/u);
  }
  assert.match(image, /approvedControlnetId/u);
  assert.match(image, /deadline/u);
  assert.match(image, /verifyFile/u);
  assert.match(retry, /pairLimit = 30/u);
  assert.match(retry, /inspect\(\{ port, pid:/u);
  assert.match(retry, /stopProcess/u);
});

test('画像編集実測入口は固定資産、所有接続、台帳と承認上限を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-approved-sdxl-edits.js', import.meta.url), 'utf8');
  assert.match(source, /open\(ledger, 'wx'\)/u);
  assert.match(source, /--run-approved-3/u);
  assert.match(source, /--run-approved-12/u);
  assert.match(source, /calls >= limit/u);
  assert.match(source, /controller\.abort/u);
  assert.match(source, /install\.inspect/u);
  assert.match(source, /createManagedImageGeneration/u);
  assert.match(source, /sha256: asset\.sha256/u);
  assert.match(source, /workflowVersion: version/u);
  assert.match(source, /finally[\s\S]+manager\.close/u);
});

test('承認済み実測入口は固定資産、所有接続、永続台帳と回数制限を要求する', async () => {
  const [text, image] = await Promise.all(['verify-approved-text-evaluation', 'verify-approved-sdxl-generation']
    .map(name => readFile(new URL('../../scripts/' + name + '.js', import.meta.url), 'utf8')));
  for (const source of [text, image]) {
    assert.match(source, /open\(ledger, 'wx'\)/u);
    assert.match(source, /AbortSignal\.timeout|controller\.abort/u);
    assert.match(source, /finally[\s\S]+stop/u);
  }
  assert.match(text, /calls >= \(pairedRun \? pairLimit : candidateRun \? 96 : 60\)/u);
  assert.match(text, /pairLimit = remainingPairs \? remainingRolePairs\.length \* 6 : 54/u);
  assert.match(text, /--run-approved-remaining-role-pairs/u);
  assert.match(text, /--run-approved-paired-roles/u);
  assert.match(text, /original\.started \+ 10800000/u);
  assert.match(text, /deadline = started \+ 3600000/u);
  assert.match(text, /open\(ledger, 'wx'\)/u);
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
  assert.match(source, /AbortSignal\.timeout\(deadline - started\)/u);
  assert.match(source, /approvalStart \+ 10800000/u);
  assert.match(source, /--run-approved-workflows/u);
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

test('省メモリ実測入口は期限、所有台帳、資源照会と清掃を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-media-memory-comparison.js', import.meta.url), 'utf8');
  assert.match(source, /--approved/u);
  assert.match(source, /deadline - start > 20 \* 60_000/u);
  assert.match(source, /open\(ledger, 'wx'\)/u);
  assert.match(source, /signal\.throwIfAborted/u);
  assert.match(source, /install\.inspect/u);
  assert.match(source, /parseNvidiaCapacityQuery/u);
  assert.match(source, /finally[\s\S]+manager\.close[\s\S]+cleanOwned/u);
  assert.match(source, /realpath\(file\)/u);
});

test('共通指示実測は固定資産と承認期限、依頼上限、所有接続を照合する', async () => {
  const source = await readFile(new URL('../../scripts/evaluate-common-prompt-contract.js', import.meta.url), 'utf8');
  for (const pattern of [/approved-20min-12/u, /deadline/u, /inspect\(\{ port, pid:/u, /stopProcess/u, /fingerprint/u]) {
    assert.match(source, pattern);
  }
  assert.match(source, /calls >= 12/u);
});

test('Core複数シード評価は明示した期限・依頼上限・所有接続を要求し、監査は台帳を照合する', async () => {
  const [evaluate, audit] = await Promise.all(['evaluate-core-multiseed', 'audit-core-multiseed'].map(name =>
    readFile(new URL('../../scripts/' + name + '.js', import.meta.url), 'utf8')));
  for (const pattern of [/CORE_EVALUATION_DEADLINE_MS/u, /CORE_EVALUATION_MAX_CALLS/u, /totalCalls >= maxCalls/u,
    /setTimeout\(scheduleDeadline,/u, /remaining <= 0\) \{ abort\(\)/u, /inspect\(\{ port: currentPort\(\), pid:.*ownsPid/u, /stopProcess/u, /fingerprint/u]) assert.match(evaluate, pattern);
  assert.match(audit, /auditCoreMultiseed/u); assert.match(audit, /expected - rows.length/u);
});
