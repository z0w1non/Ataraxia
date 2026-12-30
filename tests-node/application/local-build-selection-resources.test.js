import test from 'node:test';
import assert from 'node:assert/strict';
import { createKoboldCppBuildSelectionApplication } from '../../src/application/koboldcpp-build-selection-application.js';
import { createModelSettingDiagnostics } from '../../src/application/model-setting-diagnostics.js';

test('CUDA loader is checked only for an automatic CUDA candidate', async () => {
  let checks = 0;
  const app = createKoboldCppBuildSelectionApplication({ readVideoControllerNames: async () => ['NVIDIA GPU'],
    canUseCuda: async () => { checks++; return false; } });
  assert.equal((await app.selectBuild()).build, 'nocuda');
  assert.equal((await app.selectBuild('cuda')).build, 'cuda');
  assert.equal(checks, 1);
});

test('context suggestions require a known local model limit and remain separate from request changes', async () => {
  const settings = { active_connection_profile_id: 'local', connection_profiles: [{ id: 'local', protocol: 'koboldcpp' }],
    request_parameters: { context_size: 8192, max_tokens: 1024, temperature: 0.7 } };
  const diagnose = createModelSettingDiagnostics({ getSettings: () => settings,
    observe: () => ({ ram: { free_bytes: 8 * 1024 ** 3 } }), inspectLocalModel: async () => ({ maxContext: 8192 }) });
  const result = await diagnose('memory');
  assert.equal(result.runtime_suggestions[0].value, 4096);
  assert.equal(result.changes.some(change => change.name === 'context_size'), false);
  assert.equal(settings.request_parameters.context_size, 8192);
});
