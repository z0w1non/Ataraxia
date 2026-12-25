import { MODEL_REQUEST_PARAMETER_RULES, validateModelRequestParameters } from './model-request-parameters.js';

// 入力全体が診断依頼の場合だけ、設定診断の画面へ案内する。
export function isExplicitModelDiagnosticRequest(input) {
  return typeof input === 'string' && input.length <= 128
    && /^PCのスペックに合わせてモデルのパラメータを調整して(?:ください)?[。！!]?$/iu.test(input.trim());
}

// 観測値がない場合は容量を推測せず、接続先が宣言した変更可能な項目だけを提案する。
export function recommendModelParameters({ current, capabilities, observation, objective }) {
  const parameters = validateModelRequestParameters(current);
  if (!['speed', 'quality', 'memory'].includes(objective) || !capabilities
      || !Array.isArray(capabilities.parameters)) throw new TypeError('Invalid recommendation input.');
  const changes = [];
  const knownBytes = value => Number.isSafeInteger(value) && value > 0;
  const memoryKnown = knownBytes(observation?.ram?.free_bytes);
  const gpuKnown = Array.isArray(observation?.gpus) && observation.gpus.some(gpu => knownBytes(gpu?.free_bytes));
  const propose = (name, candidate, reason, effect) => {
    if (!capabilities.parameters.includes(name) || !Number.isFinite(parameters[name])) return;
    const rule = MODEL_REQUEST_PARAMETER_RULES[name];
    if (!rule) return;
    const maximum = name === 'context_size' && Number.isSafeInteger(capabilities.max_context)
      ? Math.min(rule.max, capabilities.max_context) : rule.max;
    const value = Math.max(rule.min, Math.min(maximum, rule.min + Math.floor((candidate - rule.min) / rule.step) * rule.step));
    if (value === parameters[name]) return;
    try { validateModelRequestParameters({ [name]: value }); } catch { return; }
    changes.push({ name, current: parameters[name], value, reason, effect,
      restart: (capabilities.restart_parameters ?? []).includes(name), scope: 'next_request' });
  };
  if (objective === 'speed' || (objective === 'memory' && memoryKnown)) {
    propose('max_tokens', Math.max(1, Math.floor((parameters.max_tokens ?? 1) / 2)),
      '生成上限を減らして処理時間と使用量を抑えます。', '回答が途中で終了する場合があります。');
  }
  if (objective === 'memory' && memoryKnown && Number.isSafeInteger(capabilities.max_context)) {
    propose('context_size', Math.floor((parameters.context_size ?? 1024) / 2),
      '文脈長を減らして必要なメモリを抑えます。', '長い会話で参照できる範囲が狭まります。');
  }
  if (objective === 'quality' && memoryKnown && Number.isSafeInteger(capabilities.max_context)) {
    propose('context_size', Math.min((parameters.context_size ?? 1024) * 2, capabilities.max_context),
      '対応する文脈長を増やして参照範囲を広げます。', 'メモリ使用量と処理時間が増える場合があります。');
  }
  if (objective === 'quality' && parameters.temperature > 0.5) {
    propose('temperature', 0.5, '温度を下げて回答のばらつきを抑えます。', '表現の多様性が減る場合があります。品質の実測は行っていません。');
  }
  return { objective, observation: { ram: memoryKnown ? 'observed' : 'unknown', gpu: gpuKnown ? 'observed' : 'unknown',
    free_bytes: memoryKnown ? observation.ram.free_bytes : null,
    available_threads: Number.isSafeInteger(observation?.cpu?.available_threads) ? observation.cpu.available_threads : null },
    changes, measured: false };
}
