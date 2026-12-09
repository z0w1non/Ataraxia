export function formatSessionSearchStatus({ language, projectCount, sessionCount, formatJapanese } = {}) {
  if (!Number.isSafeInteger(projectCount) || projectCount < 0
      || !Number.isSafeInteger(sessionCount) || sessionCount < 0) {
    throw new TypeError('Session search counts must be non-negative integers.');
  }
  if (language === 'en') {
    const projectWord = projectCount === 1 ? 'project' : 'projects';
    const sessionWord = sessionCount === 1 ? 'session' : 'sessions';
    return `${projectCount} ${projectWord} and ${sessionCount} ${sessionWord} match.`;
  }
  if (language === 'ja' && typeof formatJapanese === 'function') {
    return formatJapanese(projectCount, sessionCount);
  }
  throw new TypeError('Unsupported session search locale.');
}
