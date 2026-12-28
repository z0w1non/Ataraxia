import { readLocalModelJson } from './local-model-diagnostic-adapter.js';

// 生成やトークン化を実行せず、設定されたモデルが応答可能か確認する。
export function createLocalModelAvailabilityAdapter({ fetchImpl = globalThis.fetch, timeoutMs = 2500 } = {}) {
  if (typeof fetchImpl !== 'function' || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000) {
    throw new TypeError('Invalid model availability ports.');
  }
  return async function isModelAvailable(config) {
    try {
      const origin = new URL(config.api_server);
      const host = origin.hostname.toLowerCase().replace(/^\[|\]$/gu, '');
      const octets = host.split('.');
      const ipv4Loopback = octets.length === 4 && octets.every(part => /^\d{1,3}$/u.test(part) && Number(part) <= 255)
        && Number(octets[0]) === 127;
      if (origin.protocol !== 'http:' || origin.username || origin.password || origin.pathname !== '/'
          || origin.search || origin.hash || !(host === 'localhost' || host.endsWith('.localhost') || host === '::1' || ipv4Loopback)) return false;
      const response = await fetchImpl(new URL(config.protocol === 'koboldcpp' ? '/api/v1/model' : '/v1/models', origin), {
        method: 'GET', headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
      });
      const body = await readLocalModelJson(response, 65536);
      if (config.protocol === 'koboldcpp') {
        return typeof body.result === 'string' && Boolean(body.result.trim()) && body.result.trim() !== 'koboldcpp/protected-model';
      }
      if (config.protocol !== 'openai-chat-completions' || !Array.isArray(body.data) || body.data.length > 1024) return false;
      return body.data.some(entry => typeof entry?.id === 'string' && entry.id.trim()
        && (!config.model_id || entry.id === config.model_id));
    } catch { return false; }
  };
}
