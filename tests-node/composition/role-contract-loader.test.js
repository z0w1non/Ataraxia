import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getRoleContracts } from '../../src/composition/role-contract-loader.js';
import { mergeApplicationConfig } from '../../src/application/configuration-settings.js';

test('既定Core指示は不足情報の質問を構造化確認へ渡す', async () => {
  const prompt = JSON.parse((await readFile(new URL('../../data/default-user/sysprompt/core.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, '')).content;
  assert.match(prompt, /put the question directly in clarification_questions and leave workflow\.roles empty/u);
  assert.match(prompt, /Do not assign a work role to ask the user/u);
});

test('Node runtimeは設定済みロール定義をSession Storeへ渡す', async () => {
  const defaults = JSON.parse(await readFile(new URL('../../config.json', import.meta.url), 'utf8'));
  assert.equal(getRoleContracts(defaults), defaults.role_contracts);
  const override = { ...defaults.role_contracts, generic_agent: { roles: [] } };
  assert.deepEqual(getRoleContracts(mergeApplicationConfig(defaults, { role_contracts: override })).generic_agent.roles, []);
  assert.throws(() => getRoleContracts({}), TypeError);
  const runtime = await readFile(new URL('../../src/composition/node-agent-runtime.js', import.meta.url), 'utf8');
  assert.match(runtime, /createSessionStore\(\{ root: projectRoot, fileSystem, paths, roleContracts,/u);
});
