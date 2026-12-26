import { calculateBackgroundViewport, moveBackgroundViewport } from '../domain/background-viewport.js';

export function validateBackgroundMedia(document, url) {
  return new Promise((resolve, reject) => {
    const win = document.defaultView, isVideo = url.startsWith('data:video/');
    const media = isVideo ? document.createElement('video') : new win.Image();
    let timer;
    const finish = ok => {
      win.clearTimeout(timer); media.onload = media.onerror = media.onloadeddata = null;
      if (isVideo) { media.removeAttribute('src'); media.load(); }
      if (ok) resolve(); else reject(Object.assign(new Error('Background media cannot be decoded.'), { code: 'BACKGROUND_DECODE' }));
    };
    media.onerror = () => finish(false);
    if (isVideo) { media.muted = true; media.preload = 'auto'; media.onloadeddata = () => finish(Boolean(media.videoWidth && media.videoHeight)); }
    else media.onload = () => finish(Boolean(media.naturalWidth && media.naturalHeight));
    timer = win.setTimeout(() => finish(false), 10000);
    media.src = url;
  });
}

export function createBackgroundViewportUi({ document, onSave, onError, getEditValue }) {
  const win = document.defaultView, root = document.documentElement;
  const find = id => document.getElementById('gui-background-' + id);
  const dialog = document.querySelector('#gui-background-position-dialog');
  const canvas = document.querySelector('#gui-background-preview');
  const scale = document.querySelector('#gui-background-scale');
  const layer = document.createElement('div'), video = document.createElement('video');
  layer.id = 'gui-background-video-layer'; layer.hidden = true;
  video.muted = true; video.loop = true; video.playsInline = true; video.setAttribute('aria-hidden', 'true');
  layer.append(video); document.body.prepend(layer);
  let source = '', image, dimensions, selection, draft, drag, frame = 0, disposed = false;
  const viewport = (value = draft ?? selection) => dimensions && value && win.innerWidth && win.innerHeight
    ? calculateBackgroundViewport({ width: win.innerWidth, height: win.innerHeight,
      mediaWidth: dimensions[0], mediaHeight: dimensions[1], ...value }) : null;
  function geometry() {
    const view = viewport();
    if (!view) return;
    root.style.setProperty('--gui-background-size', view.width + 'px ' + view.height + 'px');
    root.style.setProperty('--gui-background-position', view.left + 'px ' + view.top + 'px');
    if (!layer.hidden) Object.assign(video.style, { width: view.width + 'px', height: view.height + 'px',
      left: view.left + 'px', top: view.top + 'px' });
    if (dialog.open) draw();
  }
  function draw() {
    const ctx = canvas.getContext('2d'), view = viewport();
    if (!ctx || !view || !dimensions) return;
    const [w, h] = dimensions, ratio = Math.min(canvas.width / w, canvas.height / h);
    const ox = (canvas.width - w * ratio) / 2, oy = (canvas.height - h * ratio) / 2;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const media = layer.hidden ? image : video;
    try { if (media) ctx.drawImage(media, ox, oy, w * ratio, h * ratio); } catch { /* 読み込み中は描画を待つ。 */ }
    const factor = w * ratio / view.width;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(ox - view.left * factor, oy - view.top * factor, win.innerWidth * factor, win.innerHeight * factor);
  }
  function animate() {
    if (!dialog.open || disposed) return;
    draw(); frame = win.requestAnimationFrame(animate);
  }
  function playback() {
    if (layer.hidden) return;
    if (document.hidden || !selection?.playing) video.pause();
    else if (video.paused) void video.play().catch(() => { /* 自動再生が拒否された場合は操作を待つ。 */ });
  }
  function failed() {
    if (disposed) return;
    layer.hidden = true; root.dataset.guiBackground = 'false'; dimensions = null; source = '';
    onError();
  }
  video.addEventListener('loadedmetadata', () => {
    if (layer.hidden || !video.videoWidth || !video.videoHeight) return;
    dimensions = [video.videoWidth, video.videoHeight]; geometry(); playback();
  });
  video.addEventListener('error', () => { if (!layer.hidden) failed(); });
  function update(dataUrl, value) {
    selection = value;
    root.dataset.guiBackground = String(Boolean(dataUrl));
    if (source === dataUrl) { geometry(); playback(); return; }
    source = dataUrl; dimensions = null; image = null;
    layer.hidden = !dataUrl.startsWith('data:video/');
    root.dataset.guiBackground = String(Boolean(dataUrl));
    root.style.removeProperty('--gui-background-size'); root.style.removeProperty('--gui-background-position');
    if (layer.hidden) {
      video.pause(); video.removeAttribute('src'); video.load();
      if (!dataUrl) { root.style.removeProperty('--gui-background-image'); return; }
      root.style.setProperty('--gui-background-image', 'url("' + dataUrl + '")');
      const next = new win.Image(); image = next;
      next.onload = () => { if (image === next) { dimensions = [next.naturalWidth, next.naturalHeight]; geometry(); } };
      next.onerror = () => { if (image === next) failed(); };
      next.src = dataUrl;
    } else {
      root.style.setProperty('--gui-background-image', 'none');
      video.src = dataUrl; playback();
    }
  }
  function change(delta) {
    if (!draft) return;
    draft = { ...draft, ...delta }; scale.value = String(draft.scale); geometry();
  }
  function close() {
    draft = null; drag = null; win.cancelAnimationFrame(frame); geometry();
    if (dialog.open) dialog.close();
    find('position').focus();
  }
  document.querySelector('#gui-background-position').addEventListener('click', () => {
    if (!dimensions || !selection) return;
    draft = { ...getEditValue() }; scale.value = String(draft.scale); dialog.showModal(); canvas.focus(); animate();
  });
  document.querySelector('#gui-background-center').addEventListener('click', () => change({ x: 0.5, y: 0.5 }));
  canvas.addEventListener('dblclick', () => change({ x: 0.5, y: 0.5 }));
  scale.addEventListener('input', () => change({ scale: Number(scale.value) }));
  canvas.addEventListener('pointerdown', event => {
    if (!draft) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    const view = viewport();
    if (!drag || drag.id !== event.pointerId || !view) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(canvas.width / dimensions[0], canvas.height / dimensions[1]);
    const factor = view.width / dimensions[0] / ratio * canvas.width / rect.width;
    change(moveBackgroundViewport(view, (event.clientX - drag.x) * factor, (event.clientY - drag.y) * factor));
    drag.x = event.clientX; drag.y = event.clientY;
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, () => { drag = null; });
  canvas.addEventListener('keydown', event => {
    const moves = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
    const move = moves[event.key], view = viewport();
    if (!move || !view) return;
    event.preventDefault(); change(moveBackgroundViewport(view, ...move));
  });
  document.querySelector('#gui-background-position-cancel').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  document.querySelector('#gui-background-position-save').addEventListener('click', () => { const value = draft; close(); if (value) void onSave(value); });
  win.addEventListener('resize', geometry); document.addEventListener('visibilitychange', playback);
  return { update, cancel() { if (draft) close(); }, dispose() { disposed = true; win.cancelAnimationFrame(frame); win.removeEventListener('resize', geometry);
    document.removeEventListener('visibilitychange', playback); video.pause(); video.removeAttribute('src'); video.load(); layer.remove(); } };
}
