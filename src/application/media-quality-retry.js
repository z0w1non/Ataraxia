import { combineMediaQuality, selectBestMediaCandidate, validateMediaQualityPolicy } from '../domain/media-quality.js';

// 生成器と評価器は素材形式に応じて構成側で選択する。生成物は自動削除しない。
export function createMediaQualityRetry({ generate, inspect, evaluate, revise, validateRequest, now } = {}) {
  if (![generate, inspect, evaluate, revise, validateRequest, now].every(port => typeof port === 'function')) {
    throw new TypeError('Quality evaluation ports are required.');
  }
  return async function run(request, policy, { signal: callerSignal, deadline } = {}) {
    const limits = validateMediaQualityPolicy(policy), candidates = [];
    let current = await validateRequest(request), resourceUsed = 0;
    const started = now();
    const timeBudget = new AbortController();
    const timer = setTimeout(() => timeBudget.abort(), limits.maxElapsedMs);
    timer.unref?.();
    const signal = AbortSignal.any([timeBudget.signal, ...[callerSignal, deadline].filter(Boolean)]);
    const remaining = () => ({ elapsedMs: Math.max(0, limits.maxElapsedMs - (now() - started)),
      resourceUnits: Math.max(0, limits.maxResourceUnits - resourceUsed) });
    const finish = status => ({ status, candidates, best: selectBestMediaCandidate(candidates), resourceUsed });
    try {
      for (let attempt = 0; attempt < limits.maxAttempts; attempt++) {
        signal?.throwIfAborted();
        const budget = remaining();
        if (!budget.elapsedMs || !budget.resourceUnits) return finish('limit');
        let output;
        try { output = await generate(current, { signal, budget }); }
        catch (error) { if (error?.code === 'MEDIA_QUALITY_BUDGET') return finish('limit'); throw error; }
        signal?.throwIfAborted();
        if (!output || !Number.isFinite(output.resourceUnits) || output.resourceUnits < 0
            || output.resourceUnits > budget.resourceUnits) throw new RangeError('Generation exceeded resource budget.');
        resourceUsed += output.resourceUnits;
        if (!remaining().elapsedMs) return finish('limit');
        const technical = await inspect(output.artifact, { signal });
        signal?.throwIfAborted();
        if (!remaining().elapsedMs) return finish('limit');
        const semantic = technical.outcome === 'failed' || technical.outcome === 'indeterminate'
          ? { outcome: 'indeterminate', evidence: '技術検査により意味評価を実行できませんでした。' }
          : await evaluate(output.artifact, { signal, budget: remaining() });
        signal?.throwIfAborted();
        if (!remaining().elapsedMs) return finish('limit');
        const evaluation = combineMediaQuality(technical, semantic);
        candidates.push({ artifact: output.artifact, evaluation });
        if (evaluation.outcome === 'pass') return finish('pass');
        if (evaluation.outcome !== 'improve') return finish(evaluation.outcome);
        if (attempt + 1 === limits.maxAttempts || !remaining().elapsedMs || !remaining().resourceUnits) return finish('limit');
        const revision = await revise(current, evaluation, { signal });
        if (revision == null) return finish('indeterminate');
        current = await validateRequest(revision);
      }
      return finish('limit');
    }
    catch (error) {
      if ((deadline?.aborted || timeBudget.signal.aborted) && !callerSignal?.aborted) return finish('limit');
      throw error;
    } finally { clearTimeout(timer); }
  };
}
