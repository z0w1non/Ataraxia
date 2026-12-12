function clone(value) { return structuredClone(value); }

function collectLeaves(value, prefix = '', output = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === 'object' && !Array.isArray(child)) collectLeaves(child, path, output);
    else output.set(path, child);
  }
  return output;
}

function setPath(target, path, value) {
  const segments = path.split('.');
  let current = target;
  for (const segment of segments.slice(0, -1)) current = current[segment];
  current[segments.at(-1)] = value;
}

export function mergeApplicationConfig(defaults, saved) {
  if (!defaults || typeof defaults !== 'object' || Array.isArray(defaults)) throw new TypeError('Configuration defaults must be an object.');
  const source = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  const merge = (base, override) => {
    const result = clone(base);
    for (const [key, value] of Object.entries(override)) {
      result[key] = value && typeof value === 'object' && !Array.isArray(value)
        && result[key] && typeof result[key] === 'object' && !Array.isArray(result[key])
        ? merge(result[key], value) : clone(value);
    }
    return result;
  };
  return merge(defaults, source);
}

export function createConfigurationSettings({ initial, defaults, save, readCurrent, apply = () => {} } = {}) {
  if (!initial || typeof initial !== 'object' || Array.isArray(initial)
      || !defaults || typeof defaults !== 'object' || Array.isArray(defaults) || typeof save !== 'function') {
    throw new TypeError('Configuration settings require object values and a save port.');
  }
  const schema = collectLeaves(defaults);
  let current = clone(initial);
  return Object.freeze({
    get() { return clone(current); },
    async set(path, value) {
      if (typeof path !== 'string' || !schema.has(path)) throw new TypeError(`Configuration path is unsupported: ${path}`);
      const expected = schema.get(path);
      if (Array.isArray(expected)) throw new TypeError(`Configuration path requires its dedicated settings editor: ${path}`);
      const valid = expected === null ? value === null
        : typeof expected === 'number' ? Number.isFinite(value) && (Number.isInteger(expected) ? Number.isSafeInteger(value) : true)
          : typeof expected === typeof value;
      if (!valid || (typeof value === 'number' && value < 0 && !(path === 'json_retry_limit' && value === -1))
          || (['context_compression.trigger_tokens', 'context_compression.target_tokens'].includes(path) && value < 1)) {
        throw new TypeError(`Configuration value is invalid for: ${path}`);
      }
      if ((path === 'api_type' && value !== 'koboldcpp')
          || (path === 'llm_input_format' && !['json', 'markdown'].includes(value))
          || (path === 'interface_language' && !['Japanese', 'English'].includes(value))
          || (path === 'project_name' && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value))
          || (path === 'resources_user' && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value))
          || (path === 'json_indent' && value > 8)) throw new TypeError(`Configuration value is invalid for: ${path}`);
      const candidate = clone(typeof readCurrent === 'function' ? readCurrent() : current);
      setPath(candidate, path, clone(value));
      await save(candidate);
      current = candidate;
      apply(clone(candidate));
      return clone(current);
    },
    async reset() {
      const candidate = clone(defaults);
      await save(candidate);
      current = candidate;
      apply(clone(candidate));
      return clone(current);
    },
  });
}
