import test from 'node:test';
import assert from 'node:assert/strict';
import { createRolePromptResolver } from '../../src/platform/role-prompt-resolver.js';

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
