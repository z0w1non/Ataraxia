import { validateBackgroundTags } from '../domain/background-tags.js';

export async function backgroundFrame(document, url) {
  const win = document.defaultView, video = url.startsWith('data:video/');
  const media = video ? document.createElement('video') : new win.Image();
  return new Promise((resolve, reject) => {
    const timeout = win.setTimeout(() => finish(new Error('Background frame timed out.')), 10000);
    function finish(error) {
      win.clearTimeout(timeout); media.onload = media.onerror = media.onloadeddata = null;
      if (video) { media.removeAttribute('src'); media.load(); }
      if (error) reject(error);
    }
    const capture = () => {
      try {
        const width = video ? media.videoWidth : media.naturalWidth, height = video ? media.videoHeight : media.naturalHeight;
        if (!width || !height) throw new Error('Invalid background frame.');
        const canvas = document.createElement('canvas'), factor = Math.min(1, 512 / Math.max(width, height));
        canvas.width = Math.max(1, Math.round(width * factor)); canvas.height = Math.max(1, Math.round(height * factor));
        canvas.getContext('2d').drawImage(media, 0, 0, canvas.width, canvas.height);
        const result = canvas.toDataURL('image/png'); finish(); resolve(result);
      } catch (error) { finish(error); }
    };
    media.onerror = () => finish(new Error('Cannot decode background frame.'));
    if (video) { media.muted = true; media.preload = 'auto'; media.onloadeddata = capture; }
    else media.onload = capture;
    media.src = url;
  });
}

export function connectBackgroundTags({ document, api, translate, getImages }) {
  const find = id => document.getElementById('gui-background-' + id);
  const dialog = find('tags-dialog');
  const media = document.getElementById('gui-background-tag-media');
  const input = document.getElementById('gui-background-tag-text');
  const auto = document.getElementById('gui-background-auto-tag'), status = find('tag-status'), review = find('tag-review');
  const propose = document.getElementById('gui-background-tag-propose');
  const cancel = document.getElementById('gui-background-tag-cancel');
  const save = document.getElementById('gui-background-tag-save');
  let data = { tags: {}, autoTag: false }, proposal = null, busy = false, sequence = 0, autoRunning = false, autoGeneration = 0;
  const message = text => { status.textContent = translate(text); };
  function showReview(value) {
    proposal = value; review.hidden = !value;
    if (!value) return;
    const previous = data.tags[media.value] ?? [];
    find('tag-candidates').textContent = translate('生成候補') + ': ' + value.join(', ');
    find('tag-removed').textContent = translate('置換で削除されるタグ') + ': ' + previous.filter(tag => !value.includes(tag)).join(', ');
  }
  function controls() {
    media.disabled = input.disabled = save.disabled = busy || !media.value;
    propose.disabled = busy || !media.value || input.value !== (data.tags[media.value] ?? []).join(', ');
    cancel.disabled = !busy && !autoRunning;
    auto.checked = data.autoTag;
  }
  function showMedia() {
    input.value = (data.tags[media.value] ?? []).join(', '); showReview(null); controls();
  }
  async function refresh() { data = await api.getTags(); showMedia(); }
  async function persist(tags) {
    const id = media.value;
    data = await api.saveTags({ id, expected: data.tags[id] ?? [], tags: validateBackgroundTags(tags) });
    showMedia(); message('タグを保存しました。');
  }
  async function action(operation) {
    try { await operation(); } catch { message('背景タグを更新できませんでした。'); }
  }
  document.getElementById('gui-background-tags').addEventListener('click', () => { void action(async () => {
    media.replaceChildren(...getImages().map(item => {
      const option = document.createElement('option'); option.value = item.id; option.textContent = item.name; return option;
    }));
    await refresh(); message('生成候補は毎回変わることがあります。'); dialog.showModal();
  }); });
  media.addEventListener('change', showMedia);
  input.addEventListener('input', () => { showReview(null); controls(); });
  auto.addEventListener('change', () => { void action(async () => {
    try { data = await api.setAutoTag(auto.checked); message('自動タグ付け設定を保存しました。'); }
    finally { controls(); }
  }); });
  save.addEventListener('click', () => { void action(() => persist(input.value.split(/[,、]/u).map(x => x.trim()).filter(Boolean))); });
  propose.addEventListener('click', () => { void action(async () => {
    const id = media.value, token = ++sequence; busy = true; controls(); showReview(null);
    try {
      const frame = await backgroundFrame(document, await api.getMedia(id));
      if (token !== sequence) return;
      const tags = await api.proposeTags({ id, frame });
      if (token === sequence && dialog.open && media.value === id) { showReview(tags); message('生成候補を確認してください。'); }
    } finally { busy = false; controls(); }
  }); });
  cancel.addEventListener('click', () => { ++sequence; ++autoGeneration; void api.cancelTags(); message('生成を取り消しました。'); });
  document.getElementById('gui-background-tag-add').addEventListener('click', () => { void action(async () => {
    const previous = data.tags[media.value] ?? [];
    const merged = [...previous];
    for (const tag of proposal ?? []) if (!merged.some(x => x.toLocaleLowerCase('und') === tag.toLocaleLowerCase('und'))) merged.push(tag);
    await persist(merged);
  }); });
  document.getElementById('gui-background-tag-replace').addEventListener('click', () => { if (proposal) void action(() => persist(proposal)); });
  document.getElementById('gui-background-tag-discard').addEventListener('click', () => showReview(null));
  const close = () => { ++sequence; if (busy) void api.cancelTags(); showReview(null); dialog.close(); };
  document.getElementById('gui-background-tag-close').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  let autoWork = Promise.resolve();
  function processNew(items) {
    const token = autoGeneration;
    autoWork = autoWork.then(async () => {
      data = await api.getTags();
      if (!data.autoTag) return;
      autoRunning = true; controls();
      for (const item of items) {
        if (token !== autoGeneration) break;
        data = await api.getTags();
        if (!data.autoTag) break;
        if (data.tags[item.id]?.length) continue;
        try {
          const frame = await backgroundFrame(document, await api.getMedia(item.id));
          if (token !== autoGeneration || !(await api.getTags()).autoTag) break;
          const tags = await api.proposeTags({ id: item.id, frame });
          if (token !== autoGeneration || !(await api.getTags()).autoTag) break;
          data = await api.saveTags({ id: item.id, expected: [], tags });
        } catch { /* 手動タグは変更せず、個別の再適用を利用できる。 */ }
      }
    }).catch(() => {}).finally(() => { autoRunning = false; controls(); });
  }
  return { processNew };
}
