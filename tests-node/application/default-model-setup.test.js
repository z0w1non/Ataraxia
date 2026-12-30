import test from 'node:test';
import assert from 'node:assert/strict';
import { setupDefaultModels, defaultModelCatalog } from '../../src/application/default-model-setup.js';
import { readFile } from 'node:fs/promises';

test('既定モデルの取得は選択済み設定を変更せず各ファイルを検証付きで依頼する', async () => {
  const calls = [];
  const results = await setupDefaultModels({ install: async (model) => {
    calls.push(model);
    return { file: model.file, status: 'installed' };
  } });
  assert.deepEqual(calls.map((model) => model.kind), ['main', 'transcription', 'embedding']);
  assert.deepEqual(results.map((item) => item.status), ['installed', 'installed', 'installed']);
  for (const model of defaultModelCatalog) {
    assert.match(model.sha256, /^[a-f0-9]{64}$/u);
    assert.match(model.url, /^https:\/\/huggingface\.co\//u);
    assert.ok(model.license && model.file);
  }
});

test('初期設定はモデルを未選択にして取得対象をカタログに保持する', async () => {
  const config = JSON.parse(await readFile(new URL('../../config.json', import.meta.url), 'utf8'));
  const fields = { main: 'model_file', transcription: 'transcription_model_file', embedding: 'embedding_model_file' };
  for (const model of defaultModelCatalog) {
    assert.equal(config.koboldcpp.paths[fields[model.kind]], '');
    assert.ok(model.file);
  }
});

test('取得失敗は成功として扱わず後続の取得を開始しない', async () => {
  const calls = [];
  await assert.rejects(setupDefaultModels({ install: async (model) => {
    calls.push(model.kind);
    throw new Error('synthetic download failure');
  } }), /synthetic download failure/u);
  assert.deepEqual(calls, ['main']);
});
