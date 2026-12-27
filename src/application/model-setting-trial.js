import { validateScopedModelParameters } from './scoped-model-parameters.js';
import { resolveCompletionEndpoint } from '../domain/completion-endpoint.js';
import { MODEL_REQUEST_PARAMETER_RULES } from '../domain/model-request-parameters.js';

const task = 'Return only JSON with exactly one key "answer" containing the sum of 17 and 26.';
const invalid = () => Object.assign(new Error('Model setting trial is not authorized or valid.'), { code: 'TRIAL_DENIED' });

// ロール実行と同じ単独 JSON フェンスを許容し、前後に説明がある応答は採点しない。
function parseTrialObject(content) {
  if (typeof content !== 'string' || content.length > 65536) return null;
  const fenced = content.match(/^\s*\x60\x60\x60(?:json)?\s*\r?\n([\s\S]*?)\r?\n\x60\x60\x60\s*$/iu)
    ?? content.match(/^\s*\x60\x60\x60(?:json)?[ \t]+(\{[\s\S]*\})[ \t]*\x60\x60\x60\s*$/iu);
  try { return JSON.parse(fenced ? fenced[1] : content); } catch { return null; }
}

export function describeModelSettingTrial(config) {
  const endpoint = new URL(resolveCompletionEndpoint(config));
  if (!['127.0.0.1', '[::1]'].includes(endpoint.hostname) || !config.model_id) throw invalid();
  return { endpoint: endpoint.origin, model: config.model_id, requests: 2, timeout_ms: 60_000, max_tokens: 2048 };
}

// 比較は依頼単位の設定だけを使う。保存やバックエンド起動を行うポートは持たない。
export function createModelSettingTrial({ getConfig, authorize, complete, observe, now, kind = 'synthetic' }) {
  if (![getConfig, authorize, complete, observe, now].every(port => typeof port === 'function')) throw invalid();
  if (!['synthetic', 'local_model'].includes(kind)) throw invalid();
  let running = false;
  return async function trial(candidate, { signal } = {}) {
    if (running) throw invalid();
    running = true;
    try {
      const config = structuredClone(await getConfig());
      const description = describeModelSettingTrial(config);
      const changes = validateScopedModelParameters(candidate);
      if (!Object.keys(changes).length || Object.keys(changes).some(key => !['max_tokens', 'temperature'].includes(key))) throw invalid();
      const baseline = validateScopedModelParameters(Object.fromEntries(Object.entries(config.override ?? {})
        .filter(([key]) => Object.hasOwn(MODEL_REQUEST_PARAMETER_RULES, key))));
      const adjusted = validateScopedModelParameters({ ...baseline, ...changes });
      const wireParameters = parameters => {
        const { context_size: _context, ...wire } = parameters;
        return { ...wire, max_tokens: Math.min(wire.max_tokens ?? 2048, description.max_tokens) };
      };
      if (JSON.stringify(wireParameters(baseline)) === JSON.stringify(wireParameters(adjusted))) throw invalid();
      signal?.throwIfAborted();
      if (await authorize(description) !== true) throw invalid();
      signal?.throwIfAborted();
      // 確認中に接続先や設定が変わった場合は測定しない。
      if (JSON.stringify(await getConfig()) !== JSON.stringify(config)) throw invalid();
      const deadline = AbortSignal.timeout(description.timeout_ms);
      const operation = signal ? AbortSignal.any([signal, deadline]) : deadline;
      async function measure(parameters) {
        operation.throwIfAborted();
        const before = await observe();
        const started = now();
        const response = await complete(config, { ...wireParameters(parameters),
          model: config.model_id, messages: [{ role: 'user', content: task }], stream: false }, { signal: operation });
        const elapsed_ms = now() - started;
        const after = await observe();
        operation.throwIfAborted();
        let quality = 0;
        try {
          const result = parseTrialObject(response?.choices?.[0]?.message?.content);
          if (result && Object.keys(result).length === 1 && result.answer === 43) quality = 1;
        } catch { /* 構造化回答の失敗は品質 0 とする。 */ }
        const valid = value => Number.isSafeInteger(value) && value > 0;
        const free = valid(before?.ram?.free_bytes) && valid(after?.ram?.free_bytes)
          ? Math.min(before.ram.free_bytes, after.ram.free_bytes) : null;
        return { elapsed_ms, quality, minimum_observed_system_free_bytes: free };
      }
      const original = await measure(baseline);
      const proposed = await measure(adjusted);
      const completeEvidence = [original, proposed].every(item => Number.isFinite(item.elapsed_ms) && item.elapsed_ms > 0
        && item.minimum_observed_system_free_bytes !== null);
      const improved = completeEvidence && proposed.quality >= original.quality && proposed.quality === 1
        && proposed.elapsed_ms <= original.elapsed_ms * 0.9
        && proposed.minimum_observed_system_free_bytes >= original.minimum_observed_system_free_bytes * 0.95;
      return { source: kind, status: improved ? 'candidate' : 'not_adopted', original, proposed,
        ...(improved ? { candidate: changes } : {}) };
    } finally { running = false; }
  };
}
