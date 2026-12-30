import { resolveLocalBackend } from '../domain/default-connection-profiles.js';

const backends = ['koboldcpp', 'llama-cpp'];
const names = { koboldcpp: 'KoboldCpp', 'llama-cpp': 'llama.cpp' };

// 表示対象は利用者が選ぶ。接続プロファイルの変更は起動可否だけに反映する。
export function connectLocalRuntimeSettings(document, { translate = value => value } = {}) {
  const getSelector = () => document.querySelector('#local-runtime-backend');
  let selected = '', active = null, initialized = false;
  function updateActions() {
    for (const [backend, id] of [['koboldcpp', 'koboldcpp-toggle'], ['llama-cpp', 'llama-cpp-toggle']]) {
      const button = document.querySelector('#' + id);
      if (!button) continue;
      const starting = button.dataset.icon === 'kobold-start';
      const blocked = starting && active !== backend;
      if (blocked) {
        button.disabled = true;
        button.dataset.runtimeBlocked = 'true';
      } else if (button.dataset.runtimeBlocked === 'true') {
        button.disabled = false;
        delete button.dataset.runtimeBlocked;
      }
    }
  }
  function render() {
    for (const panel of document.querySelectorAll('[data-local-runtime-backend]')) {
      panel.hidden = panel.dataset.localRuntimeBackend !== selected;
    }
    const selector = getSelector();
    if (selector) selector.value = selected;
    const status = document.querySelector('#local-runtime-active');
    if (status) status.textContent = translate('接続プロファイルの起動管理') + ' · '
      + (names[active] ?? translate('起動管理なし'))
      + (selected && active !== selected ? ' / ' + translate('表示中の環境を起動するには対応する接続を使用してください。') : '');
    updateActions();
  }
  function select(backend) {
    if (backend !== '' && !backends.includes(backend)) return false;
    selected = backend;
    initialized = true;
    render();
    return true;
  }
  const onChange = event => {
    if (event.target?.id === 'local-runtime-backend') select(event.target.value);
  };
  document.addEventListener('change', onChange, true);
  render();
  return {
    synchronize(profile) {
      active = resolveLocalBackend(profile);
      if (!initialized) {
        selected = active ?? 'llama-cpp';
        initialized = true;
      }
      render();
    },
    resetPreview: render,
    updateActions,
    canStart: backend => active === backend,
    dispose() { document.removeEventListener('change', onChange, true); },
    reveal(target) {
      const panel = target?.closest('[data-local-runtime-backend]');
      if (panel) return select(panel.dataset.localRuntimeBackend);
      return true;
    }
  };
}
