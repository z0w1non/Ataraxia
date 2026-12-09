export function connectSessionSearchInput({ input, beforeSearch, search, delayMs = 140,
  setTimer = setTimeout, clearTimer = clearTimeout }) {
  if (!input || typeof input.addEventListener !== 'function'
      || typeof beforeSearch !== 'function' || typeof search !== 'function'
      || !Number.isFinite(delayMs) || delayMs < 0
      || typeof setTimer !== 'function' || typeof clearTimer !== 'function') {
    throw new TypeError('Session search input dependencies are invalid.');
  }
  let timer;
  const onInput = () => {
    const query = String(input.value ?? '');
    const revision = beforeSearch(query);
    clearTimer(timer);
    timer = undefined;
    const run = () => {
      timer = undefined;
      search(query, revision);
    };
    if (!query.trim()) run();
    else timer = setTimer(run, delayMs);
  };
  input.addEventListener('input', onInput);
  return () => {
    clearTimer(timer);
    timer = undefined;
  };
}
