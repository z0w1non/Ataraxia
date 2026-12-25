// Runs only in the isolated GUI smoke environment against its synthetic Session.
export async function inspectAgentPermissions(waitForDom, project, session) {
  const scope = { level: 'session', project, session };
  const api = window.ataraxia.agentPermissions;
  const initial = await api.get(scope);
  if (initial.layer !== null) return { passed: false, phase: 'initial-scope' };
  const wait = predicate => waitForDom(predicate, { timeoutMs: 15000, characterData: false });
  const dialog = () => document.querySelector('.agent-permission-dialog[open]');
  const action = name => document.querySelector('[data-permission-action="' + name + '"]');
  const confirm = () => document.querySelector('[aria-labelledby="agent-permission-confirm-title"][open]');
  const readUntil = async predicate => {
    const end = Date.now() + 15000;
    do {
      const result = await api.get(scope);
      if (predicate(result)) return true;
      await new Promise(resolve => setTimeout(resolve, 100));
    } while (Date.now() < end);
    return false;
  };
  document.querySelector('#conversation-agent-permissions').click();
  if (!await wait(dialog)) return { passed: false, phase: 'open' };
  const choice = dialog().querySelector('[data-permission-decision="file.edit"]');
  if (!choice || choice.disabled) return { passed: false, phase: 'decision' };
  choice.value = 'deny';
  choice.dispatchEvent(new Event('change', { bubbles: true }));
  action('review').click();
  if (!await wait(confirm)) return { passed: false, phase: 'review' };
  action('cancel').click();
  if (!await wait(() => !confirm())) return { passed: false, phase: 'cancel' };
  const cancelled = (await api.get(scope)).revision === initial.revision;
  action('review').click();
  if (!await wait(confirm)) return { passed: false, phase: 'review-again' };
  action('accept').click();
  const saved = await readUntil(result => result.layer?.rules.some(rule => rule.operation === 'file.edit' && rule.decision === 'deny'));
  if (!await wait(() => !confirm() && dialog())) return { passed: false, phase: 'save' };
  action('inherit').click();
  action('review').click();
  if (!await wait(confirm)) return { passed: false, phase: 'restore-review' };
  action('accept').click();
  const restored = await readUntil(result => JSON.stringify(result.layer) === JSON.stringify(initial.layer));
  if (!await wait(() => !confirm() && dialog())) return { passed: false, phase: 'restore' };
  dialog().close();
  return { passed: cancelled && saved && restored, cancelled, saved, restored };
}
