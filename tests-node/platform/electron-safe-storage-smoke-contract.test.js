import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);

test('Electron OS credential smoke is time-bounded, cross-platform, and retained only by the evidence policy', async () => {
  const [manifest, workflow, wrapper, runner, retention] = await Promise.all([
    readFile(new URL('package.json', root), 'utf8').then(JSON.parse),
    readFile(new URL('.github/workflows/node-platform-tests.yml', root), 'utf8'),
    readFile(new URL('tests-node/run-smoke-and-prune.js', root), 'utf8'),
    readFile(new URL('tests-node/run-electron-safe-storage-smoke.js', root), 'utf8'),
    readFile(new URL('src/domain/evidence-retention.js', root), 'utf8'),
  ]);
  assert.equal(manifest.scripts['smoke:electron-safe-storage'],
    'node tests-node/run-smoke-and-prune.js run-electron-safe-storage-smoke.js');
  assert.match(wrapper, /'run-electron-safe-storage-smoke\.js'/u,
    'the finite smoke wrapper must explicitly allow this child');
  assert.match(wrapper, /SAFE_STORAGE_SMOKE_TIMEOUT_MS\s*=\s*10_000/u,
    'the Electron keychain process must have a measured finite deadline');
  assert.match(workflow, /- name: Verify Electron OS-backed credential storage\s+if: \$\{\{ !cancelled\(\) && steps\.install\.outcome == 'success' && runner\.os != 'Linux' \}\}\s+run: npm run smoke:electron-safe-storage\s+timeout-minutes:\s*1/u);
  assert.match(workflow, /- name: Verify Electron OS-backed credential storage under a virtual display\s+if: \$\{\{ !cancelled\(\) && steps\.install\.outcome == 'success' && runner\.os == 'Linux' \}\}\s+run: xvfb-run[^\n]+npm run smoke:electron-safe-storage\s+timeout-minutes:\s*1/u);
  assert.match(runner, /from 'electron'/u);
  assert.match(runner, /isOsBackedSafeStorageAvailable/u);
  assert.match(runner, /createMcpCredentialVault/u);
  assert.match(runner, /MCP_CREDENTIAL_ENCRYPTION_UNAVAILABLE/u);
  assert.match(runner, /MCP_SYNTHETIC_CREDENTIAL_FOR_STORAGE_SMOKE/u);
  assert.match(runner, /ciphertextIsOpaque/u);
  assert.match(runner, /cleanup/u);
  assert.match(runner, /retainedTempPath/u,
    '削除できない場合は残存するGUID所有temporary pathを報告してください');
  assert.match(runner, /childFailureCode/u,
    'Electron child failure codeを機微な本文なしで回収してください');
  assert.match(runner, /electron-safe-storage-smoke-/u);
  assert.match(runner, /buildElectronRuntimeSmokeArguments\(target,\s*\{\s*noSandbox:\s*sandboxOverride,\s*disableGpu:\s*true\s*\}\)/u,
    '暗号ストレージ検査に関係しないGPU起動経路を除外し、OS credential backendを検証してください');
  assert.match(runner, /grantWindowsAppContainerAccess\(\{\s*platform:\s*process\.platform,\s*directory:\s*target,\s*rights:\s*'RX'/u,
    'Electron sandboxが合成smoke appを読めるよう、所有fixtureだけへ読取・実行を許可してください');
  assert.match(runner, /grantWindowsAppContainerAccess\(\{\s*platform:\s*process\.platform,\s*directory:\s*userData,\s*rights:\s*'M'/u,
    'Electron sandboxが専用userData fixtureへ書けるようにしてください');
  assert.match(retention, /\^electron-safe-storage-smoke-\.\+\\\.json\$/u);
});
