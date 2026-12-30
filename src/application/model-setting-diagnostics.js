import { recommendModelParameters } from '../domain/model-parameter-recommendation.js';
import { MODEL_REQUEST_PARAMETER_RULES } from '../domain/model-request-parameters.js';

export function createModelSettingDiagnostics({ getSettings, observe, observeGpu, inspectLocalModel }) {
  if (typeof getSettings !== 'function' || typeof observe !== 'function'
      || (observeGpu !== undefined && typeof observeGpu !== 'function')) throw new TypeError('Diagnostic ports are required.');
  return async (objective, options = {}) => {
    if (!['speed', 'quality', 'memory'].includes(objective) || !options || typeof options !== 'object'
        || Array.isArray(options) || Object.keys(options).some(key => key !== 'includeGpu')
        || (options.includeGpu !== undefined && typeof options.includeGpu !== 'boolean')) {
      throw new TypeError('Invalid diagnostic request.');
    }
    const settings = await getSettings();
    const profile = settings.connection_profiles.find(item => item.id === settings.active_connection_profile_id);
    if (!profile || !['koboldcpp', 'openai-chat-completions'].includes(profile.protocol)) throw new TypeError('Unsupported model connection.');
    // 通信契約が扱える項目と、モデル固有の上限の観測を区別する。
    // 起動時の設定は生成要求の編集欄とは分けて提案する。
    const parameters = ['max_tokens', 'temperature'];
    const observation = await observe();
    let inventory = null;
    if (options.includeGpu && observeGpu) {
      try { inventory = await observeGpu(); } catch { /* GPU情報が取得できない場合は不明として扱う。 */ }
    }
    const result = recommendModelParameters({ current: settings.request_parameters, capabilities: { parameters },
      observation: { ...observation, gpus: inventory?.devices ?? observation?.gpus }, objective });
    result.capability_evidence = { source: 'protocol_contract', protocol: profile.protocol,
      parameters: [...parameters], model_limits: 'unknown' };
    if (inspectLocalModel) {
      let shape;
      try { shape = await inspectLocalModel(settings); } catch { /* ローカルモデルの構造は不明。 */ }
      if (Number.isSafeInteger(shape?.maxContext) && shape.maxContext > 0) {
        const context = settings.request_parameters.context_size;
        const target = objective === 'quality' ? Math.min(context * 2, shape.maxContext, MODEL_REQUEST_PARAMETER_RULES.context_size.max)
          : objective === 'memory' ? Math.min(Math.floor(context / 2), shape.maxContext) : context;
        if (Number.isSafeInteger(target) && target >= 1024 && target !== context
            && (objective !== 'quality' || Number.isSafeInteger(observation?.ram?.free_bytes))) {
          result.runtime_suggestions = [{ name: 'context_size', current: context, value: Math.floor(target / 256) * 256,
            reason: 'モデルの文脈上限を参照した起動設定の候補です。',
            effect: '変更にはバックエンドの再起動が必要です。メモリ使用量と参照範囲が変わります。' }];
        }
        result.capability_evidence.model_limits = 'gguf_metadata';
      }
    }
    if (options.includeGpu) result.gpu_inventory = {
      status: inventory?.status === 'complete' ? 'complete' : 'unknown',
      device_count: Array.isArray(inventory?.devices) ? inventory.devices.length : null,
    };
    return result;
  };
}
