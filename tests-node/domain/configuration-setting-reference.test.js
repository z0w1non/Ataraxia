import test from 'node:test';
import assert from 'node:assert/strict';
import { searchConfigurationSettingReferences } from '../../src/domain/configuration-setting-reference.js';

const catalog = [
  { path: 'gui.font_scale', label: '会話文字サイズ', purpose: '会話の文字を拡大・縮小します。', keywords: ['文字', '読みやすさ', 'readability'],
    constraints: { minimum: 80, maximum: 140, step: 10 }, dependsOn: [], scope: ['global'], appliesAt: 'immediate', editable: true,
    referenceable: true },
  { path: 'koboldcpp.server.api_key', label: 'APIキー', purpose: '接続認証情報', keywords: ['認証'], constraints: {}, dependsOn: [],
    scope: ['global'], appliesAt: 'restart', editable: true, referenceable: true },
  { path: 'koboldcpp.server.startup_parameters', label: '起動引数', purpose: 'サーバー起動時の引数', keywords: ['起動', '引数'],
    constraints: {}, dependsOn: [], scope: ['global'], appliesAt: 'restart', editable: true, referenceable: true },
  { path: 'integrations.web_search.api_token', label: 'Web検索トークン', purpose: 'Web検索サービスの認証トークン', keywords: ['検索', '認証'],
    constraints: {}, dependsOn: [], scope: ['global'], appliesAt: 'immediate', editable: true, referenceable: true },
  { path: 'integrations.web_search.apiToken', label: 'API token', purpose: 'Authentication token', keywords: ['credential'],
    constraints: {}, dependsOn: [], scope: ['global'], appliesAt: 'immediate', editable: true, referenceable: true },
  { path: 'integrations.web_search.clientSecret', label: 'Client secret', purpose: 'Authentication secret', keywords: ['credential'],
    constraints: {}, dependsOn: [], scope: ['global'], appliesAt: 'immediate', editable: true, referenceable: true },
  { path: 'context_compression.trigger_tokens', label: '圧縮開始トークン数', purpose: '圧縮を始める量', keywords: ['トークン'],
    constraints: { minimum: 1 }, dependsOn: [], scope: ['global'], appliesAt: 'next_request', editable: true, referenceable: true },
  { path: 'koboldcpp.request_parameters.max_tokens', label: '最大生成トークン数', purpose: '応答の上限', keywords: ['トークン'],
    constraints: { minimum: 1 }, dependsOn: [], scope: ['global'], appliesAt: 'next_request', editable: true, referenceable: true },
];
const current = { gui: { font_scale: 120 }, koboldcpp: { server: { api_key: 'synthetic-secret' }, request_parameters: { max_tokens: 4096 } },
  integrations: { web_search: { api_token: 'synthetic-token' } }, context_compression: { trigger_tokens: 7000 } };
const defaults = { gui: { font_scale: 100 }, koboldcpp: { server: { api_key: 'default-secret' }, request_parameters: { max_tokens: 2048 } },
  integrations: { web_search: { api_token: 'default-token' } }, context_compression: { trigger_tokens: 5000 } };

test('外部接続と起動設定は会話の参照結果でも編集不可にする', () => {
  for (const path of ['integrations.web_search.enabled', 'koboldcpp.server.startup_parameters', 'agent_harness.enabled']) {
    const entry = { ...catalog[0], path };
    const [result] = searchConfigurationSettingReferences({ catalog: [entry], query: path, current, defaults });
    assert.ok(!result || result.editable === false);
  }
});

test('許可済み設定だけを名前・目的・語句から検索し、現在値と初期値を返す', () => {
  for (const query of ['文字', '拡大', 'readability', 'gui.font_scale']) {
    const result = searchConfigurationSettingReferences({ catalog, query, current, defaults });
    assert.equal(result.length, 1);
    assert.deepEqual(result[0], {
      path: 'gui.font_scale', label: '会話文字サイズ', purpose: '会話の文字を拡大・縮小します。',
      constraints: { minimum: 80, maximum: 140, step: 10 }, dependsOn: [], scope: ['global'],
      appliesAt: 'immediate', editable: true, current: 120, default: 100,
    });
  }
  assert.deepEqual(searchConfigurationSettingReferences({ catalog, query: 'APIキー', current, defaults }), []);
  assert.deepEqual(searchConfigurationSettingReferences({ catalog, query: '認証', current, defaults }), []);
  assert.deepEqual(searchConfigurationSettingReferences({ catalog, query: '起動引数', current, defaults }), []);
  assert.deepEqual(searchConfigurationSettingReferences({ catalog, query: 'Web検索トークン', current, defaults }), []);
  assert.deepEqual(searchConfigurationSettingReferences({ catalog, query: 'API token', current, defaults }), []);
  assert.deepEqual(searchConfigurationSettingReferences({ catalog, query: 'Client secret', current, defaults }), []);
  assert.deepEqual(searchConfigurationSettingReferences({ catalog, query: 'koboldcpp.request_parameters.max_tokens', current, defaults })[0], {
    path: 'koboldcpp.request_parameters.max_tokens', label: '最大生成トークン数', purpose: '応答の上限', constraints: { minimum: 1 },
    dependsOn: [], scope: ['global'], appliesAt: 'next_request', editable: true, current: 4096, default: 2048,
  });
  assert.deepEqual(searchConfigurationSettingReferences({ catalog, query: 'context_compression.trigger_tokens', current, defaults })[0], {
    path: 'context_compression.trigger_tokens', label: '圧縮開始トークン数', purpose: '圧縮を始める量', constraints: { minimum: 1 },
    dependsOn: [], scope: ['global'], appliesAt: 'next_request', editable: true, current: 7000, default: 5000,
  });
  assert.equal(JSON.stringify(searchConfigurationSettingReferences({ catalog, query: '文字', current, defaults })).includes('secret'), false);
});

test('空・過大・不正な検索と結果上限を決定的に扱う', () => {
  assert.deepEqual(searchConfigurationSettingReferences({ catalog, query: '   ', current, defaults }), []);
  assert.throws(() => searchConfigurationSettingReferences({ catalog, query: 'x'.repeat(513), current, defaults }), TypeError);
  assert.throws(() => searchConfigurationSettingReferences({ catalog, query: { value: '文字' }, current, defaults }), TypeError);
  assert.throws(() => searchConfigurationSettingReferences({ catalog, query: '文字', current, defaults, limit: 21 }), TypeError);
  const many = Array.from({ length: 12 }, (_, index) => ({ ...catalog[0], path: `gui.font_scale_${index}`,
    label: index === 0 ? '文字' : `文字設定 ${index}`, purpose: `表示文字を調整 ${index}`, keywords: ['文字'] }));
  const results = searchConfigurationSettingReferences({ catalog: many, query: '文字', current: { gui: {} }, defaults: { gui: {} } });
  assert.equal(results.length, 8);
  assert.equal(results[0].path, 'gui.font_scale_0');
});

test('不正または曖昧なカタログは全件を拒否し、部分結果を返さない', () => {
  for (const invalidCatalog of [
    [...catalog, { ...catalog[0] }],
    [{ ...catalog[0], path: '__proto__.polluted' }],
    [{ ...catalog[0], scope: ['global', 'machine'] }],
    [{ ...catalog[0], referenceable: 'yes' }],
    [{ ...catalog[0], label: ' '.repeat(5000) }],
  ]) {
    assert.throws(() => searchConfigurationSettingReferences({ catalog: invalidCatalog, query: '文字', current, defaults }), TypeError);
  }
});

test('返却したカタログ値の変更は次の検索に影響しない', () => {
  const result = searchConfigurationSettingReferences({ catalog, query: '文字', current, defaults });
  result[0].constraints.minimum = -1;
  result[0].scope.push('machine');
  const next = searchConfigurationSettingReferences({ catalog, query: '文字', current, defaults });
  assert.equal(next[0].constraints.minimum, 80);
  assert.deepEqual(next[0].scope, ['global']);
});
