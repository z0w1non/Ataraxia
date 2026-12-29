import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createLmStudioSdkTokenizerAdapter } from '../../src/platform/lmstudio-sdk-tokenizer-adapter.js';

function fakeSdk({ loaded = ['publisher/model'], tokens = 12, gates = {} } = {}) {
  const events = [];
  class Chat {
    static from(messages) { events.push(['chat-from', messages]); return { messages }; }
  }
  class LMStudioClient {
    constructor(options) {
      events.push(['client', options.baseUrl]);
      this.llm = {
        listLoaded: async () => { events.push(['list-loaded']); return loaded.map((identifier) => ({ identifier })); },
        model: async (modelId) => {
          events.push(['model', modelId]);
          return {
            applyPromptTemplate: async (chat) => { events.push(['template', chat]); await gates.template; return `templated:${chat.messages.length}`; },
            countTokens: async (text) => { events.push(['count', text]); return tokens; },
          };
        },
      };
    }
    async [Symbol.asyncDispose]() { events.push(['disposed']); await gates.dispose; }
  }
  return { sdk: { Chat, LMStudioClient }, events };
}

const profile = { host: '127.0.0.1', port: 1234, protocol: 'openai-chat-completions', model_id: 'publisher/model' };

test('取消したSDK計数は後続の計数を開始せず共有クライアントを保持する', async () => {
  let release;
  const template = new Promise(resolve => { release = resolve; });
  const fake = fakeSdk({ gates: { template } });
  const count = createLmStudioSdkTokenizerAdapter({ loadSdk: async () => fake.sdk });
  const controller = new AbortController();
  try {
    const pending = count(profile, [{ role: 'user', content: 'synthetic' }], 1000, { signal: controller.signal });
    while (!fake.events.some(([event]) => event === 'template')) await new Promise(resolve => setImmediate(resolve));
    controller.abort(new Error('cancelled'));
    await assert.rejects(pending, /cancelled/u);
    release();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(fake.events.filter(([event]) => event === 'count' || event === 'disposed').length, 0);
    assert.equal(await count(profile, 'other'), 12);
  } finally { release(); await count.dispose(); }
});

test('reuses one SDK client and model for chat and text counts, then disposes the runtime explicitly', async () => {
  const fake = fakeSdk();
  const countTokens = createLmStudioSdkTokenizerAdapter({ loadSdk: async () => fake.sdk });
  const messages = [{ role: 'system', content: 'System' }, { role: 'user', content: 'Question' }];
  assert.equal(await countTokens(profile, messages), 12);
  assert.equal(await countTokens(profile, 'Direct text'), 12);
  assert.deepEqual(fake.events.map(([event]) => event), [
    'client', 'list-loaded', 'model', 'chat-from', 'template', 'count', 'count',
  ]);
  assert.deepEqual(fake.events[0], ['client', 'ws://127.0.0.1:1234']);
  assert.deepEqual(fake.events[3], ['chat-from', messages]);
  assert.deepEqual(fake.events[5], ['count', 'templated:2']);
  await countTokens.dispose();
  assert.equal(fake.events.filter(([event]) => event === 'disposed').length, 1);
  await assert.rejects(countTokens(profile, 'After dispose'), /disposed/i);
});

test('concurrent dispose calls share completion and dispose each client only once', async () => {
  let finishDispose;
  const disposeGate = new Promise((resolve) => { finishDispose = resolve; });
  const fake = fakeSdk({ gates: { dispose: disposeGate } });
  const countTokens = createLmStudioSdkTokenizerAdapter({ loadSdk: async () => fake.sdk });
  await countTokens(profile, 'Question');
  const first = countTokens.dispose();
  const second = countTokens.dispose();
  let secondCompleted = false;
  second.then(() => { secondCompleted = true; });
  await Promise.resolve();
  assert.equal(secondCompleted, false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(fake.events.filter(([event]) => event === 'disposed').length, 1);
  finishDispose();
  await Promise.all([first, second]);
  assert.equal(secondCompleted, true);
  assert.equal(fake.events.filter(([event]) => event === 'disposed').length, 1);
});

test('rejects unloaded models and non-loopback endpoints without counting tokens', async () => {
  const fake = fakeSdk({ loaded: ['other/model'] });
  const countTokens = createLmStudioSdkTokenizerAdapter({ loadSdk: async () => fake.sdk });
  await assert.rejects(countTokens(profile, [{ role: 'user', content: 'Question' }]), /not loaded/i);
  assert.equal(fake.events.some(([event]) => event === 'model' || event === 'count'), false);
  assert.equal(fake.events.some(([event]) => event === 'disposed'), false);
  await countTokens.dispose();
  assert.equal(fake.events.at(-1)[0], 'disposed');

  let loads = 0;
  const invalid = createLmStudioSdkTokenizerAdapter({ loadSdk: async () => { loads += 1; return fake.sdk; } });
  await assert.rejects(invalid({ ...profile, host: 'model.example' }, [{ role: 'user', content: 'Question' }]), /loopback/i);
  assert.equal(loads, 0);
});

test('bounds SDK work and always disposes the client on timeout or malformed messages', async () => {
  const never = new Promise(() => {});
  const fake = fakeSdk();
  class SlowClient {
    constructor() { this.llm = { listLoaded: () => never }; }
    async [Symbol.asyncDispose]() { fake.events.push(['disposed']); }
  }
  const timeoutAdapter = createLmStudioSdkTokenizerAdapter({
    loadSdk: async () => ({ ...fake.sdk, LMStudioClient: SlowClient }), timeoutMs: 5,
  });
  await assert.rejects(timeoutAdapter(profile, [{ role: 'user', content: 'Question' }]), /timed out/i);
  assert.equal(fake.events.at(-1)[0], 'disposed');

  const invalidMessages = createLmStudioSdkTokenizerAdapter({ loadSdk: async () => fake.sdk });
  await assert.rejects(invalidMessages(profile, [{ role: 'user', content: { text: 'Question' } }]), /message/i);
  assert.equal(fake.events.at(-1)[0], 'disposed');
});

test('loads the configured SDK module root and removes only its marked temporary fixture', async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const root = path.join(tempRoot, `ataraxia-lmstudio-sdk-test-${ownerId}`);
  const markerPath = path.join(root, '.ataraxia-test-owner');
  let owned = false;
  let countTokens;
  try {
    await mkdir(root, { recursive: false });
    await writeFile(markerPath, ownerId, { encoding: 'utf8', flag: 'wx' });
    owned = true;
    const sdkRoot = path.join(root, 'node_modules');
    const packageRoot = path.join(sdkRoot, '@lmstudio', 'sdk');
    await mkdir(packageRoot, { recursive: true });
    await writeFile(path.join(packageRoot, 'package.json'), JSON.stringify({ name: '@lmstudio/sdk', main: 'index.cjs' }), { flag: 'wx' });
    await writeFile(path.join(packageRoot, 'index.cjs'), `
      class Chat { static from(messages) { return { messages }; } }
      class LMStudioClient {
        constructor() { this.llm = { listLoaded: async () => [{ identifier: 'publisher/model' }], model: async () => ({
          applyPromptTemplate: async (chat) => chat.messages[0].content,
          countTokens: async (text) => text.length,
        }) }; }
        async [Symbol.asyncDispose]() {}
      }
      module.exports = { Chat, LMStudioClient };
    `, { flag: 'wx' });

    const pathCalls = [];
    const pathApi = {
      resolve: (...segments) => { pathCalls.push(['resolve', ...segments]); return path.resolve(...segments); },
      join: (...segments) => { pathCalls.push(['join', ...segments]); return path.join(...segments); },
    };
    countTokens = createLmStudioSdkTokenizerAdapter({ sdkRoot, pathApi });
    assert.ok(pathCalls.some(([operation]) => operation === 'resolve'));
    assert.ok(pathCalls.some(([operation]) => operation === 'join'));
    assert.equal(await countTokens(profile, [{ role: 'user', content: 'Question' }]), 8);
  } finally {
    await countTokens?.dispose();
    if (owned) {
      const actualTempRoot = await realpath(tmpdir());
      const actualRoot = await realpath(root);
      const marker = await readFile(markerPath, 'utf8');
      const metadata = await lstat(actualRoot);
      let containsLink = false;
      const inspect = async (directory) => {
        for (const entry of await readdir(directory, { withFileTypes: true })) {
          const entryPath = path.join(directory, entry.name);
          const entryInfo = await lstat(entryPath);
          if (entryInfo.isSymbolicLink()) { containsLink = true; return; }
          if (entryInfo.isDirectory()) await inspect(entryPath);
          if (containsLink) return;
        }
      };
      await inspect(actualRoot);
      if (actualTempRoot !== tempRoot || path.dirname(actualRoot) !== tempRoot
          || path.basename(actualRoot) !== `ataraxia-lmstudio-sdk-test-${ownerId}`
          || marker !== ownerId || !metadata.isDirectory() || metadata.isSymbolicLink() || containsLink) {
        throw new Error(`SDK test fixture cleanup refused; retained: ${actualRoot}`);
      }
      await rm(actualRoot, { recursive: true, force: false });
    }
  }
});
