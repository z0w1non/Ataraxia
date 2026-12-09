export function setSessionSearchResultsBusy({ projectList, recentSessionList } = {}, busy) {
  if (!projectList || typeof projectList.setAttribute !== 'function'
      || !recentSessionList || typeof recentSessionList.setAttribute !== 'function'
      || typeof busy !== 'boolean') {
    throw new TypeError('Session search result lists and busy state are invalid.');
  }
  const value = String(busy);
  projectList.setAttribute('aria-busy', value);
  recentSessionList.setAttribute('aria-busy', value);
}
