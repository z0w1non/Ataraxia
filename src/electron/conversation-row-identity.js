// 同じ会話項目の再描画では再生状態を維持し、別セッションの状態を共有しない。
export function conversationRowIdentity(session, row, revision) {
  if (typeof session?.projectName !== 'string' || typeof session?.id !== 'string'
      || typeof row?.entryId !== 'string' || !row.entryId) return JSON.stringify(['render', revision, row.index]);
  return JSON.stringify(['entry', session.projectName, session.id, row.index, row.entryId]);
}
