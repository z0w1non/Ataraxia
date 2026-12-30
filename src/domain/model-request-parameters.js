import { resolveProfileBackend } from './default-connection-profiles.js';

export const MODEL_REQUEST_PARAMETER_RULES = Object.freeze({
  context_size: Object.freeze({ min: 1024, max: 16384, step: 256 }),
  max_tokens: Object.freeze({ min: 1, max: 16384, step: 1 }),
  temperature: Object.freeze({ min: 0, max: 2, step: 0.01 }),
  top_p: Object.freeze({ min: 0, max: 1, step: 0.01 }),
  top_k: Object.freeze({ min: 0, max: 200, step: 1 }),
  presence_penalty: Object.freeze({ min: -2, max: 2, step: 0.01 }),
  frequency_penalty: Object.freeze({ min: -2, max: 2, step: 0.01 }),
  repetition_penalty: Object.freeze({ min: 0, max: 2, step: 0.01 }),
  seed: Object.freeze({ min: -1, max: 2_147_483_647, step: 1 }),
});

// 自動シードは自動のまま、固定シードだけを再試行用にずらす。
export function offsetModelSeed(parameters, offset = 0) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 2_147_483_647) throw new RangeError('Invalid seed offset.');
  const seed = parameters?.seed;
  if (!offset || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_147_483_647) return parameters;
  return { ...parameters, seed: (seed + offset) % 2_147_483_648 };
}

export function completionWireRequest(config, request) {
  const { context_size: _contextSize, ...body } = request;
  if (config.protocol === 'openai-chat-completions' && resolveProfileBackend(config) === 'llama-cpp'
      && Object.hasOwn(body, 'repetition_penalty')) {
    body.repeat_penalty = body.repetition_penalty;
    delete body.repetition_penalty;
  }
  return body;
}

export function validateModelRequestParameters(parameters) {
  if (parameters === null || typeof parameters !== 'object' || Array.isArray(parameters)) {
    throw new TypeError('Model request parameters must be an object.');
  }
  for (const [name, value] of Object.entries(parameters)) {
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(name)
        || !(value === null || ['string', 'number', 'boolean'].includes(typeof value)
          || (name === 'stop' && Array.isArray(value) && value.every((item) => typeof item === 'string')))) {
      throw new TypeError('Model request parameter values must be scalar or a string stop array.');
    }
    if (typeof value === 'number' && !Number.isFinite(value)) throw new TypeError('Model request parameter numbers must be finite.');
    const rule = MODEL_REQUEST_PARAMETER_RULES[name];
    if (rule && (typeof value !== 'number' || value < rule.min || value > rule.max
        || (rule.step === 1 && !Number.isInteger(value))
        || Math.abs((value - rule.min) / rule.step - Math.round((value - rule.min) / rule.step)) > 0.000001)) {
      throw new RangeError(`Model parameter ${name} is outside its supported range or step.`);
    }
  }
  return structuredClone(parameters);
}
