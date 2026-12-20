export function createGuiSmokeFocusAudit(window) {
  const initiallyFocused = window.isFocused();
  let focusCount = 0;
  const onFocus = () => { focusCount += 1; };
  window.on('focus', onFocus);
  return {
    snapshot: () => ({ initiallyFocused, focusCount }),
    dispose: () => window.removeListener('focus', onFocus),
  };
}
