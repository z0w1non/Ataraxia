import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const smoke = await readFile(new URL('../run-executor-process-smoke.js', import.meta.url), 'utf8');
const contracts = JSON.parse(await readConfigurationSection('role_contracts'));

test('Executorの所有一時領域はWindowsの一時的な削除競合を再試行する', () => {
  assert.match(smoke, /await rm\(ownedReal, \{ recursive: true, force: false, maxRetries: [1-9]\d*, retryDelay: [1-9]\d* \}\)/u);
  assert.ok(smoke.indexOf('assert.deepEqual(marker,') < smoke.indexOf('await rm(ownedReal,'));
});

test('Executor process smoke uses the production Executor output contract', () => {
  const schema = contracts.schemas.agent_executor_output;
  assert.equal(schema.properties.commands.type, 'array');
  assert.equal(schema.properties.commands.items.properties.command_id.type, 'string');
  assert.ok(schema.properties.commands.items.required.includes('command_id'));
  assert.match(smoke, /schemas\.agent_executor_output/u,
    'process smokeは合成の空schemaでなく製品Executor schemaを使う');
  assert.match(smoke, /output_schema:\s*executorOutputSchema/u,
    'Workflowへ渡すExecutor roleに検証済み製品schemaを設定する');
});
