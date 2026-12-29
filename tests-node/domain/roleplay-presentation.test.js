import test from 'node:test';
import assert from 'node:assert/strict';
import { assertRoleplayFormat, compileRoleplayFormat, createRoleplayPresentationSchema, matchesRoleplayOrder, normalizeRoleplayPresentation } from '../../src/domain/roleplay-presentation.js';

const schema = { type: 'object', additionalProperties: false, required: ['result', 'role_text', 'response_text'],
  properties: { result: { type: 'string' }, role_text: { type: 'string' }, response_text: { type: 'string' } } };

test('順序制約は開始、終了、まとまり、厳密な並びを区別する', () => {
  const kinds = ['narration', 'narration', 'dialogue', 'narration'];
  assert.equal(matchesRoleplayOrder(kinds, { mode: 'free', kinds: [] }), true);
  assert.equal(matchesRoleplayOrder(kinds, { mode: 'first', kinds: ['narration'] }), true);
  assert.equal(matchesRoleplayOrder(kinds, { mode: 'last', kinds: ['dialogue'] }), false);
  assert.equal(matchesRoleplayOrder(kinds, { mode: 'grouped', kinds: ['narration', 'dialogue'] }), false);
  assert.equal(matchesRoleplayOrder(['narration', 'narration', 'dialogue'], { mode: 'grouped', kinds: ['narration', 'dialogue'] }), true);
  assert.equal(matchesRoleplayOrder(kinds, { mode: 'exact', kinds }), true);
  assert.equal(matchesRoleplayOrder(kinds, { mode: 'exact', kinds: ['narration', 'dialogue'] }), false);
  assert.equal(matchesRoleplayOrder([], { mode: 'free', kinds: [] }), false);
});

test('モデルが返した前後の区切りをそのまま描画用の形式に変換する', () => {
  const parts = { dialogue_prefix: '「', dialogue_suffix: '」', narration_prefix: '*', narration_suffix: '*',
    separator: '\n', voice: '丁寧', dialogue_policy: 'required', narration_policy: 'required' };
  assert.deepEqual(compileRoleplayFormat(parts), { dialogue_template: '「{text}」', narration_template: '*{text}*',
    separator: '\n', voice: '丁寧', dialogue_policy: 'required', narration_policy: 'required' });
  assert.throws(() => compileRoleplayFormat({ ...parts, dialogue_prefix: null }));
});

test('役柄の台詞と地の文は指定された区切りをそのまま描画する', () => {
  const value = { result: 'ok', role_text: '案内', presentation: { separator: '\n', segments: [
    { kind: 'narration', prefix: '*', text: '桟橋を示す', suffix: '*' },
    { kind: 'dialogue', prefix: '「', text: 'こちらです。', suffix: '」' },
  ] } };
  assert.equal(createRoleplayPresentationSchema(schema).properties.response_text, undefined);
  assert.deepEqual(normalizeRoleplayPresentation(value, schema), { result: 'ok', role_text: '案内',
    response_text: '*桟橋を示す*\n「こちらです。」' });
  assert.throws(() => normalizeRoleplayPresentation({ ...value, presentation: { separator: '', segments: [] } }, schema));
  assert.equal(schema.required.includes('response_text'), true);
});

test('Coreの提示形式を各段落に適用しモデルに区切りを再生成させない', () => {
  const format = { dialogue_template: '「{text}」', narration_template: '*{text}*',
    separator: '\n', voice: '丁寧語', dialogue_policy: 'required', narration_policy: 'optional' };
  const value = { result: 'ok', role_text: '案内', presentation: { segments: [
    { kind: 'narration', text: '桟橋を示す' }, { kind: 'dialogue', text: 'こちらです。' },
  ] } };
  assert.equal(createRoleplayPresentationSchema(schema, format).properties.presentation.properties.separator, undefined);
  assert.equal(normalizeRoleplayPresentation(value, schema, format).response_text, '*桟橋を示す*\n「こちらです。」');
  const dialogueOnly = { ...format, narration_policy: 'forbidden' };
  assert.deepEqual(createRoleplayPresentationSchema(schema, dialogueOnly).properties.presentation.properties.segments.items.properties.kind.enum,
    ['dialogue']);
  assert.throws(() => normalizeRoleplayPresentation({ ...value, presentation: { segments: [
    { kind: 'narration', text: '桟橋を示す' },
  ] } }, schema, format));
  assert.equal(normalizeRoleplayPresentation({ ...value, presentation: { segments: [
    { kind: 'dialogue', text: '「こちらです。」' },
  ] } }, schema, dialogueOnly).response_text, '「こちらです。」');
  assert.throws(() => assertRoleplayFormat({ ...format, narration_template: '*' }));
  assert.throws(() => assertRoleplayFormat({ ...format, dialogue_template: '{text}{text}' }));
});
