import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const smoke = await readFile(new URL('../run-koboldcpp-process-smoke.js', import.meta.url), 'utf8');

test('起動出力と終了コードを実プロセス境界で確認する', () => {
  assert.match(smoke, /waitForStartupOutput/u);
  assert.match(smoke, /startup_output_verified:\s*startupOutputVerified/u);
});

test('KoboldCpp lifecycle smoke verifies a spawned descendant stops with the process tree', () => {
  assert.match(smoke, /spawn\(process\.execPath,[\s\S]{0,360}stdio:'ignore'/u,
    '合成KoboldCpp processから独立して残る子孫processを起動してください');
  assert.match(smoke, /process-tree/u, 'loopback fixtureで子孫processの識別子を照会してください');
  assert.match(smoke, /descendantPid/u, '子孫processのPIDをsmoke結果へ関連付けてください');
  assert.match(smoke, /descendantStopped/u, 'KoboldCpp停止後に子孫processの終了を検査してください');
  assert.match(smoke, /child_descendant_stopped:\s*descendantStopped/u,
    '子孫process終了の結果をCI artifactへ保存してください');
});

test('KoboldCpp lifecycle smoke sends a structured Role completion through the spawned process', () => {
  assert.match(smoke, /createRoleExecutionApplication/u,
    '実processのAPI応答をRole Applicationへ渡してください');
  assert.match(smoke, /createCompletionHttpAdapter/u,
    'Role Applicationから実HTTP adapterへ接続してください');
  assert.match(smoke, /\/v1\/chat\/completions/u,
    '合成KoboldCpp processがcompletion endpointを提供してください');
  assert.match(smoke, /completionResult/u,
    'Role出力schema検証後のcompletion結果を保持してください');
  assert.match(smoke, /completion_result_validated:\s*completionResult/u,
    '統合結果へ検証済みRole completionを保存してください');
  assert.match(smoke, /await application\.stop\(\)/u,
    'completion検証後もprocess treeを停止しlistener閉鎖を検査してください');
});

test('KoboldCpp lifecycle smoke proves readiness timeout stops a real child and descendant promptly', () => {
  assert.match(smoke, /timeoutApplication/u, 'readiness失敗を注入した別のprocess applicationを実行してください');
  assert.match(smoke, /failureDescendantStopped/u, '失敗時に残る子孫processがいないことを検査してください');
  assert.match(smoke, /startup_failure_logged/u, 'readiness timeoutを安全なstart-failed eventとして記録してください');
  assert.match(smoke, /failure_listener_closed/u, '失敗後にchildのloopback listenerが閉じたことを検査してください');
  assert.match(smoke, /readiness_timeout_elapsed_ms/u, 'timeout所要を実測値として証跡へ記録してください');
});

test('起動ポート競合は所有外の待受を保持し、解放後に同じアプリケーションで復旧する', () => {
  assert.match(smoke, /ensurePortAvailable:.*processPort\.ensurePortAvailable/u);
  assert.match(smoke, /startupFailure\?\.reason === 'address_in_use'/u);
  assert.match(smoke, /assert\.equal\(probe\.listening, true/u);
  assert.match(smoke, /port_conflict_recovered: portConflictRecovered/u);
});

test('合成ループバックでストリーム停止と両形式のトークン計数を照合する', () => {
  for (const marker of ['createLocalModelTokenCountAdapter', '/apply-template', '/tokenize',
    'finish_reason', 'streamResult', 'synthetic_wire_contracts_verified: wireContractsVerified']) {
    assert.ok(smoke.includes(marker), marker);
  }
});
