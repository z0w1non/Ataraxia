function tokenizerEndpoint(config) {
  try {
    const endpoint = new URL(config.api_server);
    if (!['http:', 'https:'].includes(endpoint.protocol)) return '';
    if (config.token_count_request_format === 'lmstudio-sdk') {
      endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
      endpoint.pathname = '/';
    } else {
      endpoint.pathname = typeof config.token_count_path === 'string'
        ? config.token_count_path : '/api/extra/tokencount';
    }
    endpoint.username = '';
    endpoint.password = '';
    endpoint.search = '';
    endpoint.hash = '';
    return endpoint.href;
  } catch { return ''; }
}

export function createPromptInspectionTokenCounter({ countTokens, onPromptInspectionEvent } = {}) {
  if (typeof countTokens !== 'function') throw new TypeError('Prompt inspection token counter requires a counting port.');
  if (onPromptInspectionEvent !== undefined && typeof onPromptInspectionEvent !== 'function') {
    throw new TypeError('Prompt inspection token counter observer must be a function.');
  }
  const emit = (event) => {
    if (!onPromptInspectionEvent) return;
    try { onPromptInspectionEvent(structuredClone(event)); } catch { /* Inspection is observational only. */ }
  };
  return async function countTokensWithInspection(config, value, { phase, role } = {}) {
    if (!config || typeof config !== 'object' || typeof phase !== 'string' || !phase.trim()
        || typeof role !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(role)) {
      throw new TypeError('Inspected token counting requires configuration, phase, and role context.');
    }
    const endpoint = tokenizerEndpoint(config);
    const kind = Array.isArray(value) ? 'messages' : 'prompt';
    if (endpoint) emit({ schema_version: 1, event_kind: 'tokenizer_request', phase, role,
      protocol: typeof config.protocol === 'string' && config.protocol ? config.protocol : 'koboldcpp', endpoint,
      request: { model_id: typeof config.model_id === 'string' ? config.model_id : '', kind, input: structuredClone(value) } });
    const startedAt = performance.now();
    const tokenCount = await countTokens(config, value);
    if (endpoint) emit({ schema_version: 1, event_kind: 'tokenizer_result', phase, role, kind,
      token_count: tokenCount, duration_ms: Math.max(0, Math.round(performance.now() - startedAt)) });
    return tokenCount;
  };
}
