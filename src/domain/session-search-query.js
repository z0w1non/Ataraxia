const maxQueryLength = 256;
const maxWords = 16;
const maxGroups = 8;

function invalid() {
  return Object.freeze({ valid: false, caseSensitive: false, filters: Object.freeze({}), groups: Object.freeze([]) });
}

function tokenize(query) {
  const tokens = [];
  let index = 0;
  while (index < query.length) {
    while (/\s/u.test(query[index] ?? '') && index < query.length) index += 1;
    if (index >= query.length) break;
    if (query[index] === '"') {
      const end = query.indexOf('"', index + 1);
      if (end < 0) return null;
      const value = query.slice(index + 1, end);
      if (!value.trim() || value.includes('"')) return null;
      tokens.push({ type: 'term', value, phrase: true });
      index = end + 1;
      if (index < query.length && !/\s/u.test(query[index])) return null;
      continue;
    }
    let end = index;
    while (end < query.length && !/\s/u.test(query[end])) end += 1;
    tokens.push({ type: 'word', value: query.slice(index, end) });
    index = end;
  }
  return tokens;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseSessionSearchQuery(query) {
  if (typeof query !== 'string' || query.length > maxQueryLength) return invalid();
  let tokens = tokenize(query);
  if (!tokens) return invalid();
  let caseSensitive = false;
  if (tokens[0]?.type === 'word' && tokens[0].value.toLowerCase().startsWith('case:')) {
    caseSensitive = true;
    const firstTerm = tokens[0].value.slice('case:'.length);
    tokens = firstTerm
      ? [{ type: 'word', value: firstTerm }, ...tokens.slice(1)]
      : tokens.slice(1);
  }

  const filters = { tags: [], tagNone: false, project: undefined, pinned: undefined, archived: undefined };
  const groups = [[]];
  let wordCount = 0;
  for (const token of tokens) {
    const value = token.value;
    if (token.type === 'word' && /^OR$/iu.test(value)) {
      if (groups.at(-1).length === 0 || groups.length >= maxGroups) return invalid();
      groups.push([]);
      continue;
    }
    if (token.type === 'word' && value.includes(':')) {
      const split = value.indexOf(':');
      const key = value.slice(0, split).toLowerCase();
      const filterValue = value.slice(split + 1);
      if (!filterValue) return invalid();
      if (key === 'tag') {
        if (filterValue.toLowerCase() === 'none') filters.tagNone = true;
        else filters.tags.push(filterValue);
      } else if (key === 'project') filters.project = filterValue.replaceAll('_', ' ');
      else if (key === 'pinned' || key === 'archived') {
        if (!/^(true|false)$/iu.test(filterValue)) return invalid();
        filters[key] = filterValue.toLowerCase() === 'true';
      } else return invalid();
      continue;
    }
    let term = { value, phrase: token.type === 'term', wildcard: false };
    if (token.type === 'word' && value.endsWith('*')) {
      const prefix = value.slice(0, -1);
      if (!prefix || prefix.includes('*')) return invalid();
      term = { ...term, value: prefix, wildcard: true };
    } else if (token.type === 'word' && value.includes('*')) return invalid();
    wordCount += token.type === 'term' ? value.trim().split(/\s+/u).length : 1;
    if (wordCount > maxWords) return invalid();
    groups.at(-1).push(term);
  }
  if (groups.at(-1).length === 0 && groups.length > 1) return invalid();
  const searchGroups = groups.filter((group) => group.length > 0);
  return Object.freeze({
    valid: true,
    caseSensitive,
    filters: Object.freeze({ ...filters, tags: Object.freeze(filters.tags) }),
    groups: Object.freeze(searchGroups.map((group) => Object.freeze(group.map((term) => Object.freeze(term))))),
  });
}

function includesTerm(text, term, caseSensitive) {
  if (term.wildcard) {
    const candidate = caseSensitive ? text : text.toLowerCase();
    const prefix = caseSensitive ? term.value : term.value.toLowerCase();
    const words = candidate.match(/[\p{L}\p{N}\p{M}_]+/gu) ?? [];
    return words.some((word) => word.startsWith(prefix));
  }
  const candidate = caseSensitive ? text : text.toLowerCase();
  const value = caseSensitive ? term.value : term.value.toLowerCase();
  return candidate.includes(value);
}

export function matchesSessionSearchText(text, parsedQuery) {
  if (!parsedQuery?.valid || typeof text !== 'string') return false;
  if (parsedQuery.groups.length === 0) return true;
  return parsedQuery.groups.some((group) => group.every((term) => includesTerm(text, term, parsedQuery.caseSensitive)));
}
