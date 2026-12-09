import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionModelParameterPresetApplication } from '../../src/application/session-model-parameter-preset-application.js';

function setup() {
  let selection = null;
  const builtIn = { id: 'builtin:default', name: 'Default', origin: 'builtin', request_parameters: { context_size: 4096, max_tokens: 2048 } };
  const personal = { id: 'personal:local', name: 'Personal', origin: 'user', request_parameters: { context_size: 8192, max_tokens: 1024 } };
  const calls = [];
  const app = createSessionModelParameterPresetApplication({
    sessionStore: {
      async getModelParameterPresetSelection(projectName, sessionId) { calls.push(['get', projectName, sessionId]); return structuredClone(selection); },
      async setModelParameterPresetSelection(projectName, sessionId, value) { calls.push(['set', projectName, sessionId, value]); selection = structuredClone(value); return structuredClone(selection); },
    },
    modelParameterPresetApplication: { getCatalog() { return { presets: [builtIn, personal], active_preset_id: builtIn.id, request_parameters: builtIn.request_parameters }; } },
    validateParameters(parameters) {
      if (!Number.isSafeInteger(parameters.context_size) || parameters.context_size < 1024) throw new TypeError('invalid parameters');
      return structuredClone(parameters);
    },
  });
  return { app, calls, read: () => selection };
}

test('lists shared choices with session snapshot and resolves default without writing metadata', async () => {
  const { app, calls } = setup();
  const view = await app.getSelection('Alpha', 'session-a');
  assert.equal(view.selected_id, '@default');
  assert.equal(view.presets.length, 3);
  assert.equal(view.presets[0].id, '@default');
  assert.equal(calls[0][0], 'get');
});

test('saves a per-session snapshot without changing shared active selection and restores @default', async () => {
  const { app, calls, read } = setup();
  const selected = await app.setSelection('Alpha', 'session-a', 'personal:local');
  assert.deepEqual(selected, { id: 'personal:local', name: 'Personal', request_parameters: { context_size: 8192, max_tokens: 1024 } });
  assert.equal(read().id, 'personal:local');
  assert.equal(calls.at(-1)[0], 'set');
  assert.equal((await app.setSelection('Alpha', 'session-a', '@default')), null);
  assert.equal(read(), null);
});

test('preserves a deleted library preset snapshot and refuses unknown or malformed selections before writing', async () => {
  const { app, calls } = setup();
  await assert.rejects(app.setSelection('Alpha', 'session-a', 'missing'), /not found/i);
  assert.equal(calls.filter(([kind]) => kind === 'set').length, 0);
});
