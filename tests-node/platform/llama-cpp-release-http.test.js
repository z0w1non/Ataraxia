import test from 'node:test';
import assert from 'node:assert/strict';
import { createLlamaCppReleaseHttpPort } from '../../src/platform/llama-cpp-release-http.js';

test('release lookup is restricted to official metadata and bounded selection', async () => {
  let request;
  const name = 'llama-b12345-bin-win-vulkan-x64.zip';
  const lookup = createLlamaCppReleaseHttpPort({ fetchImpl: async (...args) => {
    request = args;
    return new Response(JSON.stringify([{ tag_name: 'b12345', assets: [{ name, size: 12345, digest: 'sha256:' + 'a'.repeat(64),
      browser_download_url: `https://github.com/ggml-org/llama.cpp/releases/download/b12345/${name}` }] }]));
  } });
  assert.equal((await lookup('vulkan')).version, 'b12345');
  assert.equal(request[0], 'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=5');
  assert.equal(request[1].redirect, 'error');
  await assert.rejects(lookup('../bad'));
});
