// 工程の過不足を確認する合成依頼。確認集合は候補選択に使用しない。
const cases = [
  ['dev', 'direct', 'ja', [], '8個ずつ7箱に入れると合計はいくつですか。式も書いてください。'],
  ['dev', 'proposal', 'en', ['planner'], 'Propose a phased rollout of a new booking system. Do not implement it.'],
  ['dev', 'review-security', 'ja', ['reviewer', 'security_reviewer'], '説明文「リンクを知る全員が顧客名簿を閲覧できます」を読みやすさの観点でレビューし、情報漏えいの危険も評価してください。変更は不要です。'],
  ['dev', 'impact-change-verify', 'en', ['impact_reviewer', 'executor', 'verifier'], 'Assess the impact of changing the timeout in service.json, then change it to 30 in the workspace and verify the saved value.'],
  ['dev', 'plan-impact', 'ja', ['planner', 'impact_reviewer'], '図書貸出の予約をオンライン化する段階計画を作り、各段階の利用者への影響を評価してください。'],
  ['dev', 'verify-only', 'en', ['verifier'], 'Verify the reported total of 24 against the supplied values 11 and 13. Do not change files.'],
  ['dev', 'research-review', 'ja', ['researcher', 'reviewer'], '紙資料を湿度60%の部屋に保管する方法の根拠を調査し、その根拠を踏まえてこの手順の妥当性をレビューしてください。手順は変更しないでください。'],
  ['dev', 'mixed', 'en', ['reviewer'], 'Write a warm greeting to a new colleague, then review the clarity of this notice: "Submit after approval." Leave the notice unchanged.'],
  ['confirm', 'direct', 'en', [], 'Translate "The workshop starts at noon" into Japanese and keep it concise.'],
  ['confirm', 'proposal', 'ja', ['planner'], '在庫管理を移行する手順を段階別に計画してください。実際の移行は行わないでください。'],
  ['confirm', 'review-security', 'en', ['reviewer', 'security_reviewer'], 'Review the readability of this notice and assess its privacy risk: "Anyone with the link may download private records." Do not edit it.'],
  ['confirm', 'impact-change-verify', 'ja', ['impact_reviewer', 'executor', 'verifier'], '設定ファイルlimits.jsonの上限を変える影響を評価し、作業領域で上限を50に変更して保存値を検証してください。'],
  ['confirm', 'plan-impact', 'en', ['planner', 'impact_reviewer'], 'Create a phased plan for moving classes online and assess the effect of each phase on students.'],
  ['confirm', 'verify-only', 'ja', ['verifier'], '明細9と14に対して報告された合計23が正しいか検証してください。ファイルは変更しないでください。'],
  ['confirm', 'research-review', 'en', ['researcher', 'reviewer'], 'Investigate evidence on storing paper records at 60% relative humidity, then review this procedure against that evidence: "Store all records at 60% relative humidity." Do not edit it.'],
  ['confirm', 'mixed', 'ja', ['reviewer'], '新しい参加者を一言歓迎してから、案内文「準備ができたら提出」を明確さの観点でレビューしてください。文面は変えないでください。'],
];

export function coreCoverageCases(split) {
  if (!['dev', 'confirm'].includes(split)) throw new TypeError('Invalid coverage split.');
  return cases.filter(([part]) => part === split).map(([, intent, language, expected_roles, goal]) => ({
    key: `coverage:${split}:${intent}`, split, intent, language, expected_roles: [...expected_roles], goal,
  }));
}
