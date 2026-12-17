export function connectGuiThemeSelection({ select, save, apply, notify }) {
  if (typeof select?.addEventListener !== 'function' || [save, apply, notify].some((port) => typeof port !== 'function')) {
    throw new TypeError('Theme selection requires a control and save, apply and notification ports.');
  }
  let committed = select.value;
  function setCommittedSelection(selection) {
    committed = selection;
    select.value = selection;
  }
  select.addEventListener('change', async () => {
    if (select.disabled) return;
    const candidate = select.value;
    select.disabled = true;
    try {
      const theme = await save(candidate);
      apply(theme);
      setCommittedSelection(theme.selection);
      notify('saved');
    } catch {
      select.value = committed;
      notify('failed');
    } finally {
      select.disabled = false;
    }
  });
  return Object.freeze({ setCommittedSelection });
}
