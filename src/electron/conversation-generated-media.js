import { loadMediaPages } from './media-page-loading.js';

export function selectConversationMedia(context, { images = [], videos = [], audio = [] }) {
  if (!context?.project || !context?.session) return [];
  const matches = origin => origin?.project === context.project && origin?.session === context.session;
  return [
    ...images.filter(item => matches(item.originSession)).map(item => ({ type: 'image', id: item.id, created: item.created, label: item.prompt })),
    ...videos.filter(item => matches(item.originSession)).map(item => ({ type: 'video', id: item.id, created: item.created,
      label: item.generation?.settings?.prompt || item.name, ref: item })),
    ...audio.filter(item => matches(item.metadata?.originSession)).map(item => ({ type: item.metadata.kind === 'music' ? 'music' : 'audio',
      id: item.id, created: item.created, label: item.metadata.label, ref: item })),
  ].filter(item => typeof item.id === 'string').sort((a, b) => String(b.created ?? '').localeCompare(String(a.created ?? ''))
    || a.id.localeCompare(b.id));
}

export function connectConversationGeneratedMedia({ document, getContext, changes, images, videos, audio, format }) {
  const panel = document.querySelector('#conversation-generated-media');
  const list = document.querySelector('#conversation-generated-media-items');
  const more = document.querySelector('#conversation-generated-media-more');
  const status = document.querySelector('#conversation-generated-media-status');
  let revision = 0, contextKey = '', entries = [], count = 12, running = false, pending = false, disposed = false;
  let previewQueue = Promise.resolve();
  const cards = new Map();
  const observer = typeof document.defaultView?.IntersectionObserver === 'function'
    ? new document.defaultView.IntersectionObserver(records => {
      for (const record of records) if (record.isIntersecting) {
        observer.unobserve(record.target);
        void record.target.loadConversationMedia?.();
      }
    }, { rootMargin: '200px' }) : null;
  const keyOf = context => JSON.stringify([context?.project ?? '', context?.session ?? '']);
  function clear() {
    observer?.disconnect();
    for (const card of cards.values()) {
      const media = card.querySelector('audio, video');
      if (media) { media.pause(); media.removeAttribute('src'); media.load(); }
    }
    cards.clear(); list.replaceChildren(); panel.hidden = true; more.hidden = true; status.textContent = '';
  }
  function createCard(item) {
    const card = document.createElement('article');
    card.className = 'conversation-generated-media-card';
    const title = document.createElement('p');
    title.textContent = format('gui_media_gallery_' + item.type) + '「' + (item.label || item.id) + '」';
    card.append(title);
    const media = document.createElement(item.type === 'image' ? 'img' : item.type === 'video' ? 'video' : 'audio');
    if (item.type === 'image') media.alt = item.label || format('gui_media_gallery_image');
    else { media.controls = true; media.preload = 'metadata'; media.setAttribute('aria-label', title.textContent); }
    const error = document.createElement('p'); error.setAttribute('role', 'status');
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'ui-button';
    retry.textContent = format('gui_conversation_media_retry'); retry.hidden = true;
    card.append(media, error, retry);
    let loading = false;
    card.loadConversationMedia = async () => {
      if (loading) return;
      loading = true; error.textContent = ''; retry.hidden = true;
      const currentKey = contextKey;
      try {
        // 音声一覧の再生 Port は同時操作を一件に制限する。
        const read = async () => {
          if (disposed || currentKey !== contextKey || !card.isConnected) return null;
          return item.type === 'image' ? (await images.preview(item.id)).data
            : item.type === 'video' ? videos.preview(item.ref) : audio.preview(item.ref);
        };
        const operation = previewQueue.then(read);
        previewQueue = operation.catch(() => {});
        const data = await operation;
        if (disposed || currentKey !== contextKey || !card.isConnected) return;
        const prefix = item.type === 'image' ? 'data:image/png;base64,'
          : item.type === 'video' ? 'data:video/mp4;base64,' : 'data:audio/wav;base64,';
        if (typeof data !== 'string' || !data.startsWith(prefix) || data.length > 90_000_000) throw new Error('Invalid media.');
        if (!disposed && currentKey === contextKey && card.isConnected) media.src = data;
      } catch {
        if (!disposed && currentKey === contextKey && card.isConnected) {
          error.textContent = format('gui_conversation_media_failed'); retry.hidden = false;
        }
      } finally { loading = false; }
    };
    retry.addEventListener('click', () => { void card.loadConversationMedia(); });
    media.addEventListener('error', () => { error.textContent = format('gui_conversation_media_failed'); retry.hidden = false; });
    return card;
  }
  function render() {
    const visible = entries.slice(0, count);
    const keys = new Set(visible.map(item => item.type + ':' + item.id));
    for (const [key, card] of cards) if (!keys.has(key)) {
      observer?.unobserve(card);
      const media = card.querySelector('audio, video');
      if (media) { media.pause(); media.removeAttribute('src'); media.load(); }
      card.remove(); cards.delete(key);
    }
    panel.hidden = !entries.length && !status.textContent;
    more.hidden = entries.length <= count;
    visible.forEach((item, index) => {
      const key = item.type + ':' + item.id;
      let card = cards.get(key);
      const fresh = !card;
      if (!card) { card = createCard(item); cards.set(key, card); }
      if (list.children[index] !== card) list.insertBefore(card, list.children[index] ?? null);
      if (fresh) {
        if (observer) observer.observe(card);
        else void card.loadConversationMedia();
      }
    });
  }
  async function refresh() {
    if (disposed) return;
    const context = getContext(), key = keyOf(context);
    if (key !== contextKey) { contextKey = key; revision++; entries = []; count = 12; clear(); }
    if (!context?.project || !context?.session) return;
    pending = true;
    if (running) return;
    running = true;
    try {
      while (pending && !disposed) {
        pending = false;
        const current = ++revision, requestedKey = contextKey;
        const results = await Promise.allSettled([loadMediaPages(images.list), loadMediaPages(videos.list), loadMediaPages(audio.list)]);
        if (disposed || current !== revision || requestedKey !== keyOf(getContext())) continue;
        const [imageItems, videoItems, audioItems] = results.map(result => result.status === 'fulfilled' ? result.value : []);
        entries = selectConversationMedia(getContext(), { images: imageItems, videos: videoItems, audio: audioItems });
        status.textContent = results.some(result => result.status === 'rejected') ? format('gui_media_gallery_partial') : '';
        render();
      }
    } finally { running = false; }
  }
  const onChange = () => { void refresh(); };
  const onMore = () => { count += 12; render(); };
  document.addEventListener('gui-background-context-changed', onChange);
  more.addEventListener('click', onMore);
  const unsubscribe = changes?.onChanged(onChange);
  onChange();
  return () => {
    disposed = true; revision++; unsubscribe?.();
    document.removeEventListener('gui-background-context-changed', onChange);
    more.removeEventListener('click', onMore); clear();
  };
}
