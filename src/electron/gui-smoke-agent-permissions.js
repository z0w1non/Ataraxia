// Runs only in the isolated GUI smoke environment against its synthetic Session.
export async function inspectAgentPermissions(waitForDom, project, session) {
  const scope = { level: 'session', project, session };
  const api = window.ataraxia.agentPermissions;
  const initial = await api.get(scope);
  if (initial.layer !== null) return { passed: false, phase: 'initial-scope' };
  const wait = predicate => waitForDom(predicate, { timeoutMs: 15000, characterData: false });
  const dialog = () => document.querySelector('.agent-permission-dialog[open]');
  const confirm = () => document.querySelector('[aria-labelledby="agent-permission-confirm-title"][open]');
  const approvals = () => document.querySelector('dialog[aria-labelledby="agent-approval-title"][open]');
  const action = name => (['accept', 'cancel'].includes(name) ? confirm() : dialog())
    ?.querySelector('[data-permission-action="' + name + '"]');
  const readUntil = async predicate => {
    const end = Date.now() + 15000;
    do {
      const result = await api.get(scope);
      if (predicate(result)) return true;
      await new Promise(resolve => setTimeout(resolve, 100));
    } while (Date.now() < end);
    return false;
  };
  const closeScope = async level => {
    if (!await wait(() => dialog()?.querySelector('[data-permission-scope="' + level + '"]'))) return false;
    dialog().querySelector(':scope > button:last-child').click();
    return Boolean(await wait(() => !dialog()));
  };
  document.querySelector('#settings-view-toggle').click();
  document.querySelector('#settings-tab-application').click();
  document.querySelector('#application-agent-permissions').click();
  if (!await closeScope('application')) return { passed: false, phase: 'application-scope' };
  document.querySelector('#settings-close').click();
  if (!await wait(() => document.querySelector('#settings-close')?.hidden
    && document.querySelector('#project-list')?.checkVisibility())) return { passed: false, phase: 'settings-close' };
  const projectRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find(row => row.dataset.projectName === project);
  if (!projectRow) return { passed: false, phase: 'project-row' };
  projectRow.querySelector('[data-project-actions-trigger]').click();
  const projectAction = projectRow.querySelector('[data-project-menu-action="permissions"]');
  if (!await wait(() => projectAction?.closest('.project-context-menu')?.matches(':popover-open'))) {
    return { passed: false, phase: 'project-menu' };
  }
  projectRow.querySelector('[data-project-menu-action="permissions"]').click();
  if (!await closeScope('project')) return { passed: false, phase: 'project-scope',
    detail: { open: Boolean(dialog()), scope: dialog()?.querySelector('[data-permission-scope]')?.dataset.permissionScope,
      status: dialog()?.querySelector('[role="status"]')?.textContent, connected: projectAction.isConnected } };
  const opener = document.querySelector('#conversation-agent-permissions');
  if (!await wait(() => opener && !opener.disabled)) return { passed: false, phase: 'opener-disabled' };
  const pendingApprovals = opener.dataset.pending === 'true';
  opener.click();
  if (!await wait(dialog)) return { passed: false, phase: 'open' };
  if (pendingApprovals) {
    if (!await wait(approvals)) return { passed: false, phase: 'approvals-open' };
    approvals().querySelector(':scope > button:last-child').click();
    if (!await wait(() => !approvals())) return { passed: false, phase: 'approvals-close' };
  }
  if (!dialog().querySelector('[data-permission-scope="session"]')) return { passed: false, phase: 'session-scope' };
  dialog().querySelector('[data-permission-action="approvals"]').click();
  if (!await wait(approvals)) return { passed: false, phase: 'audit-open' };
  approvals().querySelector(':scope > button:last-child').click();
  if (!await wait(() => !approvals())) return { passed: false, phase: 'audit-close' };
  const choice = dialog().querySelector('[data-permission-decision="file.edit"]');
  if (!choice || choice.disabled) return { passed: false, phase: 'decision' };
  choice.value = 'deny';
  choice.dispatchEvent(new Event('change', { bubbles: true }));
  action('review').click();
  if (!await wait(confirm)) return { passed: false, phase: 'review' };
  action('cancel').click();
  if (!await wait(() => !document.getElementById('agent-permission-confirm-dialog'))) return { passed: false, phase: 'cancel' };
  const cancelled = (await api.get(scope)).revision === initial.revision;
  action('review').click();
  if (!await wait(confirm)) return { passed: false, phase: 'review-again' };
  action('accept').click();
  const saved = await readUntil(result => result.layer?.rules.some(rule => rule.operation === 'file.edit' && rule.decision === 'deny'));
  if (!await wait(() => !document.getElementById('agent-permission-confirm-dialog') && dialog())) return { passed: false, phase: 'save' };
  action('inherit').click();
  action('review').click();
  if (!await wait(confirm)) return { passed: false, phase: 'restore-review' };
  action('accept').click();
  const restored = await readUntil(result => JSON.stringify(result.layer) === JSON.stringify(initial.layer));
  if (!await wait(() => !document.getElementById('agent-permission-confirm-dialog') && dialog())) return { passed: false, phase: 'restore' };
  if (approvals()) {
    approvals().querySelector(':scope > button:last-child').click();
    if (!await wait(() => !approvals())) return { passed: false, phase: 'approvals-close' };
  }
  dialog().close();
  if (!await wait(() => !dialog() && !confirm() && !approvals())) return { passed: false, phase: 'close' };
  return { passed: cancelled && saved && restored, cancelled, saved, restored };
}
