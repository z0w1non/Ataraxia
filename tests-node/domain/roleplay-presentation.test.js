import test from 'node:test';
import assert from 'node:assert/strict';
import { assertRoleplayFormat, assertRoleplayFormatEvidence, assertRoleplayFormatPart, compileRoleplayFormat, createRoleplayFormatPartRole, createRoleplayFormatSources, createRoleplayPresentationSchema, matchesRoleplayOrder, normalizeRoleplayPresentation, resolveRoleplaySeparator, selectRoleplayFormatSource } from '../../src/domain/roleplay-presentation.js';

const schema = { type: 'object', additionalProperties: false, required: ['result', 'role_text', 'response_text'],
  properties: { result: { type: 'string' }, role_text: { type: 'string' }, response_text: { type: 'string' } } };

test('書式解釈を復旧できない場合も生成側の囲みを二重に描画しない', () => {
  const value = { result: '完了', role_text: '案内', presentation: { separator: '\n', segments: [
    { kind: 'dialogue', prefix: '「', suffix: '」', text: '「こちらです。」' },
    { kind: 'narration', prefix: '*', suffix: '*', text: '*指す*' },
  ] } };
  assert.equal(normalizeRoleplayPresentation(value, schema).response_text, '「こちらです。」\n*指す*');
});

test('順序契約の種類数が不正なら描画前に拒否する', () => {
  const format = { dialogue_template: '{text}', narration_template: '{text}', dialogue_policy: 'required',
    narration_policy: 'optional', separator: '\n' };
  for (const order of [{ mode: 'free', kinds: ['dialogue'] }, { mode: 'first', kinds: [] },
    { mode: 'ends', kinds: ['dialogue'] }, { mode: 'grouped', kinds: ['dialogue'] }]) {
    assert.throws(() => assertRoleplayFormat({ ...format, order }), { code: 'ROLEPLAY_FORMAT_INVALID' });
  }
});

test('書式の引用は選択元の実在する範囲に限定し区間の区切りと混同しない', () => {
  const sources = createRoleplayFormatSources({ current: '台詞を「」で囲む。区間は「|」で区切る。' });
  const selected = { source_id: 'P1', quote: '台詞を「」で囲む。' };
  assert.equal(selectRoleplayFormatSource(selected, sources)[0].text, selected.quote);
  assert.throws(() => selectRoleplayFormatSource({ ...selected, quote: '存在しない指定' }, sources));
  assert.equal(resolveRoleplaySeparator('*', selected, sources), '\n');
  assert.equal(resolveRoleplaySeparator('|', { source_id: 'P2', quote: '区間は「|」で区切る。' }, sources), '|');
  assert.equal(resolveRoleplaySeparator('|', { source_id: 'none', quote: '' }, sources), '\n');
});

test('書式判断は入力の出典IDと区切りを検証する', () => {
  const sources = createRoleplayFormatSources({ current: '案内して。', conditions: [
    { scope: 'project', text: '台詞は「」で囲む。地の文は書かない。' }] });
  const role = createRoleplayFormatPartRole('dialogue', sources);
  assert.ok(role.output_schema.properties.decision.properties.source_id.enum.includes('P2'));
  const decision = { mode: 'literal', source_id: 'P2', prefix: '「', suffix: '」' };
  assert.equal(assertRoleplayFormatPart('dialogue', decision, { sources }), true);
  assert.throws(() => assertRoleplayFormatPart('dialogue', { ...decision, source_id: 'P1' }, { sources }));
  assert.throws(() => assertRoleplayFormatPart('dialogue', { ...decision, source_id: 'missing' }, { sources }));
  assert.equal(assertRoleplayFormatPart('order', { mode: 'free', kinds: ['dialogue'], source_id: 'none' }, { sources }), true);
  const long = createRoleplayFormatSources({ current: '文。'.repeat(100) });
  assert.equal(long.map(source => source.text).join(''), '文。'.repeat(100));
});

test('書式の区切りは適用元の引用と一致し、指定された並びを描画時に検証する', () => {
  const parts = { dialogue_prefix: '「', dialogue_suffix: '」', narration_prefix: '*', narration_suffix: '*',
    separator: '\n', voice: '丁寧', dialogue_policy: 'required', narration_policy: 'required',
    order: { mode: 'exact', kinds: ['narration', 'dialogue'] } };
  const evidence = { dialogue: { mode: 'literal', scope: 'project', quote: '台詞を「」で囲む' },
    narration: { mode: 'literal', scope: 'session', quote: '地の文は * で囲む' },
    order: { scope: 'current', quote: '地の文の後に台詞' } };
  const context = { current: '地の文の後に台詞', conditions: [{ scope: 'project', text: '台詞を「」で囲む' },
    { scope: 'session', text: '地の文は * で囲む' }] };
  assert.doesNotThrow(() => assertRoleplayFormatEvidence(parts, evidence, context));
  assert.throws(() => assertRoleplayFormatEvidence({ ...parts, dialogue_prefix: '', dialogue_suffix: '' }, evidence, context));
  assert.throws(() => assertRoleplayFormatEvidence(parts, { ...evidence, dialogue: { ...evidence.dialogue, quote: '架空の指定「」' } }, context));
  const format = compileRoleplayFormat(parts);
  const value = { result: 'ok', role_text: '案内', presentation: { segments: ['示す', 'こちらです。'] } };
  const segmentsSchema = createRoleplayPresentationSchema(schema, format).properties.presentation.properties.segments;
  assert.equal(segmentsSchema.minItems, 2);
  assert.equal(segmentsSchema.maxItems, 2);
  assert.equal(segmentsSchema.items.type, 'string');
  assert.throws(() => normalizeRoleplayPresentation({ ...value, presentation: { segments: ['示す'] } }, schema, format));
  let segments;
  assert.equal(normalizeRoleplayPresentation(value, schema, format, value => { segments = value; }).response_text,
    '*示す*\n「こちらです。」');
  assert.deepEqual(segments.map(segment => segment.kind), ['narration', 'dialogue']);
});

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
    separator: '\n', voice: '丁寧', dialogue_policy: 'required', narration_policy: 'required', order: { mode: 'free', kinds: [] } };
  assert.deepEqual(compileRoleplayFormat(parts), { dialogue_template: '「{text}」', narration_template: '*{text}*',
    separator: '\n', voice: '丁寧', dialogue_policy: 'required', narration_policy: 'required', order: { mode: 'free', kinds: [] } });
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

test('別の区間の囲みを含む文と空の区間を拒否する', () => {
  const format = { dialogue_template: '「{text}」', narration_template: '*{text}*', separator: '\n',
    voice: '', dialogue_policy: 'required', narration_policy: 'optional' };
  const value = text => ({ result: 'ok', role_text: '', presentation: { segments: [{ kind: 'dialogue', text }] } });
  assert.throws(() => normalizeRoleplayPresentation(value('*桟橋を示す*'), schema, format), { code: 'ROLEPLAY_SEGMENT_INVALID' });
  assert.throws(() => normalizeRoleplayPresentation(value('   '), schema, format), { code: 'ROLEPLAY_SEGMENT_INVALID' });
  assert.equal(normalizeRoleplayPresentation(value('「こちらです。」'), schema, format).response_text, '「こちらです。」');
  assert.equal(normalizeRoleplayPresentation(value('こちらです。'), schema, format).response_text, '「こちらです。」');
});

test('回答検査には描画した区間と区間種別を欠落なく渡す', () => {
  const format = { dialogue_template: '「{text}」', narration_template: '*{text}*', separator: '\n',
    voice: '', dialogue_policy: 'required', narration_policy: 'optional' };
  const value = { result: 'ok', role_text: '案内', presentation: { segments: [
    { kind: 'narration', text: '桟橋を示す。手を下ろす。' }, { kind: 'dialogue', text: 'こちらです。お進みください。' }] } };
  let segments;
  const result = normalizeRoleplayPresentation(value, schema, format, value => { segments = value; });
  assert.deepEqual(segments.map(({ kind }) => kind), ['narration', 'dialogue']);
  assert.equal(segments.map(({ text }) => text).join(''), result.response_text);
  assert.equal(segments.length, 2);
});
