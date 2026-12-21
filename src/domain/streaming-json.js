import { assertJsonSchema } from './json-schema-validation.js';

// 表示専用の接頭辞検査。確定結果は必ず通常のJSON・スキーマ検証を通す。
export function inspectStreamingJson(text, schema = {}, previewKey = 'response_text') {
  let index = 0;
  let preview = '';
  const incomplete = Symbol('incomplete');
  const invalid = () => { throw Object.assign(new SyntaxError('Streaming JSON cannot satisfy the output contract.'), { code: 'STREAM_JSON_INVALID' }); };
  const need = () => { throw incomplete; };
  const space = () => { while (/[\x20\t\r\n]/u.test(text[index] ?? '') && index < text.length) index++; };
  function string(path, isKey = false) {
    const start = index++;
    let safeEnd = index;
    while (index < text.length) {
      const c = text[index++];
      if (c === '"') return JSON.parse(text.slice(start, index));
      if (c.charCodeAt(0) < 32) invalid();
      if (c === '\\') {
        if (index === text.length) break;
        const escape = text[index++];
        if (escape === 'u') {
          const digits = text.slice(index, index + 4);
          if (!/^[\da-f]*$/iu.test(digits)) invalid();
          if (digits.length < 4) break;
          index += 4;
        } else if (!'"\\/bfnrt'.includes(escape)) invalid();
      }
      safeEnd = index;
    }
    if (!isKey && path.length === 1 && path[0] === previewKey) {
      preview = JSON.parse(text.slice(start, safeEnd) + '"');
    }
    need();
  }
  function check(value, rule) {
    if (!rule) return;
    try { assertJsonSchema(value, rule); } catch { invalid(); }
  }
  function value(rule, path, depth) {
    if (depth > 64) invalid();
    space();
    if (index >= text.length) need();
    const c = text[index];
    const type = c === '{' ? 'object' : c === '[' ? 'array' : c === '"' ? 'string'
      : c === 't' || c === 'f' ? 'boolean' : c === 'n' ? 'null' : /[-\d]/u.test(c) ? 'number' : null;
    if (!type || (rule?.type && rule.type !== type && !(type === 'number' && rule.type === 'integer'))) invalid();
    let result;
    if (c === '{' || c === '[') {
      const object = c === '{';
      const end = object ? '}' : ']';
      result = object ? Object.create(null) : [];
      index++; space();
      if (index >= text.length) need();
      if (text[index] !== end) {
        while (true) {
          let key = result.length;
          if (object) {
            if (index >= text.length) need();
            if (text[index] !== '"') invalid();
            key = string(path, true);
            if (Object.hasOwn(result, key) || (rule?.additionalProperties === false && !Object.hasOwn(rule.properties ?? {}, key))) invalid();
            space(); if (index >= text.length) need();
            if (text[index++] !== ':') invalid();
          }
          const child = value(object ? rule?.properties?.[key] : rule?.items, [...path, key], depth + 1);
          if (object) result[key] = child; else result.push(child);
          space(); if (index >= text.length) need();
          if (text[index] === end) break;
          if (text[index++] !== ',') invalid();
          space(); if (index >= text.length) need();
        }
      }
      index++;
    } else if (c === '"') {
      result = string(path);
      if (path.length === 1 && path[0] === previewKey) preview = result;
    } else {
      const start = index;
      while (index < text.length && !/[\x20\t\r\n,\]}]/u.test(text[index])) index++;
      if (index === text.length) {
        const token = text.slice(start);
        if (['true', 'false', 'null'].some(literal => literal.startsWith(token))
            || /^-?(?:0|[1-9]\d*)?(?:\.\d*)?(?:[eE][+-]?\d*)?$/u.test(token)) need();
        invalid();
      }
      try { result = JSON.parse(text.slice(start, index)); } catch { invalid(); }
    }
    check(result, rule);
    return result;
  }
  try {
    value(schema, [], 0);
    space();
    if (index !== text.length) invalid();
    return { complete: true, preview };
  } catch (error) {
    if (error !== incomplete) throw error;
    return { complete: false, preview };
  }
}
