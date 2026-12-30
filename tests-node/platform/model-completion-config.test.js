import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelCompletionConfig, withOwnedModelProfile } from '../../src/platform/model-completion-config.js';
import { completionWireRequest } from '../../src/domain/model-request-parameters.js';

test('管理種別はトークナイザーと独立して生成要求へ反映する', () => {
  const active = settings.connection_profiles[0];
  const config = createModelCompletionConfig(appConfig, { ...settings, connection_profiles: [{
    ...active, protocol: 'openai-chat-completions', local_backend: 'llama-cpp', token_count_request_format: 'messages',
  }] });
  assert.equal(config.local_backend, 'llama-cpp');
  assert.deepEqual(completionWireRequest(config, { repetition_penalty: 1.2 }), { repeat_penalty: 1.2 });
  assert.deepEqual(completionWireRequest({ ...config, local_backend: 'external', token_count_request_format: 'llama-cpp' },
    { repetition_penalty: 1.2 }), { repetition_penalty: 1.2 });
});

test('所有先が一致する場合だけ生成方針に起動モデルを渡す', () => {
  const config = Object.freeze({ api_server: 'http://127.0.0.1:5001', model_id: 'server-alias' });
  const identity = { host: '127.0.0.1', port: 5001, model_id: 'model.gguf' };
  assert.equal(withOwnedModelProfile(config, null), config);
  assert.equal(withOwnedModelProfile(config, { ...identity, port: 5002 }), config);
  assert.equal(withOwnedModelProfile(config, { ...identity, host: 'localhost' }), config);
  assert.deepEqual(withOwnedModelProfile(config, identity), { ...config, generation_profile_model_id: 'model.gguf' });
});

test('Core専用生成方針を検証してモデル実行設定へ渡す', () => {
  const settings = { server: { host: '127.0.0.1', port: 5001, protocol: 'koboldcpp', generate_path: '/v1/chat/completions' } };
  assert.equal(createModelCompletionConfig({ core_generation_policy: 'structured' }, settings).core_generation_policy, 'structured');
  assert.equal(createModelCompletionConfig({ core_generation_policy: 'configured' }, settings).core_generation_policy, 'configured');
  assert.throws(() => createModelCompletionConfig({ core_generation_policy: 'unknown' }, settings), /Core/u);
});

const appConfig = { json_retry_limit: 3, llm_input_format: 'json', user_output_language: 'Japanese' };
const settings = {
  server: { host: '127.0.0.1', port: 5001, generate_path: '/v1/chat/completions', protocol: 'koboldcpp' },
  connection_profiles: [{ id: 'local', host: 'localhost', port: 5002, generate_path: '/v1/chat/completions', protocol: 'koboldcpp', model_id: 'model-a', input_media_types: ['image', 'audio'] }],
  active_connection_profile_id: 'local',
  request_parameters: { max_tokens: 512, temperature: 0.4 },
};

test('依頼予算は有効時だけワークフローへ渡す', () => {
  const budget = { enabled: true, max_model_calls: 8, max_generated_tokens: 4096, max_elapsed_ms: 60000 };
  assert.deepEqual(createModelCompletionConfig({ ...appConfig, workflow_budget: budget }, settings).workflow_budget,
    { max_model_calls: 8, max_generated_tokens: 4096, max_elapsed_ms: 60000 });
  assert.equal(createModelCompletionConfig({ ...appConfig, workflow_budget: { ...budget, enabled: false } }, settings).workflow_budget, undefined);
  assert.throws(() => createModelCompletionConfig({ ...appConfig, workflow_budget: { ...budget, max_model_calls: 0 } }, settings));
});

test('resolves the selected completion profile and existing request settings', () => {
  assert.deepEqual(createModelCompletionConfig(appConfig, settings), {
    api_server: 'http://localhost:5002', generate_path: '/v1/chat/completions', protocol: 'koboldcpp',
    model_id: 'model-a', override: { max_tokens: 512, temperature: 0.4 },
    token_count_path: '/api/extra/tokencount', token_count_request_format: 'messages',
    token_count_response_field: 'value', context_compression: { enabled: false }, thinking_enabled: false,
    json_retry_limit: 3, streaming_enabled: true, llm_input_format: 'json', json_pretty: true, json_indent: 2,
    user_output_language: 'Japanese',
    input_media_types: ['image', 'audio'],
  });
});

test('rejects malformed ports, unsupported protocols, credentials, and an unresolved active profile', () => {
  const active = settings.connection_profiles[0];
  assert.throws(() => createModelCompletionConfig(appConfig, { ...settings, connection_profiles: [{ ...active, port: 0 }] }), /port/i);
  assert.throws(() => createModelCompletionConfig(appConfig, { ...settings, connection_profiles: [{ ...active, protocol: 'file' }] }), /protocol/i);
  assert.throws(() => createModelCompletionConfig(appConfig, { ...settings, connection_profiles: [] }), /profile/i);
  assert.throws(() => createModelCompletionConfig(appConfig, { ...settings, connection_profiles: [
    { ...active, host: 'user:secret@localhost' },
  ] }), /host/i);
});

test('formats IPv6 hosts and applies application defaults when settings are missing', () => {
  const result = createModelCompletionConfig({}, { server: { host: '::1', port: 80, protocol: 'koboldcpp', generate_path: '/v1' } });
  assert.equal(result.api_server, 'http://[::1]');
  assert.equal(result.json_retry_limit, 0);
  assert.equal(result.user_output_language, 'Japanese');
});
