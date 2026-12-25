// Runs only against the synthetic session selected by the GUI smoke runner.
export async function inspectSessionGoalRoundTrip(project, session, waitForState, openSessionAction) {
  const wait = async (read, description) => {
    const result = await waitForState(read, Boolean, { timeoutMs: 8000, intervalMs: 100 });
    if (!result.matched) throw new Error('Session goal smoke did not reach ' + description);
    return result.state;
  };
  const get = () => window.ataraxia.sessions.goal.get(project, session);
  const before = await get();
  if (before.goal !== null) throw new Error('Synthetic session already has a goal.');
  const row = await wait(() => [...document.querySelectorAll('#project-list [data-session-select]')]
    .find(button => button.dataset.sessionId === session), 'session row');
  const dialog = document.querySelector('#session-goal-dialog');
  const open = async () => {
    openSessionAction(row, '[data-session-goal]').click();
    await wait(() => dialog.open, 'goal dialog');
  };
  const click = id => document.querySelector('#session-goal-' + id).click();
  const write = (id, value) => {
    const field = document.querySelector('#session-goal-' + id);
    field.value = value; field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  await open();
  write('original', 'Synthetic goal'); write('conditions', 'Synthetic condition'); write('constraints', 'Synthetic constraint');
  click('save'); await wait(() => !dialog.open, 'save');
  const saved = await get();
  await open(); write('original', 'Edited synthetic goal'); click('save');
  await wait(() => !dialog.open, 'edit');
  const edited = await get();
  await open(); click('mode'); await wait(() => !dialog.open, 'mode');
  const enabled = await get();
  await open(); click('clear'); click('clear'); await wait(() => !dialog.open, 'clear');
  const cleared = await get();
  return { saved: saved.goal?.original === 'Synthetic goal' && saved.goal.conditions[0] === 'Synthetic condition'
      && saved.goal.constraints[0] === 'Synthetic constraint' && !saved.mode_enabled,
    edited: edited.goal?.original === 'Edited synthetic goal', enabled: enabled.mode_enabled === true,
    cleared: cleared.goal === null && cleared.mode_enabled === false };
}
