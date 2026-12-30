import { extractMarkdownCodeBlocks } from '../domain/markdown-code-copy.js';

export function projectConversationActions({ entry, index, entries, latestRequestIndex, latestAnswerIndex,
  lastMessageIndex, workflowActive, narratingEntryIndex, translate, formatUi }) {
  if (!['user_query', 'assistant_report'].includes(entry.kind)) return [];
  const actions = [];
  const add = (icon, label, data = {}, options = {}) => actions.push({ kind: 'button', icon, label, data, ...options });
  const included = entry.included_in_context !== false;
  add(included ? 'eye' : 'eye-off', translate(included ? 'エージェント文脈から除外' : 'エージェント文脈に含める'),
    { setContextVisibilityIndex: String(index), setContextVisibilityKind: entry.kind,
      setContextVisibilityBody: entry.body, setContextVisibilityValue: String(!included) }, { pressed: included });
  add('dialog-text', translate('ローカルモデルで翻訳'), { translateEntryIndex: String(index) });
  if (entry.kind === 'user_query') add('branch', translate('この依頼から分岐'), { branchEntryIndex: String(index) });
  if (entry.kind === 'assistant_report') {
    const requestIndex = entries.findIndex((candidate) => candidate.kind === 'user_query'
      && typeof entry.parent_entry_id === 'string' && candidate.entry_id === entry.parent_entry_id);
    if (requestIndex >= 0) {
      const request = entries[requestIndex];
      const candidate = request.response_candidates?.find((item) => item.id === request.active_candidate_id);
      if (candidate) {
        const buttons = [];
        const groupButton = (icon, label, data, options = {}) => buttons.push({ kind: 'button', icon, label, data, ...options });
        groupButton(candidate.is_favorite ? 'star-filled' : 'star',
          formatUi`${candidate.is_favorite ? translate('お気に入りを解除') : translate('お気に入りに追加')}: 回答候補`,
          { favoriteRequestId: request.entry_id, favoriteCandidateId: candidate.id }, { pressed: candidate.is_favorite === true });
        if (requestIndex === latestRequestIndex && request.turn_status === 'completed') {
          groupButton('dialog-question', translate('追加の質問を提案'), { mayDisable: 'true',
            followUpEntryIndex: String(requestIndex), followUpRequestId: request.entry_id, followUpCandidateId: candidate.id });
          groupButton('dialog-input', translate('最新の選択中回答を改訂'), { mayDisable: 'true',
            refineRequestId: request.entry_id, refineCandidateId: candidate.id, refineEntryIndex: String(requestIndex) });
          if (typeof candidate.response_text === 'string' && candidate.response_text.trim()) {
            actions.push({ kind: 'group', buttons });
            add('compare-text', translate('ローカルモデルの回答を比較'), { mayDisable: 'true',
              compareModelsEntryIndex: String(requestIndex), compareModelsRequestId: request.entry_id });
          } else actions.push({ kind: 'group', buttons });
        } else actions.push({ kind: 'group', buttons });
      }
    }
    const speaking = narratingEntryIndex === index;
    add(speaking ? 'stop' : 'volume', translate(speaking ? '読み上げを停止' : '読み上げ'),
      { narrateEntryIndex: String(index), narrationActive: String(speaking) }, { pressed: speaking });
    let hasCode = false;
    try { hasCode = extractMarkdownCodeBlocks(entry.body).length > 0; } catch {}
    if (hasCode) add('copy', translate('回答の完全なコードブロックをコピー'), { copyCodeBlocks: 'true', copyCodeEntryIndex: String(index) });
    if (index === latestAnswerIndex && index === lastMessageIndex) {
      add('refresh', translate('回答を再生成'), { regenerateAnswer: 'true', mayDisable: 'true' }, { disabled: workflowActive === true });
    }
  }
  add('edit-last', translate('メッセージを編集'), { conversationEntryAction: 'edit', conversationEntryIndex: String(index) });
  add('trash', translate('メッセージを削除'), { conversationEntryAction: 'delete', conversationEntryIndex: String(index) });
  // 利用できる操作だけを、状態変化に左右されない順序で表示する。
  const priority = action => {
    const data = action.data ?? {};
    if (data.copyCodeBlocks) return 0;
    if (data.conversationEntryAction === 'edit') return 10;
    if (data.narrateEntryIndex != null || data.branchEntryIndex != null) return 20;
    if (data.translateEntryIndex != null) return 30;
    if (action.kind === 'group') return 40;
    if (data.compareModelsEntryIndex != null) return 50;
    if (data.regenerateAnswer) return 60;
    if (data.setContextVisibilityIndex != null) return 70;
    if (data.conversationEntryAction === 'delete') return 80;
    return 65;
  };
  return actions.sort((a, b) => priority(a) - priority(b));
}
