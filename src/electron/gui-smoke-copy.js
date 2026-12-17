export async function inspectCodeCopy(projectName, sessionId, { document: page = globalThis.document } = {}) {
  const projectRow = [...page.querySelectorAll('#project-list > li[data-project-name]')]
    .find((entry) => entry.dataset.projectName === projectName);
  const originalSession = [...(projectRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((entry) => entry.dataset.sessionId === sessionId);
  if (originalSession?.getAttribute('aria-pressed') !== 'true') originalSession?.click();
  const sessionDeadline = Date.now() + 5000;
  while (Date.now() < sessionDeadline
      && (!page.querySelector('#conversation-entries [data-entry-kind="assistant_report"]')
        || !page.querySelector('#conversation-entries').textContent.includes('合成GUIスモークの最終回答'))) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const buttons = [...page.querySelectorAll('#conversation-entries button[data-copy-code-blocks]')];
  const report = page.querySelector('#conversation-entries [data-entry-kind="assistant_report"]');
  const button = buttons.find((item) => item.closest('[data-entry-kind="assistant_report"]')) ?? buttons[0];
  if (!button) return { visible: false, copied: false, button_count: 0,
    originalSessionSelected: originalSession?.getAttribute('aria-pressed') === 'true',
    report_text: report?.textContent.slice(-160) ?? '' };
  button.click();
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && !page.querySelector('#project-status').textContent.includes('コードブロックを1件コピー')) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const status = page.querySelector('#project-status').textContent;
  return { visible: true, copied: status.includes('コードブロックを1件コピー'), button_count: buttons.length,
    originalSessionSelected: originalSession?.getAttribute('aria-pressed') === 'true',
    report_text: report?.textContent.slice(-160) ?? '', status };
}

export async function inspectStatusCopy() {
  const container = document.querySelector('#operation-toast-container');
  const button = document.querySelector('#operation-toast-copy');
  const text = document.querySelector('#project-status').textContent;
  if (container.hidden || !text || button.getBoundingClientRect().height <= 0) return '';
  button.click();
  const end = Date.now() + 3000;
  while (Date.now() < end && !container.hidden) await new Promise((resolve) => setTimeout(resolve, 20));
  return container.hidden ? text : '';
}
