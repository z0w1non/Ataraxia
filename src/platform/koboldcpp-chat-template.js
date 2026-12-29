import { foldChatInstructions } from '../domain/koboldcpp-chat-messages.js';
import { resolveCompletionEndpoint } from '../domain/completion-endpoint.js';

async function readProbeJson(response) {
  if (!response.ok) { await response.body?.cancel(); return null; }
  const limit = 65536;
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

// 合成入力のトークン数で system の反映を確認する。モデル名から形式を推測しない。
export function createKoboldCppChatTemplatePreparation({ fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Chat template preparation requires fetch.');
  const capabilities = new Map();
  return async function prepare(config, request, { signal } = {}) {
    if (config.protocol !== 'koboldcpp' || !Array.isArray(request?.messages)
        || !request.messages.some(message => message?.role === 'system')) return request;
    const endpoint = new URL(resolveCompletionEndpoint(config));
    if (!['127.0.0.1', '[::1]'].includes(endpoint.hostname) || endpoint.pathname !== '/v1/chat/completions') return request;
    const probeTimeout = AbortSignal.timeout(15_000);
    const options = { redirect: 'error', credentials: 'omit',
      signal: signal ? AbortSignal.any([signal, probeTimeout]) : probeTimeout };
    let mode;
    try {
      const identity = await readProbeJson(await fetchImpl(new URL('/api/v1/model', endpoint).href, options));
      if (typeof identity?.result !== 'string' || !identity.result.trim() || identity.result.length > 1024) return request;
      const key = JSON.stringify([endpoint.origin, identity.result, request.chat_template_kwargs ?? null]);
      mode = capabilities.get(key);
      if (!mode) {
        const count = async (system) => {
          const body = { messages: [{ role: 'system', content: system }, { role: 'user', content: 'Reply briefly.' }],
            max_tokens: 1, temperature: 0, stream: false,
            ...(request.chat_template_kwargs ? { chat_template_kwargs: request.chat_template_kwargs } : {}) };
          const data = await readProbeJson(await fetchImpl(endpoint.href, { ...options, method: 'POST',
            headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
          return data?.usage?.prompt_tokens;
        };
        const short = await count('Instruction.');
        const long = await count('Instruction. '.repeat(100));
        if (!Number.isSafeInteger(short) || !Number.isSafeInteger(long) || long < short) return request;
        mode = long === short ? 'fold' : 'native';
        if (capabilities.size >= 16) capabilities.delete(capabilities.keys().next().value);
        capabilities.set(key, mode);
      }
    } catch {
      signal?.throwIfAborted();
      return request;
    }
    return mode === 'fold' ? { ...request, messages: foldChatInstructions(request.messages) } : request;
  };
}
