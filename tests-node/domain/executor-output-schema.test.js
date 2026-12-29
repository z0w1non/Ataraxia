import test from 'node:test';
import { getRequiredArtifactContract } from '../../src/domain/workspace-artifact-contract.js';
import assert from 'node:assert/strict';
import { createExecutorOutputSchema } from '../../src/domain/executor-output-schema.js';
import { assertJsonSchema } from '../../src/domain/json-schema-validation.js';

const schema = { type: 'object', properties: { commands: { type: 'array', items: { type: 'object',
  properties: { command_id: { type: 'string' }, arguments: { type: 'array', items: { type: 'string' } } } } } } };

test('Executor schema limits command count and IDs to the task approved command set without mutating the shared contract', () => {
  const before = structuredClone(schema);
  const empty = createExecutorOutputSchema(schema, []);
  const available = createExecutorOutputSchema(schema, [{ id: 'git_status' }, { id: 'git_diff_check' }]);
  assert.equal(empty.properties.commands.maxItems, 0);
  assert.equal(available.properties.commands.maxItems, 2);
  assert.deepEqual(available.properties.commands.items.properties.command_id.enum, ['git_status', 'git_diff_check']);
  assert.deepEqual(schema, before);
  assert.equal(createExecutorOutputSchema({ ...schema, properties: { ...schema.properties,
    commands: { ...schema.properties.commands, maxItems: 1 } } }, [{ id: 'git_status' }, { id: 'git_diff_check' }])
    .properties.commands.maxItems, 1);
});

test('Executor schema rejects malformed or duplicate command identifiers and invalid command contracts', () => {
  assert.throws(() => createExecutorOutputSchema(schema, [{ id: 'bad id' }]), { code: 'EXECUTOR_SCHEMA_INVALID' });
  assert.throws(() => createExecutorOutputSchema(schema, [{ id: 'git_status' }, { id: 'git_status' }]), { code: 'EXECUTOR_SCHEMA_INVALID' });
  assert.throws(() => createExecutorOutputSchema({ type: 'object', properties: {} }, []), { code: 'EXECUTOR_SCHEMA_INVALID' });
});

test('explicit create artifacts accept required structured sections without requiring a file diff', () => {
  const artifactSchema = { type: 'object', required: ['result', 'role_text', 'file_changes', 'commands'],
    properties: { result: { type: 'string' }, role_text: { type: 'string' }, file_changes: { type: 'array' },
      commands: schema.properties.commands }, additionalProperties: false };
  const result = createExecutorOutputSchema(artifactSchema, [], {
    paths: ['brief.md'], pathActions: [{ path: 'brief.md', action: 'create' }], headings: ['Scope', 'Risks'],
  });
  assert.ok(result.properties.artifact_sections);
  assert.deepEqual(result.properties.artifact_sections.required, ['Scope', 'Risks']);
  assert.ok(!result.required.includes('file_changes'));
  assert.ok(result.required.includes('artifact_sections'));
  assert.equal(Object.hasOwn(result.properties, 'file_changes'), false);
  assert.equal(result.additionalProperties, false);
  assertJsonSchema({ result: 'prepared', role_text: '作成しました', commands: [], artifact_sections: {
    Scope: '- Known scope', Risks: '- Unknown risk',
  } }, result);
  assert.throws(() => assertJsonSchema({ result: 'prepared', role_text: '作成しました', commands: [],
    artifact_sections: { Scope: '- Known scope' } }, result));
  assert.throws(() => assertJsonSchema({ result: 'prepared', role_text: '作成しました', commands: [],
    file_changes: [] }, result));
});

test('実装資料がない場合は未確認節を構造化して要求する', () => {
  const contract = getRequiredArtifactContract({ goal: 'brief.md を作成。実装資料がないため仮定と未確認事項を記載してください。「方針」「仮定と未確認事項」の見出しを含めてください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","実装資料がないため仮定と未確認事項を記載してください。","「方針」「仮定と未確認事項」の見出しを含めてください。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["方針","仮定と未確認事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"仮定と未確認事項","forbidden_paths":[]}} });
  const base = { type: 'object', required: ['file_changes', 'commands'], properties: {
    commands: schema.properties.commands, file_changes: { type: 'array' },
  } };
  const result = createExecutorOutputSchema(base, [], contract);
  assert.deepEqual(result.properties.artifact_sections.required, ['方針']);
  const output = { commands: [], artifact_sections: { 方針: '- 段階移行する。' }, artifact_unknowns: {
    heading: '仮定と未確認事項', missing_evidence: 'implementation_evidence_not_provided', unverified_detail: '対応端末の対象範囲',
  } };
  assertJsonSchema(output, result);
  assert.throws(() => assertJsonSchema({ ...output, artifact_unknowns: { heading: '仮定と未確認事項' } }, result));
});

test('明示評価対象は実質的な節と評価文を個別に要求する', () => {
  const artifactSchema = { type: 'object', required: ['file_changes', 'commands'], properties: {
    commands: schema.properties.commands, file_changes: { type: 'array' },
  } };
  const result = createExecutorOutputSchema(artifactSchema, [], { paths: ['brief.md'],
    pathActions: [{ path: 'brief.md', action: 'create' }], headings: ['移行段階', '復旧手順', '未確認事項'], structuredUnknownsHeading: '未確認事項', independentHeadings: ['復旧手順'] }, [], ['互換性', '運用影響']);
  assert.ok(Object.keys(result.properties).indexOf('artifact_evaluations') < Object.keys(result.properties).indexOf('artifact_sections'));
  assert.equal(result.properties.artifact_sections.properties.移行段階.minLength, undefined);
  const output = { commands: [], artifact_sections: { 移行段階: '計画', 復旧手順: '復旧' },
    artifact_unknowns: { heading: '未確認事項', missing_evidence: '資料が提供されていない。', unverified_detail: '対象の仕様は未確認。' },
    artifact_evaluations: { 互換性: { heading: '移行段階', assessment: '対応端末を確認する。', conclusion: '非対応端末では旧方式を使う。' },
      運用影響: { heading: '移行段階', assessment: '担当者の対応を確認する。', conclusion: '窓口の手順を更新する。' } } };
  assertJsonSchema(output, result);
  assert.throws(() => assertJsonSchema({ ...output, artifact_evaluations: { 互換性: output.artifact_evaluations.互換性 } }, result));
  assert.throws(() => assertJsonSchema({ ...output, artifact_evaluations: { ...output.artifact_evaluations,
    運用影響: { heading: '未確認事項', assessment: '担当者の対応を確認する。', conclusion: '窓口の手順を更新する。' } } }, result));
  assert.throws(() => assertJsonSchema({ ...output, artifact_evaluations: { ...output.artifact_evaluations,
    互換性: { heading: '移行段階', assessment: '対応端末を確認する。' } } }, result));
});

test('評価と独立した見出しにも本文を指定できる', () => {
  const base = { type: 'object', required: ['file_changes', 'commands'], properties: {
    commands: schema.properties.commands, file_changes: { type: 'array' },
  } };
  const contract = { paths: ['brief.md'], pathActions: [{ path: 'brief.md', action: 'create' }],
    headings: ['方針', '復旧', '例外', '未確認事項'], structuredUnknownsHeading: '未確認事項', independentHeadings: ['復旧'], bulletsPerHeading: 1, bulletLabels: [] };
  const result = createExecutorOutputSchema(base, [], contract, [], ['互換性', '依存関係']);
  assert.deepEqual(result.properties.artifact_sections.required, ['復旧']);
  assert.equal(result.properties.artifact_sections.properties.復旧.type, 'string');
  assert.ok(result.required.includes('artifact_evaluations'));
  assert.equal(result.properties.artifact_evaluation_sections, undefined);
  assert.deepEqual(result.properties.artifact_evaluations.required, ['互換性', '依存関係']);
  assert.deepEqual(result.properties.artifact_evaluations.properties.互換性.properties.heading.enum, ['方針', '例外']);
  assert.ok(result.required.includes('artifact_unknowns'));
  assert.equal(result.properties.artifact_unknowns.properties.missing_evidence.type, 'string');
  const labeled = createExecutorOutputSchema(base, [], { ...contract, bulletLabels: ['提案:'] }, [], ['互換性', '依存関係']);
  assert.ok(labeled.properties.artifact_sections);
});

test('全見出しを個別評価から構成できる場合は重複する節本文を要求しない', () => {
  const base = { type: 'object', required: ['file_changes', 'commands'], properties: {
    commands: schema.properties.commands, file_changes: { type: 'array' },
  } };
  const contract = { paths: ['brief.md'], pathActions: [{ path: 'brief.md', action: 'create' }],
    headings: ['方針', '例外', '未確認事項'], structuredUnknownsHeading: '未確認事項', bulletLabels: [] };
  const result = createExecutorOutputSchema(base, [], contract, [], ['互換性', '運用影響']);
  assert.equal(result.properties.artifact_sections, undefined);
  assert.ok(!result.required.includes('artifact_sections'));
  assert.deepEqual(result.properties.artifact_evaluations.properties.互換性.properties.heading.enum, ['方針', '例外']);
});

test('復旧手順は評価項目を流用せず独立した節として要求する', () => {
  const base = { type: 'object', required: ['file_changes', 'commands'], properties: {
    commands: schema.properties.commands, file_changes: { type: 'array' },
  } };
  const result = createExecutorOutputSchema(base, [], { paths: ['brief.md'],
    pathActions: [{ path: 'brief.md', action: 'create' }], headings: ['移行段階', '復旧手順'], independentHeadings: ['復旧手順'] }, [], ['互換性', '運用影響']);
  assert.ok(result.required.includes('artifact_sections'));
  assert.deepEqual(result.properties.artifact_sections.required, ['復旧手順']);
  assert.deepEqual(result.properties.artifact_evaluations.properties.互換性.properties.heading.enum, ['移行段階']);
});

test('エラー処理を明示した評価対象は失敗時の扱いも要求する', () => {
  const base = { type: 'object', required: ['file_changes', 'commands'], properties: {
    commands: schema.properties.commands, file_changes: { type: 'array' },
  } };
  const item = '空行の検証とエラー処理';
  const result = createExecutorOutputSchema(base, [], { paths: ['brief.md'],
    pathActions: [{ path: 'brief.md', action: 'create' }], headings: ['検証', '未確認事項'], failureHandlingItems: [item] }, [], [item]);
  const output = { commands: [], artifact_sections: { 検証: '提案: 行を検査する。', 未確認事項: '資料は未提供。' },
    artifact_evaluations: { [item]: { heading: '検証', assessment: '空白だけの行を検出する。', conclusion: '空行は除外する。' } } };
  assert.throws(() => assertJsonSchema(output, result));
  output.artifact_evaluations[item].failure_handling = '空行を除外して件数を記録する。';
  assertJsonSchema(output, result);
});

test('明示された複数の成果物は変更数とパスと操作をスキーマで制約する', () => {
  const artifactSchema = { type: 'object', required: ['file_changes', 'commands'], properties: {
    commands: schema.properties.commands, file_changes: { type: 'array', items: { type: 'object', properties: {
      path: { type: 'string' }, action: { type: 'string', enum: ['create', 'modify', 'delete'] },
    } } },
  } };
  const result = createExecutorOutputSchema(artifactSchema, [], { paths: ['source.py', 'test_source.py'],
    pathActions: [{ path: 'source.py', action: 'modify' }, { path: 'test_source.py', action: 'create' }] });
  const changes = result.properties.file_changes;
  assert.equal(changes.minItems, 2);
  assert.equal(changes.maxItems, 2);
  assert.deepEqual(changes.items.properties.path.enum, ['source.py', 'test_source.py']);
  assert.deepEqual(changes.items.properties.action.enum, ['modify', 'create']);
  assert.equal(artifactSchema.properties.file_changes.minItems, undefined);
});

test('変更基準ハッシュは提示済みの作業領域と新規空ファイルの値に限定する', () => {
  const artifactSchema = { ...schema, properties: { ...schema.properties, file_changes: { type: 'array', items: {
    type: 'object', properties: { path: { type: 'string' }, action: { type: 'string' }, base_hash: { type: 'string' } },
  } } } };
  const hash = 'a'.repeat(64);
  const result = createExecutorOutputSchema(artifactSchema, [], { paths: ['source.py', 'test.py'], pathActions: [
    { path: 'source.py', action: 'modify' }, { path: 'test.py', action: 'create' },
  ] }, [{ path: 'source.py', sha256: hash, content_available: true }]);
  const variants = result.properties.file_changes.items.anyOf;
  assert.deepEqual(variants.map((item) => item.properties.base_hash.enum[0]),
    [hash, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855']);
  assert.doesNotThrow(() => assertJsonSchema({ path: 'source.py', action: 'modify', base_hash: hash }, result.properties.file_changes.items));
  assert.throws(() => assertJsonSchema({ path: 'source.py', action: 'modify', base_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' }, result.properties.file_changes.items));
});
