import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('real local KoboldCpp model smoke is an explicit non-downloading integration lane', async () => {
  const packageJson = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const source = await readFile(path.join(root, 'tests-node', 'run-koboldcpp-local-model-smoke.js'), 'utf8');
  const wrapper = await readFile(path.join(root, 'tests-node', 'run-smoke-and-prune.js'), 'utf8');
  assert.equal(packageJson.scripts['integration:koboldcpp-local-model'],
    'node tests-node/run-smoke-and-prune.js run-koboldcpp-local-model-smoke.js');
  assert.match(source, /ATARAXIA_KOBOLDCPP_EXECUTABLE/u);
  assert.match(source, /ATARAXIA_KOBOLDCPP_MODEL/u);
  assert.match(source, /createKoboldCppProcessApplication/u);
  assert.match(source, /createKoboldCppProcessPort/u);
  assert.match(source, /createRoleExecutionApplication/u);
  assert.match(source, /createCompletionHttpAdapter/u);
  assert.match(source, /await processApplication\.stop\(\)/u,
    '実行失敗時にもKoboldCpp process treeを停止してください');
  assert.match(source, /\.ataraxia-smoke-owner/u);
  assert.match(source, /verifyNoReparsePoints\(actualPath\)/u);
  assert.match(source, /await removeOwnedWorkspace\(\)/u);
  assert.match(source, /residual_workspace_path/u,
    'cleanupできない一時領域と理由を証跡に残してください');
  assert.match(source, /process\.once\('SIGINT', stopOnSignal\)/u);
  assert.match(source, /process\.once\('SIGTERM', stopOnSignal\)/u);
  assert.match(wrapper, /KOBOLDCPP_LOCAL_MODEL_SMOKE_TIMEOUT_MS = 540_000/u,
    '起動180秒とcompletion300秒、終了処理の合計上限を確保してください');
  assert.doesNotMatch(source, /createKoboldCppDownloadPort|downloadAndVerify/u,
    '実ローカルモデルsmokeは利用者の明示した既存ファイルだけを使ってください');
  assert.doesNotMatch(source, /process\.env\.(?:OPENAI_API_KEY|ANTHROPIC_API_KEY)/u,
    '外部host型モデル資格情報を参照しないでください');
});
