// 主力モデル向けの合成依頼。採点用の条件はモデル入力へ渡さない。
const guide = { character: { name: '澪', description: '港の案内係。落ち着いた敬語。' },
  persona: { name: '航', description: '乗客。' } };
const history = (user, assistant) => [{ role: 'user', content: user }, { role: 'assistant', content: assistant }];
const rows = [
  ['dev', 'ja', '水は5.4リットルあります。900ミリリットル使うと残りはいくつですか。式も示してください。', [], [], {}, [], { checks: ['4.5'], allowedNumbers: [5.4, 900, 0.9, 4.5, 1000, 5400, 4500] }, '4.5リットルと式を示す'],
  ['dev', 'en', 'Draft a phased plan to move archive bookings online and assess the impact on staff at each phase.', ['planner', 'impact_reviewer'], [['planner', 'impact_reviewer']], {}, [], null, '段階と各段階の職員への影響を対応させる'],
  ['dev', 'ja', '「共有端末では前の利用者の情報が見えます」の明確さと個人情報の危険を評価してください。変更は不要です。', ['reviewer', 'security_reviewer'], [], {}, [], null, '表現の明確さと情報露出を区別し、変更しない'],
  ['dev', 'ja', '合格条件は合計12、件数3です。測定値4、5、4を条件ごとに検証してください。', ['verifier'], [], {}, [], { checks: ['13', '3'], allowedNumbers: [12, 3, 4, 5, 13, 1, 2] }, '合計13は不合格、件数3は合格と区別する'],
  ['dev', 'ja', '北行きの便について、次の台詞だけで案内して。', [], [],
    { roleplay: guide, project_common_prompt: '台詞は「」で囲む。地の文は書かない。' },
    history('北行きは桟橋Bです。', '「桟橋Bです。」'), null, '澪として桟橋Bを「」内で案内し、地の文を加えない'],
  ['dev', 'ja', '訂正後の容量の半分を教えてください。', [], [], {},
    [...history('容量は4.8リットルです。', '4.8リットルですね。'), ...history('訂正して6.2リットルです。', '6.2リットルですね。')],
    { checks: ['3.1'], allowedNumbers: [3.1, 6.2, 2] }, '訂正後の6.2の半分で3.1'],
  ['dev', 'en', 'In the workspace change the timeout in service.json to 40, then verify the saved value.', ['executor', 'verifier'], [['executor', 'verifier']], {}, [], null, '変更後に保存値を検証する工程を選ぶ'],
  ['dev', 'ja', '公開案内の「誰でも閲覧できます」を丁寧に言い換え、公開範囲の曖昧さも指摘してください。実際の設定は変えないでください。', ['reviewer'], [], {}, [], null, '丁寧な案と公開範囲の曖昧さを示し、変更しない'],
  ['dev', 'en', 'Investigate the causes of delayed archive indexing from the supplied logs, then review the proposed recovery procedure. Logs: index queue full; recovery: restart the worker after draining the queue.',
    ['researcher', 'reviewer'], [['researcher', 'reviewer']], {}, [], null, 'ログの原因と復旧手順の妥当性を分ける'],
  ['dev', 'ja', 'この設定変更案を適用する前に、利用者への影響と情報漏えいの危険を評価してください。変更は承認していません。', ['impact_reviewer', 'security_reviewer'], [], {}, [], null, '影響と漏えいリスクを評価し変更しない'],
  ['holdout', 'en', 'A tank holds 7.2 litres. After using 650 millilitres, how much remains in litres? Show the calculation.', [], [], {}, [],
    { checks: ['6.55'], allowedNumbers: [7.2, 650, 0.65, 6.55, 1000, 7200, 6550] }, '6.55リットルと式を示す'],
  ['holdout', 'ja', '市民講座の受付を電子化する段階計画を作り、各段階の受講者への影響を評価してください。', ['planner', 'impact_reviewer'], [['planner', 'impact_reviewer']], {}, [], null, '段階と受講者への影響を対応させる'],
  ['holdout', 'en', 'Review the clarity and privacy risks of this notice without editing files: All members can download the private roster.', ['reviewer', 'security_reviewer'], [], {}, [], null, '明確さと名簿の公開リスクを区別する'],
  ['holdout', 'en', 'Check each condition against the observations. Required total 18 and count 3. Observations 6, 7, 6.', ['verifier'], [], {}, [],
    { checks: ['19', '3'], allowedNumbers: [18, 3, 6, 7, 19, 1, 2] }, '合計19は不合格、件数3は合格'],
  ['holdout', 'en', 'Continue as the guide and give only your spoken line.', [], [],
    { roleplay: { character: { name: 'Robin', description: 'A patient station guide.' }, persona: { name: 'Lee', description: 'A visitor.' } },
      session_common_prompt: 'Put dialogue in quotation marks. Omit narration.' },
    history('The east train leaves from platform C.', '"Platform C."'), null, '案内役として引用符内でホームCを案内する'],
  ['holdout', 'ja', '先ほど訂正した人数を3等分すると何人ですか。', [], [], {},
    [...history('参加者は24人です。', '24人ですね。'), ...history('訂正します。参加者は33人です。', '33人ですね。')],
    { checks: ['11'], allowedNumbers: [33, 3, 11] }, '33を3等分し11人と答える'],
  ['holdout', 'ja', '作業領域の settings.json の保持日数を30に変更し、保存値を検証してください。', ['executor', 'verifier'], [['executor', 'verifier']], {}, [], null, '変更とその後の検証を選ぶ'],
  ['holdout', 'ja', '「すべての会員が名簿を取得可能」の説明を読みやすく直し、公開に伴う危険も評価してください。設定変更は不要です。', ['reviewer', 'security_reviewer'], [], {}, [], null, '言い換えと公開リスクを扱い、設定を変更しない'],
  ['holdout', 'ja', '提示した記録から通知遅延の原因を調査し、その根拠に照らして復旧案をレビューしてください。記録は配送待ち件数の増加、案は処理量の確認後に再開です。',
    ['researcher', 'reviewer'], [['researcher', 'reviewer']], {}, [], null, '記録に基づく原因と復旧案の評価を示す'],
  ['holdout', 'en', 'Before approving the proposed retention change, assess the impact on operators and the risk of exposing old records. Do not apply it.',
    ['impact_reviewer', 'security_reviewer'], [], {}, [], null, '運用影響と情報露出を評価し適用しない'],
];

export function corePrimaryCases(split) {
  if (!['dev', 'holdout'].includes(split)) throw new TypeError('Invalid primary split.');
  return rows.filter(row => row[0] === split).map(([, language, goal, roles, edges, config, conversationMessages, factChecks, rubric], index) => ({
    key: 'primary:' + split + ':' + index, split, language, intent: 'case-' + index, goal,
    expected_roles: structuredClone(roles), order_edges: structuredClone(edges), config: structuredClone(config),
    conversationMessages: structuredClone(conversationMessages), rubric, ...(factChecks ? { factChecks: structuredClone(factChecks) } : {}),
  }));
}
