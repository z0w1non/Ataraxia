// 詳細パネルと専用画面で同じ生成設定を編集する。
export const workspaceMediaFields = Object.freeze({
  image: ['generated-image-model', 'generated-image-workflow', 'generated-image-prompt', 'generated-image-negative',
    'generated-image-width', 'generated-image-height', 'generated-image-steps', 'generated-image-cfg',
    'generated-image-count', 'generated-image-seed', 'generated-image-priority', 'generated-image-series',
    'generated-image-series-denoise', 'generated-image-lora', 'generated-image-lora-strength',
    'generated-image-control', 'generated-image-control-image', 'generated-image-control-strength',
    'generated-image-control-start', 'generated-image-control-end', 'generated-image-quality-attempts',
    'generated-image-quality-seconds', 'generated-image-quality-resources'],
  video: ['video-generation-model', 'video-generation-prompt', 'video-generation-negative', 'video-generation-width', 'video-generation-height',
    'video-generation-frames', 'video-generation-steps', 'video-generation-cfg', 'video-generation-seed',
    'video-generation-lip-sync', 'video-generation-audio', 'video-generation-image', 'video-generation-video',
    'video-generation-transform', 'video-generation-start', 'video-generation-strength', 'video-generation-end-image'],
  speech: ['speech-backend', 'speech-language', 'speech-draft-text', 'speech-draft-narration', 'speech-draft-dialogue', 'speech-quality-attempts',
    'speech-quality-seconds', 'speech-quality-resources'],
  music: ['music-prompt', 'music-duration', 'music-bpm', 'music-key', 'music-mode', 'music-style', 'music-seed',
    'music-volume', 'music-loop', 'music-part', 'music-stems', 'music-vocal', 'music-singer', 'music-decoder', 'music-score'],
  effect: ['sound-effect-kind', 'sound-effect-duration', 'sound-effect-volume', 'sound-effect-seed'],
});

export function connectWorkspaceMediaSettings({ document, open, observe = callback => new MutationObserver(callback) }) {
  const section = document.querySelector('#workspace-media-settings');
  const kind = document.querySelector('#workspace-media-kind'), fields = document.querySelector('#workspace-media-fields');
  const launch = document.querySelector('#workspace-media-open');
  if (!section || !kind || !fields || !launch || typeof open !== 'function') throw new TypeError('Media settings controls are required.');
  let cleanups = [], first = null;
  function clear() { for (const cleanup of cleanups) cleanup(); cleanups = []; }
  function render() {
    clear(); fields.replaceChildren(); first = null;
    for (const id of workspaceMediaFields[kind.value] ?? []) {
      const source = document.getElementById(id);
      const label = document.querySelector('label[for="' + id + '"]') ?? source?.closest?.('label');
      if (!source || !label) continue;
      first ??= source;
      const row = document.createElement('div'), caption = document.createElement('label'), control = source.cloneNode(true);
      row.className = 'ui-field'; caption.className = 'ui-label'; caption.textContent = label.textContent;
      control.id = 'workspace-media-' + id; caption.htmlFor = control.id;
      for (const attribute of ['name', 'form', 'required', 'autofocus', 'data-i18n']) control.removeAttribute(attribute);
      const checkable = source.type === 'checkbox' || source.type === 'radio';
      function sync() {
        if (source.tagName === 'SELECT' && control.innerHTML !== source.innerHTML) control.innerHTML = source.innerHTML;
        if (checkable) control.checked = source.checked;
        else control.value = source.value;
        control.disabled = source.matches(':disabled');
      }
      function update(event) {
        if (source.matches(':disabled')) return;
        if (checkable) source.checked = control.checked;
        else source.value = control.value;
        source.dispatchEvent(new Event(event.type, { bubbles: true }));
      }
      sync();
      control.addEventListener('input', update); control.addEventListener('change', update);
      source.addEventListener('input', sync); source.addEventListener('change', sync);
      const observer = observe(sync);
      observer.observe(source, { attributes: true, childList: true, subtree: true });
      cleanups.push(() => { observer.disconnect(); source.removeEventListener('input', sync); source.removeEventListener('change', sync); });
      row.append(caption, control); fields.append(row);
    }
    launch.disabled = !first;
  }
  function openSettings() { if (first) open(first); }
  function refresh(event) { if (event.target === kind || event.target === launch) render(); }
  kind.addEventListener('change', render); section.addEventListener('focusin', refresh); launch.addEventListener('click', openSettings);
  render();
  return () => { clear(); kind.removeEventListener('change', render); section.removeEventListener('focusin', refresh);
    launch.removeEventListener('click', openSettings); };
}
