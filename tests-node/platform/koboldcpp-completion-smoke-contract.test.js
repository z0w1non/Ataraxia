import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('KoboldCpp completion loopback smoke connects real HTTP and Role Application adapters', async () => {
  const [smoke, manifest, workflow, wrapper] = await Promise.all([
    readFile(new URL('../run-koboldcpp-completion-smoke.js', import.meta.url), 'utf8').catch(() => ''),
    readFile(new URL('../../package.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8'),
    readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8'),
  ]);
  assert.match(smoke, /createCompletionHttpAdapter/u);
  assert.match(smoke, /createRoleExecutionApplication/u);
  assert.match(smoke, /listen\(0,\s*['"]127\.0\.0\.1['"]/u,
    'fixture must bind an ephemeral IPv4 loopback port only');
  assert.match(smoke, /\/v1\/chat\/completions/u);
  assert.match(smoke, /response_format/u);
  assert.match(smoke, /assertJsonSchema|validateResult|role_text/u);
  assert.match(smoke, /\.close\(/u, 'listener must close in cleanup');
  assert.equal(typeof manifest.scripts['smoke:koboldcpp-completion-loopback'], 'string');
  assert.match(wrapper, /run-koboldcpp-completion-smoke\.js/u,
    'explicit smoke wrapper must allow only the registered runner');
  assert.match(wrapper, /KOBOLDCPP_COMPLETION_SMOKE_TIMEOUT_MS\s*=\s*10_000/u,
    'the 116 ms measured local completion lane must not wait for the generic 30-second deadline');
  assert.match(wrapper, /run-koboldcpp-completion-smoke\.js'\s*\?\s*KOBOLDCPP_COMPLETION_SMOKE_TIMEOUT_MS/u);
  assert.match(workflow, /npm run smoke:koboldcpp-completion-loopback/u,
    'the completion HTTP boundary must run in recurring platform CI');
});
