// 共通設定は生成単位の指定と分離し、空文字も明示的な置換として扱う。
const limit = 2000;
const validText = (value, max) => typeof value === 'string' && value.length <= max
  && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(value);

export function validatePromptPolicy(policy) {
  if (policy === undefined) return undefined;
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)
      || Object.keys(policy).some(key => !['positive', 'negative'].includes(key))) throw new TypeError('Invalid prompt policy.');
  const result = {};
  for (const [key, entry] of Object.entries(policy)) {
    if (!entry || Object.keys(entry).some(name => !['mode', 'text', 'reason'].includes(name))
        || !['auto', 'replace', 'off'].includes(entry.mode)
        || (entry.mode === 'auto' ? entry.text !== undefined || entry.reason !== undefined
          : !validText(entry.reason, 500) || !entry.reason.trim()
            || (entry.mode === 'replace' ? !validText(entry.text, limit) : entry.text !== undefined))) {
      throw new TypeError('Invalid prompt policy.');
    }
    result[key] = { ...entry };
  }
  return result;
}

export function composeMediaPrompts(request, common = {}, max = 16000) {
  const policy = validatePromptPolicy(request.promptPolicy);
  const original = { prompt: request.prompt, negative: request.negative ?? '' };
  const applied = {};
  const join = (a, b) => [a.trim(), b.trim()].filter(Boolean).join(', ');
  const output = {};
  for (const [key, field] of [['positive', 'prompt'], ['negative', 'negative']]) {
    const choice = policy?.[key] ?? { mode: 'auto' };
    const text = choice.mode === 'off' ? '' : choice.mode === 'replace' ? choice.text : (common?.[key] ?? '');
    if (!validText(original[field], max) || !validText(text, limit)) throw new TypeError('Invalid common prompt.');
    applied[key] = { ...choice, text };
    output[field] = text.trim() ? join(original[field], text) : original[field];
    if (!validText(output[field], max)) throw new RangeError('Combined prompt exceeds the limit.');
  }
  const used = Boolean(policy || applied.positive.text || applied.negative.text);
  return { ...request, ...output, ...(used ? { promptComposition: { original, applied } } : {}) };
}

// 履歴の個別入力と当時の共通部分を再利用し、現在の共通設定を重ねない。
export function replayPromptPolicy(composition) {
  if (!composition) return Object.fromEntries(['positive', 'negative'].map(key => [key, {
    mode: 'off', reason: '履歴の生成条件を再利用'
  }]));
  return validatePromptPolicy(Object.fromEntries(['positive', 'negative'].map(key => [key, {
    mode: 'replace', text: composition.applied[key].text, reason: '履歴の生成条件を再利用'
  }])));
}

export function validatePromptComposition(value, max = 16000) {
  if (!value || !value.original || !value.applied) throw new TypeError('Invalid prompt composition.');
  const policy = {}, common = {};
  for (const key of ['positive', 'negative']) {
    const entry = value.applied[key];
    if (!entry || !validText(entry.text, limit)) throw new TypeError('Invalid prompt composition.');
    common[key] = entry.text;
    policy[key] = entry.mode === 'auto' ? { mode: 'auto' } : entry.mode === 'off'
      ? { mode: 'off', reason: entry.reason } : { mode: entry.mode, text: entry.text, reason: entry.reason };
    if (entry.mode === 'off' && entry.text !== '') throw new TypeError('Invalid prompt composition.');
  }
  const normalized = composeMediaPrompts({ ...value.original, promptPolicy: policy }, common, max).promptComposition;
  if (!normalized) throw new TypeError('Invalid prompt composition.');
  return normalized;
}

export function matchesComposedPrompts(metadata, request) {
  if (!metadata.promptComposition) return metadata.prompt === request.prompt && (metadata.negative ?? '') === (request.negative ?? '');
  try {
    const record = validatePromptComposition(metadata.promptComposition);
    const common = Object.fromEntries(['positive', 'negative'].map(key => [key, record.applied[key].text]));
    const composed = composeMediaPrompts(request, common);
    return record.original.prompt === request.prompt && record.original.negative === (request.negative ?? '')
      && ['positive', 'negative'].every(key => ['mode', 'text', 'reason'].every(field =>
        record.applied[key][field] === composed.promptComposition?.applied[key]?.[field]))
      && metadata.prompt === composed.prompt && metadata.negative === composed.negative;
  } catch { return false; }
}
