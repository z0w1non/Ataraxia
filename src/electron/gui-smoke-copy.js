import { waitForGuiDomState } from './gui-smoke-state-wait.js';

export async function inspectCodeCopy(projectName, sessionId, {
  document: page = globalThis.document, waitForDom = waitForGuiDomState,
} = {}) {
  const findSession = () => {
    const projectRow = [...page.querySelectorAll('#project-list > li[data-project-name]')]
      .find((entry) => entry.dataset.projectName === projectName);
    return [...(projectRow?.querySelectorAll('[data-session-select]') ?? [])]
      .find((entry) => entry.dataset.sessionId === sessionId);
  };
  const originalSession = findSession();
  if (originalSession?.getAttribute('aria-pressed') !== 'true') originalSession?.click();
  const reportReady = await waitForDom(() => Boolean(
    page.querySelector('#conversation-entries [data-entry-kind="assistant_report"]')
      && page.querySelector('#conversation-entries')?.textContent.includes('合成GUIスモークの最終回答')
      && findSession()?.getAttribute('aria-pressed') === 'true'),
  { root: page.documentElement, timeoutMs: 5000 });
  const buttons = [...page.querySelectorAll('#conversation-entries button[data-copy-code-blocks]')];
  const report = page.querySelector('#conversation-entries [data-entry-kind="assistant_report"]');
  const button = buttons.find((item) => item.closest('[data-entry-kind="assistant_report"]')) ?? buttons[0];
  if (!reportReady || !button) return { visible: Boolean(button), copied: false, button_count: buttons.length,
    originalSessionSelected: findSession()?.getAttribute('aria-pressed') === 'true',
    report_text: report?.textContent.slice(-160) ?? '' };
  button.click();
  const started = button.disabled === true;
  const completed = started && await waitForDom(() => !button.disabled,
    { root: page.documentElement, timeoutMs: 3000, attributeFilter: ['disabled'] });
  const status = page.querySelector('#project-status').textContent;
  return { visible: true, copied: completed && !button.disabled, button_count: buttons.length,
    originalSessionSelected: findSession()?.getAttribute('aria-pressed') === 'true',
    report_text: report?.textContent.slice(-160) ?? '', status };
}

export async function inspectStatusCopy({ document: page = globalThis.document, waitForDom = waitForGuiDomState } = {}) {
  const container = page.querySelector('#operation-toast-container');
  const button = page.querySelector('#operation-toast-copy');
  const text = page.querySelector('#project-status').textContent;
  if (container.hidden || !text || button.getBoundingClientRect().height <= 0) return '';
  button.click();
  const completed = await waitForDom(() => container.hidden,
    { root: page.documentElement, timeoutMs: 3000, attributeFilter: ['hidden'] });
  return completed && container.hidden ? text : '';
}
