import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';

test('成果物の評価要求は項目名だけで満たしたと判断しない', async () => {
  const readPrompt = async name => JSON.parse(await readFile(new URL(`../../data/default-user/sysprompt/${name}.json`, import.meta.url), 'utf8')).content;
  assert.match(await readPrompt('executor'), /assessment must state the consequence and a concrete action or verification/u);
  assert.match(await readPrompt('verifier'), /a topic label or a promise to assess is insufficient/u);
  assert.match(await readPrompt('executor'), /Do not repeat artifact content in result or role_text/u);
});
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createConfiguredRolePromptResolver, createRolePromptResolver } from '../../src/platform/role-prompt-resolver.js';
import { createNodeFileSystemAdapter } from '../../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { resolveConfiguredTaskRoles } from '../../src/application/session-task-template.js';

test('設定変更後のロール実行は新しいリソースルートと利用者を使う', async () => {
  let config = { resources_user: 'first', resources_root: '' };
  const files = new Map([
    ['/repo/data/first/sysprompt/core.json', '{"content":"first default"}'],
    ['/repo/custom/sysprompt/core.json', '{"content":"custom default"}'],
    ['/user/data/second/sysprompt/core.json', '{"content":"second override"}'],
  ]);
  const paths = createNodePathAdapter({ platform: 'linux' });
  const resolve = createConfiguredRolePromptResolver({ getConfiguration: () => config, repositoryRoot: '/repo',
    userDataRoot: '/user', pathApi: path.posix, paths, fileSystem: { async readUtf8Text(file) {
      if (!files.has(file)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return files.get(file);
    } } });
  const role = { id: 'core', system_prompt: 'core', purpose: 'fallback' };
  assert.equal(await resolve(role), 'first default');
  config = { resources_user: 'second', resources_root: 'custom' };
  assert.equal(await resolve(role), 'second override');
  files.delete('/user/data/second/sysprompt/core.json');
  assert.equal(await resolve(role), 'custom default');
});

test('影響評価は依頼に明示された評価領域を優先し未確認の領域も区別する', async () => {
  const prompt = JSON.parse(await readFile(new URL('../../data/default-user/sysprompt/impact_reviewer.json', import.meta.url), 'utf8'));
  assert.match(prompt.content, /explicitly requested impact areas/u);
  assert.match(prompt.content, /mark unsupported areas as unknown/u);
});

test('Executorの指示は既存コードの整数戻り値と除算の型を保持させる', async () => {
  const prompt = JSON.parse(await readFile(new URL('../../data/default-user/sysprompt/executor.json', import.meta.url), 'utf8'));
  assert.match(prompt.content, /Python.*integer.*\/\//u);
});

function setup(files = {}, options = {}) {
  const calls = [];
  const resolver = createRolePromptResolver({
    defaultRoot: '/resources/data/default-user/sysprompt',
    userRoot: '/user-data/data/default-user/sysprompt',
    fileSystem: {
      async readUtf8Text(filePath, maximumBytes) {
        calls.push([filePath, maximumBytes]);
        if (!Object.hasOwn(files, filePath)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
        return files[filePath];
      },
    },
    paths: {
      resolveRolePromptPath: (root, name) => `${root}/${name}`,
      isWithinDirectory: (root, candidate) => candidate.startsWith(`${root}/`),
    },
    ...options,
  });
  return { resolver, calls };
}

test('loads role prompt JSON from the user root before the packaged default', async () => {
  const { resolver, calls } = setup({
    '/user-data/data/default-user/sysprompt/core.json': '\uFEFF{"content":"User Core instructions"}',
    '/resources/data/default-user/sysprompt/core.json': '{"content":"Packaged instructions"}',
  });
  const prompt = await resolver({ id: 'core', system_prompt: 'agent_core', purpose: 'Fallback' });
  assert.equal(prompt, 'User Core instructions');
  assert.deepEqual(calls.map(([path]) => path), ['/user-data/data/default-user/sysprompt/core.json']);
  assert.equal(calls[0][1], 1_048_576);
});

test('loads plain text, selects supported JSON content fields, and falls back to role purpose', async () => {
  const { resolver: textResolver } = setup({
    '/user-data/data/default-user/sysprompt/reviewer.txt': '  Review instructions  ',
  });
  assert.equal(await textResolver({ id: 'reviewer', system_prompt: 'reviewer.txt', purpose: 'Fallback' }), 'Review instructions');
  const { resolver: jsonResolver } = setup({
    '/resources/data/default-user/sysprompt/researcher.json': '{"description":"Research the subject"}',
  });
  assert.equal(await jsonResolver({ id: 'researcher', system_prompt: 'researcher', purpose: 'Fallback' }), 'Research the subject');
  const { resolver: fallbackResolver } = setup();
  assert.equal(await fallbackResolver({ id: 'researcher', system_prompt: 'researcher', purpose: 'Fallback' }), 'Fallback');
});

test('rejects unsafe prompt names and paths outside their configured roots', async () => {
  const { resolver } = setup();
  for (const name of ['../secret', 'C:\\private\\prompt', '/absolute/prompt', 'bad\nname']) {
    await assert.rejects(resolver({ id: 'researcher', system_prompt: name, purpose: 'Fallback' }), /safe file name/i);
  }
  const outside = setup({}, { paths: {
    resolveRolePromptPath: () => '/user-data/private.json',
    isWithinDirectory: () => false,
  } });
  await assert.rejects(outside.resolver({ id: 'researcher', system_prompt: 'researcher', purpose: 'Fallback' }), /outside/i);
});

test('rejects malformed prompt JSON and invalid role definitions', async () => {
  const { resolver } = setup({
    '/user-data/data/default-user/sysprompt/core.json': '{bad',
  });
  await assert.rejects(resolver({ id: 'core', system_prompt: 'core', purpose: 'Fallback' }), /JSON is invalid/i);
  await assert.rejects(resolver({ id: 'bad/role', system_prompt: 'core', purpose: 'Fallback' }), /role definition/i);
});

test('存在する空のプロンプトJSONは役割説明へ黙って置換しない', async () => {
  const { resolver } = setup({ '/user-data/data/default-user/sysprompt/core.json': '{"content":" "}' });
  await assert.rejects(resolver({ id: 'core', system_prompt: 'core', purpose: 'Fallback' }), /prompt.*content/i);
});

test('診断と改善候補は専用プロンプトを実際に読み込み、結果と要約を分ける', async () => {
  const paths = createNodePathAdapter(), pathApi = paths.pathApi;
  const root = pathApi.resolve(pathApi.dirname(fileURLToPath(import.meta.url)), '../..');
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  contracts.candidate_roles.enabled = ['diagnostician', 'optimizer'];
  const resolvePrompt = createRolePromptResolver({ defaultRoot: pathApi.join(root, 'data/default-user/sysprompt'),
    fileSystem: createNodeFileSystemAdapter({ pathApi }), paths });
  for (const role of resolveConfiguredTaskRoles(contracts).filter(item => contracts.candidate_roles.enabled.includes(item.id))) {
    const prompt = await resolvePrompt(role);
    assert.notEqual(prompt, role.purpose);
    assert.match(prompt, /`result`/u);
    assert.match(prompt, /`role_text`/u);
    assert.match(prompt, /configured output language/u);
    assert.match(prompt, /Do not (execute|apply)/u);
  }
});

test('role-contractsの全ロールIDが対応する実プロンプトJSONへ解決され本文を読み込める', async () => {
  const paths = createNodePathAdapter();
  const pathApi = paths.pathApi;
  const repositoryRoot = pathApi.resolve(pathApi.dirname(fileURLToPath(import.meta.url)), '../..');
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  const defaultRoot = pathApi.join(repositoryRoot, 'data', 'default-user', 'sysprompt');
  const resolvePrompt = createRolePromptResolver({ defaultRoot, fileSystem: createNodeFileSystemAdapter({ pathApi }), paths });
  const roles = contracts.generic_agent.roles;
  assert.ok(Array.isArray(roles) && roles.length > 0, '選択可能なrole契約を読み込んでください');
  assert.equal(new Set(roles.map((role) => role.id)).size, roles.length, 'role IDは重複させないでください');
  const corePrompt = await resolvePrompt(roles.find((role) => role.id === 'core'));
  const systemRoles = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter', 'charactor']);
  const responsibilities = { planner: /plan/iu, executor: /implement/iu, reviewer: /review/iu,
    improver: /correct/iu, researcher: /research|investigat/iu, verifier: /verif/iu,
    security_reviewer: /security|privacy/iu, impact_reviewer: /impact/iu };
  for (const role of roles.filter(({ id }) => !systemRoles.has(id))) {
    const promptName = role.system_prompt.replace(/^agent_/u, '');
    const fileName = /\.[A-Za-z0-9]{1,12}$/u.test(promptName) ? promptName : `${promptName}.json`;
    const entry = corePrompt.split('\n').find((line) => line.startsWith(`- \`${role.id}\` — `));
    assert.ok(entry?.includes(`data/default-user/sysprompt/${fileName}`), `${role.id}の実プロンプト参照をCoreに記載する`);
    assert.match(entry, responsibilities[role.id] ?? /\S/u, `${role.id}の責務をCoreに記載する`);
  }

  for (const role of roles) {
    if (role.id !== 'session_namer') {
      const mediaSchema = contracts.schemas[role.input_schema_ref]?.properties?.workspace_media;
      assert.equal(mediaSchema?.type, 'array', `${role.id}入力schemaはworkspace_mediaを受け取れるようにする`);
      assert.deepEqual(mediaSchema.items.required, ['path', 'mime_type', 'sha256', 'byte_length']);
    }
    const promptName = role.system_prompt.startsWith('agent_') ? role.system_prompt.slice(6) : role.system_prompt;
    const fileName = /\.[A-Za-z0-9]{1,12}$/u.test(promptName) ? promptName : `${promptName}.json`;
    const promptPath = pathApi.join(defaultRoot, fileName);
    const raw = await readFile(promptPath, 'utf8');
    const parsed = JSON.parse(raw.replace(/^\uFEFF/u, ''));
    const expected = ['content', 'description', 'prompt', 'text']
      .map((field) => parsed?.[field])
      .find((value) => typeof value === 'string' && value.trim())?.trim();
    assert.ok(expected, `${role.id}のprompt fileに読み込み可能な本文を用意してください`);
    assert.equal(await resolvePrompt(role), expected, `${role.id}のIDからsystem_prompt本文まで解決してください`);
    const evidenceContracts = {
      researcher: [/relevant earlier conversation/u, /directly observed facts, general knowledge, and inferences/u, /open_questions/u],
      executor: [/proposed file changes from command results/u, /failed or timed-out commands/u],
      reviewer: [/read-only or asks for review of applied changes/u, /missing evidence from a confirmed defect/u],
      verifier: [/passed, failed, and not checked/u, /keep verified false/u],
    };
    for (const rule of evidenceContracts[role.id] ?? []) {
      assert.match(await resolvePrompt(role), rule, `${role.id}の根拠引継ぎ契約を実プロンプトに反映してください`);
    }
    if (role.id === 'reporter') {
      assert.doesNotMatch(expected, /\[ref:<reference_id>\]/u);
      assert.match(expected, /Without a citation catalog, do not emit reference markers/u);
    }
    if (role.id === 'core') {
      assert.match(expected, /System-managed roles such as `core`, `router`, `context_compressor`, and `session_namer` are not work roles/u);
      assert.match(expected, /Do not include the reporting role; the script appends it/u);
      assert.match(expected, /Select roles only from `available_roles`/u);
    }
    if (role.id === 'planner') {
      assert.match(expected, /ordered set of practical actions[\s\S]*measurable success criteria/u);
      assert.match(expected, /do not choose or reorder workflow roles/u);
    }
    if (role.id === 'improver') {
      assert.match(expected, /code or software behavior[\s\S]*regression-test change/u);
      assert.match(expected, /For every code defect[\s\S]*separate regression-test change in a separate `changes` entry/u);
      assert.match(expected, /reproducible input and expected result/u);
      assert.match(expected, /For non-software work[\s\S]*appropriate check/u);
    }
    if (role.id === 'reporter') {
      assert.match(expected, /State which correction comes first and which regression test follows/u);
      assert.match(expected, /Include a concrete test plan/u);
    }
    if (role.id === 'impact_reviewer') {
      assert.match(role.purpose, /before the executor creates[\s\S]*not the created artifact/u);
      assert.match(expected, /Assess the proposed change before the executor creates/u);
      assert.match(expected, /do not review the created artifact/u);
    }
    if (role.id === 'security_reviewer') {
      const output = contracts.schemas[role.output_schema_ref];
      const findings = output.properties.findings;
      const actions = output.properties.required_actions;
      assert.match(role.purpose, /after `executor`.*audit the applied change/u);
      assert.match(role.purpose, /before `executor` only.*proposed change/u);
      assert.deepEqual(findings.items.required, ['status', 'statement', 'evidence_quote', 'condition', 'likelihood_quote']);
      assert.deepEqual(findings.items.properties.status.enum, ['observed', 'conditional']);
      assert.equal(findings.items.additionalProperties, false);
      assert.deepEqual(actions.items.properties.action_type.enum, ['verify', 'mitigate']);
      assert.equal(actions.items.additionalProperties, false);
      assert.equal(findings.maxItems, 5);
      assert.equal(actions.maxItems, 5);
      for (const [field, limit] of Object.entries({ statement: 300, evidence_quote: 400, condition: 400, likelihood_quote: 300 })) {
        assert.ok(findings.items.properties[field].maxLength <= limit, field);
      }
      assert.ok(actions.items.properties.action.maxLength <= 400);
      for (const field of ['role_text', 'result']) assert.ok(output.properties[field].maxLength <= 500);
      for (const requirement of [
        /inspect current file contents|Inspect current file contents/u, /phase_data\.file_changes/u,
        /verbatim|Copy `evidence_quote` verbatim/u, /Unknown is not missing/u,
        /Do not give a conditional risk a likelihood/u, /Conditional findings alone cannot justify/u,
        /action_type=mitigate only/u, /action_type=verify for conditional/u,
        /including authorization and process permissions/u, /not traversal impact/u,
        /Do not report that no changes were made when file_changes is non-empty/u,
        /at most five concise findings and five actions/u,
      ]) assert.match(expected, requirement);
    }
    if (role.id === 'verifier') {
      const criteria = contracts.schemas[role.input_schema_ref].properties.required_verification_criteria;
      assert.equal(criteria?.type, 'array');
      assert.deepEqual(criteria.items.required, ['id', 'description']);
      assert.match(expected, /required_verification_criteria[\s\S]*exactly one evidence string/u);
      assert.match(expected, /required criteria include the current request and explicit constraints even when a planner ran/u);
      assert.match(expected, /Plan criteria supplement them/u);
    }
  }
});
test('Executorの実プロンプトは各依頼条件を成果物本文へ引き継ぐ', async () => {
  const prompt = JSON.parse(await readFile(new URL('../../data/default-user/sysprompt/executor.json', import.meta.url), 'utf8')).content;
  assert.ok(prompt.startsWith('Map every explicit content requirement to a section'));
  assert.match(prompt, /Map every explicit content requirement to a section/u);
  assert.match(prompt, /one bullet may contain multiple clauses/u);
  assert.match(prompt, /state that implementation evidence is unavailable/u);
  assert.match(prompt, /required_generation_criteria/u);
  assert.match(prompt, /For a requested dependency assessment, name both ends of the dependency and how to verify the link/u);
  assert.match(prompt, /For a requested operational assessment, identify an observable signal and the response to it/u);
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  const executor = contracts.schemas.agent_executor_input;
  assert.deepEqual(executor.properties.required_generation_criteria.items.required, ['id', 'description']);
});
