// 操作開始後は各資産の既存の取得・検証経路を使用する。
export async function runInitialSetup({ backend, modelIndex, assets, startBackend = false }, ports, { signal, onStep = () => {} } = {}) {
  if (!['llama-cpp', 'koboldcpp'].includes(backend) || !Number.isSafeInteger(modelIndex) || modelIndex < 0
      || !Array.isArray(assets) || new Set(assets).size !== assets.length) throw new TypeError('Invalid setup plan.');
  if (backend !== 'koboldcpp' && assets.some(id => ['kobold-whisper-small-q5', 'nomic-embed-text-v15-q8'].includes(id))) {
    throw new TypeError('Companion models require KoboldCpp.');
  }
  const step = async (name, action) => {
    signal?.throwIfAborted();
    onStep(name);
    const result = await action();
    signal?.throwIfAborted();
    return result;
  };
  const status = await step('backend-check', () => ports.inspectBackend(backend));
  if (!status.installed) await step('backend-install', () => ports.installBackend(backend));
  await step('text-model', async () => {
    const preview = await ports.previewText(modelIndex);
    if (!preview.sha256) throw new Error('A verified model is required.');
    signal?.throwIfAborted();
    await ports.installText(preview.id);
  });
  await step('backend-select', () => ports.selectBackend(backend));
  for (const id of assets) {
    await step('asset:' + id, async () => {
      const status = await ports.inspectAsset(id);
      if (status.busy) throw new Error('An asset operation is in progress.');
      signal?.throwIfAborted();
      if (!status.installed) {
        const result = await ports.installAsset(id);
        if (!result.ok) throw Object.assign(new Error('Asset installation did not complete.'), { code: result.code });
      }
      if (['kobold-whisper-small-q5', 'nomic-embed-text-v15-q8'].includes(id)) await ports.registerAsset(id);
    });
  }
  if (startBackend) await step('backend-start', () => ports.startBackend(backend));
  return true;
}
