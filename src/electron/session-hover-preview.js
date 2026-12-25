import { getSessionPreview } from '../domain/session-preview.js';

const targetSelector = '[data-session-preview="true"]';

export function connectSessionHoverPreview({ root, tooltip, loadConversation, labels, ownership, viewport = () => ({
  width: globalThis.innerWidth, height: globalThis.innerHeight,
}), setTimer = globalThis.setTimeout, clearTimer = globalThis.clearTimeout } = {}) {
  if (!root?.addEventListener || !tooltip || typeof loadConversation !== 'function'
      || typeof viewport !== 'function' || typeof setTimer !== 'function' || typeof clearTimer !== 'function') {
    throw new TypeError('Session hover preview requires a root, tooltip, conversation reader, and timer ports.');
  }
  const stateLabels = { loading: 'Loading preview…', empty: 'No conversation preview is available.',
    unavailable: 'Conversation preview is unavailable.', request: 'Request', response: 'Response', ...labels };
  let revision = 0;
  let timer;
  let activeTarget;
  let previousDescription;
  const owner = {};

  function position(target) {
    const rect = target.getBoundingClientRect();
    const { width, height } = viewport();
    const tooltipWidth = tooltip.offsetWidth || 320;
    const tooltipHeight = tooltip.offsetHeight || 120;
    const left = Math.min(Math.max(8, rect.right + 10), Math.max(8, width - tooltipWidth - 8));
    const top = Math.min(Math.max(8, rect.top), Math.max(8, height - tooltipHeight - 8));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  function show(target) {
    if (!target?.matches?.(targetSelector)) return;
    const projectName = target.dataset.projectName;
    const sessionId = target.dataset.sessionId || target.dataset.recentSessionSelect;
    if (!projectName || !sessionId) return;
    if (activeTarget === target && !tooltip.hidden) return;
    hide();
    ownership?.claim(owner, hide);
    activeTarget = target;
    previousDescription = target.getAttribute?.('aria-describedby') ?? '';
    target.setAttribute?.('aria-describedby', [previousDescription, tooltip.id || 'session-hover-preview'].filter(Boolean).join(' '));
    const currentRevision = ++revision;
    const describe = (text) => target.dataset.sessionTitle ? `${target.dataset.sessionTitle}\n${text}` : text;
    if (timer !== undefined) clearTimer(timer);
    tooltip.hidden = false;
    tooltip.dataset.state = 'loading';
    tooltip.textContent = describe(stateLabels.loading);
    position(target);
    timer = setTimer(async () => {
      timer = undefined;
      let conversation;
      try {
        conversation = await loadConversation(projectName, sessionId);
      } catch {
        if (currentRevision !== revision) return;
        tooltip.dataset.state = 'unavailable';
        tooltip.textContent = describe(stateLabels.unavailable);
        position(target);
        return;
      }
      if (currentRevision !== revision || tooltip.hidden) return;
      let preview;
      try { preview = getSessionPreview(conversation); } catch {
        tooltip.dataset.state = 'unavailable';
        tooltip.textContent = describe(stateLabels.unavailable);
        position(target);
        return;
      }
      if (preview.items.length === 0) {
        tooltip.dataset.state = 'empty';
        tooltip.textContent = describe(stateLabels.empty);
        position(target);
        return;
      }
      tooltip.dataset.state = 'ready';
      tooltip.textContent = describe(preview.items.map(({ kind, text }) =>
        `${kind === 'user' ? stateLabels.request : stateLabels.response}: ${text}`).join('\n'));
      position(target);
    }, 0);
  }

  function hide() {
    revision += 1;
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
    tooltip.hidden = true;
    tooltip.textContent = '';
    delete tooltip.dataset.state;
    if (previousDescription) activeTarget?.setAttribute?.('aria-describedby', previousDescription);
    else activeTarget?.removeAttribute?.('aria-describedby');
    activeTarget = undefined;
    previousDescription = undefined;
    ownership?.release(owner);
  }

  const onPointerOver = (event) => show(event.target?.closest?.(targetSelector));
  const onPointerOut = (event) => {
    const target = event.target?.closest?.(targetSelector);
    if (target && target === activeTarget && !target.contains(event.relatedTarget)) hide();
  };
  const onFocusIn = (event) => show(event.target?.closest?.(targetSelector));
  const onFocusOut = (event) => {
    const target = event.target?.closest?.(targetSelector);
    if (target && target === activeTarget && !target.contains(event.relatedTarget)) hide();
  };
  const onKeyDown = (event) => { if (event.key === 'Escape') hide(); };
  const onActivation = () => hide();
  const view = root.defaultView;
  const observer = view?.MutationObserver && new view.MutationObserver(() => {
    if (activeTarget?.isConnected === false) hide();
  });
  if (observer && root.body) observer.observe(root.body, { childList: true, subtree: true });
  root.addEventListener('pointerover', onPointerOver);
  root.addEventListener('pointerout', onPointerOut);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('pointerdown', onActivation);
  root.addEventListener('click', onActivation, true);
  view?.addEventListener('blur', onActivation);
  return Object.freeze({ hide, dispose() {
    hide();
    root.removeEventListener('pointerover', onPointerOver);
    root.removeEventListener('pointerout', onPointerOut);
    root.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('focusout', onFocusOut);
    root.removeEventListener('keydown', onKeyDown);
    root.removeEventListener('pointerdown', onActivation);
    root.removeEventListener('click', onActivation, true);
    view?.removeEventListener('blur', onActivation);
    observer?.disconnect();
  } });
}
