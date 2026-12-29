export function connectLocalRuntimeSettings(document) {
  const selector = document.querySelector('#local-runtime-backend');
  const panels = [...document.querySelectorAll('[data-local-runtime-backend]')];
  const show = (backend) => {
    if (!panels.some(panel => panel.dataset.localRuntimeBackend === backend)) return false;
    selector.value = backend;
    for (const panel of panels) panel.hidden = panel.dataset.localRuntimeBackend !== backend;
    return true;
  };
  const onChange = () => show(selector.value);
  selector.addEventListener('change', onChange);
  show(selector.value);
  return {
    reveal(target) {
      const panel = target?.closest('[data-local-runtime-backend]');
      if (panel) show(panel.dataset.localRuntimeBackend);
    },
    dispose() { selector.removeEventListener('change', onChange); },
  };
}
