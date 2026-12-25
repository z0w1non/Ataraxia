import { isConversationConfigurationPath } from './configuration-change-proposal.js';

const PATH_SEGMENT = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u;
const SCOPES = new Set(['global', 'project', 'session']);
const APPLY_TIMINGS = new Set(['immediate', 'next_request', 'when_idle', 'restart', 'unknown']);
const MAX_QUERY_LENGTH = 512;
const DEFAULT_RESULT_LIMIT = 8;
const MAX_RESULT_LIMIT = 20;
const NON_REFERENCEABLE_PATH_PART = /(?:^|[_-])(?:api[-_]?key|password|secret|credentials?|authorization|(?:access|refresh|auth)[-_]?token|token|startup[-_]?parameters)(?:$|[_-])/iu;

function invalid(message) { return Object.assign(new TypeError(message), { code: 'SETTING_REFERENCE_INVALID' }); }

function isPlainRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validatePath(value) {
  if (typeof value !== 'string' || value.length > 255) throw invalid('Setting reference path is invalid.');
  const segments = value.split('.');
  if (segments.length < 1 || segments.length > 12 || segments.some((segment) => !PATH_SEGMENT.test(segment)
      || ['__proto__', 'prototype', 'constructor'].includes(segment.toLowerCase()))) {
    throw invalid('Setting reference path is invalid.');
  }
  return value;
}

function validateText(value, maximum, label) {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum) throw invalid(`Setting reference ${label} is invalid.`);
  return value;
}

function validateCatalog(rawCatalog) {
  if (!Array.isArray(rawCatalog) || rawCatalog.length > 4096) throw invalid('Setting reference catalog is invalid.');
  const paths = new Set();
  return rawCatalog.map((raw) => {
    if (!isPlainRecord(raw)) throw invalid('Setting reference entry is invalid.');
    const path = validatePath(raw.path);
    if (paths.has(path)) throw invalid('Setting reference catalog contains duplicate paths.');
    paths.add(path);
    const label = validateText(raw.label, 256, 'label');
    const purpose = validateText(raw.purpose, 1024, 'purpose');
    if (!Array.isArray(raw.keywords) || raw.keywords.length > 32) throw invalid('Setting reference keywords are invalid.');
    const keywords = raw.keywords.map((keyword) => validateText(keyword, 64, 'keyword'));
    let encodedConstraints;
    try { encodedConstraints = JSON.stringify(raw.constraints); }
    catch { throw invalid('Setting reference constraints are invalid.'); }
    if (!isPlainRecord(raw.constraints) || new TextEncoder().encode(encodedConstraints).byteLength > 8192) {
      throw invalid('Setting reference constraints are invalid.');
    }
    if (!Array.isArray(raw.dependsOn) || raw.dependsOn.length > 32) throw invalid('Setting reference dependencies are invalid.');
    const dependsOn = raw.dependsOn.map(validatePath);
    if (!Array.isArray(raw.scope) || raw.scope.length < 1 || raw.scope.length > SCOPES.size
        || raw.scope.some((scope) => !SCOPES.has(scope)) || new Set(raw.scope).size !== raw.scope.length) {
      throw invalid('Setting reference scope is invalid.');
    }
    if (!APPLY_TIMINGS.has(raw.appliesAt) || typeof raw.editable !== 'boolean' || typeof raw.referenceable !== 'boolean') {
      throw invalid('Setting reference availability metadata is invalid.');
    }
    return Object.freeze({ path, label, purpose, keywords: Object.freeze(keywords),
      constraints: structuredClone(raw.constraints), dependsOn: Object.freeze(dependsOn),
      scope: Object.freeze([...raw.scope]), appliesAt: raw.appliesAt, editable: raw.editable,
      referenceable: raw.referenceable });
  });
}
function valueAtPath(source, path) {
  let current = source;
  for (const segment of path.split('.')) {
    if (!current || typeof current !== 'object' || !Object.hasOwn(current, segment)) return undefined;
    current = current[segment];
  }
  return current === undefined ? undefined : structuredClone(current);
}

function normalized(value) { return value.normalize('NFKC').toLocaleLowerCase('und'); }
function isNonReferenceablePathPart(part) {
  return NON_REFERENCEABLE_PATH_PART.test(part.replace(/([a-z0-9])([A-Z])/gu, '$1_$2'));
}

function rank(entry, query) {
  const path = normalized(entry.path);
  const label = normalized(entry.label);
  const purpose = normalized(entry.purpose);
  const keywords = entry.keywords.map(normalized);
  if (path === query) return 100;
  if (label === query) return 90;
  if (keywords.includes(query)) return 80;
  if (label.startsWith(query)) return 70;
  if (keywords.some((keyword) => keyword.includes(query))) return 60;
  if (path.includes(query)) return 50;
  if (label.includes(query)) return 40;
  if (purpose.includes(query)) return 30;
  if (`${label} ${purpose} ${keywords.join(' ')}`.includes(query)) return 20;
  // 自然文の依頼では、登録語が依頼文に含まれる場合も検索する。
  const generic = new Set(['設定', 'モデル', '生成', '会話', '変更', '調整', '大きく', '小さく',
    'settings', 'setting', 'model', 'change', 'adjust', 'larger', 'smaller']);
  const present = term => {
    if (term.length < 2 || generic.has(term)) return false;
    if (/^[a-z0-9 _-]+$/u.test(term)) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
      return new RegExp('(?:^|[^a-z0-9])' + escaped + '(?:$|[^a-z0-9])', 'u').test(query);
    }
    return query.includes(term);
  };
  if (present(path)) return 45;
  if (present(label)) return 38;
  const matched = [...new Set(keywords.filter(present))];
  if (matched.length) return 15 + Math.min(12, matched.reduce((sum, term) => sum + Math.min(term.length, 6), 0));
  return 0;
}

export function searchConfigurationSettingReferences({ catalog, query, current, defaults, limit = DEFAULT_RESULT_LIMIT } = {}) {
  if (typeof query !== 'string' || query.length > MAX_QUERY_LENGTH) throw invalid('Setting reference query is invalid.');
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_RESULT_LIMIT) throw invalid('Setting reference result limit is invalid.');
  const text = normalized(query.trim());
  if (!text) return [];
  const validated = validateCatalog(catalog);
  if (validated.some(entry => (!entry.referenceable || entry.path.split('.').some(isNonReferenceablePathPart))
      && [entry.path, entry.label].some(value => normalized(value) === text))) return [];
  const matches = validated.filter((entry) => entry.referenceable
      && !entry.path.split('.').some(isNonReferenceablePathPart))
    .map((entry) => ({ entry, score: rank(entry, text) }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score || left.entry.path.localeCompare(right.entry.path, 'en'))
    .slice(0, limit);
  return matches.map(({ entry }) => {
    const result = { path: entry.path, label: entry.label, purpose: entry.purpose,
      constraints: structuredClone(entry.constraints), dependsOn: [...entry.dependsOn], scope: [...entry.scope],
      appliesAt: entry.appliesAt, editable: entry.editable && isConversationConfigurationPath(entry.path) };
    const currentValue = valueAtPath(current, entry.path);
    const defaultValue = valueAtPath(defaults, entry.path);
    if (currentValue !== undefined) result.current = currentValue;
    if (defaultValue !== undefined) result.default = defaultValue;
    return result;
  });
}
