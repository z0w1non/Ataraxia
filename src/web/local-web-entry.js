import { createElement as element, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ConversationRow } from '../electron/react-conversation-row.js';
import { projectConversationRows } from '../electron/conversation-entry-renderer.js';
import { LocalWebRequestPanel } from './local-web-request-panel.js';

// URLの断片はHTTP要求に送られない。取得後はアドレス表示から取り除く。
const fragment = new URLSearchParams(location.hash.slice(1));
const suppliedToken = fragment.get('token');
if (suppliedToken) {
  sessionStorage.setItem('ataraxia-local-token', suppliedToken);
  history.replaceState(null, '', location.pathname);
}
const token = suppliedToken || sessionStorage.getItem('ataraxia-local-token');
async function read(route, parameters, signal) {
  if (!token) throw new Error('認証が必要です。');
  const query = new URLSearchParams(parameters).toString();
  const response = await fetch('/api/' + route + (query ? '?' + query : ''), {
    headers: { Authorization: 'Bearer ' + token }, signal, cache: 'no-store', redirect: 'error',
  });
  if (!response.ok) throw new Error('取得に失敗しました。');
  return response.json();
}
function useRead(route, parameters, enabled, revision = 0) {
  const [state, setState] = useState({ status: 'idle' });
  const key = JSON.stringify(parameters);
  useEffect(() => {
    if (!enabled) { setState({ status: 'idle' }); return; }
    const controller = new AbortController();
    setState({ status: 'loading', key });
    read(route, JSON.parse(key), controller.signal).then((data) => {
      if (!controller.signal.aborted) setState({ status: 'ready', key, data });
    }, () => { if (!controller.signal.aborted) setState({ status: 'error', key }); });
    return () => controller.abort();
  }, [route, key, enabled, revision]);
  return state.key === key && enabled ? state : { status: enabled ? 'loading' : 'idle' };
}
const mountText = (node, body) => { const text = node.querySelector('.conversation-markdown-body'); if (text) text.textContent = body ?? ''; };
function App() {
  const [project, setProject] = useState('');
  const [session, setSession] = useState('');
  const [revision, setRevision] = useState(0);
  const locale = useRead('locale', {}, true);
  const capabilities = useRead('capabilities', {}, true);
  const projects = useRead('projects', {}, true);
  const sessions = useRead('sessions', { project }, Boolean(project));
  const conversation = useRead('conversation', { project, session }, Boolean(project && session), revision);
  const translations = locale.data?.translations ?? {};
  const tr = (value) => translations[value] ?? value;
  const format = (strings, ...values) => tr(strings.reduce((text, part, index) => text + (index ? '{' + (index - 1) + '}' : '') + part, ''))
    .replace(/\{(\d+)\}/gu, (_, index) => String(values[Number(index)] ?? ''));
  const label = (ja, en) => locale.data?.language === 'English' ? en : ja;
  const status = (state) => state.status === 'error' ? label('取得に失敗しました。', 'Could not load.')
    : state.status === 'loading' ? label('読み込み中', 'Loading') : '';
  const rows = conversation.status === 'ready' ? projectConversationRows({ conversation: conversation.data,
    translate: tr, formatUi: format, displayOptions: {} }) : [];
  return [
    element('nav', { key: 'nav', 'aria-label': label('会話一覧', 'Conversation list') },
      element('h1', null, 'Ataraxia'),
      element('h2', null, label('プロジェクト', 'Projects')), status(projects),
      ...(projects.data ?? []).map((name) => element('button', { key: name, 'aria-pressed': project === name,
        onClick: () => { setProject(name); setSession(''); } }, name)),
      element('h2', null, label('セッション', 'Sessions')), status(sessions),
      ...(sessions.data ?? []).map((item) => element('button', { key: item.id, 'aria-pressed': session === item.id,
        onClick: () => setSession(item.id) }, item.title))),
    element('article', { key: 'conversation' }, element('h2', null, label('会話', 'Conversation')), status(conversation),
      conversation.status === 'ready' && !rows.length ? label('会話はありません。', 'No conversation yet.') : null,
      element('ol', null, rows.map((model) => element(ConversationRow, { key: model.index,
        model: { ...model, actions: [], navigation: null }, translate: tr, mountQuote: mountText }))),
      capabilities.data?.requestsEnabled && project && session ? element(LocalWebRequestPanel, {
        key: JSON.stringify([project, session]), project, session, token, label,
        onFinished: () => setRevision((value) => value + 1),
      }) : null),
  ];
}
createRoot(document.getElementById('root')).render(element(App));
