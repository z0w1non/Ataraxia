import { validateModelRequestParameters } from './model-request-parameters.js';

const styles = Object.freeze({
  precise: { temperature: 0.1, top_p: 1 },
  balanced: { temperature: 0.5, top_p: 0.95 },
  expressive: { temperature: 0.8, top_p: 0.95 },
});
const preciseRoles = new Set(['researcher', 'planner', 'reviewer', 'security_reviewer', 'impact_reviewer', 'verifier', 'executor']);

// 明示されたモデルIDに一致する方針だけを使う。
export function resolveCoreSummaryMode(config) {
  const profiles = config.generation_profiles;
  const modelId = config.generation_profile_model_id ?? config.model_id;
  const mode = profiles?.enabled === true && typeof modelId === 'string' && modelId
    ? profiles.models?.[modelId]?.core_summary : undefined;
  if (mode === undefined) return 'generated';
  if (!['generated', 'derived'].includes(mode)) throw new TypeError('Invalid Core summary mode.');
  if (mode === 'derived' && !/^(?:ja|japanese|日本語|en|english|英語)$/iu.test(config.user_output_language ?? 'Japanese')) return 'generated';
  return mode;
}

// 設定の優先順位は用途、ロール、モデル、モデル内のロール設定の順とする。
export function resolveRoleGeneration(config, role, interpretation) {
  const profiles = config.generation_profiles;
  if (!profiles || profiles.enabled !== true || role.id === 'core') return config;
  const style = role.generation_style ?? (preciseRoles.has(role.id) ? 'precise' : interpretation?.generation_style ?? 'balanced');
  if (!Object.hasOwn(styles, style)) throw new TypeError('Unknown generation style.');
  const modelId = config.generation_profile_model_id ?? config.model_id;
  const model = typeof modelId === 'string' ? profiles.models?.[modelId] : undefined;
  const layers = [styles[style], profiles.roles?.[role.id], model?.parameters, model?.roles?.[role.id]];
  const overrides = Object.assign({}, ...layers.filter(value => value !== undefined).map(validateModelRequestParameters));
  return { ...config, override: { ...config.override, ...overrides } };
}
