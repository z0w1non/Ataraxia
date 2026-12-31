import { getConversationReadingLayout } from './conversation-layout.js';
import { getGuiBackgroundOverlayPercent } from '../domain/gui-panel-surface.js';

export function readDisplayPreviewOptions(doc) {
  const value = selector => doc.querySelector(selector).value;
  const checked = selector => doc.querySelector(selector).checked;
  const layout = getConversationReadingLayout({ fontScalePercent: Number(value('#gui-font-scale')),
    conversationWidthPercent: Number(value('#gui-conversation-width')) });
  return { layout, density: value('#gui-density'), fontFamily: value('#gui-font-family'),
    reduceMotion: checked('#gui-reduce-motion'), autoScroll: checked('#gui-auto-scroll'),
    iconSize: Number(value('#gui-roleplay-icon-size')), opacity: Number(value('#gui-panel-opacity')),
    blur: checked('#gui-panel-blur-disabled') ? 0 : Number(value('#gui-panel-blur')),
    requestTime: checked('#gui-show-request-time'), answerTime: checked('#gui-show-answer-time'),
    duration: checked('#gui-show-generation-duration'), showWorkflow: checked('#gui-show-workflow-details'),
    workflow: checked('#core-workflow-enabled'), timeOnHover: checked('#gui-time-on-hover'),
    recent: Math.max(0, Number(value('#gui-recent-sessions-max')) || 0),
    fadeMs: checked('#config-stream-fade') ? Number(value('#config-stream-fade-duration')) : 0,
    interval: Number(value('#config-stream-interval')) };
}

export function connectDisplaySettingsPreview({ document: doc, translate, runtime }) {
  const root = doc.querySelector('#display-settings-preview');
  if (!root) return { update() {} };
  const host = root.querySelector('#display-preview-host');
  const shadow = host.attachShadow({ mode: 'open' });
  const stylesheet = doc.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('./styles.css', import.meta.url).href;
  const mount = doc.createElement('div');
  mount.className = 'display-preview-mount';
  const canvas = doc.createElement('canvas'), overlay = doc.createElement('div');
  canvas.className = 'display-preview-video';
  overlay.className = 'display-preview-video-overlay';
  canvas.hidden = overlay.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  shadow.append(stylesheet, canvas, overlay, mount);
  const view = runtime.createRoot(mount);
  const button = root.querySelector('#display-preview-replay');
  const fullText = translate('目的を確認し、作業を分けて順に進めます。');
  const win = doc.defaultView;
  let timer, answer = fullText, playing = false, visible = false, frame, lastFrame = 0, observedVideo;
  function drawBackground(time = 0) {
    frame = undefined;
    const layer = doc.querySelector('#gui-background-video-layer');
    const video = layer && !layer.hidden ? layer.querySelector('video') : null;
    canvas.hidden = overlay.hidden = !video;
    if (!video || !visible || !win) return;
    if (video.readyState >= 2 && time - lastFrame >= 60) {
      const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      const context = canvas.getContext('2d'), rect = video.getBoundingClientRect();
      const scale = Math.max(width / win.innerWidth, height / win.innerHeight);
      if (context && rect.width && rect.height) {
        context.clearRect(0, 0, width, height);
        try { context.drawImage(video, (width - win.innerWidth * scale) / 2 + rect.left * scale,
          (height - win.innerHeight * scale) / 2 + rect.top * scale, rect.width * scale, rect.height * scale); }
        catch { /* 動画の読込完了後に次のフレームを描画する。 */ }
      }
      lastFrame = time;
    }
    if (!video.paused && frame === undefined) frame = win.requestAnimationFrame(drawBackground);
  }
  function refreshBackground() {
    if (!win) return;
    const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight);
    const scale = Math.max(width / win.innerWidth, height / win.innerHeight);
    const pageStyle = win.getComputedStyle(doc.documentElement);
    const pixels = value => /^(-?[\d.]+)px\s+(-?[\d.]+)px$/u.exec(value.trim());
    const size = pixels(pageStyle.getPropertyValue('--gui-background-size'));
    const position = pixels(pageStyle.getPropertyValue('--gui-background-position'));
    if (size && position) {
      host.style.setProperty('--preview-background-size', (+size[1] * scale) + 'px ' + (+size[2] * scale) + 'px');
      host.style.setProperty('--preview-background-position',
        ((width - win.innerWidth * scale) / 2 + +position[1] * scale) + 'px '
        + ((height - win.innerHeight * scale) / 2 + +position[2] * scale) + 'px');
    } else {
      host.style.removeProperty('--preview-background-size');
      host.style.removeProperty('--preview-background-position');
    }
    const layer = doc.querySelector('#gui-background-video-layer');
    const video = layer && !layer.hidden ? layer.querySelector('video') : null;
    if (video !== observedVideo) {
      for (const event of ['loadeddata', 'play', 'pause', 'seeked']) {
        observedVideo?.removeEventListener(event, refreshBackground);
        video?.addEventListener(event, refreshBackground);
      }
      observedVideo = video;
    }
    if (frame !== undefined) win.cancelAnimationFrame(frame);
    lastFrame = -100;
    drawBackground(win.performance.now());
  }
  if (win?.IntersectionObserver) {
    new win.IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      refreshBackground();
    }).observe(host);
  } else visible = true;
  if (win?.ResizeObserver) new win.ResizeObserver(refreshBackground).observe(host);
  function render(options) {
    const page = doc.documentElement;
    options.background = page?.dataset.guiBackground === 'true';
    options.blurEnabled = options.background && options.blur > 0;
    host.dataset.previewBackground = String(options.background);
    for (const [name, value] of Object.entries({
      '--font-size-body': options.layout.fontSizePx + 'px',
      '--conversation-panel-width': options.layout.widthPercent + '%',
      '--conversation-panel-max-width': options.layout.maxWidthCh + 'ch',
      '--roleplay-icon-size': options.iconSize + 'px', '--gui-panel-opacity': options.opacity + '%',
      '--gui-panel-blur': options.blur + 'px',
      '--gui-background-overlay': getGuiBackgroundOverlayPercent(options.opacity) + '%',
    })) host.style.setProperty(name, value);
    runtime.flushSync(() => view.render(runtime.createElement(runtime.DisplaySettingsScene, {
      options: { ...options, answer, playing }, translate,
    })));
    refreshBackground();
  }
  function update() {
    const options = readDisplayPreviewOptions(doc);
    if (options.reduceMotion && playing) { clearTimeout(timer); answer = fullText; playing = false; }
    render(options);
  }
  function replay() {
    clearTimeout(timer);
    const options = readDisplayPreviewOptions(doc);
    if (options.reduceMotion) { answer = fullText; playing = false; render(options); return; }
    const characters = Array.from(fullText);
    let count = 0;
    answer = ''; playing = true;
    function next() {
      answer = characters.slice(0, ++count).join('');
      playing = count < characters.length;
      render(readDisplayPreviewOptions(doc));
      if (options.autoScroll) {
        const panel = shadow.querySelector('#conversation-panel');
        if (panel) panel.scrollTop = panel.scrollHeight;
      }
      if (playing) timer = setTimeout(next, Math.max(10, Math.min(100, options.interval || 30)));
    }
    next();
  }
  const onChange = event => {
    if (event.target.matches('#gui-density, #gui-font-family, #gui-font-scale, #gui-conversation-width, #gui-roleplay-icon-size, #gui-reduce-motion, #gui-auto-scroll, #gui-panel-opacity, #gui-panel-blur, #gui-panel-blur-disabled, #gui-show-request-time, #gui-show-answer-time, #gui-show-generation-duration, #gui-time-on-hover, #gui-show-workflow-details, #gui-recent-sessions-max, #core-workflow-enabled, #config-stream-fade, #config-stream-fade-duration, #config-stream-interval')) update();
  };
  doc.addEventListener('input', onChange);
  doc.addEventListener('change', onChange);
  doc.addEventListener('gui-background-changed', update);
  win?.addEventListener('resize', refreshBackground);
  button.addEventListener('click', replay);
  update();
  return { update };
}
