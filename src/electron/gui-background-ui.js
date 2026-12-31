import { createReactList } from './react-list.js';
import { createBackgroundViewportUi, validateBackgroundMedia } from './background-viewport-ui.js';
import { connectBackgroundTags } from './background-tag-ui.js';

export async function connectGuiBackground({ document, api, translate, reactRuntime, getContext = () => ({}),
  openDirectory,
  createViewport = createBackgroundViewportUi, validateMedia = validateBackgroundMedia, connectTags = connectBackgroundTags }) {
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
  const scope = document.querySelector('#gui-background-scope');
  const source = document.querySelector('#gui-background-source');
  const none = document.querySelector('#gui-background-none');
  const inherit = document.querySelector('#gui-background-inherit');
  const position = document.querySelector('#gui-background-position');
  const play = document.querySelector('#gui-background-play');
  const importButton = document.querySelector('#gui-background-import');
  const autoSelect = document.querySelector('#gui-background-auto-select');
  let automatic, autoRevision = 0, lastAnswerKey = '', renderedContext = '', pendingAnswer;
  const tags = connectTags({ document, api, translate, getImages: () => current?.images ?? [] });
  const clearAutomatic = () => { automatic = null; ++autoRevision; };
  const context = () => getContext() ?? {};
  const editValue = () => current && (current.scopes[scope.value]
    ?? (scope.value === 'session' ? current.scopes.project : null) ?? current.scopes.global);
  const save = value => api.setScoped({ context: context(), scope: scope.value,
    expected: current.scopes[scope.value], value });
  const viewport = createViewport({ document, onSave: value => run(() => save(value)), getEditValue: editValue,
    onError: () => { status.textContent = translate('背景メディアを読み込めませんでした。形式またはコーデックを確認してください。'); } });
  const validImage = (value) => /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/u.test(value);
  const imageView = createReactList(images, reactRuntime);
  const folderView = createReactList(folders, reactRuntime);
  function render(state) {
    current = state;
    const version = ++generation;
    observer?.disconnect();
    const ids = new Set(state.images.map((item) => item.id));
    for (const id of thumbnailCache.keys()) if (!ids.has(id)) thumbnailCache.delete(id);
    scope.querySelector('[value="project"]').disabled = !context().project;
    scope.querySelector('[value="session"]').disabled = !context().session;
    if ((scope.value === 'project' && !context().project) || (scope.value === 'session' && !context().session)) scope.value = 'global';
    const edited = editValue();
    const names = { global: '全体', project: 'プロジェクト', session: 'セッション' };
    source.textContent = translate('現在の背景の設定元') + '：' + translate(names[state.effective.scope]);
    none.disabled = !edited.image;
    inherit.disabled = scope.value === 'global' || state.scopes[scope.value] === null;
    const media = state.images.find(item => item.id === state.selected);
    position.disabled = !state.selected || edited.image !== state.selected;
    play.disabled = media?.kind !== 'video' || edited.image !== state.selected;
    play.textContent = translate(edited.playing ? '動画を一時停止' : '動画を再生');
    autoSelect.checked = Boolean(edited.autoSelect);
    if (!state.effective.value.autoSelect) clearAutomatic();
    imageView.updateElements([reactRuntime.createElement(reactRuntime.BackgroundImages, {
      images: state.images, selected: edited.image, onSelect: (item, button) => {
        const restoreFocus = document.activeElement === button;
        void run(async () => {
          clearAutomatic();
          const id = editValue().image === item.id ? '' : item.id;
          if (id) await validateMedia(document, await api.getMedia(id));
          return save({ ...editValue(), image: id });
        }, () => {
          if (restoreFocus) images.children[current.images.findIndex((image) => image.id === item.id)]?.children[0]?.focus();
        });
      },
    })]);
    folderView.updateElements([reactRuntime.createElement(reactRuntime.BackgroundFolders, {
      folders: state.folders, label: (item) => translate('背景画像の探索ディレクトリを登録解除') + ': ' + item.name,
      openLabel: translate('保存済みディレクトリを開く'),
      onOpen: item => { void openDirectory({ kind: 'background', id: item.id })
        .catch(() => { status.textContent = translate('ディレクトリを開けませんでした。'); }); },
      onRemove: (item, remove) => {
        const restoreFocus = document.activeElement === remove;
        clearAutomatic();
        void run(() => api.removeFolder(item.id), () => { if (restoreFocus) addFolder.focus(); });
      },
    })]);
    if (automatic) {
      source.textContent += '（' + translate('自動選択中') + '）';
      viewport.update(automatic.url, state.effective.value);
    } else viewport.update(state.dataUrl, state.effective.value);
    if (state.unavailable) status.textContent = translate('背景メディアを読み込めませんでした。形式またはコーデックを確認してください。');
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
        if (state.images[index].kind === 'video') continue;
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
  let refreshPending = false;
  async function run(operation, restoreFocus = () => {}) {
    if (busy) return;
    busy = true;
    addFolder.disabled = true;
    autoSelect.disabled = true;
    images.inert = folders.inert = true;
    status.textContent = '';
    try {
      await operation();
      const target = context(), state = await api.getScoped(target);
      if (JSON.stringify(target) === JSON.stringify(context())) {
        renderedContext = JSON.stringify(target); render(state);
        if (pendingAnswer) { const detail = pendingAnswer; pendingAnswer = null; onAnswer({ detail }); }
      } else refreshPending = true;
    }
    catch (error) {
      status.textContent = translate(error?.code === 'BACKGROUND_DECODE'
        ? '背景メディアを読み込めませんでした。形式またはコーデックを確認してください。' : '背景設定を更新できませんでした。');
      try { render(await api.getScoped(context())); } catch { /* エラー表示を維持する。 */ }
    } finally {
      busy = false;
      addFolder.disabled = false;
      autoSelect.disabled = false;
      images.inert = folders.inert = false;
      restoreFocus();
      if (refreshPending) { refreshPending = false; refresh(); }
    }
  }
  const addMedia = operation => run(async () => {
    const previous = new Set(current.images.map(item => item.id));
    await operation();
    const next = await api.getScoped(context());
    tags.processNew(next.images.filter(item => !previous.has(item.id)));
  });
  addFolder.addEventListener('click', () => { void addMedia(() => api.addFolder()); });
  importButton.addEventListener('click', () => { void addMedia(() => api.importImages()); });
  none.addEventListener('click', () => { clearAutomatic(); void run(() => save({ ...editValue(), image: '' })); });
  inherit.addEventListener('click', () => { void run(() => save(null)); });
  play.addEventListener('click', () => { void run(() => save({ ...editValue(), playing: !editValue().playing })); });
  autoSelect.addEventListener('change', () => { clearAutomatic(); void run(() => save({ ...editValue(), autoSelect: autoSelect.checked })); });
  const onAnswer = event => {
    const { key, text, context: target } = event.detail ?? {};
    if (JSON.stringify(target) !== renderedContext) { pendingAnswer = event.detail; return; }
    if (!current?.effective.value.autoSelect || !key || key === lastAnswerKey) return;
    lastAnswerKey = key;
    const revision = ++autoRevision, selected = automatic?.id ?? current.selected;
    void (async () => {
      const id = await api.chooseTagged({ answer: text, current: selected });
      if (!id || id === selected || revision !== autoRevision) return;
      const url = await api.getMedia(id);
      if (revision !== autoRevision) return;
      automatic = { id, url }; render(current);
    })().catch(() => {});
  };
  document.addEventListener('gui-background-final-answer', onAnswer);
  scope.addEventListener('change', () => { if (current) render(current); });
  const refresh = () => {
    viewport.cancel(); clearAutomatic(); lastAnswerKey = '';
    if (busy) { refreshPending = true; return; }
    void run(() => api.getScoped(context()));
  };
  document.addEventListener('gui-background-context-changed', refresh);
  await run(() => api.getScoped(context()));
  return () => { ++generation; clearAutomatic(); observer?.disconnect(); viewport.dispose();
    document.removeEventListener('gui-background-final-answer', onAnswer); document.removeEventListener('gui-background-context-changed', refresh);
    imageView.dispose(); folderView.dispose(); };
}
