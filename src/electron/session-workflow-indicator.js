export function setSessionWorkflowIndicator(button, status, { running, statusText } = {}) {
  if (!button?.setAttribute || !status?.setAttribute || typeof running !== 'boolean'
      || typeof statusText !== 'string') {
    throw new TypeError('Session workflow indicator requires a button, status element, and validated state.');
  }
  button.setAttribute('aria-busy', String(running));
  status.hidden = !running;
  status.textContent = running ? statusText : '';
  const descriptionId = status.id;
  const descriptions = (button.getAttribute('aria-describedby') ?? '').split(/\s+/u).filter(Boolean)
    .filter((id) => id !== descriptionId);
  if (running && descriptionId) descriptions.push(descriptionId);
  if (descriptions.length) button.setAttribute('aria-describedby', [...new Set(descriptions)].join(' '));
  else button.removeAttribute('aria-describedby');
}
