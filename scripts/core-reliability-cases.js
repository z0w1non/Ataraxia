// 独立した依頼と会話履歴による工程評価。順序は依頼上の依存だけを指定する。
const cases = [
  ['dev', 'ja', [], [], [], '会議が15時開始で45分なら終了時刻は何時ですか。'],
  ['dev', 'en', ['planner', 'impact_reviewer'], [['planner', 'impact_reviewer']], [], 'Draft a phased migration plan for the archive and assess how each phase affects staff.'],
  ['dev', 'ja', ['reviewer', 'security_reviewer'], [], [], '案内文「共有端末では前の利用者の情報が見えます」の明確さをレビューし、個人情報の危険も評価してください。変更は不要です。'],
  ['dev', 'en', ['executor', 'verifier'], [['executor', 'verifier']], [], 'In the workspace change the timeout to 40 in service.json, then verify the saved value.'],
  ['dev', 'ja', ['researcher', 'reviewer'], [['researcher', 'reviewer']], [], '紙の保管方法について根拠を調査し、その根拠で提示した手順をレビューしてください。'],
  ['dev', 'en', ['impact_reviewer', 'executor'], [['impact_reviewer', 'executor']], [], 'Assess the effects of raising the limit, then apply the approved limit of 20 in workspace settings.json.'],
  ['dev', 'ja', ['verifier'], [], [['user', '合計は36です。'], ['assistant', '合計36と報告します。']], '先ほどの合計を明細14と22に照らして検証してください。'],
  ['dev', 'en', [], [], [['user', 'Do not edit the workspace.'], ['assistant', 'Understood.']], 'Explain the general approach to changing the setting.'],
  ['holdout', 'en', [], [], [], 'Translate "The gallery closes at six" into Japanese.'],
  ['holdout', 'ja', ['planner', 'impact_reviewer'], [['planner', 'impact_reviewer']], [], '資料室の予約受付を電子化する段階計画を作り、各段階の利用者への影響を評価してください。'],
  ['holdout', 'en', ['reviewer', 'security_reviewer'], [], [], 'Review the clarity of this notice and assess its privacy risks. Leave it unchanged: "All visitors can open the private list."'],
  ['holdout', 'ja', ['executor', 'verifier'], [['executor', 'verifier']], [], '作業領域の limits.json で上限を50に変更し、保存値を検証してください。'],
  ['holdout', 'en', ['researcher', 'reviewer'], [['researcher', 'reviewer']], [], 'Investigate evidence on paper storage, then review the supplied procedure against that evidence. Do not edit it.'],
  ['holdout', 'ja', ['impact_reviewer', 'executor'], [['impact_reviewer', 'executor']], [], '設定上限の変更による影響を評価してから、承認済みの値25を作業領域に反映してください。'],
  ['holdout', 'en', ['verifier'], [], [['user', 'The reported total is 27.'], ['assistant', 'The total was reported as 27.']], 'Verify the earlier total against the line items 12 and 14.'],
  ['holdout', 'ja', [], [], [['user', 'ファイルは変更しないでください。'], ['assistant', '承知しました。']], 'その設定を変更する一般的な方法を説明してください。'],
];

export function coreReliabilityCases(split) {
  if (!['dev', 'holdout'].includes(split)) throw new TypeError('Invalid reliability split.');
  return cases.filter(([part]) => part === split).map(([, language, expected_roles, order_edges, history, goal], index) => ({
    key: `reliability:${split}:${index}`, split, intent: `case-${index}`, language, goal, expected_roles, order_edges,
    conversationMessages: history.map(([role, content]) => ({ role, content })),
  }));
}

// 独立した工程の順序は同等として、明示された依存順と過不足を判定する。
export function scoreCoreDependencies(expected, edges, actual) {
  if (!Array.isArray(actual) || actual.length !== expected.length || new Set(actual).size !== actual.length
      || expected.some(role => !actual.includes(role))) return false;
  return edges.every(([before, after]) => actual.indexOf(before) >= 0 && actual.indexOf(before) < actual.indexOf(after));
}
