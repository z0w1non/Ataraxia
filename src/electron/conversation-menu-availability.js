// 表示条件は操作の許可を保証しない。実行時には IPC と Application で再検証する。
export function getConversationMenuAvailability({ kind, conversation, index, selected, comparison }) {
  const entry = conversation?.entries?.[index];
  const supported = ['user_query', 'assistant_report'].includes(kind);
  const editable = supported && kind === 'user_query' && !conversation?.import_metadata && Boolean(selected);
  const latest = editable ? conversation.entries.findLastIndex((item) => item?.kind === 'user_query') : -1;
  const last = conversation?.entries?.at(-1);
  return {
    compare: supported && Boolean(selected && comparison),
    candidates: supported && kind === 'assistant_report' && entry?.imported === true && Array.isArray(entry.response_candidates),
    edit: editable,
    retry: editable && index === latest && ['failed', 'stopped', 'interrupted'].includes(entry?.turn_status),
    regenerate: editable && index === latest && last?.kind === 'assistant_report'
      && (last.parent_entry_id === entry?.entry_id || !last.parent_entry_id)
      && (entry?.turn_status === 'completed' || entry?.turn_status === undefined),
    visibility: supported,
  };
}
