import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the local smoke wrapper has finite per-lane deadlines and terminates child process trees', async () => {
  const [wrapper, runner] = await Promise.all([
    readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8'),
    readFile(new URL('../smoke-child-runner.js', import.meta.url), 'utf8'),
  ]);
  assert.match(wrapper, /DEFAULT_SMOKE_TIMEOUT_MS\s*=\s*15_000/u);
  const harness = JSON.parse(await readConfigurationSection('agent_harness'));
  const commandDeadline = Number(/COMMAND_RUNNER_SMOKE_TIMEOUT_MS\s*=\s*([\d_]+)/u.exec(wrapper)?.[1].replaceAll('_', ''));
  const projectDeadline = harness.allowed_commands.find(({ id }) => id === 'run_project_tests').timeout_seconds * 1000;
  assert.ok(commandDeadline > projectDeadline + 1000, '全テストとプロセス終了検査を待つ期限を使う');
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  const commandStep = /- name: Run approved command process integration([\s\S]*?)(?=\n      - name:)/u.exec(workflow)?.[1];
  const stepMinutes = Number(/timeout-minutes:\s*(\d+)/u.exec(commandStep ?? '')?.[1]);
  assert.ok(stepMinutes * 60_000 > commandDeadline + 2500, 'CIの期限は検査と証拠回収を待つ');
  const hiddenRunner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  const hiddenDeadline = Number(/timeoutMs:\s*([\d_]+)/u.exec(hiddenRunner)?.[1].replaceAll('_', ''));
  const visibleRunner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  const visibleDeadline = Number(/guiSmokeOverallTimeoutMs\s*=\s*([\d_]+)/u.exec(visibleRunner)?.[1].replaceAll('_', ''));
  assert.ok(hiddenDeadline >= visibleDeadline, '非表示UIの全操作にも表示UIと同等以上の実行時間を確保する。');
  const hiddenWrapper = /scriptName === 'run-electron-hidden-ui-smoke.js' \? ([\d_]+)/u.exec(wrapper);
  assert.ok(Number(hiddenWrapper?.[1].replaceAll('_', '')) > hiddenDeadline + 2500, '非表示GUIの外側期限は実行と所有領域の清掃を待つ');
  assert.match(wrapper, /scriptName\s*===\s*'run-command-runner-smoke\.js'\s*\?\s*COMMAND_RUNNER_SMOKE_TIMEOUT_MS/u,
    '長時間のcommand runner smokeだけ専用期限へ分離してください');
  assert.match(wrapper, /PACKAGED_SMOKE_TIMEOUT_MS\s*=\s*360_000/u,
    '配布GUI検査とパッケージ作成・清掃の期限を確保してください');
  assert.match(wrapper, /GUI_SMOKE_TIMEOUT_MS\s*=\s*270_000/u,
    '内部GUI期限にcleanup時間を加えた外側期限を使ってください');
  assert.match(wrapper, /PRUNE_TIMEOUT_MS\s*=\s*2_500/u,
    '実測1,739 msの証拠整理を完了できる2.5秒上限を使ってください');
  assert.match(wrapper, /timeoutMs/u);
  assert.match(wrapper, /SMOKE_LANE_TIMING:[\s\S]{0,150}elapsed_ms:\s*result\.elapsedMs/u,
    '各laneは実経過時間・上限・timeout結果を機械読取可能に表示してください');
  assert.match(wrapper, /EVIDENCE_PRUNE_TIMING:[\s\S]{0,160}elapsed_ms:\s*pruneResult\.elapsedMs/u,
    '証拠回収処理も実経過時間と上限を計測してください');
  assert.match(runner, /createProcessTreeTerminator/u);
  assert.match(runner, /detached:\s*platform\s*!==\s*'win32'/u);
  assert.match(wrapper, /timed out after/u);
});
