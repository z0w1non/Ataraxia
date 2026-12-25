import { recommendModelParameters } from '../domain/model-parameter-recommendation.js';

export function createModelSettingDiagnostics({ getSettings, observe, observeGpu }) {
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
    // context_size は生成要求の本文から除かれるため、ここでは変更候補にしない。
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
    if (options.includeGpu) result.gpu_inventory = {
      status: inventory?.status === 'complete' ? 'complete' : 'unknown',
      device_count: Array.isArray(inventory?.devices) ? inventory.devices.length : null,
    };
    return result;
  };
}
