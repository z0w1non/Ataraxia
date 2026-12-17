// 会話復旧が状態を巻き戻した場合に、モデル呼出し直前の実行状態を採用する。
export function selectLiveWorkflowEvidence(persisted, beforeCompletion, failed) {
  return failed && beforeCompletion
    ? { ...persisted, ...structuredClone(beforeCompletion) }
    : persisted;
}
