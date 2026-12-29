export function renderLocalBackendAction({ toggle, indicator, statusText }, { state, message, startLabel, stopLabel }) {
  const stopping = state === 'stopping';
  const action = ['connected', 'starting', 'stop_unconfirmed'].includes(state) ? 'stop' : 'start';
  indicator.dataset.state = state;
  statusText.textContent = message;
  toggle.dataset.icon = action === 'stop' ? 'kobold-stop' : 'kobold-start';
  const label = action === 'stop' ? stopLabel : startLabel;
  toggle.setAttribute('aria-label', label);
  toggle.dataset.tooltip = label;
  toggle.disabled = stopping;
  return action;
}
