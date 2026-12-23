export function validateWorkflowBudgetSettings(value) {
  const keys = ['max_model_calls', 'max_generated_tokens', 'max_elapsed_ms'];
  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.enabled !== 'boolean'
      || Object.keys(value).some((key) => key !== 'enabled' && !keys.includes(key))
      || keys.some((key) => !Number.isSafeInteger(value[key]) || value[key] < 1)) {
    throw new RangeError('Invalid workflow budget settings.');
  }
  return value;
}

// 依頼全体の推論予算を逐次消費する。欠測した生成量は要求上限を消費したものとして扱う。
export function createWorkflowRequestBudget(settings, now, previous) {
  if (settings === undefined) return undefined;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw new TypeError('Invalid workflow budget.');
  const keys = ['max_model_calls', 'max_generated_tokens', 'max_elapsed_ms'];
  if (Object.keys(settings).some((key) => !keys.includes(key))
      || keys.some((key) => settings[key] !== undefined && (!Number.isSafeInteger(settings[key]) || settings[key] < 1))
      || !keys.some((key) => settings[key] !== undefined)) throw new RangeError('Invalid workflow budget limits.');
  settings = { ...settings };
  const exhausted = () => Object.assign(new RangeError('Workflow model budget exhausted.'), { code: 'WORKFLOW_BUDGET_EXHAUSTED' });
  let lastClock = null;
  const clock = () => {
    const value = typeof now === 'function' ? now() : null;
    if (!Number.isFinite(value)) throw new TypeError('Workflow budget requires a monotonic clock.');
    if (lastClock !== null && value < lastClock) throw exhausted();
    lastClock = value;
    return value;
  };
  const start = settings.max_elapsed_ms === undefined ? null : clock();
  if (previous !== undefined && (!previous || !['model_calls', 'charged_generated_tokens', 'missing_usage']
    .every((key) => Number.isSafeInteger(previous[key]) && previous[key] >= 0)
    || (settings.max_elapsed_ms !== undefined && previous.elapsed_ms === undefined)
    || (previous.elapsed_ms !== undefined && (!Number.isSafeInteger(previous.elapsed_ms) || previous.elapsed_ms < 0)))) {
    throw new TypeError('Invalid persisted workflow budget.');
  }
  const priorElapsed = previous?.elapsed_ms ?? 0;
  let calls = previous?.model_calls ?? 0, tokens = previous?.charged_generated_tokens ?? 0;
  let missing = previous?.missing_usage ?? 0, pending = false, reservedTokens = null;
  const checkTime = () => {
    if (start !== null) {
      const elapsed = clock() - start;
      if (elapsed < 0 || elapsed + priorElapsed >= settings.max_elapsed_ms) throw exhausted();
    }
  };
  return {
    prepare(request) {
      if (pending) throw new Error('A workflow model request is already pending.');
      checkTime();
      if (settings.max_model_calls !== undefined && calls >= settings.max_model_calls) throw exhausted();
      let next = request;
      if (settings.max_generated_tokens !== undefined) {
        if (!request || typeof request !== 'object' || Array.isArray(request)
            || Object.hasOwn(request, 'max_tokens') && Object.hasOwn(request, 'max_completion_tokens')) throw exhausted();
        const remaining = settings.max_generated_tokens - tokens;
        const key = Object.hasOwn(request, 'max_completion_tokens') && !Object.hasOwn(request, 'max_tokens')
          ? 'max_completion_tokens' : 'max_tokens';
        const requested = request[key];
        if (remaining < 1 || (requested !== undefined && (!Number.isSafeInteger(requested) || requested < 1))) throw exhausted();
        const reserved = Math.min(requested ?? remaining, remaining);
        next = { ...request, [key]: reserved };
        tokens += reserved;
        reservedTokens = reserved;
      }
      calls++;
      pending = true;
      return next;
    },
    finish(_request, response) {
      if (!pending) throw new Error('No workflow model request is pending.');
      pending = false;
      if (settings.max_generated_tokens !== undefined) {
        const reserved = reservedTokens;
        reservedTokens = null;
        const used = response?.usage?.completion_tokens;
        if (Number.isSafeInteger(used) && used >= 0) {
          if (used > reserved) throw exhausted();
          tokens -= reserved - used;
        } else missing++;
      }
      checkTime();
    },
    snapshot() {
      const elapsed = start === null ? undefined : Math.max(0, Math.round(clock() - start)) + priorElapsed;
      return { model_calls: calls, charged_generated_tokens: tokens, missing_usage: missing,
        ...(elapsed === undefined ? {} : { elapsed_ms: elapsed }) };
    },
  };
}
