export function connectLocalRuntimeSettings(document) {
  const show = (backend) => {
    const selector = document.querySelector('#local-runtime-backend');
    const panels = [...document.querySelectorAll('[data-local-runtime-backend]')];
    if (!selector) return false;
    if (!panels.some(panel => panel.dataset.localRuntimeBackend === backend)) return false;
    selector.value = backend;
    for (const panel of panels) panel.hidden = panel.dataset.localRuntimeBackend !== backend;
    return true;
  };
  const onChange = (event) => {
    if (event.target?.id === 'local-runtime-backend') show(event.target.value);
  };
  document.addEventListener('change', onChange, true);
  show(document.querySelector('#local-runtime-backend')?.value);
  return {
    reveal(target) {
      const panel = target?.closest('[data-local-runtime-backend]');
      if (panel) show(panel.dataset.localRuntimeBackend);
    },
    dispose() { document.removeEventListener('change', onChange, true); },
  };
}
