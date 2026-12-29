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
  if (document.querySelector('#secondary-view')?.dataset.sidebarOpen === 'false') {
    document.querySelector('#workspace-project-toggle')?.click();
  }
  if (!await wait(() => document.querySelector('#settings-close')?.hidden
    && document.querySelector('#project-list')?.checkVisibility())) return { passed: false, phase: 'settings-close' };
  const projectRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find(row => row.dataset.projectName === project);
  if (!projectRow) return { passed: false, phase: 'project-row' };
  projectRow.querySelector('[data-project-actions-trigger]').click();
  projectRow.querySelector('[data-session-submenu-trigger="settings"]').click();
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

// The main-process smoke fixture creates two pending requests without executing any file operation.
export async function inspectAgentApprovalRoundTrip(waitForDom, project, session) {
  const scope = { level: 'session', project, session };
  const api = window.ataraxia.agentPermissions;
  const wait = predicate => waitForDom(predicate, { timeoutMs: 15000, characterData: false });
  const panel = () => document.querySelector('#agent-approval-dialog[open]');
  const confirm = () => document.querySelector('#agent-permission-confirm-dialog[open]');
  const entry = kind => [...(panel()?.querySelectorAll('section') ?? [])]
    .find(section => section.querySelector('pre')?.textContent.includes(`synthetic-permission-${kind}.txt`));
  const buttons = section => [...(section?.querySelectorAll('button') ?? [])];
  const confirmAction = name => confirm()?.querySelector(`[data-permission-action="${name}"]`);
  const opener = document.querySelector('#conversation-agent-permissions');
  if (!await wait(() => opener && !opener.disabled && opener.dataset.pending === 'true')) return { passed: false, phase: 'pending' };
  opener.click();
  if (!await wait(() => entry('approval') && entry('denial'))) return { passed: false, phase: 'open' };
  buttons(entry('approval'))[0].click();
  if (!await wait(confirm)) return { passed: false, phase: 'review' };
  confirmAction('cancel').click();
  if (!await wait(() => !confirm() && entry('approval'))) return { passed: false, phase: 'cancel' };
  const before = await api.approvals(scope);
  if (before.pending.length !== 2 || before.grants.length) return { passed: false, phase: 'cancel-state' };
  buttons(entry('approval'))[0].click();
  if (!await wait(confirm)) return { passed: false, phase: 'review-again' };
  confirmAction('accept').click();
  const grantButton = () => [...(panel()?.querySelectorAll('section button') ?? [])]
    .find(button => !button.closest('section')?.querySelector('pre'));
  if (!await wait(() => !confirm() && grantButton() && entry('denial'))) return { passed: false, phase: 'approve' };
  buttons(entry('denial'))[1].click();
  if (!await wait(() => grantButton() && !entry('denial'))) return { passed: false, phase: 'deny' };
  grantButton().click();
  if (!await wait(confirm)) return { passed: false, phase: 'revoke-review' };
  confirmAction('accept').click();
  if (!await wait(() => panel() && !confirm() && !grantButton() && !entry('denial'))) return { passed: false, phase: 'revoke' };
  const after = await api.approvals(scope);
  const phases = new Set(after.history.map(item => item.phase));
  const audited = ['confirmation-required', 'granted', 'dismissed', 'revoked'].every(phase => phases.has(phase));
  const cleared = !after.pending.length && !after.grants.length;
  panel().querySelector(':scope > button:last-child').click();
  if (!await wait(() => !panel())) return { passed: false, phase: 'close' };
  document.querySelector('#agent-permission-dialog > button:last-child')?.click();
  if (!await wait(() => !document.querySelector('#agent-permission-dialog[open]'))) return { passed: false, phase: 'settings-close' };
  return { passed: audited && cleared, phase: audited && cleared ? undefined : 'audit' };
}

export async function inspectPermissionProposalCancellation(waitForDom, project, session) {
  const scope = { level: 'session', project, session }, api = window.ataraxia.agentPermissions;
  const initial = await api.get(scope), input = document.querySelector('#conversation-request');
  const original = input.value, opener = document.querySelector('#conversation-agent-permissions');
  const wait = predicate => waitForDom(predicate, { timeoutMs: 15000, characterData: false });
  const dialog = () => document.querySelector('#agent-permission-dialog[open]');
  const confirm = () => document.querySelector('#agent-permission-confirm-dialog[open]');
  try {
    input.value = 'ファイル編集を確認に変更して'; input.dispatchEvent(new Event('input', { bubbles: true }));
    opener.click();
    if (!await wait(() => dialog()?.querySelector('[data-permission-decision="file.edit"]')?.value === 'confirm')) return { passed: false, phase: 'proposal' };
    dialog().querySelector('[data-permission-action="review"]').click();
    if (!await wait(confirm)) return { passed: false, phase: 'proposal-review' };
    confirm().querySelector('[data-permission-action="cancel"]').click();
    if (!await wait(() => !confirm() && dialog())) return { passed: false, phase: 'proposal-cancel' };
    dialog().querySelector(':scope > button:last-child').click();
    if (!await wait(() => !dialog())) return { passed: false, phase: 'proposal-close' };
    const unchanged = await api.get(scope);
    return { passed: unchanged.revision === initial.revision && JSON.stringify(unchanged.layer) === JSON.stringify(initial.layer), phase: 'proposal-state' };
  } finally { input.value = original; input.dispatchEvent(new Event('input', { bubbles: true })); }
}

export async function inspectPermissionSessionSwitch(waitForDom, project, session) {
  const wait = predicate => waitForDom(predicate, { timeoutMs: 15000, characterData: false });
  const row = () => [...document.querySelectorAll('#project-list > li[data-project-name]')].find(item => item.dataset.projectName === project);
  const select = id => [...(row()?.querySelectorAll('[data-session-select]') ?? [])].find(item => item.dataset.sessionId === id);
  const panel = () => document.querySelector('#agent-approval-dialog[open]');
  const confirm = () => document.querySelector('#agent-permission-confirm-dialog[open]');
  const entry = () => [...(panel()?.querySelectorAll('section') ?? [])].find(item => item.querySelector('pre')?.textContent.includes('synthetic-boundary-switch.txt'));
  const api = window.ataraxia.agentPermissions, scope = { level: 'session', project, session };
  let alternate;
  try {
    row().querySelector('[data-create-session]').click();
    if (!await wait(() => {
      alternate = [...row().querySelectorAll('[data-session-select]')].find(item => item.dataset.sessionId !== session && item.getAttribute('aria-pressed') === 'true')?.dataset.sessionId;
      return alternate;
    })) return { passed: false, phase: 'switch-create' };
    select(session)?.click();
    if (!await wait(() => select(session)?.getAttribute('aria-pressed') === 'true' && !document.querySelector('#conversation-agent-permissions').disabled)) return { passed: false, phase: 'switch-original' };
    const opener = document.querySelector('#conversation-agent-permissions'), pending = opener.dataset.pending === 'true';
    opener.click();
    const settings = () => document.querySelector('.agent-permission-dialog[open]');
    if (!await wait(settings)) return { passed: false, phase: 'switch-settings' };
    if (!pending) settings().querySelector('[data-permission-action="approvals"]').click();
    if (!await wait(entry)) return { passed: false, phase: 'switch-pending' };
    entry().querySelector('button').click();
    if (!await wait(confirm)) return { passed: false, phase: 'switch-review' };
    select(alternate)?.click();
    if (!await wait(() => select(alternate)?.getAttribute('aria-pressed') === 'true' && confirm())) return { passed: false, phase: 'switch-during-review' };
    confirm().querySelector('[data-permission-action="accept"]').click();
    const revoke = () => [...(panel()?.querySelectorAll('section button') ?? [])].find(button => !button.closest('section')?.querySelector('pre'));
    if (!await wait(() => !confirm() && revoke())) return { passed: false, phase: 'switch-approve' };
    const original = await api.approvals(scope), other = await api.approvals({ ...scope, session: alternate });
    const isolated = original.grants.some(item => item.target.path === 'synthetic-boundary-switch.txt') && !other.grants.length;
    revoke().click();
    if (!await wait(confirm)) return { passed: false, phase: 'switch-revoke-review' };
    confirm().querySelector('[data-permission-action="accept"]').click();
    if (!await wait(() => panel() && !confirm() && !revoke())) return { passed: false, phase: 'switch-revoke' };
    panel().querySelector(':scope > button:last-child').click();
    if (!await wait(() => !panel())) return { passed: false, phase: 'switch-close' };
    const closeSettings = () => settings()?.querySelector('[data-permission-action="close"]');
    if (!await wait(() => closeSettings())) return { passed: false, phase: 'switch-close-control' };
    closeSettings().click();
    if (!await wait(() => !settings())) return { passed: false, phase: 'switch-close-settings',
      detail: { buttonFound: Boolean(closeSettings()), connected: Boolean(closeSettings()?.isConnected),
        openDialogs: [...document.querySelectorAll('dialog[open]')].map(item => item.id),
        scope: settings()?.querySelector('[data-permission-scope]')?.dataset.permissionScope } };
    return { passed: isolated, phase: isolated ? undefined : 'switch-isolation' };
  } finally {
    if (select(session)?.getAttribute('aria-pressed') !== 'true') {
      select(session)?.click();
      await wait(() => select(session)?.getAttribute('aria-pressed') === 'true');
    }
    if (alternate) await window.ataraxia.sessions.delete(project, alternate);
  }
}

export async function inspectPermissionUpperChange(waitForDom, project, session) {
  const wait = predicate => waitForDom(predicate, { timeoutMs: 15000, characterData: false });
  const dialog = () => document.querySelector('#agent-permission-dialog[open]');
  const confirm = () => document.querySelector('#agent-permission-confirm-dialog[open]');
  const scope = { level: 'project', project }, api = window.ataraxia.agentPermissions;
  const before = await api.get(scope);
  const row = [...document.querySelectorAll('#project-list > li[data-project-name]')].find(item => item.dataset.projectName === project);
  row.querySelector('[data-project-actions-trigger]').click();
  if (!await wait(() => row.querySelector('.project-context-menu')?.matches(':popover-open'))) return { passed: false, phase: 'upper-menu' };
  row.querySelector('[data-session-submenu-trigger="settings"]').click();
  row.querySelector('[data-project-menu-action="permissions"]').click();
  if (!await wait(() => dialog()?.querySelector('[data-permission-scope="project"]'))) return { passed: false, phase: 'upper-open' };
  const choice = dialog().querySelector('[data-permission-decision="file.delete"]');
  choice.value = 'deny'; choice.dispatchEvent(new Event('change', { bubbles: true }));
  const lock = choice.closest('[data-permission-operation]').querySelector('input[type="checkbox"]');
  lock.click();
  dialog().querySelector('[data-permission-action="review"]').click();
  if (!await wait(confirm)) return { passed: false, phase: 'upper-review' };
  confirm().querySelector('[data-permission-action="accept"]').click();
  if (!await wait(() => !confirm() && dialog())) return { passed: false, phase: 'upper-save' };
  const saved = await api.get(scope);
  const locked = saved.layer?.rules.some(rule => rule.operation === 'file.delete' && rule.decision === 'deny' && rule.locked);
  const preview = await api.previewTarget({ level: 'session', project, session },
    { rules: [{ operation: 'file.delete', decision: 'allow' }] }, 'file.delete', { path: 'synthetic-boundary-upper.txt' });
  dialog().querySelector(':scope > button:last-child').click();
  if (!await wait(() => !dialog())) return { passed: false, phase: 'upper-close' };
  return { passed: Boolean(locked && saved.revision !== before.revision && preview.decision === 'deny' && preview.source === 'locked'), phase: 'upper-state' };
}
