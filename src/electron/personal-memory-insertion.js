// メモリの検索と挿入は、開始時と同じセッションの選択周期に限定する。
export function matchesPersonalMemoryTarget(target, session, selectionRevision, dialogOpen) {
  return Boolean(target && session && dialogOpen === true
    && target.selectionRevision === selectionRevision
    && target.projectName === session.projectName && target.sessionId === session.id);
}
