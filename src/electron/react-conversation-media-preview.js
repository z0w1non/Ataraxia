import { createElement as element, useState } from 'react';

const mimeTypes = {
  image: new Set(['image/png', 'image/jpeg', 'image/webp']),
  audio: new Set(['audio/wav', 'audio/mpeg', 'audio/flac']),
  video: new Set(['video/mp4']),
};

export function conversationPreviewSource(preview, kind) {
  if (!mimeTypes[kind]?.has(preview?.mimeType) || preview.kind !== kind
      || typeof preview.base64 !== 'string' || !preview.base64.length
      || preview.base64.length > 13_981_016 || !/^[A-Za-z0-9+/]+={0,2}$/u.test(preview.base64)) return null;
  return `data:${preview.mimeType};base64,${preview.base64}`;
}

export function ConversationMediaPreview({ item, preview, translate, useImageReference }) {
  const [source, setSource] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [referenceStatus, setReferenceStatus] = useState('');
  return element('div', { className: 'conversation-media-preview' },
    element('button', { type: 'button', className: 'ui-button', disabled: busy,
      'aria-expanded': Boolean(source), onClick: async () => {
        if (source) { setSource(null); setFailed(false); return; }
        setBusy(true);
        setFailed(false);
        try {
          const next = conversationPreviewSource(await preview(item.entryId, item.index), item.kind);
          if (!next) throw new TypeError('Invalid media preview.');
          setSource(next);
        } catch { setFailed(true); }
        finally { setBusy(false); }
      } }, translate(source ? '添付メディアのプレビューを閉じる' : '添付メディアをプレビュー') + '：' + item.path),
    source ? item.kind === 'image' ? element('img', { src: source, alt: item.path })
      : element(item.kind === 'video' ? 'video' : 'audio', { src: source, controls: true, preload: 'none', 'aria-label': item.path }) : null,
    item.kind === 'image' && useImageReference ? element('button', { type: 'button', className: 'ui-button', disabled: busy,
      onClick: async () => {
        setBusy(true); setReferenceStatus('');
        try { await useImageReference(item.entryId, item.index); setReferenceStatus('saved'); }
        catch { setReferenceStatus('error'); }
        finally { setBusy(false); }
      } }, translate('生成用の参照画像に追加')) : null,
    referenceStatus ? element('p', { role: 'status' }, translate(referenceStatus === 'saved'
      ? '生成画像の一覧に参照画像を追加しました。' : '参照画像を追加できませんでした。画像の形式とサイズを確認してください。')) : null,
    failed ? element('p', { role: 'status' }, translate('添付メディアを表示できませんでした。')) : null);
}
