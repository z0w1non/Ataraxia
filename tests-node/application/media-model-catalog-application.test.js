import test from 'node:test';
import { createMediaImageBenchmark } from '../../src/application/media-model-benchmark.js';

test('画像測定は導入済みモデルを明示条件で実行し、評価不能を点数化しない', async () => {
  const context = { benchmark_id: 'image-teapot-v1', capability: 'image', evaluator_id: 'local-vision-v1',
    environment_sha256: 'a'.repeat(64), settings_sha256: 'b'.repeat(64) };
  let time = 0, saved, generated = 0;
  const ports = { catalog: { select: async () => ({ model: { id: 'model' }, requiresAcquisition: false }),
    recordMeasurement: async (id, result) => { saved = [id, result]; } }, getContext: async () => context,
    generate: async (request, options) => { generated++; assert.equal(request.width, 512); assert.equal(options.localOnly, true); return { id: 'image' }; },
    evaluate: async () => ({ outcome: 'indeterminate', score: 1 }), now: () => '2026-12-31T00:00:00Z', monotonic: () => ++time * 100 };
  const result = await createMediaImageBenchmark(ports)('model');
  assert.equal(result.measurement.duration_ms, 100); assert.equal(result.measurement.quality, null);
  assert.equal(saved[0], 'model'); assert.equal(generated, 1);
  await assert.rejects(createMediaImageBenchmark({ ...ports,
    catalog: { ...ports.catalog, select: async () => ({ model: null }) } })('missing'));
  assert.equal(generated, 1);
});

test('測定結果は固定モデルにも保存され、同条件でのみ選択に使われる', async () => {
  const curated = curatedMediaModels().find(model => model.id === 'sdxl-base-1');
  let state = { revision: 0, models: [] };
  const catalog = createMediaModelCatalogApplication({ curatedModels: [curated], authorize: async () => true,
    now: () => '2026-12-31T00:00:00Z', files: { inspect() {}, copyVerified() {}, removeOwned() {} },
    store: { read: async () => structuredClone(state), save: async (models, revision) => { state = { models, revision: revision + 1 }; } } });
  const context = { benchmark_id: 'image-teapot-v1', capability: 'image', evaluator_id: 'local-vision-v1',
    environment_sha256: 'a'.repeat(64), settings_sha256: 'b'.repeat(64) };
  await catalog.recordMeasurement(curated.id, { ...context, quality: 75, duration_ms: 1234, measured_at: '2026-12-31T00:00:00Z' });
  assert.equal((await catalog.list())[0].measurements[0].quality, 75);
  const request = { mode: 'highest', capability: 'image', platform: 'win32', backends: ['comfyui-nvidia'],
    ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER };
  assert.equal((await catalog.select({ ...request, measurement_context: context })).reason, 'highest');
  assert.equal((await catalog.select({ ...request, measurement_context: { ...context, settings_sha256: 'c'.repeat(64) } })).reason,
    'unmeasured_fallback');
});
import assert from 'node:assert/strict';
import { readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { createMediaModelCatalogRuntime } from '../../src/composition/media-model-catalog-runtime.js';
import { createMediaModelCatalogStore } from '../../src/platform/media-model-catalog-storage.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { createMediaModelCatalogApplication } from '../../src/application/media-model-catalog-application.js';
import { curatedMediaModels } from '../../src/domain/curated-media-models.js';

test('画像拡散モデルの構成は同じバックエンドの登録済み構成要素だけを保存する', async () => {
  const fixture = (id, capability, hash) => ({ id, backend: 'comfyui-nvidia', capabilities: [capability],
    platforms: ['win32'], sha256: hash.repeat(64), bytes: 100, locations: [] });
  const diffusion = { ...fixture('diffusion', 'image-diffusion', 'a'), capabilities: ['image', 'image-diffusion'] };
  let state = { revision: 0, models: [diffusion, fixture('encoder', 'media-encoder', 'b'), fixture('vae', 'media-vae', 'c')] };
  const catalog = createMediaModelCatalogApplication({ authorize: async () => true, now: () => '2026-12-31T00:00:00Z',
    files: { inspect() {}, copyVerified() {}, removeOwned() {} }, store: {
      read: async () => structuredClone(state), save: async (models, revision) => { state = { models, revision: revision + 1 }; },
    } });
  const components = { encoderIds: ['encoder'], vaeId: 'vae', clipType: 'stable_diffusion' };
  await assert.rejects(catalog.setImageComponents('diffusion', { ...components, vaeId: 'encoder' }));
  await assert.rejects(catalog.setImageComponents('diffusion', { ...components, clipType: 'flux' }));
  await catalog.setImageComponents('diffusion', components);
  assert.deepEqual(state.models[0].imageComponents, components);
});

test('明示モデルの選択は無関係なモデルを検証しない', async () => {
  const models = curatedMediaModels().slice(0, 2).map((model, index) => ({ ...model,
    locations: [{ ref: 'fixture-' + index, owned: false }] }));
  const inspected = [];
  const catalog = createMediaModelCatalogApplication({ store: { read: async () => ({ models }), save: async () => {} },
    files: { inspect: async ref => { inspected.push(ref); return { ...models[0], ref }; }, copyVerified() {}, removeOwned() {} },
    authorize: async () => true, now: () => '2026-12-31T00:00:00Z' });
  const selected = await catalog.select({ mode: 'custom', modelId: models[0].id, capability: 'image', platform: 'win32',
    backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER });
  assert.equal(selected.model.id, models[0].id);
  assert.deepEqual(inspected, ['fixture-0']);
});

test('固定モデルと同じ既存ファイルは共有し利用日時を保持する', async () => {
  let state = { revision: 0, models: [] };
  const model = curatedMediaModels()[0];
  const catalog = createMediaModelCatalogApplication({ curatedModels: [model], authorize: async () => true,
    now: () => '2026-12-26T00:00:00.000Z',
    store: { read: async () => structuredClone(state), save: async (models, revision) => {
      assert.equal(revision, state.revision); state = { revision: revision + 1, models: structuredClone(models) };
    } },
    files: { inspect: async ref => ({ ref, sha256: model.sha256, bytes: model.bytes, owned: false }),
      copyVerified: async () => {}, removeOwned: async () => {} } });
  assert.equal((await catalog.register({ id: 'another' }, 'existing')).id, model.id);
  await catalog.markUsed(model.id);
  const listed = (await catalog.list())[0];
  assert.equal(listed.last_used, '2026-12-26T00:00:00.000Z');
  assert.deepEqual(listed.locations, [{ ref: 'existing', owned: false }]);
  await assert.rejects(catalog.removeLocation(model.id, 'existing', { deleteFile: true }));
});

test('固定モデルは取得前後を区別し管理資産をカタログ操作で削除しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    let installed = false, checked = 0;
    const catalog = createMediaModelCatalogRuntime({ directory: isolated.root,
      managedDirectory: path.join(isolated.root, 'managed'), authorize: async () => true,
      resolveCuratedLocation: async id => { assert.equal(id, 'sdxl-base-1'); checked++; return installed ? 'verified' : null; } });
    const request = { mode: 'custom', modelId: 'sdxl-base-1', capability: 'image', platform: 'win32',
      backends: ['comfyui-nvidia'], ram_bytes: 8 * 1024 ** 3, vram_bytes: 8 * 1024 ** 3 };
    assert.equal((await catalog.list())[0].id, 'sdxl-base-1');
    assert.equal((await catalog.select(request)).requiresAcquisition, true);
    installed = true;
    const result = await catalog.select(request);
    assert.equal(result.requiresAcquisition, false);
    assert.deepEqual(result.model.locations, [{ ref: 'verified', owned: false }]);
    assert.equal(checked, 2);
    await assert.rejects(catalog.unregister('sdxl-base-1'));
    assert.equal((await catalog.select({ ...request, vram_bytes: 1 })).model, null);
    assert.equal(checked, 2);
  } finally { isolated.cleanup(); }
});

test('固定姿勢制御モデルは導入済み資産だけを制御用に選択する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    let installed = false;
    const catalog = createMediaModelCatalogRuntime({ directory: isolated.root, managedDirectory: path.join(isolated.root, 'managed'),
      authorize: async () => true, resolveCuratedLocation: async id => {
        assert.equal(id, 'controlnet-openpose-sdxl'); return installed ? 'verified-pose' : null;
      } });
    const request = { mode: 'custom', modelId: 'controlnet-openpose-sdxl', capability: 'image-controlnet', platform: 'win32',
      backends: ['comfyui-nvidia'], ram_bytes: 8 * 1024 ** 3, vram_bytes: 8 * 1024 ** 3 };
    assert.equal((await catalog.select(request)).requiresAcquisition, true);
    installed = true;
    const selected = await catalog.select(request);
    assert.equal(selected.requiresAcquisition, false);
    assert.deepEqual(selected.model.locations, [{ ref: 'verified-pose', owned: false }]);
    assert.equal((await catalog.select({ ...request, capability: 'image' })).model, null);
  } finally { isolated.cleanup(); }
});

test('実ファイルの登録・共有・移動と所有外の削除拒否を検証する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const source = path.join(isolated.root, 'external.bin'), managed = path.join(isolated.root, 'managed');
    const data = Buffer.from('synthetic model');
    await writeFile(source, data);
    let allowed = true;
    const catalog = createMediaModelCatalogRuntime({ directory: isolated.root, managedDirectory: managed,
      authorize: async () => allowed, now: () => '2026-12-26T00:00:00.000Z' });
    const metadata = { id: 'sample', backend: 'generator', capabilities: ['image'], platforms: [process.platform],
      version: '1', ram_bytes: 1, vram_bytes: 1, quality: 80, speed: 60, license: 'synthetic' };
    const request = { mode: 'balanced', capability: 'image', platform: process.platform, backends: ['generator'],
      ram_bytes: 2, vram_bytes: 2 };
    await catalog.register(metadata, source);
    assert.equal((await catalog.select(request)).model.id, 'sample');
    await assert.rejects(catalog.removeLocation('sample', source, { deleteFile: true }));
    assert.deepEqual(await readFile(source), data);
    const first = path.join(managed, 'first.bin'), second = path.join(managed, 'second.bin');
    await catalog.copyLocation('sample', source, first);
    const moved = await catalog.moveLocation('sample', first, second);
    assert.equal(moved.sourceRemoved, true);
    await assert.rejects(access(first));
    assert.deepEqual(await readFile(second), data);
    await catalog.markUsed('sample');
    assert.equal((await catalog.select(request)).model.last_used, '2026-12-26T00:00:00.000Z');
    allowed = false;
    await assert.rejects(catalog.removeLocation('sample', second, { deleteFile: true }), { code: 'CATALOG_APPROVAL_REQUIRED' });
    allowed = true;
    await catalog.removeLocation('sample', second, { deleteFile: true });
    await assert.rejects(access(second));
    assert.deepEqual(await readFile(source), data);
    const store = createMediaModelCatalogStore({ directory: isolated.root });
    await assert.rejects(store.save([], 0), { code: 'CATALOG_CONFLICT' });
    await catalog.unregister('sample');
    assert.equal((await catalog.select(request)).model, null);
  } finally { isolated.cleanup(); }
});


test('複数の管理先間で検証済みモデルを移動し、未登録の保存先を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const source = path.join(isolated.root, 'external.bin');
    const first = path.join(isolated.root, 'managed-a'), second = path.join(isolated.root, 'managed-b');
    await writeFile(source, Buffer.from('synthetic multiple roots'));
    const catalog = createMediaModelCatalogRuntime({ directory: isolated.root, managedDirectory: first,
      managedDirectories: [second], authorize: async () => true });
    const metadata = { id: 'sample', backend: 'generator', capabilities: ['image'], platforms: [process.platform],
      version: '1', ram_bytes: 1, vram_bytes: 1, quality: 80, speed: 60, license: 'synthetic' };
    await catalog.register(metadata, source);
    const a = path.join(first, 'model.bin'), b = path.join(second, 'model.bin');
    await catalog.copyLocation('sample', source, a);
    assert.equal((await catalog.moveLocation('sample', a, b)).sourceRemoved, true);
    assert.deepEqual(await readFile(b), await readFile(source));
    await assert.rejects(access(a));
    await assert.rejects(catalog.copyLocation('sample', b, path.join(isolated.root, 'outside.bin')));
    await catalog.removeLocation('sample', b, { deleteFile: true });
    assert.deepEqual(await readFile(source), Buffer.from('synthetic multiple roots'));
    assert.throws(() => createMediaModelCatalogRuntime({ directory: isolated.root, managedDirectory: first,
      managedDirectories: [first], authorize: async () => true }));
  } finally { isolated.cleanup(); }
});
