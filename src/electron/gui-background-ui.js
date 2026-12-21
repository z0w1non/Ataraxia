export async function connectGuiBackground({ document, api, translate }) {
  const images = document.querySelector('#gui-background-images');
  const folders = document.querySelector('#gui-background-folders');
  const status = document.querySelector('#gui-background-status');
  const addFolder = document.querySelector('#gui-background-add-folder');
  const thumbnailCache = new Map();
  let busy = false;
  let current;
  let generation = 0;
  let observer;
  let thumbnailRequest = Promise.resolve();
  const validImage = (value) => /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/u.test(value);
  const element = (tag, className) => {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  };
  function render(state) {
    current = state;
    const version = ++generation;
    observer?.disconnect();
    const ids = new Set(state.images.map((item) => item.id));
    for (const id of thumbnailCache.keys()) if (!ids.has(id)) thumbnailCache.delete(id);
    images.replaceChildren(...state.images.map((item) => {
      const row = element('li', 'background-image-item');
      const button = element('button', 'background-image-choice');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(state.selected === item.id));
      button.setAttribute('aria-label', item.name);
      button.dataset.tooltip = item.name;
      const image = element('img', 'background-image-thumbnail');
      image.alt = '';
      const name = element('span', 'background-image-name');
      name.textContent = item.name;
      button.append(image, name);
      button.addEventListener('click', () => {
        const restoreFocus = document.activeElement === button;
        void run(() => api.selectImage(current.selected === item.id ? '' : item.id), () => {
          if (restoreFocus) images.children[current.images.findIndex((image) => image.id === item.id)]?.children[0]?.focus();
        });
      });
      row.append(button);
      return row;
    }));
    folders.replaceChildren(...state.folders.map((item) => {
      const row = element('li', 'model-directory-row');
      const path = element('span', 'model-directory-path');
      path.textContent = item.name;
      const remove = element('button', 'icon-button ui-button');
      remove.type = 'button';
      remove.dataset.icon = 'remove-directory-reference';
      const label = translate('背景画像の探索ディレクトリを登録解除') + ': ' + item.name;
      remove.setAttribute('aria-label', label);
      remove.setAttribute('data-tooltip', label);
      remove.addEventListener('click', () => {
        const restoreFocus = document.activeElement === remove;
        void run(() => api.removeFolder(item.id), () => { if (restoreFocus) addFolder.focus(); });
      });
      row.append(path, remove);
      return row;
    }));
    const valid = validImage(state.dataUrl);
    document.documentElement.dataset.guiBackground = String(valid);
    if (valid) document.documentElement.style.setProperty('--gui-background-image', 'url("' + state.dataUrl + '")');
    else document.documentElement.style.removeProperty('--gui-background-image');
    document.dispatchEvent(new Event('gui-background-changed'));
    // 表示領域に入った画像から読み込み、同時デコードを避ける。
    const thumbnails = [...images.children];
    const pending = [];
    let loading = false;
    const load = async () => {
      if (loading) return;
      loading = true;
      while (pending.length && version === generation) {
        const index = pending.shift();
        const id = state.images[index].id;
        try {
          let url = thumbnailCache.get(id);
          if (!url) {
            // 一覧が切り替わってもデコード要求は逐次実行し、古い要求を再利用しない。
            const request = thumbnailRequest.then(() => version === generation ? api.getThumbnail(id) : null);
            thumbnailRequest = request.catch(() => {});
            url = await request;
            if (version === generation && validImage(url) && url.length < 262144) {
              if (thumbnailCache.size >= 128) thumbnailCache.delete(thumbnailCache.keys().next().value);
              thumbnailCache.set(id, url);
            }
          }
          if (version === generation && validImage(url)) thumbnails[index].children[0].children[0].src = url;
        } catch { /* 読めない画像も名前を表示する。 */ }
      }
      loading = false;
    };
    const Observer = document.defaultView?.IntersectionObserver;
    if (Observer) {
      const indices = new Map(thumbnails.map((node, index) => [node, index]));
      const currentObserver = new Observer((entries) => {
        if (version !== generation) return;
        for (const entry of entries) if (entry.isIntersecting) {
          currentObserver.unobserve(entry.target);
          pending.push(indices.get(entry.target));
        }
        void load();
      }, { rootMargin: '150px' });
      observer = currentObserver;
      thumbnails.forEach((node) => observer.observe(node));
    } else {
      pending.push(...state.images.map((_, index) => index));
      void load();
    }
  }
  async function run(operation, restoreFocus = () => {}) {
    if (busy) return;
    busy = true;
    addFolder.disabled = true;
    images.inert = folders.inert = true;
    status.textContent = '';
    try { render(await operation()); }
    catch {
      status.textContent = translate('背景設定を更新できませんでした。');
      try { render(await api.get()); } catch { /* エラー表示を維持する。 */ }
    } finally {
      busy = false;
      addFolder.disabled = false;
      images.inert = folders.inert = false;
      restoreFocus();
    }
  }
  addFolder.addEventListener('click', () => { void run(() => api.addFolder()); });
  await run(() => api.get());
}
