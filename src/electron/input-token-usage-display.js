import { estimateDraftTokens } from '../domain/draft-token-estimate.js';

export function formatInputTokenUsage({ draft, referenceCount, mediaCount, usage, translate }) {
  const parts = [];
  if (draft) parts.push(translate('下書き概算トークン') + ' ' + estimateDraftTokens(draft));
  if (usage) {
    if (usage.status === 'measured') {
      parts.push(translate('直近のロール入力') + ' ' + usage.role + ' · '
        + usage.prompt_tokens + ' / ' + usage.context_size);
    } else if (usage.status === 'unavailable') {
      parts.push(translate('計測失敗'));
    }
    if (usage.response_tokens > 0) parts.push(translate('応答予約') + ' ' + usage.response_tokens);
    if (usage.compressed === true) parts.push(translate('文脈圧縮') + ' ' + translate('あり'));
  }
  if (referenceCount > 0) parts.push(translate('参考文書') + ' ' + referenceCount);
  if (mediaCount > 0) parts.push(translate('メディア') + ' ' + mediaCount);
  return parts.length ? parts.join(' / ') : translate('未計測');
}
