import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('直接回答実測入口は指定モデルと所有接続、時間と依頼数の上限を要求する', async () => {
  const source = await readFile('scripts/verify-approved-direct-report.js', 'utf8');
  for (const pattern of [/--evaluate-direct-report/u, /--retry-gemma-greeting/u, /360000/u, /180000/u,
    /readModelStorageDirectory/u, /createKoboldCppPortOwnershipInspector/u, /createLocalModelTokenCountAdapter/u,
    /127\.0\.0\.1/u, /\+\+calls > 9/u, /stopProcess\(child\)/u]) assert.match(source, pattern);
  assert.doesNotMatch(source, /https:\/\//u);
});

test('Core実測入口は固定モデルと期限、所有接続を要求する', async () => {
  const source = await readFile('scripts/verify-approved-core-settings.js', 'utf8');
  for (const pattern of [/--run-approved-core/u, /10800000/u, /readModelStorageDirectory/u, /createKoboldCppPortOwnershipInspector/u,
    /127\.0\.0\.1/u, /onCoreParameterResolution/u]) assert.match(source, pattern);
  assert.doesNotMatch(source, /https:\/\//u);
});

test('VOICEVOX取得入口は明示実行と固定資産だけを許可する', async () => {
  const source = await readFile('scripts/install-approved-voicevox.js', 'utf8');
  assert.match(source, /--install-approved-voicevox/u);
  assert.match(source, /asset\.id === 'voicevox-cpu'/u);
  assert.match(source, /createManagedAssetRuntime/u);
});
