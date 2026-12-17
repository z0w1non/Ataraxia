import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the local smoke wrapper has finite per-lane deadlines and terminates child process trees', async () => {
  const [wrapper, runner] = await Promise.all([
    readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8'),
    readFile(new URL('../smoke-child-runner.js', import.meta.url), 'utf8'),
  ]);
  assert.match(wrapper, /DEFAULT_SMOKE_TIMEOUT_MS\s*=\s*15_000/u);
  assert.match(wrapper, /COMMAND_RUNNER_SMOKE_TIMEOUT_MS\s*=\s*20_000/u,
    '13.693秒のNode suite内包command smokeに実測余裕を加えた上限を使ってください');
  assert.match(wrapper, /scriptName\s*===\s*'run-command-runner-smoke\.js'\s*\?\s*COMMAND_RUNNER_SMOKE_TIMEOUT_MS/u,
    '長時間のcommand runner smokeだけ専用期限へ分離してください');
  assert.match(wrapper, /PACKAGED_SMOKE_TIMEOUT_MS\s*=\s*270_000/u,
    '95秒の最新package laneにpackaging・cleanupの変動余裕を加え、2分を上限にしてください');
  assert.match(wrapper, /GUI_SMOKE_TIMEOUT_MS\s*=\s*190_000/u,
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
