import { MODEL_REQUEST_PARAMETER_RULES, offsetModelSeed, validateModelRequestParameters } from '../domain/model-request-parameters.js';

const field = 'scoped_model_parameters';
const invalid = () => Object.assign(new TypeError('Invalid scoped model parameters.'), { code: 'SCOPED_PARAMETERS_INVALID' });
const stale = () => Object.assign(new Error('Scoped model parameters changed.'), { code: 'SCOPED_PARAMETERS_STALE' });
const identity = value => typeof value === 'string' && value.length > 0 && value.length <= 256 && !/[\u0000-\u001f\u007f]/u.test(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function validateScopedModelParameters(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !Object.hasOwn(MODEL_REQUEST_PARAMETER_RULES, key))) throw invalid();
  const result = validateModelRequestParameters(value);
  if (result.max_tokens !== undefined && result.context_size !== undefined && result.max_tokens > result.context_size) throw invalid();
  return result;
}

// 保存済みの階層を読み、依頼ごとの値は呼び出し元の実行範囲だけに渡す。
export function createScopedModelParameters({ readProject, readSession, mutateProject, mutateSession }) {
  if (![readProject, readSession, mutateProject, mutateSession].every(port => typeof port === 'function')) throw invalid();
  function check(project, session) { if (!identity(project) || (session !== undefined && !identity(session))) throw invalid(); }
  const read = metadata => metadata?.[field] === undefined ? {} : validateScopedModelParameters(metadata[field]);
  async function resolve({ project, session, config, sessionPreset, request = {}, seedOffset = 0 }) {
    check(project, session);
    const [projectData, sessionData] = await Promise.all([readProject(project), session ? readSession(project, session) : null]);
    const layers = [['global', config?.override ?? {}], ['project', read(projectData)],
      ['session-preset', sessionPreset?.request_parameters ?? {}], ['session', read(sessionData)],
      ['request', validateScopedModelParameters(request)]];
    const values = {}, sources = {};
    for (const [scope, layer] of layers) for (const [key, value] of Object.entries(layer)) {
      values[key] = structuredClone(value); sources[key] = scope;
    }
    validateModelRequestParameters(values);
    if (values.max_tokens !== undefined && values.context_size !== undefined && values.max_tokens > values.context_size) throw invalid();
    offsetModelSeed(undefined, seedOffset); // 差分の範囲を検証する。
    return { config: { ...structuredClone(config), override: values,
      ...(seedOffset ? { generation_seed_offset: seedOffset } : {}) }, sources };
  }
  async function set({ project, session, scope, expected, value }) {
    check(project, session);
    if (!['project', 'session'].includes(scope) || (scope === 'session' && !session)) throw invalid();
    const next = value === null ? null : validateScopedModelParameters(value);
    const update = metadata => {
      if (!same(read(metadata), expected)) throw stale();
      const result = structuredClone(metadata);
      if (next === null) delete result[field]; else result[field] = next;
      return result;
    };
    const updated = scope === 'project' ? await mutateProject(project, update) : await mutateSession(project, session, update);
    return read(updated);
  }
  async function inspect({ project, session, config, sessionPreset, request = {} }) {
    check(project, session);
    const [projectData, sessionData] = await Promise.all([readProject(project), session ? readSession(project, session) : null]);
    const effective = await resolve({ project, session, config, sessionPreset, request });
    return { project: read(projectData), session: session ? read(sessionData) : null,
      effective: effective.config.override, sources: effective.sources };
  }
  return Object.freeze({ resolve, set, inspect });
}
