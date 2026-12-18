export async function connectGuiBackground({ document, api, translate }) {
  const images = document.querySelector('#gui-background-image');
  const folders = document.querySelector('#gui-background-folder');
  const remove = document.querySelector('#gui-background-remove-folder');
  const status = document.querySelector('#gui-background-status');
  const importButton = document.querySelector('#gui-background-import');
  const addFolder = document.querySelector('#gui-background-add-folder');
  const option = (value, text) => {
    const element = document.createElement('option');
    element.className = 'ui-option';
    element.value = value;
    element.textContent = text;
    return element;
  };
  function render(state) {
    images.replaceChildren(option('', translate('背景なし')), ...state.images.map((item) => option(item.id, item.name)));
    images.value = state.selected;
    folders.replaceChildren(...state.folders.map((item) => option(item.id, item.name)));
    folders.disabled = remove.disabled = state.folders.length === 0;
    const valid = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/u.test(state.dataUrl);
    document.documentElement.dataset.guiBackground = String(valid);
    if (valid) document.documentElement.style.setProperty('--gui-background-image', `url("${state.dataUrl}")`);
    else document.documentElement.style.removeProperty('--gui-background-image');
  }
  let busy = false;
  async function run(operation) {
    if (busy) return;
    busy = true;
    const controls = [images, folders, remove, importButton, addFolder];
    controls.forEach((control) => { control.disabled = true; });
    status.textContent = '';
    try { render(await operation()); }
    catch {
      status.textContent = translate('背景設定を更新できませんでした。');
      try { render(await api.get()); } catch { /* Preserve the error. */ }
    } finally {
      images.disabled = importButton.disabled = addFolder.disabled = false;
      busy = false;
    }
  }
  images.addEventListener('change', () => { const id = images.value; void run(() => api.selectImage(id)); });
  folders.addEventListener('change', () => { remove.disabled = !folders.value; });
  importButton.addEventListener('click', () => { void run(() => api.importImages()); });
  addFolder.addEventListener('click', () => { void run(() => api.addFolder()); });
  remove.addEventListener('click', () => { const id = folders.value; void run(() => api.removeFolder(id)); });
  await run(() => api.get());
}
