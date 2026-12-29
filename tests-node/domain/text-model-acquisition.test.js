import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTextModelSource, recommendTextModels } from '../../src/domain/text-model-acquisition.js';
import { curatedTextModels } from '../../src/domain/curated-text-models.js';
import { auditTextModelCatalog } from '../../scripts/audit-text-model-catalog.js';

test('取得元は Hugging Face の単一 GGUF に限定する', () => {
  assert.deepEqual(parseTextModelSource('https://huggingface.co/owner/repo/', 'model.Q4.gguf'),
    { repository: 'owner/repo', file: 'model.Q4.gguf' });
  for (const [repo, file] of [['https://example.com/a/b', 'x.gguf'], ['a/b?x', 'x.gguf'],
    ['a/b', '../x.gguf'], ['a/b', 'x-00001-of-00002.gguf'], ['a/b', 'x.bin']]) {
    assert.throws(() => parseTextModelSource(repo, file));
  }
});

test('固定候補の指紋と配布区分を検査し容量境界で推薦を変える', () => {
  assert.ok(curatedTextModels.every(model => /^[a-f0-9]{64}$/u.test(model.sha256)
    && /^[a-f0-9]{40}$/u.test(model.revision) && model.bytes > 0 && model.url.includes(model.revision)));
  assert.ok(curatedTextModels.some(model => model.distribution === 'derivative'));
  assert.equal(new Set(curatedTextModels.map(model => model.repository + '/' + model.file)).size, curatedTextModels.length);
  for (const model of curatedTextModels) {
    assert.deepEqual(parseTextModelSource(model.repository, model.file), { repository: model.repository, file: model.file });
    assert.ok(['official', 'third-party', 'derivative'].includes(model.distribution));
    assert.ok(model.quantization);
  }
  const models = [{ bytes: 1000, kvBytesPerToken: 2, purposes: ['work'] }];
  const options = { purpose: 'work', context: 512, runtimeReserve: 10, freeRam: 2034 };
  assert.equal(recommendTextModels(models, { ...options, freeVram: 2034 })[0].status, 'gpu');
  assert.equal(recommendTextModels(models, { ...options, freeVram: 2033 })[0].status, 'cpu_or_partial');
  assert.equal(recommendTextModels(models, { ...options, freeVram: 0, freeRam: 0 })[0].status, 'insufficient');
  assert.equal(recommendTextModels(models, { purpose: 'work' })[0].status, 'unknown');
  assert.throws(() => recommendTextModels(models, { context: 0 }));
});

test('Gemma の公式版と派生版を区別し GLM と Qwen Coder の派生元を保持する', () => {
  const gemma = curatedTextModels.filter(model => model.family.toLowerCase() === 'gemma');
  assert.ok(gemma.some(model => model.distribution === 'official' && model.repository.startsWith('google/')));
  assert.ok(gemma.some(model => model.distribution === 'derivative' && model.base?.startsWith('google/')));
  for (const family of ['glm', 'qwen-coder']) {
    assert.ok(curatedTextModels.some(model => model.family.toLowerCase() === family
      && model.distribution === 'derivative' && model.base?.startsWith('huihui-ai/')));
  }
});

test('系列の棚卸しは公式と派生を別々に照合し未照合の理由を残す', () => {
  const rows = auditTextModelCatalog();
  assert.deepEqual(rows.find(row => row.family === 'Gemma').missing, []);
  assert.deepEqual(rows.find(row => row.family === 'Phi').missing, []);
  assert.ok(rows.find(row => row.family === 'KARAKURI').missing.length > 0);
  assert.ok(curatedTextModels.some(model => model.familyRoot === 'Qwen' && model.family === 'Qwen-Coder'));
  assert.ok(curatedTextModels.some(model => model.family === 'Qwen' && model.familyRoot === 'Qwen'));
  for (const repository of ['unsloth/Phi-4-mini-instruct-GGUF', 'mradermacher/Mistral-7B-Instruct-v0.3-abliterated-GGUF']) {
    const variants = curatedTextModels.filter(model => model.repository === repository).map(model => model.quantization);
    assert.ok(variants.includes('Q3_K_M') && variants.includes('Q4_K_M') && variants.includes('Q8_0'));
  }
  assert.ok(auditTextModelCatalog([]).every(row => row.missing.length === 2));
  const phi = rows.find(row => row.family === 'Phi');
  assert.ok(phi.quantizations.light.length && phi.quantizations.high.length);
});
