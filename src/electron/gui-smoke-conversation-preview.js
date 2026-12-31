// 検証専用の合成行で、再描画とセッション切替時の実DOMを確認する。
export async function inspectConversationPreviewPersistence({ document, runtime, createReactList, rowIdentity }) {
  const list = document.createElement('ol');
  list.hidden = true;
  document.body.append(list);
  const view = createReactList(list, runtime);
  const model = { index: 0, entryId: 'entry-one', kind: 'user_query', label: '依頼', body: '合成',
    actions: [], attachments: [], mediaPreviews: [{ entryId: 'entry-one', index: 0, kind: 'audio', path: 'sample.wav' }] };
  const session = { projectName: 'sample', id: 'session-one' };
  const bytes = new Uint8Array(44 + 8000 * 2 * 3), wave = new DataView(bytes.buffer);
  const label = (offset, value) => bytes.set([...value].map(char => char.charCodeAt(0)), offset);
  label(0, 'RIFF'); wave.setUint32(4, bytes.length - 8, true); label(8, 'WAVEfmt ');
  wave.setUint32(16, 16, true); wave.setUint16(20, 1, true); wave.setUint16(22, 1, true);
  wave.setUint32(24, 8000, true); wave.setUint32(28, 16000, true); wave.setUint16(32, 2, true);
  wave.setUint16(34, 16, true); label(36, 'data'); wave.setUint32(40, bytes.length - 44, true);
  for (let i = 44; i < bytes.length; i += 2) wave.setInt16(i, Math.round(1000 * Math.sin(i * 0.17)), true);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const preview = async () => ({ kind: 'audio', mimeType: 'audio/wav', base64: btoa(binary) });
  let referenceRequest;
  const render = (selected, revision, row = model) => view.updateElements([
    runtime.createElement(runtime.ConversationRow, { key: rowIdentity(selected, row, revision), model: row,
      translate: String, mountQuote() {}, previewMedia: preview,
      useImageReference: async (entryId, index) => { referenceRequest = { entryId, index }; } })
  ]);
  try {
    render(session, 1);
    list.querySelector('.conversation-media-preview button').click();
    const deadline = Date.now() + 3000;
    while (!list.querySelector('.conversation-media-preview audio') && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const audio = list.querySelector('.conversation-media-preview audio');
    if (!audio) return false;
    audio.muted = true;
    await audio.play();
    while (audio.currentTime < 0.02 && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const position = audio.currentTime;
    if (position < 0.02 || audio.paused) return false;
    render(session, 2, { ...model, body: '更新' });
    if (list.querySelector('.conversation-media-preview audio') !== audio || audio.paused || audio.currentTime < position) return false;
    render({ ...session, id: 'session-two' }, 3);
    if (list.querySelector('.conversation-media-preview audio')) return false;
    render(session, 4, { ...model, mediaPreviews: [{ entryId: 'entry-one', index: 0, kind: 'image', path: 'sample.png' }] });
    const referenceButton = list.querySelectorAll('.conversation-media-preview button')[1];
    if (!referenceButton) return false;
    referenceButton.click();
    while (!referenceRequest && Date.now() < deadline + 3000) await new Promise(resolve => setTimeout(resolve, 10));
    if (referenceRequest?.entryId !== 'entry-one' || referenceRequest.index !== 0) return false;
    const { connectConversationGeneratedMedia } = await import('./conversation-generated-media.js');
    const host = document.createElement('section');
    const panel = document.createElement('section'), items = document.createElement('div');
    const more = document.createElement('button');
    more.type = 'button';
    const status = document.createElement('p');
    panel.append(items, more, status); host.append(panel); document.body.append(host);
    const events = new EventTarget();
    const selectors = new Map([['#conversation-generated-media', panel], ['#conversation-generated-media-items', items],
      ['#conversation-generated-media-more', more], ['#conversation-generated-media-status', status]]);
    const adapter = { querySelector: selector => selectors.get(selector), createElement: tag => document.createElement(tag),
      addEventListener: (...args) => events.addEventListener(...args), removeEventListener: (...args) => events.removeEventListener(...args) };
    let context = { project: 'sample', session: 'session-one' };
    const originSession = context;
    const dispose = connectConversationGeneratedMedia({ document: adapter, getContext: () => context, format: String,
      images: { list: async () => [] }, videos: { list: async () => [] },
      audio: { list: async () => [{ id: 'audio-one', metadata: { originSession, kind: 'audio' } }],
        preview: async () => 'data:audio/wav;base64,' + btoa(binary) } });
    try {
      const generatedDeadline = Date.now() + 3000;
      while (!items.querySelector('audio[src]') && Date.now() < generatedDeadline) await new Promise(resolve => setTimeout(resolve, 10));
      const generated = items.querySelector('audio[src]');
      if (!generated || !generated.controls || panel.hidden) return false;
      generated.muted = true; await generated.play();
      context = { project: 'sample', session: 'session-two' };
      events.dispatchEvent(new Event('gui-background-context-changed'));
      return !items.querySelector('audio') && generated.paused;
    } finally { dispose(); host.remove(); }
  } finally { view.dispose(); list.remove(); }
}
