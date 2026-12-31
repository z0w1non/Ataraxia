export const mediaImageBenchmarkSettings = Object.freeze({ prompt: 'A red ceramic teapot on a wooden table beside a sunlit window, realistic photograph.',
  negative: '', width: 512, height: 512, steps: 20, cfg: 7, seed: 42 });

// 同一の固定条件で生成時間を測る。品質は利用可能なローカル評価器の結果だけを採用する。
export function createMediaImageBenchmark({ catalog, getContext, generate, evaluate, now, monotonic } = {}) {
  if (![catalog?.select, catalog?.recordMeasurement, getContext, generate, now, monotonic].every(port => typeof port === 'function')) {
    throw new TypeError('Media benchmark ports are required.');
  }
  return async function benchmark(id, { signal } = {}) {
    const selection = await catalog.select({ mode: 'custom', modelId: id, capability: 'image', platform: 'win32',
      backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER });
    if (!selection.model || selection.requiresAcquisition) throw new Error('An installed image model is required.');
    const context = await getContext();
    if (!context) throw new Error('Benchmark environment is unavailable.');
    const request = { modelId: id, ...mediaImageBenchmarkSettings };
    signal?.throwIfAborted();
    const start = monotonic();
    const image = await generate(request, { signal, localOnly: true });
    const duration = monotonic() - start;
    signal?.throwIfAborted();
    let quality = null, evaluatorId = null;
    if (context.evaluator_id && evaluate) {
      try {
        const result = await evaluate(image.id, request, { signal });
        if (result.outcome !== 'indeterminate' && Number.isFinite(result.score) && result.score >= 0 && result.score <= 1) {
          quality = result.score * 100; evaluatorId = context.evaluator_id;
        }
      } catch { signal?.throwIfAborted(); }
    }
    signal?.throwIfAborted();
    if (JSON.stringify(await getContext()) !== JSON.stringify(context)) throw new Error('Benchmark environment changed.');
    const measurement = { ...context, duration_ms: Math.max(1, duration), measured_at: now(), quality, evaluator_id: evaluatorId };
    await catalog.recordMeasurement(id, measurement);
    return { measurement, imageId: image.id };
  };
}
