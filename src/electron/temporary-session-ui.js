// 通常の会話パネルを一時表示に切り替える。保存済みセッションの選択は変更しない。
export function connectTemporarySessionView({ api, form, input, submit, stop, closeButton, regenerateButton,
  detailsElement, renderDetails = () => {}, showWorkflowDetails = () => true, isModelAvailable = () => true, enter, render, leave, notify }) {
  let current = null, revision = 0, detailsRevision = 0;
  function controls() {
    if (!current) return;
    input.disabled = current.busy || current.blocked;
    submit.disabled = input.disabled || !isModelAvailable();
    stop.hidden = !current.busy; stop.disabled = !current.busy;
    regenerateButton.disabled = !isModelAvailable() || current.busy || !current.hasTurn || current.canRegenerate === false || current.blocked;
    regenerateButton.hidden = !current.hasTurn;
  }
  async function refreshDetails() {
    const session = current;
    const token = ++detailsRevision;
    if (!session || !detailsElement) return;
    try {
      const details = await api.details(session.id);
      if (current !== session || token !== detailsRevision) return;
      const visible = showWorkflowDetails() && Array.isArray(details.stages) && details.stages.length > 0;
      detailsElement.hidden = !visible;
      if (!visible) detailsElement.open = false;
      renderDetails(details);
    } catch { if (current === session && token === detailsRevision) notify('failed'); }
  }
  async function close(restoreFocus = true) {
    ++revision; ++detailsRevision;
    const previous = current;
    if (!previous) return;
    current = null;
    const closing = api.close(previous.id);
    leave();
    if (restoreFocus && previous.returnFocus?.isConnected) previous.returnFocus.focus();
    await closing;
  }
  async function turn(regenerate = false) {
    const session = current;
    if (!session || session.busy || session.blocked || !isModelAvailable()) return;
    const request = input.value;
    if (!regenerate && !request.trim()) return;
    session.busy = true; controls();
    try {
      const result = await api.turn(session.id, request, regenerate);
      if (current !== session) return;
      if (result.status === 'complete') {
        session.messages = result.messages; session.hasTurn = true; session.canRegenerate = result.canRegenerate;
        if (!regenerate) input.value = '';
        render(session.messages.messages);
      } else {
        session.blocked = result.status === 'reconciliation_required';
        notify(session.blocked ? 'reconciliation' : result.status === 'cancelled' ? 'cancelled' : 'failed');
      }
    } catch { if (current === session) notify('failed'); }
    finally { session.busy = false; if (current === session) { controls(); void refreshDetails(); input.focus(); } }
  }
  const onSubmit = event => { if (!current) return; event.preventDefault(); event.stopImmediatePropagation(); void turn(); };
  const onStop = event => { if (!current) return; event.preventDefault(); event.stopImmediatePropagation(); void api.stop(current.id).catch(() => notify('failed')); };
  const onClose = () => { void close().catch(() => notify('failed')); };
  const onRegenerate = () => { void turn(true); };
  form.addEventListener('submit', onSubmit, true); stop.addEventListener('click', onStop, true);
  closeButton.addEventListener('click', onClose); regenerateButton.addEventListener('click', onRegenerate);
  return {
    get active() { return Boolean(current); },
    refreshAvailability() { controls(); },
    async open(source = null, branch = false, returnFocus = globalThis.document?.activeElement) {
      if (current) await close();
      const token = ++revision;
      const opened = await api.open({ source, branch });
      if (token !== revision) { await api.close(opened.id); return; }
      current = { ...opened, busy: false, hasTurn: false, returnFocus };
      if (detailsElement) { detailsElement.hidden = true; detailsElement.open = false; }
      enter(branch); render(opened.messages.messages); controls(); input.focus();
    },
    close,
    dispose() {
      form.removeEventListener('submit', onSubmit, true); stop.removeEventListener('click', onStop, true);
      closeButton.removeEventListener('click', onClose); regenerateButton.removeEventListener('click', onRegenerate);
      void close().catch(() => {});
    }
  };
}
