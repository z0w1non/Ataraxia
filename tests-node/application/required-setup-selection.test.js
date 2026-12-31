import test from 'node:test';
import assert from 'node:assert/strict';
import { runSetupSelection, runInitialSetup } from '../../src/application/initial-setup.js';
import { curatedTextModels } from '../../src/domain/curated-text-models.js';
import { requiredSetupModelFile, requiredSetupModelIndex } from '../../src/domain/required-setup-items.js';

test('required setup model is the pinned Gemma 4 12B Q4_K_M distribution', () => {
  const model = curatedTextModels[requiredSetupModelIndex(curatedTextModels)];
  assert.equal(requiredSetupModelFile, 'gemma-4-12b-it-Q4_K_M.gguf');
  assert.equal(model.sha256, '0a270ec9fe6b34f4a0d33992b6135117b484ebc4766ab76b51d4ae8c457e4c42');
  assert.equal(model.quantization, 'Q4_K_M');
});

test('required libraries and model are processed even when omitted from the selection', async () => {
  const calls = [];
  const index = requiredSetupModelIndex(curatedTextModels);
  const ports = {
    inspectBackend: async id => { calls.push(['inspect', id]); return { installed: true }; },
    previewText: async i => { calls.push(['preview', i]); return { id: 'review', sha256: 'verified' }; },
    acquireText: async (id, select) => calls.push(['acquire', id, select]),
    selectBackend: async () => assert.fail('existing connection must be retained'),
  };
  const failures = await runSetupSelection({ libraries: [], models: [], assets: [], configureLibrary: false, configureModel: false, startBackend: false }, ports);
  assert.deepEqual(failures, []);
  assert.deepEqual(calls, [['inspect', 'llama-cpp'], ['preview', index], ['acquire', 'review', false]]);
});

test('KoboldCppは明示選択した場合だけ導入する', async () => {
  const calls = [];
  const ports = {
    inspectBackend: async id => { calls.push(['inspect', id]); return { installed: false }; },
    installBackend: async id => calls.push(['install', id]),
    previewText: async () => ({ id: 'review', sha256: 'verified' }),
    acquireText: async () => {},
  };
  const failures = await runSetupSelection({ libraries: [{ backend: 'koboldcpp', id: 'local-default' }], models: [], assets: [] }, ports);
  assert.deepEqual(failures, []);
  assert.deepEqual(calls, [['inspect', 'llama-cpp'], ['install', 'llama-cpp'], ['inspect', 'koboldcpp'], ['install', 'koboldcpp']]);
});

test('補助モデルの取得ではKoboldCppを暗黙に導入しない', async () => {
  const calls = [];
  await runInitialSetup({ mode: 'features', assets: ['kobold-whisper-small-q5', 'nomic-embed-text-v15-q8'] }, {
    inspectAsset: async () => ({ installed: false }),
    installAsset: async id => { calls.push(['asset', id]); return { ok: true }; },
    registerAsset: async id => calls.push(['register', id]),
    inspectBackend: async () => assert.fail('backend must not be inspected'),
    installBackend: async () => assert.fail('backend must not be installed'),
  });
  assert.deepEqual(calls, [['asset', 'kobold-whisper-small-q5'], ['register', 'kobold-whisper-small-q5'],
    ['asset', 'nomic-embed-text-v15-q8'], ['register', 'nomic-embed-text-v15-q8']]);
});

test('failure of one required library does not prevent other items from being processed', async () => {
  const calls = [];
  const ports = {
    inspectBackend: async id => { if (id === 'llama-cpp') throw new Error('offline'); return { installed: true }; },
    previewText: async () => ({ id: 'review', sha256: 'verified' }),
    acquireText: async (id, select) => calls.push([id, select]),
    selectBackend: async () => assert.fail('failed library must not be selected'),
  };
  const failures = await runSetupSelection({ libraries: [], models: [], assets: [], configureLibrary: true, configureModel: true, startBackend: false }, ports);
  assert.deepEqual(failures.map(({ kind, id }) => ({ kind, id })), [{ kind: 'library', id: 'llama-cpp' }]);
  assert.deepEqual(calls, [['review', true]]);
});
import { runSetupAssetQueue } from '../../src/application/initial-setup.js';

test('取得元ごとに直列、異なる取得元は最大三件並列で進める', async () => {
  const active = new Set(), seen = [];
  let peak = 0;
  await runSetupAssetQueue(['a1', 'a2', 'b1', 'c1', 'd1', 'a1'], async id => {
    const origin = id[0];
    assert.equal(active.has(origin), false);
    active.add(origin); seen.push(id); peak = Math.max(peak, active.size);
    await new Promise(resolve => setImmediate(resolve));
    active.delete(origin);
  }, { originOf: id => id[0] });
  assert.equal(peak, 3);
  assert.deepEqual(seen.sort(), ['a1', 'a2', 'b1', 'c1', 'd1']);
});

test('セットアップは独立取得の失敗後も続け、設定は全取得後に反映する', async () => {
  const events = [], jobs = [];
  let finishModel;
  const modelDone = new Promise(resolve => { finishModel = resolve; });
  const pending = runSetupSelection({ libraries: [], models: [], assets: ['ffmpeg-windows'],
    configureLibrary: true, configureModel: true }, {
    inspectBackend: async () => { events.push('backend'); return { installed: true }; },
    previewText: async () => ({ id: 'review', sha256: 'verified' }),
    acquireText: async () => { events.push('model'); await modelDone; },
    inspectAsset: async () => ({ installed: false }),
    installAsset: async () => { events.push('asset'); return { ok: false, code: 'CANCELLED' }; },
    selectBackend: async () => events.push('select'),
  }, { onJob: (key, state) => jobs.push([key, state]) });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(events.includes('model') && events.includes('asset'));
  assert.equal(events.includes('select'), false);
  assert.ok(jobs.some(([key, state]) => key === 'asset:ffmpeg-windows' && state === 'failed'));
  assert.ok(jobs.some(([key, state]) => key === 'model:0' && state === 'running'));
  finishModel();
  const failures = await pending;
  assert.deepEqual(failures, [{ kind: 'asset', id: 'ffmpeg-windows', code: 'CANCELLED' }]);
  assert.equal(events.at(-1), 'select');
  assert.ok(jobs.some(([key, state]) => key === 'model:0' && state === 'complete'));
});
