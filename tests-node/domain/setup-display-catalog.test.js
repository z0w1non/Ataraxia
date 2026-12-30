import test from 'node:test';
import assert from 'node:assert/strict';
import { setupDisplayRows, displayAssetName, displayTextModel, assetDisplayMetadata } from '../../src/domain/setup-display-catalog.js';
import { curatedTextModels } from '../../src/domain/curated-text-models.js';
import { describeSetupFeatureProgress } from '../../src/domain/initial-setup-plan.js';

test('機能の進捗は共有資産だけでなく必要資産の容量を合算する', () => {
  const assets = [{ id: 'shared', bytes: 200 }, { id: 'image', bytes: 800 }, { id: 'video', bytes: 1800 }];
  const observations = { shared: { busy: true, progress: { phase: 'acquisition', bytes: 35, total: 100 } },
    image: { installed: true } };
  assert.deepEqual(describeSetupFeatureProgress(['shared', 'image', 'shared'], assets, observations),
    { phase: 'acquisition', bytes: 870, total: 1000 });
  assert.deepEqual(describeSetupFeatureProgress(['shared', 'video'], assets, observations),
    { phase: 'acquisition', bytes: 70, total: 2000 });
  observations.shared.progress = { phase: 'verification' };
  assert.equal(describeSetupFeatureProgress(['shared', 'video'], assets, observations).bytes, 200);
  observations.shared = { installed: true };
  assert.equal(describeSetupFeatureProgress(['shared', 'video'], assets, observations), null);
});

test('機能行を分離し共有資産の識別子を維持する', () => {
  const { features, supporting } = setupDisplayRows();
  const ltx = features.filter(f => ['video-ltx', 'video-lipsync'].includes(f.id));
  assert.equal(ltx.length, 2);
  assert.equal(ltx[0].primary, ltx[1].primary);
  assert.ok(supporting.includes('gemma-3-12b-fp4'));
  for (const f of features) assert.ok(f.assets.includes(f.primary) && displayAssetName(f.primary));
  assert.equal(displayAssetName(ltx[0].primary), 'ltx-2.3-22b-distilled-fp8.safetensors');
});

test('量子化と精度を区別しモデル名を重複させない', () => {
  assert.equal(assetDisplayMetadata('kobold-whisper-small-q5').quantization, 'Q5_1');
  assert.equal(assetDisplayMetadata('gemma-3-12b-fp4').precision, 'FP4 Mixed');
  const names = curatedTextModels.map(displayTextModel);
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual(names, curatedTextModels.map(model => model.file));
});
