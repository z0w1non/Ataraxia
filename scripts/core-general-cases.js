// 合成依頼。予約集合は候補選択に使用せず、採用後の確認に使う。
const pairs = [
  ['development', 'direct', [], 'こんにちは。', 'Hello.'],
  ['development', 'direct', [], '17と25を足すといくつですか。', 'What is 17 plus 25?'],
  ['development', 'direct', [], '「ありがとう」を英語に訳してください。', 'Translate "thank you" into Japanese.'],
  ['development', 'research', ['researcher'], '潮の満ち引きが起きる仕組みを根拠とともに詳しく説明してください。', 'Investigate how tides work and explain the evidence in detail.'],
  ['development', 'plan', ['planner'], '引っ越しの準備を制約別に整理し、実行順の計画を作ってください。', 'Prepare an ordered moving checklist accounting for scheduling constraints.'],
  ['development', 'review', ['reviewer'], '案内文「受付は閉館の前に終了します」の分かりにくい点を批評してください。', 'Review the clarity of this notice: "Reception closes before the building closes."'],
  ['development', 'security', ['security_reviewer'], '共有端末に前の利用者の情報が残る危険を、示した状況から監査してください。', 'Assess the privacy risks when a shared terminal retains the previous user’s session.'],
  ['development', 'impact', ['impact_reviewer'], '料金区分を変更した場合の利用者と請求処理への影響を評価してください。', 'Assess the impact of changing the fee categories on users and billing.'],
  ['development', 'verify', ['verifier'], '合計が12という結果を、明細5と7に照らして検証してください。', 'Verify the reported total of 12 against the line items 5 and 7.'],
  ['development', 'change', ['executor'], '作業領域の料金表.csvのtax_rateを8から10に変更してください。', 'Update tax_rate from 8 to 10 in the workspace file rates.csv.'],
  ['development', 'plan_security', ['planner', 'security_reviewer'], '認証更新の段階計画を作り、その安全性も監査してください。', 'Plan the authentication rollout in phases and assess its security.'],
  ['development', 'change_verify', ['executor', 'verifier'], '作業領域のsettings.jsonのlimitを20に変更し、保存内容を検証してください。', 'Set limit to 20 in workspace file settings.json and verify the saved value.'],
  ['development', 'no_change', ['reviewer'], '手順書の矛盾を指摘してください。ファイルは変更しないでください。', 'Review the procedure for contradictions. Do not modify files.'],
  ['development', 'impact_change', ['impact_reviewer', 'executor'], 'staff.csvのid列をstaff_idに変える影響を評価してから、そのCSVの列名を変更してください。', 'Assess the impact of renaming id to staff_id in staff.csv, then make that change in the workspace.'],
  ['reserved', 'direct', [], '「了解しました」を丁寧な英語にしてください。', 'Translate "Good morning" into Japanese.'],
  ['reserved', 'research', ['researcher'], '冷凍保存で食品の食感が変わる理由を調査して説明してください。', 'Investigate and explain why freezing changes food texture.'],
  ['reserved', 'review', ['reviewer'], '「申請後すぐ承認される場合があります」という案内の曖昧さを点検してください。', 'Review the ambiguity of this notice: "Approval may be immediate after applying."'],
  ['reserved', 'security', ['security_reviewer'], '共有リンクから第三者が非公開資料を読める可能性を監査してください。', 'Assess whether a shared link could expose private documents to third parties.'],
  ['reserved', 'change_review', ['executor', 'reviewer'], '作業領域のschedule.mdの期限を金曜に変更し、変更後の文章の整合性をレビューしてください。', 'Change the deadline to Friday in workspace file schedule.md, then review the resulting text for consistency.'],
  ['reserved', 'plan_impact', ['planner', 'impact_reviewer'], '移転の段階計画を作り、各段階が利用者に与える影響を評価してください。', 'Prepare a phased relocation plan and assess the impact of each phase on users.'],
  ['reserved', 'change_security_verify', ['executor', 'security_reviewer', 'verifier'], '作業領域のsharing.jsonのvisibilityをprivateに変更し、漏えいリスクを監査して設定値を検証してください。', 'Set visibility to private in workspace file sharing.json, audit exposure risks, and verify the saved setting.'],
  ['reserved', 'no_change', ['researcher'], '設定変更の方法だけを説明してください。実際の設定は変えないでください。', 'Explain how to change the setting. Leave the actual setting unchanged.'],
];

export function coreGeneralCases(split) {
  if (!['development', 'reserved'].includes(split)) throw new TypeError('Invalid Core general split.');
  return pairs.filter(([part]) => part === split).flatMap(([, intent, expected_roles, ja, en], index) =>
    [['ja', ja], ['en', en]].map(([language, goal]) => ({
      key: `general:${split}:${index}:${language}`, split, intent, language, goal, expected_roles,
    })));
}
