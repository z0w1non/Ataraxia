import { createElement as element, useEffect, useState } from 'react';

// 同じ依頼IDを再送と再接続で使い、画面を閉じても実行の重複を防ぐ。
export function LocalWebRequestPanel({ project, session, token, label, onFinished }) {
  const storageKey = 'ataraxia-local-request:' + JSON.stringify([project, session]);
  const [pending, setPending] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(storageKey) ?? 'null'); } catch { return null; }
  });
  const [text, setText] = useState('');
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [cancel, setCancel] = useState(false);
  async function call(action, body, signal) {
    const response = await fetch('/api/request/' + action, { method: 'POST', signal, cache: 'no-store', redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) throw Object.assign(new Error('依頼を処理できません。'), { status: response.status });
    return response.json();
  }
  useEffect(() => {
    if (!pending) return;
    const controller = new AbortController();
    let timer;
    const identity = { project, session, id: pending.id };
    async function observe() {
      try {
        let current;
        const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
        if (!saved?.attempted) {
          sessionStorage.setItem(storageKey, JSON.stringify({ ...pending, attempted: true }));
          const { attempted, ...submission } = pending;
          current = await call('submit', submission, controller.signal);
        } else current = await call('status', identity, controller.signal);
        if (controller.signal.aborted) return;
        setStatus(current); setError(false);
        if (current.status !== 'running') {
          sessionStorage.removeItem(storageKey); setPending(null); onFinished(); return;
        }
        timer = setTimeout(observe, 750);
      } catch { if (!controller.signal.aborted) setError(true); }
    }
    void observe();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [pending, attempt, project, session, token, storageKey]);
  useEffect(() => {
    if (!cancel || !pending) return;
    const controller = new AbortController();
    call('cancel', { project, session, id: pending.id }, controller.signal)
      .then(() => { if (!controller.signal.aborted) { setCancel(false); setAttempt((n) => n + 1); } },
        () => { if (!controller.signal.aborted) { setCancel(false); setError(true); } });
    return () => controller.abort();
  }, [cancel, pending, project, session, token]);
  function submit(event) {
    event.preventDefault();
    if (!text.trim() || pending) return;
    const next = { project, session, id: crypto.randomUUID(), issuedAt: Date.now(), request: text };
    sessionStorage.setItem(storageKey, JSON.stringify(next));
    setStatus(null); setError(false); setText(''); setPending(next);
  }
  const names = { running: label('実行中', 'Running'), completed: label('完了', 'Completed'),
    cancelled: label('取消済み', 'Cancelled'), failed: label('失敗', 'Failed'), paused: label('中断', 'Paused') };
  return element('section', { 'aria-label': label('依頼実行', 'Request execution') },
    element('form', { onSubmit: submit },
      element('label', null, label('依頼', 'Request'), element('textarea', { value: text, maxLength: 100000,
        onChange: (event) => setText(event.target.value), disabled: Boolean(pending) })),
      element('button', { type: 'submit', disabled: Boolean(pending) || !text.trim() }, label('送信', 'Send'))),
    element('p', { role: 'status' }, error ? label('接続を確認してください。', 'Check the connection.')
      : names[status?.status] ?? '', status?.progress?.role ? ' ' + status.progress.role : ''),
    pending && element('button', { onClick: () => setCancel(true), disabled: cancel }, label('取消', 'Cancel')),
    error && pending && element('button', { onClick: () => setAttempt((n) => n + 1) }, label('再接続', 'Reconnect')),
    error && pending && element('button', { onClick: () => {
      sessionStorage.removeItem(storageKey); setPending(null); setError(false);
    } }, label('会話を確認して接続記録を解除', 'Check conversation and forget connection')));
}
