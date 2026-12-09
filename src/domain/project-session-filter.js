const maximumQueryLength = 256;

function normalize(value) {
  return value.normalize('NFC').toLocaleLowerCase('en-US');
}

export function matchProjectSessionFilter(projectName, sessionTitles, query) {
  if (typeof projectName !== 'string' || !projectName.trim()) throw new TypeError('Project name is required.');
  if (!Array.isArray(sessionTitles) || sessionTitles.some((title) => typeof title !== 'string')) {
    throw new TypeError('Session titles must be strings.');
  }
  if (typeof query !== 'string' || query.length > maximumQueryLength) throw new TypeError('Project/session search query is invalid.');

  const normalizedQuery = normalize(query.trim());
  if (!normalizedQuery) {
    return { projectMatches: false, sessionIndexes: sessionTitles.map((_title, index) => index), visible: true };
  }
  const projectMatches = normalize(projectName).includes(normalizedQuery);
  const sessionIndexes = projectMatches
    ? sessionTitles.map((_title, index) => index)
    : sessionTitles.flatMap((title, index) => normalize(title).includes(normalizedQuery) ? [index] : []);
  return { projectMatches, sessionIndexes, visible: projectMatches || sessionIndexes.length > 0 };
}
