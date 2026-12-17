function invalid(message, code = 'JSON_REPAIR_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

function clone(value) { return structuredClone(value); }

function matchesSeedType(seed, value) {
  if (Array.isArray(seed)) return Array.isArray(value);
  if (seed && typeof seed === 'object') return !!value && typeof value === 'object' && !Array.isArray(value);
  return typeof seed === typeof value;
}

function collectDefaulted(seed, recovered, prefix = '', result = []) {
  for (const [key, fallback] of Object.entries(seed)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (!Object.hasOwn(recovered, key) || !matchesSeedType(fallback, recovered[key])) {
      result.push(name);
      continue;
    }
    if (fallback && typeof fallback === 'object' && !Array.isArray(fallback)) {
      collectDefaulted(fallback, recovered[key], name, result);
    }
  }
  return result;
}

function collectRetained(seed, recovered, prefix = '', result = []) {
  for (const [key, value] of Object.entries(recovered)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (!Object.hasOwn(seed, key)) {
      result.push(name);
      continue;
    }
    const expected = seed[key];
    if (!matchesSeedType(expected, value)) continue;
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      collectRetained(expected, value, name, result);
    } else result.push(name);
  }
  return result;
}

function closingText(fragment) {
  const stack = [];
  let quoted = false;
  let escaped = false;
  for (const character of fragment) {
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') quoted = false;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === '{') stack.push('}');
    else if (character === '[') stack.push(']');
    else if (character === '}' || character === ']') {
      if (stack.pop() !== character) return null;
    }
  }
  if (quoted) return null;
  return stack.reverse().join('');
}

function recoverProperties(text) {
  const lines = text.split(/\r?\n/u);
  const starts = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(?<indent> {0,2})"(?<key>(?:\\.|[^"\\])*)"\s*:\s*(?<value>.*)$/u.exec(lines[index]);
    if (!match) continue;
    try { starts.push({ line: index, key: JSON.parse(`"${match.groups.key}"`), value: match.groups.value }); }
    catch { /* Ignore keys that are not complete JSON strings. */ }
  }
  const recovered = {};
  for (let item = 0; item < starts.length; item += 1) {
    const start = starts[item];
    const end = starts[item + 1]?.line ?? lines.length;
    const parts = [start.value];
    for (let line = start.line + 1; line < end; line += 1) {
      if (/^\s{0,2}\}\s*,?\s*$/u.test(lines[line])) break;
      parts.push(lines[line].trim());
    }
    const fragment = parts.join('\n').trim().replace(/,\s*$/u, '');
    const closing = closingText(fragment);
    if (closing === null || fragment === '{' || fragment === '[') continue;
    try { recovered[start.key] = JSON.parse(`{"${JSON.stringify(start.key).slice(1, -1)}":${fragment}${closing}}`)[start.key]; }
    catch { /* Incomplete or ambiguous properties are not guessed. */ }
  }
  return recovered;
}

function mergeSeed(seed, recovered) {
  if (!seed || typeof seed !== 'object' || Array.isArray(seed)
      || !recovered || typeof recovered !== 'object' || Array.isArray(recovered)) return clone(recovered);
  const merged = {};
  for (const [key, fallback] of Object.entries(seed)) {
    if (!Object.hasOwn(recovered, key)) merged[key] = clone(fallback);
    else if (fallback && typeof fallback === 'object' && !Array.isArray(fallback)
        && recovered[key] && typeof recovered[key] === 'object' && !Array.isArray(recovered[key])) {
      merged[key] = mergeSeed(fallback, recovered[key]);
    } else if (fallback && typeof fallback === 'object' && !Array.isArray(fallback)
        && (!recovered[key] || typeof recovered[key] !== 'object' || Array.isArray(recovered[key]))) {
      merged[key] = clone(fallback);
    } else if (Array.isArray(fallback) && (typeof recovered[key] === 'string'
        || (recovered[key] && typeof recovered[key] === 'object' && !Array.isArray(recovered[key])))) {
      merged[key] = clone(fallback);
    } else if (!matchesSeedType(fallback, recovered[key])) merged[key] = clone(fallback);
    else merged[key] = clone(recovered[key]);
  }
  for (const [key, value] of Object.entries(recovered)) if (!Object.hasOwn(merged, key)) merged[key] = clone(value);
  return merged;
}

function isValidCandidate(value, validate) {
  try {
    const result = validate(value);
    return result !== false && !(typeof result === 'string' && result.length > 0);
  } catch { return false; }
}

function retainValidPresetEntries(value, validate) {
  const normalized = clone(value);
  const requestedActivePresetId = normalized.active_preset_id;
  normalized.active_preset_id = '';
  normalized.presets = [];
  normalized.overrides = [];
  for (const preset of Array.isArray(value.presets) ? value.presets : []) {
    const candidatePresets = [...normalized.presets, clone(preset)];
    if (isValidCandidate({ ...normalized, presets: candidatePresets }, validate)) {
      normalized.presets = candidatePresets;
    }
  }
  for (const override of Array.isArray(value.overrides) ? value.overrides : []) {
    const candidateOverrides = [...normalized.overrides, clone(override)];
    if (isValidCandidate({ ...normalized, overrides: candidateOverrides }, validate)) {
      normalized.overrides = candidateOverrides;
    }
  }
  if (typeof requestedActivePresetId === 'string'
      && normalized.presets.some((preset) => typeof preset.id === 'string'
        && preset.id.toLowerCase() === requestedActivePresetId.toLowerCase())) {
    normalized.active_preset_id = requestedActivePresetId;
  }
  return normalized;
}

function unavailable({ kind, path, originalHash, reason }) {
  return { repairable: false, kind, path, reason, original_hash: originalHash,
    backup_path: '', value: null, json: '', recovered: [], defaulted: [] };
}

export function createJsonRepairProposal({ path, originalBytes, maximumBytes = 4_194_304,
  backupPath, kind, seed, validate, hashBytes } = {}) {
  if (typeof path !== 'string' || !path || !(originalBytes instanceof Uint8Array)
      || !Number.isSafeInteger(maximumBytes) || maximumBytes < 1
      || typeof kind !== 'string' || !kind || typeof validate !== 'function') {
    throw invalid('JSON repair proposal inputs are incomplete.');
  }
  if (typeof hashBytes !== 'function') throw invalid('JSON repair requires a SHA-256 port.');
  if (originalBytes.byteLength > maximumBytes) throw new RangeError('JSON file exceeds its repair size limit.');
  const originalHash = hashBytes(originalBytes);
  if (typeof originalHash !== 'string' || !/^[a-f0-9]{64}$/u.test(originalHash)) {
    throw invalid('JSON repair SHA-256 port returned an invalid digest.');
  }
  const normalizedKind = kind.toLowerCase();
  if (normalizedKind === 'resource' || normalizedKind === 'journal') {
    return unavailable({ kind: normalizedKind, path, originalHash, reason: 'This file type cannot be safely repaired automatically.' });
  }
  if (!seed || typeof seed !== 'object' || Array.isArray(seed)) {
    return unavailable({ kind: normalizedKind, path, originalHash, reason: 'No known safe recovery structure is available.' });
  }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(originalBytes).replace(/^\uFEFF/u, ''); }
  catch { return unavailable({ kind: normalizedKind, path, originalHash, reason: 'JSON file is not valid UTF-8 and cannot be safely recovered.' }); }
  let recovered;
  try {
    const parsed = JSON.parse(text);
    recovered = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    recovered = recoverProperties(text);
  }
  let value = mergeSeed(seed, recovered);
  if (normalizedKind === 'model_parameter_presets') value = retainValidPresetEntries(value, validate);
  let reason = '';
  let json;
  try {
    json = JSON.stringify(value, null, 2);
    if (new TextEncoder().encode(json).byteLength > maximumBytes) throw new RangeError('Repaired JSON exceeds its size limit.');
    const roundTrip = JSON.parse(json);
    const result = validate(roundTrip);
    if (result === false) throw new TypeError('Repaired JSON failed document validation.');
    if (typeof result === 'string' && result) throw new TypeError(result);
  } catch (error) { reason = error?.message || 'Repaired JSON failed document validation.'; }
  return {
    repairable: reason.length === 0,
    kind: normalizedKind,
    path,
    reason,
    original_hash: originalHash,
    backup_path: reason ? '' : (typeof backupPath === 'string' ? backupPath : ''),
    value: clone(value),
    json: reason ? '' : json,
    recovered: collectRetained(seed, recovered),
    defaulted: collectDefaulted(seed, recovered),
  };
}
