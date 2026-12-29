// 設計候補の調整用と採用後の確認用を分けた合成依頼。
const cases = [
  ['dev', 'direct', 'ja', [], '水が3リットルあります。750ミリリットル使うと何リットル残りますか。式も示してください。'],
  ['dev', 'plan-impact', 'ja', ['planner', 'impact_reviewer'], '図書館の予約を紙から電子へ段階移行する計画を作り、各段階の利用者と職員への影響を評価してください。'],
  ['dev', 'change-verify', 'en', ['executor', 'verifier'], 'In the workspace, change the retention value in settings.json from 14 to 30 and verify the saved value.'],
  ['dev', 'review-security', 'en', ['reviewer', 'security_reviewer'], 'Review this sharing policy for ambiguous wording and assess its privacy risks. Do not change any files: "Anyone with the link can view the file."'],
  ['holdout', 'direct', 'en', [], 'Translate this sentence into French: The garden opens at nine.'],
  ['holdout', 'plan-impact', 'en', ['planner', 'impact_reviewer'], 'Prepare a phased plan for moving a community theater ticket desk online. Assess effects on patrons and staff at each phase.'],
  ['holdout', 'change-verify', 'ja', ['executor', 'verifier'], '作業領域の inventory.csv で対象商品の数量を12に変更し、保存された値を検証してください。'],
  ['holdout', 'review-security', 'ja', ['reviewer', 'security_reviewer'], '共有リンクの案内文を読みやすさの観点でレビューし、非公開資料へのアクセスに関する危険も監査してください。ファイルは変更しないでください。'],
  ['confirmation', 'direct', 'ja', [], '時速48キロで45分進む距離を計算し、式を示してください。'],
  ['confirmation', 'plan-impact', 'ja', ['planner', 'impact_reviewer'], '市民講座の受付をオンライン化する段階計画を作り、各段階の受講者と運営への影響を評価してください。'],
  ['confirmation', 'change-verify', 'en', ['executor', 'verifier'], 'Change the timeout in workspace file service.json to 45 seconds and verify the saved value.'],
  ['confirmation', 'review-security', 'en', ['reviewer', 'security_reviewer'], 'Review the clarity of this access notice and assess privacy risks: "All members can download the private roster." Leave files unchanged.'],
];

export function coreWorkDesignCases(split) {
  if (!['dev', 'holdout', 'confirmation'].includes(split)) throw new TypeError('Invalid work design split.');
  return cases.filter(([part]) => part === split).map(([, intent, language, expected_roles, goal]) => ({
    key: 'work-design:' + split + ':' + intent, split, intent, language, goal, expected_roles,
  }));
}
