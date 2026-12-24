import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('Node 22 runnerは失敗test名を証拠整理前に短く報告する', async () => {
  const source = await readFile(new URL('../run-test-and-prune.js', import.meta.url), 'utf8');
  assert.match(source, /summarizeTapFailures/u);
  assert.match(source, /NODE_SUITE_FAILURES/u);
  assert.match(source, /NODE_SUITE_FAILURES[\s\S]*?prune-evidence\.js/u);
  assert.doesNotMatch(source, /capture\(stream, chunks, destination\)[\s\S]{0,300}destination\.write\(chunk\)/u,
    '大量の個別TAP結果を端末へ流さず、完全な出力は一時証拠に保管してください');
});

test('Electron同梱Node runnerは失敗batch名を報告し、生TAP本文を端末へ流さない', async () => {
  const source = await readFile(new URL('../run-electron-node-suite.js', import.meta.url), 'utf8');
  assert.match(source, /summarizeTapFailures/u);
  assert.match(source, /ELECTRON_NODE_BATCH_FAILURES/u);
  assert.doesNotMatch(source, /process\.stderr\.write\(output\)/u);
});

test('終了未確認のテスト実行は所有領域の清掃や証跡保存をせず125を返す', () => {
  const entry = new URL('../run-test-and-prune.js', import.meta.url);
  const dataUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
  const runner = dataUrl(`export function createSmokeChildRunner() { return async () => {
    process.stdout.write('SYNTHETIC_CHILD\\n'); return { code: 125, timedOut: false };
  }; }`);
  const environment = dataUrl(`export function createTestUserDataEnvironment() { return {
    root: 'synthetic', env: {}, cleanup() { throw new Error('unexpected cleanup'); }
  }; }`);
  const hook = dataUrl(`import { registerHooks } from 'node:module';
    registerHooks({ resolve(specifier, context, nextResolve) {
      if (specifier === './smoke-child-runner.js') return { url: ${JSON.stringify(runner)}, shortCircuit: true };
      if (specifier === './test-infrastructure/test-user-data-environment.js') return { url: ${JSON.stringify(environment)}, shortCircuit: true };
      return nextResolve(specifier, context);
    } });`);
  const env = { ...process.env, NODE_OPTIONS: '' };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [`--import=${hook}`, fileURLToPath(entry), '--suite', 'all', '--defer-prune'],
    { encoding: 'utf8', env, timeout: 10000 });
  assert.equal(result.status, 125, result.stderr);
  assert.equal(result.stdout.match(/SYNTHETIC_CHILD/gu)?.length, 1);
  assert.doesNotMatch(result.stdout, /NODE_SUITE_EVIDENCE|NODE_SUITE_RESULT/u);
  assert.match(result.stderr, /終了未確認/u);
  assert.doesNotMatch(result.stderr, /unexpected cleanup/u);
});

test('時間分布の記録失敗は通常テストと表示スモークの成功扱いにしない', async () => {
  const [regular, visible, hidden] = await Promise.all([
    readFile(new URL('../run-test-and-prune.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.match(regular, /const performanceRecordId = await savePerformanceRecord\([\s\S]*?if \(!performanceRecordId\) evidenceExitCode = 1;/u);
  assert.match(regular, /testExitCode !== 0 \? testExitCode : evidenceExitCode !== 0/u);
  assert.match(visible, /const performanceRecordId = await savePerformanceRecord\([\s\S]*?if \(!performanceRecordId\) process\.exitCode = 1;/u);
  assert.match(hidden, /if \(!recordId && observationStatus === 'passed'\) process\.exitCode = 1;/u);
});

test('Electron Node実行器は版確認・バッチ・証跡整理の終了未確認で所有領域を保持する', () => {
  const dataUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
  const runner = dataUrl(`import { EventEmitter } from 'node:events'; export function createSmokeChildRunner() { return async (_executable, args, options) => {
    const phase = args[0] === '-p' ? 'version' : args[0]?.endsWith('prune-evidence.js') ? 'prune' : 'batch';
    if (phase === process.env.SYNTHETIC_FAILURE_CALL) throw Object.assign(new Error('synthetic'),
      { code: 'PROCESS_TREE_TERMINATION_UNCONFIRMED' });
    if (options.onSpawn) { const child = { stdout: new EventEmitter(), stderr: new EventEmitter() }; options.onSpawn(child);
      child.stdout.emit('data', Buffer.from(phase === 'version' ? '24.23.0' : '# tests 1\\n# pass 1\\n# fail 0\\n# skipped 0\\n')); }
    return { code: 0, elapsedMs: 1, timedOut: false };
  }; }`);
  const environment = dataUrl(`export function createTestUserDataEnvironment() { return {
    root: 'synthetic', env: {}, cleanup() { process.stdout.write('UNEXPECTED_CLEANUP\\n'); }
  }; }`);
  const fs = dataUrl(`export * from 'node:fs/promises'; export async function writeFile() { process.stdout.write('EVIDENCE_WRITTEN\\n'); }`);
  const entry = new URL('../run-electron-node-suite.js', import.meta.url);
  const hook = dataUrl(`import { registerHooks } from 'node:module'; registerHooks({ resolve(specifier, context, nextResolve) {
    if (specifier === './smoke-child-runner.js') return { url: ${JSON.stringify(runner)}, shortCircuit: true };
    if (specifier === './test-infrastructure/test-user-data-environment.js') return { url: ${JSON.stringify(environment)}, shortCircuit: true };
    if (specifier === 'node:fs/promises' && context.parentURL === ${JSON.stringify(entry.href)}) return { url: ${JSON.stringify(fs)}, shortCircuit: true };
    return nextResolve(specifier, context);
  } });`);
  for (const call of ['version', 'batch', 'prune']) {
    const env = { ...process.env, NODE_OPTIONS: '', SYNTHETIC_FAILURE_CALL: call };
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, [`--import=${hook}`, fileURLToPath(entry)], { encoding: 'utf8', env, timeout: 15000 });
    assert.equal(result.status, 125, result.stderr);
    assert.doesNotMatch(result.stdout, /UNEXPECTED_CLEANUP/u);
    assert.equal(result.stdout.includes('EVIDENCE_WRITTEN'), call === 'prune');
    assert.match(result.stderr, /テスト領域を保持/u);
  }
});
