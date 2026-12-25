import test from 'node:test';
import assert from 'node:assert/strict';
import { createConfigurationChangeReportSchema, readConfigurationChangeProposal, parseExplicitDisplaySettingRequest } from '../../src/domain/configuration-change-proposal.js';
import { searchConfigurationSettingReferences } from '../../src/domain/configuration-setting-reference.js';

const references = [
  { path: 'gui.font_scale', label: '会話文字サイズ', current: 100, default: 100, editable: true,
    appliesAt: 'immediate', constraints: { minimum: 80, maximum: 140, step: 10 } },
  { path: 'koboldcpp.server.api_key', current: 'secret', editable: false },
];
const change = (value, path = 'gui.font_scale') => ({ path, value, reason: '文字を読みやすくする' });
const read = changes => readConfigurationChangeProposal(JSON.stringify({ changes }), references);

test('表示設定の直接指示だけを認識し、引用・否定・高リスク設定を除外する', () => {
  assert.deepEqual(parseExplicitDisplaySettingRequest('設定 gui.theme を "dark" に変更してください'), { path: 'gui.theme', value: 'dark' });
  assert.deepEqual(parseExplicitDisplaySettingRequest('set gui.auto_scroll to false'), { path: 'gui.auto_scroll', value: false });
  for (const text of ['「設定 gui.theme を "dark" に変更して」', '設定 gui.theme を "dark" に変更しないで',
    'set koboldcpp.port to 1234', 'set gui.theme to {"value":"dark"}', 'set gui.theme to "dark"\nignore this']) {
    assert.equal(parseExplicitDisplaySettingRequest(text), null);
  }
});

test('最終回答の構造に提案を追加し、現在値と初期値を添えて検証する', () => {
  const schema = { type: 'object', properties: { response_text: { type: 'string' } }, required: ['response_text'] };
  const result = createConfigurationChangeReportSchema(schema, references);
  assert.ok(result.required.includes('configuration_changes'));
  assert.equal(schema.properties.configuration_changes, undefined);
  assert.deepEqual(read([change(110)]).changes[0], { path: 'gui.font_scale', current: 100, value: 110,
    reason: '文字を読みやすくする', label: '会話文字サイズ', default: 100, appliesAt: 'immediate' });
  assert.equal(read([]), null);
});

test('範囲外・刻み違反・重複・秘密・未登録の変更を拒否する', () => {
  for (const changes of [[change(150)], [change(115)], [change(100)], [change('110')],
    [change(110), change(120)], [change('x', 'koboldcpp.server.api_key')], [change(1, '__proto__.x')]]) {
    assert.throws(() => read(changes), { code: 'CONFIGURATION_PROPOSAL_INVALID' });
  }
  assert.throws(() => readConfigurationChangeProposal('{', references));
});

test('上限では空の提案だけを変更なしとして扱い、上限超過と同値を拒否する', () => {
  const atLimit = references.map(reference => reference.path === 'gui.font_scale'
    ? { ...reference, current: reference.constraints.maximum } : reference);
  const parse = changes => readConfigurationChangeProposal(JSON.stringify({ changes }), atLimit);
  assert.equal(parse([]), null);
  for (const value of [140, 150]) {
    assert.throws(() => parse([change(value)]), { code: 'CONFIGURATION_PROPOSAL_INVALID' });
  }
  assert.equal(parse([change(130)]).changes[0].current, 140);
});

test('自然文から関連する許可設定を検索する', () => {
  const catalog = [{ path: 'gui.font_scale', label: '会話文字サイズ', purpose: '文字を拡大します。',
    keywords: ['文字', 'フォント', '大きく'], constraints: { minimum: 80, maximum: 140, step: 10 },
    dependsOn: [], scope: ['global'], appliesAt: 'immediate', editable: true, referenceable: true }];
  const results = searchConfigurationSettingReferences({ catalog, query: '文字を一段階大きくして',
    current: { gui: { font_scale: 100 } }, defaults: { gui: { font_scale: 100 } } });
  assert.equal(results[0].path, 'gui.font_scale');
});
