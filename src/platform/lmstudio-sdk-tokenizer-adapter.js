import { createRequire } from 'node:module';
import { createNodePathAdapter } from './node-path-adapter.js';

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

function defaultSdkLoader(sdkRoot, pathApi) {
  const loader = sdkRoot
    ? createRequire(pathApi.join(pathApi.resolve(sdkRoot), 'ataraxia-sdk-loader.cjs'))
    : createRequire(import.meta.url);
  return () => {
    try { return loader('@lmstudio/sdk'); }
    catch (error) {
      throw new Error('LM Studio SDK is unavailable. Install @lmstudio/sdk and set ATARAXIA_LMSTUDIO_SDK_ROOT to its node_modules directory.', { cause: error });
    }
  };
}

function withinTimeout(operation, timeoutMs, signal) {
  let timer, onAbort;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('LM Studio SDK token counting timed out.')), timeoutMs);
    if (signal) {
      onAbort = () => reject(signal.reason);
      signal.addEventListener('abort', onAbort, { once: true });
      if (signal.aborted) onAbort();
    }
  });
  return Promise.race([operation, timeout]).finally(() => {
    clearTimeout(timer);
    if (onAbort) signal.removeEventListener('abort', onAbort);
  });
}

export function createLmStudioSdkTokenizerAdapter({
  sdkRoot = process.env.ATARAXIA_LMSTUDIO_SDK_ROOT,
  pathApi = createNodePathAdapter().pathApi,
  loadSdk,
  timeoutMs = 60_000,
} = {}) {
  if (typeof pathApi?.join !== 'function' || typeof pathApi?.resolve !== 'function') {
    throw new TypeError('LM Studio SDK adapter requires a Node path API.');
  }
  loadSdk ??= defaultSdkLoader(sdkRoot, pathApi);
  if (typeof loadSdk !== 'function') throw new TypeError('LM Studio SDK adapter requires an SDK loader.');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
    throw new RangeError('LM Studio token count timeout must be 1 to 60000 ms.');
  }

  const clients = new Map();
  let sdkPromise;
  let disposed = false;
  let disposePromise;

  function getSdk() {
    if (!sdkPromise) {
      sdkPromise = Promise.resolve().then(loadSdk).catch((error) => {
        sdkPromise = undefined;
        throw error;
      });
    }
    return sdkPromise;
  }

  function getClientEntry(baseUrl) {
    let entry = clients.get(baseUrl);
    if (entry) return entry;
    entry = { models: new Map(), client: undefined, clientPromise: undefined, disposePromise: undefined };
    entry.clientPromise = getSdk().then((sdk) => {
      const { Chat, LMStudioClient } = sdk ?? {};
      if (typeof Chat?.from !== 'function' || typeof LMStudioClient !== 'function') {
        throw new TypeError('LM Studio SDK module does not provide Chat and LMStudioClient.');
      }
      entry.Chat = Chat;
      entry.client = new LMStudioClient({ baseUrl });
      return entry.client;
    }).catch((error) => {
      if (clients.get(baseUrl) === entry) clients.delete(baseUrl);
      throw error;
    });
    clients.set(baseUrl, entry);
    return entry;
  }

  function getModel(entry, modelId) {
    let modelPromise = entry.models.get(modelId);
    if (!modelPromise) {
      modelPromise = entry.clientPromise.then(async (client) => {
        const loadedModels = await client.llm.listLoaded();
        if (!Array.isArray(loadedModels) || !loadedModels.some((model) => model?.identifier === modelId)) {
          throw new Error('Selected LM Studio model is not loaded.');
        }
        return client.llm.model(modelId);
      });
      entry.models.set(modelId, modelPromise);
      modelPromise.catch(() => {
        if (entry.models.get(modelId) === modelPromise) entry.models.delete(modelId);
      });
    }
    return modelPromise;
  }

  async function disposeEntry(entry) {
    if (!entry.disposePromise) {
      entry.disposePromise = entry.clientPromise.catch(() => undefined).then(async (client) => {
        if (client && typeof client[Symbol.asyncDispose] === 'function') await client[Symbol.asyncDispose]();
      });
    }
    return entry.disposePromise;
  }

  async function countTokens(profile, value, operationTimeoutMs = timeoutMs, { signal } = {}) {
    signal?.throwIfAborted();
    if (!Number.isSafeInteger(operationTimeoutMs) || operationTimeoutMs < 1 || operationTimeoutMs > 60_000) {
      throw new RangeError('LM Studio token count timeout must be 1 to 60000 ms.');
    }
    if (disposed) throw new Error('LM Studio tokenizer runtime has already been disposed.');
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

    const entry = getClientEntry(baseUrl);
    try {
      return await withinTimeout((async () => {
        const model = await getModel(entry, profile.model_id);
        signal?.throwIfAborted();
        const text = chatInput ? await model.applyPromptTemplate(entry.Chat.from(value)) : value;
        signal?.throwIfAborted();
        if (typeof text !== 'string' || !text.trim()) throw new TypeError('LM Studio prompt template returned invalid text.');
        const count = await model.countTokens(text);
        signal?.throwIfAborted();
        if (!Number.isSafeInteger(count) || count < 0 || count > 2_147_483_647) {
          throw new TypeError('LM Studio SDK returned an invalid token count.');
        }
        return count;
      })(), operationTimeoutMs, signal);
    } catch (error) {
      if (!signal?.aborted && error?.message === 'LM Studio SDK token counting timed out.') {
        if (clients.get(baseUrl) === entry) clients.delete(baseUrl);
        entry.models.clear();
        await disposeEntry(entry);
      }
      throw error;
    }
  }

  countTokens.dispose = () => {
    if (disposePromise) return disposePromise;
    disposed = true;
    const entries = [...clients.values()];
    clients.clear();
    disposePromise = Promise.allSettled(entries.map(disposeEntry)).then((results) => {
      const failure = results.find((result) => result.status === 'rejected');
      if (failure) throw failure.reason;
    });
    return disposePromise;
  };

  return countTokens;
}
