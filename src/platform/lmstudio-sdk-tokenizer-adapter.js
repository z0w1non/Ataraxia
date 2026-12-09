import path from 'node:path';
import { createRequire } from 'node:module';

function loopbackBaseUrl(profile) {
  if (!profile || typeof profile !== 'object' || typeof profile.host !== 'string'
      || !Number.isSafeInteger(profile.port) || profile.port < 1 || profile.port > 65_535) {
    throw new TypeError('LM Studio SDK requires a valid local connection profile.');
  }
  const host = profile.host.toLowerCase().replace(/^\[|\]$/g, '');
  const octets = host.split('.');
  const ipv4Loopback = octets.length === 4 && octets.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
    && Number(octets[0]) === 127;
  if (host !== 'localhost' && !host.endsWith('.localhost') && host !== '::1' && !ipv4Loopback) {
    throw new TypeError('LM Studio SDK is restricted to a loopback host.');
  }
  const urlHost = host.includes(':') ? `[${host}]` : host;
  return `ws://${urlHost}:${profile.port}`;
}

function defaultSdkLoader(sdkRoot) {
  const loader = sdkRoot
    ? createRequire(path.join(path.resolve(sdkRoot), 'ataraxia-sdk-loader.cjs'))
    : createRequire(import.meta.url);
  return () => {
    try { return loader('@lmstudio/sdk'); }
    catch (error) {
      throw new Error('LM Studio SDK is unavailable. Install @lmstudio/sdk and set ATARAXIA_LMSTUDIO_SDK_ROOT to its node_modules directory.', { cause: error });
    }
  };
}

function withinTimeout(operation, timeoutMs) {
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('LM Studio SDK token counting timed out.')), timeoutMs);
  });
  return Promise.race([operation, timeout]).finally(() => clearTimeout(timer));
}

export function createLmStudioSdkTokenizerAdapter({
  sdkRoot = process.env.ATARAXIA_LMSTUDIO_SDK_ROOT,
  loadSdk = defaultSdkLoader(sdkRoot),
  timeoutMs = 60_000,
} = {}) {
  if (typeof loadSdk !== 'function') throw new TypeError('LM Studio SDK adapter requires an SDK loader.');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
    throw new RangeError('LM Studio token count timeout must be 1 to 60000 ms.');
  }

  return async function countTokens(profile, value, operationTimeoutMs = timeoutMs) {
    if (!Number.isSafeInteger(operationTimeoutMs) || operationTimeoutMs < 1 || operationTimeoutMs > 60_000) {
      throw new RangeError('LM Studio token count timeout must be 1 to 60000 ms.');
    }
    const baseUrl = loopbackBaseUrl(profile);
    if (profile.protocol !== 'openai-chat-completions' || typeof profile.model_id !== 'string'
        || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(profile.model_id)) {
      throw new TypeError('LM Studio SDK requires an OpenAI profile and explicit model ID.');
    }
    const chatInput = Array.isArray(value);
    if (typeof value !== 'string' && !chatInput) throw new TypeError('LM Studio SDK accepts text or a chat message array.');
    if (chatInput && (value.length < 1 || value.length > 128 || value.some((message) => !message
        || typeof message.role !== 'string' || !message.role.trim() || typeof message.content !== 'string'))) {
      throw new TypeError('LM Studio SDK chat messages are invalid.');
    }
    if (typeof value === 'string' && (!value.trim() || value.length > 65_536)) {
      throw new RangeError('LM Studio SDK text is empty or exceeds its input limit.');
    }

    const { Chat, LMStudioClient } = await loadSdk();
    if (typeof Chat?.from !== 'function' || typeof LMStudioClient !== 'function') {
      throw new TypeError('LM Studio SDK module does not provide Chat and LMStudioClient.');
    }
    const client = new LMStudioClient({ baseUrl });
    try {
      return await withinTimeout((async () => {
        const loadedModels = await client.llm.listLoaded();
        if (!Array.isArray(loadedModels) || !loadedModels.some((model) => model?.identifier === profile.model_id)) {
          throw new Error('Selected LM Studio model is not loaded.');
        }
        const model = await client.llm.model(profile.model_id);
        const text = chatInput ? await model.applyPromptTemplate(Chat.from(value)) : value;
        if (typeof text !== 'string' || !text.trim()) throw new TypeError('LM Studio prompt template returned invalid text.');
        const count = await model.countTokens(text);
        if (!Number.isSafeInteger(count) || count < 0 || count > 2_147_483_647) {
          throw new TypeError('LM Studio SDK returned an invalid token count.');
        }
        return count;
      })(), operationTimeoutMs);
    } finally {
      if (typeof client[Symbol.asyncDispose] === 'function') await client[Symbol.asyncDispose]();
    }
  };
}
