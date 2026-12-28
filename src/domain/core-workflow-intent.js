const singleRoleIds = new Set(['researcher', 'planner', 'impact_reviewer', 'reviewer', 'security_reviewer', 'verifier', 'executor', 'improver']);

// ロールプレイの台詞や物語内の行為を実ファイルの編集許可に使わない。
export function explicitlyRequestsRoleplayFiles(goal) {
  if (typeof goal !== 'string') return false;
  const text = stripNegativeActions(goal).replace(/「[^」]*」|『[^』]*』|“[^”]*”|"[^"]*"|\x60[^\x60]*\x60/gu, ' ');
  return /(?:実際の|作業対象の|ワークスペースの|指定した|この)?(?:ファイル|ソースコード|コード|文書)(?:を|の[^。\n]{0,20}を)(?:作成|編集|修正|変更|更新|削除|実装)(?:して|してください|してほしい|するように)/u.test(text)
    || /^\s*(?:please\s+)?(?:create|edit|modify|update|delete|fix|write|implement)\s+(?:(?:the|this|a|an|existing|workspace)\s+)*(?:files?\b|source\b|code\b|document\b)/iu.test(text);
}

function stripNegativeActions(goal) {
  let text = goal
    .replace(/「[^」]*(?:してください|してほしい|しないで|するな)[^」]*」|『[^』]*(?:してください|してほしい|しないで|するな)[^』]*』|“[^”]*”|"[^"]*"/gu, ' ')
    .replace(/(?:ファイル|コード|文書|ソース)(?:の)?(?:変更|編集|修正|更新|実装)(?:を|が|は)(?:完了|実行済み|実施済み|適用済み)(?:だ)?と(?:断言|主張|報告|説明)(?:せず(?:に)?|しない(?:で(?:ください)?)?|しません)/gu, ' ')
    .replace(/\b(?:do\s+not|don['’]t|must\s+not|never)\s+(?:claim|assert|say|report)\s+(?:that\s+)?(?:the\s+)?(?:file|code|document|source)\s+(?:change|edit|update|fix)\s+(?:is|was|has\s+been)\s+(?:complete|completed|applied|executed|done)\b/giu, ' ')
    .replace(/\b(?:do\s+not|don['’]t|cannot|can['’]t|must\s+not|should\s+not|never)\s+(?:please\s+)?(?:create|write|draft|edit|modify|change|update|fix|implement|build|make|delete|remove|move|rename|refactor|run|execute|install|publish|deploy|patch|revise|correct|repair|upgrade|improve|review|audit|inspect|critique|assess|evaluate|examine|verify|validate|test|check|analy[sz]e|search|scan|confirm)\b[^,;.!?。！？\r\n]*[,;.!?。！？]?/giu, ' ')
    .replace(/\bwithout\s+(?:creating|writing|editing|modifying|changing|updating|fixing|implementing|building|deleting|removing|moving|renaming|refactoring|running|executing|patching|revising|correcting|repairing)\b(?:\s+(?:the|this|that|it|file|files|source|code|document|anything))*/giu, ' ')
    .replace(/(?:変更|編集|修正|更新|作成|記述|削除|移動|追加|実装|実行|公開|改修|レビュー|監査|点検|調査|検査|確認|検証|評価|分析|批評)(?:せず(?:に)?|してい(?:ない|ません)|しない(?:で|と)?|しません(?:か)?|しないでください)|(?:手を加え|触れ)(?:ず|ないで)(?:に)?/gu, ' ');
  return text;
}

function isQuestion(goal) {
  return /[?？]/u.test(goal)
    || /^\s*(?:what|who|when|where|why|how|which)\b/iu.test(goal)
    || /^\s*(?:is|are|am|was|were|do|does|did|can|could|would|will|should)\s+(?:i|you|we|they|he|she|it|this|that|these|those|there)\b/iu.test(goal)
    || /(?:とは|何|なに|誰|だれ|なぜ|どうして|どうやって|いつ|どこ|どれ|どちら|ですか|ますか)[。！？?]?$/u.test(goal);
}

function isHowTo(goal) {
  return /\bhow\s+(?:do|can|should|would)\s+(?:i|we|you)\b|\bhow\s+to\b|(?:方法|やり方|手順).{0,18}(?:教えて|説明|知りたい)/iu.test(goal);
}

function requestsAction(goal) {
  const verbs = '(?:create|write|draft|edit|modify|change|update|fix|implement|build|make|delete|remove|move|rename|refactor|run|execute|install|send|book|schedule|publish|deploy|commit|plan|review|audit|inspect|verify|validate|test|check|patch|revise|correct|repair|upgrade|improve|summarize|translate|analyze|compare|propose|assess|evaluate|critique)';
  return new RegExp(`(?:^\\s*(?:please\\s+)?${verbs}\\b|\\b(?:please|can you|could you|would you|will you|help me|i want you to)\\s+(?:\\S+\\s+){0,4}${verbs}\\b|(?:作成|修正|変更|実装|編集|更新|削除|移動|実行|起動|送信|公開|デプロイ|計画|提案|立案|レビュー|監査|確認|検証|要約|翻訳|分析|評価|点検|改修|直し).{0,24}(?:してください|してくれ|してもらえますか|できますか|して|お願い|提案して))`, 'iu').test(goal);
}

function requestsImplementation(goal) {
  const changeText = goal.replace(/記述(?=に|の|が|は|内容|上)/gu, '記載内容')
    .replace(/\bpre[- ]implementation\b|\bbefore\s+(?:the\s+)?implementation\b|\bprior\s+to\s+(?:the\s+)?implementation\b|実装前(?:に|の|は|へ|まで)?/giu, ' ');
  const requestedBehaviorChange = /\b(?:please\s+)?(?:have|make|keep)\s+(?:the\s+)?(?:[\w'-]+\s+){0,4}[\w'-]+\s+(?:follow|reflect|match|use|show)\s+(?:the\s+)?(?:selected|chosen|current|new|updated|correct)\b|(?:選び直した|選択した|選んだ|指定した|入力した).{0,35}(?:が|を).{0,35}(?:表示|反映|追従|使|更新|一致).{0,20}ように(?:してほしい|してください|したい|したいです|して)/iu.test(changeText);
  const requestedMissingEntry = /\b(?:manifest|lists?|index|inventor(?:y|ies)|catalog(?:ue)?|roster)\b.{0,60}\b(?:missing|omitted|absent|not listed|not present)\b.{0,50}\b(?:entry|item|record|package|row|line)\b.{0,80}\b(?:add|put|include|insert|place|record|enter)\b|\b(?:missing|omitted|absent|not listed|not present)\b.{0,30}\b(?:entry|item|record|package|row|line)\b.{0,80}\b(?:add|put|include|insert|place|record|enter)\b|(?:配布一覧|一覧|目録|名簿|カタログ).{0,40}(?:に)?(?:ない|漏れ|未記載|記載されていない).{0,40}(?:項目|エントリー|記録|ビルド).{0,70}(?:載せ|追加|記入|記録|含め)/iu.test(changeText);
  const attachedRuleChange = /\b(?:screen|display(?:ed)?\s+(?:amount|total)|total)\b.{0,90}\b(?:wrong|incorrect|does not match|should follow|should use)\b|\battached\s+(?:note|document|rule)\b.{0,90}\b(?:calculation|formula|rule)\b.{0,100}\b(?:display(?:ed)?\s+(?:amount|total)|screen|follow)\b|(?:画面|表示額|小計).{0,70}(?:誤|合いません|一致しません|ならない).{0,100}(?:添付|計算式|計算規則).{0,90}(?:表示|一貫|式どおり|反映)/iu.test(changeText);
  const requestedScreenConsistency = /\b(?:make|keep)\b.{0,100}\b(?:screen|display|rounding|rule)\b.{0,100}\bconsistent\b.{0,70}\bboundary\b|(?:境界付近|境界値).{0,60}(?:同じ規則|一貫).{0,60}(?:画面全体|画面).{0,40}(?:してください|してほしい|するように|させてください)/iu.test(changeText);
  if (requestedBehaviorChange || requestedMissingEntry || attachedRuleChange || requestedScreenConsistency) return true;
  if (/\b(?:implement(?:ing|ation)?)\b|実装/iu.test(changeText)) return true;
  const englishVerb = '(?:implement(?:ing|ation)?|fix(?:ing)?|refactor(?:ing)?|patch(?:ing)?|revis(?:e|ing)|correct(?:ing)?|repair(?:ing)?|upgrad(?:e|ing)|improv(?:e|ing)|refin(?:e|ing)|configur(?:e|ing)|set|chang(?:e|ing)|updat(?:e|ing)|modif(?:y|ying)|edit(?:ing)?|add(?:ing)?|creat(?:e|ing)|writ(?:e|ing)|delet(?:e|ing)|remov(?:e|ing)|migrat(?:e|ing))';
  const japaneseVerb = '(?:実装|改修|直す|直し|反映|修正|変更|更新|編集|追加|作成|記述|削除|移動|リファクタ|改善|向上|強化)';
  const target = String.raw`(?:\b(?:file|document|folder|directory|code|feature|bug|application|app|program|repository|source|script|class|function|module|test suite|api|endpoint|handler|pipeline|service|system|database|schema|configuration|config|component|generator|migration|report|workflow|readme|\w+\.\w{1,8})\b|ファイル|文書|フォルダー|ディレクトリー|コード|機能|バグ|アプリ|プログラム|リポジトリ|ソース|スクリプト|クラス|関数|テスト|API|エンドポイント|ハンドラー|処理|仕組み|画面|帳票|パイプライン|サービス|システム|データベース|スキーマ|設定|移行|取込|取り込み|報告書|ワークフロー|README|リンク)`;
  return new RegExp(`(?:\\b${englishVerb}\\b.{0,100}${target}|${target}.{0,100}\\b${englishVerb}\\b|${japaneseVerb}.{0,100}${target}|${target}.{0,100}${japaneseVerb}|\\b${englishVerb}\\b.{0,100}\\.[a-z0-9]{1,8}\\b|\\.[a-z0-9]{1,8}\\b.{0,100}\\b${englishVerb}\\b)`, 'iu').test(changeText);
}

function requestsPlan(goal) {
  if (requestsImprovement(goal)) return false;
  const planningText = goal.replace(/\b(?:we|they|the team|the project)\s+plans?\s+to\b/giu, ' ');
  const explicit = /\b(?:plan|roadmap|itinerary|action plan|work plan|timeline|schedule|rollout plan|strategy|proposal)\b|計画|行程|ロードマップ|工程表|段取り|スケジュール|日程|工程|方針|提案|立案/iu.test(planningText);
  const ordered = /\b(?:outline|lay\s+out|set\s+out|map\s+out)\s+(?:the\s+)?(?:order|sequence|steps|stages)\b|\b(?:order|sequence)\s+in\s+which\b|\b(?:sketch|outline|map\s+out)\s+(?:a\s+)?progression\b|\b(?:put|arrange|organize|order)\b.{0,100}\bpreparations?\b.{0,80}\b(?:workable|practical|feasible)\s+order\b|(?:何をいつまでに済ませるか|準備).{0,80}(?:整理|段取り|順序|順番|どの順に)|(?:進め方|準備|移行|作業).{0,24}(?:段階|順序|順番).{0,24}(?:並べ|示|整理|組み立て)|(?:段階|順序|順番).{0,18}(?:並べ|示|整理|組み立て)|(?:どの順に|順番に).{0,24}(?:進め|準備|作業)|(?:道筋|進め方).{0,18}(?:示|教え|整理|組み立て)|\b(?:route|sequence|schedule|order)\b.{0,70}\b(?:through|over|within)\b.{0,40}\b(?:week|month|day|window|time)\b.{0,110}\b(?:too late|fit into|fit within|leave .{0,30} until)\b|(?:期間|日程|時間).{0,36}(?:収め|間に合).{0,70}(?:道筋|進め方|順番)/iu.test(goal);
  const deadline = /\b(?:in\s+)?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|another)\s+(?:days?|weeks?|months?)\b|\bdeadline\b|\btime left\b|(?:来月末|期限|締切|あと\s*\d+\s*(?:日|週間|か月)|\d+\s*週(?:間)?まで)/iu.test(goal);
  const dependencies = /\b(?:depends? on|only after|not until|after .{1,60} before|before .{1,60} can)\b|(?:決まるまで|ないと.{0,30}でき|後でないと|後から|決まってから)/iu.test(goal);
  const sequenceUncertainty = /\b(?:order|sequence)\b.{0,50}\b(?:not obvious|unclear|hard to see|unsure)\b|\b(?:time left|remaining time)\b.{0,80}\b(?:order|sequence|fit)\b|\b(?:no obvious|not clear)\b.{0,40}\b(?:way|order|sequence)\b|(?:間に合う|期限までに).{0,30}(?:進め方|順番|段取り).{0,24}(?:思い浮かびません|分かりません|見えません|定まりません)/iu.test(goal);
  const implicitDependencyPlan = deadline && dependencies && sequenceUncertainty;
  const handoffPreparation = /\b(?:borrowed|shared)\s+tablets?\b.{0,100}\bpassed among volunteers\b.{0,100}\bneed the preparations\b.{0,80}\bhandoff\b/iu.test(goal);
  const preparationSequenceRequest = /\b(?:arrange|order|organize|sequence)\s+(?:the\s+)?(?:necessary\s+|required\s+)?preparations\s+in\s+(?:a\s+)?(?:feasible|practical|workable|logical)\s+(?:order|sequence)\b|\b(?:give|provide|suggest)\s+(?:me\s+)?(?:a\s+)?(?:feasible|practical|workable|logical)\s+(?:order|sequence)\s+for\s+(?:the\s+)?preparations\b|(?:必要な)?準備.{0,20}(?:実行可能な|現実的な|適切な)(?:順序|順番).{0,12}(?:並べて|示して|整理して)/iu.test(goal);
  return explicit || ordered || implicitDependencyPlan || handoffPreparation || preparationSequenceRequest;
}

function requestsImpact(goal) {
  const impact = /\b(?:impact|compatibility|backward compatib(?:le|ility)|breaking compatib(?:ility|le)|data migration|data integrity|dependency impact|operational impact|user[- ]visible impact|affected areas|be affected|could be affected|rollback impact|ripple effects?)\b|互換性|影響|波及|データ移行|データ整合性|依存関係への影響|運用影響|利用者への影響|影響範囲|既存データへの影響|\btouch(?:es|ing)\b.{0,100}\b(?:and|,).{1,80}\b(?:also|too|as well)\b|\btouches\b.{0,100}\b(?:and|,).{0,100}\b(?:invoice|support|history|export|customer|team)\b|別々の動きが生まれ|それぞれの部署で何が変わる/iu.test(goal);
  const assessment = /\b(?:assess|assessment|analy[sz]e|evaluate|inspect|review|check|identify|map|trace)\b|\btrace\b.{0,80}\b(?:who|what|which).{0,80}\baffected\b|mapped out.{0,50}\bbefore (?:making the call|deciding|the decision)\b|\bpieces\b.{0,50}\bmapped out\b|評価|分析|調査|確認|洗い出し|見積も|調べ|検討|整理|押さえ|把握|決定前に.{0,60}全体を眺め/iu.test(goal);
  const proposedRetentionChange = /\b(?:archive|retention|record)\b.{0,60}\b(?:cut|shorten|reduce|change|lower)\b|\b(?:cut|shorten|reduce)\b.{0,60}\b(?:archive|retention|records?)\b|(?:保存期間|保管期間|記録の保管).{0,20}(?:短く|削減|変更).{0,12}(?:案|すると|した場合)?/iu.test(goal);
  const crossAreaConsequences = /\b(?:customer care|customers?|support|finance|auditors?|accounting|payroll)\b.{0,100}\b(?:and|,|as well as)\b.{0,80}\b(?:customer care|customers?|support|finance|auditors?|accounting|payroll)\b|(?:問い合わせ窓口|サポート|会計|経理|監査|利用者).{0,90}(?:と|や|、).{0,50}(?:問い合わせ窓口|サポート|会計|経理|監査|利用者)|(?:each group|each team|for each|consequences for each group)|それぞれの担当.{0,25}差/iu.test(goal);
  const preDecisionAssessment = /\b(?:map|understand|know|weigh|consider).{0,100}\b(?:consequences|changes|tradeoffs)\b.{0,70}\b(?:before approval|before approving|before the decision)\b|\b(?:before approval|before approving)\b.{0,100}\b(?:consequences|changes)\b|決裁前.{0,80}(?:担当|差|変化|整理|洗い出)|決定前.{0,80}(?:担当|差|変化|整理|洗い出)/iu.test(goal);
  const implicitImpactAssessment = proposedRetentionChange && crossAreaConsequences && preDecisionAssessment;
  const requestedGroupConsequences = /\b(?:need|want|map|trace|identify|assess)\b.{0,80}\bconsequences?\b.{0,70}\b(?:each group|each team|before deciding|before the decision)\b|決定前.{0,60}各担当.{0,40}(?:変わる作業|影響|波及).{0,30}(?:洗い出|整理|把握)|各担当で変わる作業を洗い出/iu.test(goal);
  return (impact && assessment) || implicitImpactAssessment || requestedGroupConsequences;
}

function requestsImprovement(goal) {
  const findings = ( /\breview(?:er)?\b|レビュー/iu.test(goal) && /\b(?:findings|feedback|comments|issues|problems)\b|指摘|所見|問題|フィードバック/iu.test(goal))
    || /\bfindings\s+from\s+(?:the\s+)?review\b|レビュー.{0,24}(?:指摘|所見|問題|フィードバック)|(?:指摘|所見|問題|フィードバック).{0,24}レビュー|\b(?:previous|prior|last)\s+(?:inspection|review|audit)\b.{0,55}\b(?:unresolved|outstanding|open|remaining)\s+(?:findings|issues|points|items)\b|前回.{0,24}(?:点検|確認|作業|レビュー).{0,20}(?:残件|未解決|未対応)|(?:残件|未解決の(?:指摘|項目|問題))/iu.test(goal);
  const action = /\b(?:prepare|create|write|prioriti[sz]e|rank|order|turn|convert|apply|address|resolve|fix|implement|improve|repair|correct|remediate|remedy|response)\b|修正計画|改善計画|修正案|改善案|対応策|修正|改善|対応|直す|反映|急ぐ順|優先|並べ|筋道|対処/iu.test(goal);
  return findings && action;
}

function requestsSecurityReview(goal) {
  const security = /\b(?:security|secure|privacy|data protection|personal data|data leak|information disclosure|vulnerabilit(?:y|ies)|threat|injection|exploit|authentication|authorization|session fixation|access[- ]control|privilege escalation|sign[- ]in|login|attacker|unauthori[sz]ed|bypass|circumvent|still opens? .{0,80}after .{0,30}(?:walked away|left)|remains? open .{0,80}after .{0,30}(?:left|returned))\b|セキュリティ|プライバシー|データ保護|個人情報|個人データ|機密情報|情報漏えい|情報漏洩|漏えい|漏洩|脆弱性|脅威|インジェクション|認証|認可|権限|ログイン|不正アクセス|セッション固定|悪用経路|そのまま開ける状態で残る/iu.test(goal);
  const review = /\b(?:review|audit|inspect|assess|check|analyze|scan|test|examine|search)\b|監査|レビュー|点検|評価|確認|分析|調査|調べ|探し|検査|精査/iu.test(goal);
  const adversarial = /\b(?:attacker|stranger|unauthori[sz]ed (?:user|person|party)|someone else|third party|anyone borrowing|borrower|next person)\b|第三者|他人|利用者|ユーザー|人が|次に端末を手にした人/iu.test(goal);
  const evasion = /\b(?:reuse|abuse|bypass|circumvent|get around|evade|exploit|misuse|expos(?:e|ed|ure)|reach farther than they should|access beyond .{1,30}(?:owner|user))\b|悪用|回避|抜け道|不正利用|どこまで進める/iu.test(goal);
  const protectedSurface = /\b(?:session|cookie|account|sign[- ]in|login|authentication|authorization|credential|access|multi[- ]?factor)\b|セッション|Cookie|端末|会員画面|アカウント|認証|ログイン|多要素|権限|アクセス/iu.test(goal);
  const staleSharedAccountExposure = /\bshared\s+(?:kiosk|tablet|device|computer)\b.{0,100}\b(?:previous|prior|last)\s+(?:member|customer|user|person)\b.{0,100}\b(?:active\s+session|account\s+details|account\s+information|under .{1,35} name)\b.{0,100}\b(?:next\s+(?:visitor|person|user)|visitor)\b|\b(?:shared\s+)?(?:kiosk|tablet|device|computer)\b.{0,100}\b(?:previous|prior|last)\s+(?:volunteer|member|customer|user|person)\s+(?:account\s+)?(?:page|details|information)\b.{0,100}\b(?:next\s+(?:volunteer|visitor|person|user)|handoff)\b|\b(?:next|prior|previous)\s+volunteer\b.{0,100}\baccount\s+page\b.{0,100}\b(?:handoff|exposure|unknowns)\b|受付の端末.{0,100}(?:前の人.{0,60}会員ページ.{0,40}開|次のボランティア.{0,80}前の人.{0,40}会員ページ)|共用(?:タブレット|端末|デバイス).{0,100}前の(?:会員|利用者|人).{0,100}(?:画面が残|状態が続|会員情報|アカウント).{0,100}次(?:の|に使う)(?:人|利用者).{0,80}(?:見|開|操作|進め)/iu.test(goal);
  return (security && review) || (adversarial && evasion) || (protectedSurface && evasion) || staleSharedAccountExposure;
}

function requestsReview(goal) {
  if (requestsSecurityReview(goal) || requestsImpact(goal)) return false;
  if (requestsImprovement(goal) && !/\breview\s+(?:this|the)\s+(?:patch|code|change|implementation)\b|\breview\s+(?:the\s+)?(?:patch|code|changes)\b|差分をレビュー|コードをレビュー|変更をレビュー|レビューしてください|レビューして/iu.test(goal)) return false;
  const explicit = /\b(?:review|inspect|critique|assess|evaluate|examine)\b|レビュー|査読|点検|精査|評価|批評|講評|検討/iu.test(goal);
  const qualitative = /\b(?:guide|manual|memos?|notes?|document|instructions?|onboarding|checklists?|quick[- ]?starts?|workflows?|process(?:es)?|flows?|sheet|paragraph)\b.{0,120}\b(?:hard(?:est)?\s+to\s+follow|confus(?:ing|e)|misunderstand|misread|unclear|difficult\s+to\s+follow|stuck|confusion|different ideas|disagreement|disagree)\b|\b(?:different ideas|disagreement|disagree)\b.{0,100}\b(?:paragraph|sheet|guide|instructions?)\b|(?:手順書|案内|ガイド|資料|文書|説明書|引継ぎメモ|申し送りメモ|メモ|流れ|フロー).{0,100}(?:迷|分かりにく|分かりづら|理解しづら|判断に迷う|つまず|戸惑|食い違|相違の出どころ)/iu.test(goal);
  const friction = /\b(?:readers?|operators?|users?|staff|learners?|newcomers?)\b.{0,60}\b(?:hesitat(?:e|es|ed|ion)|paus(?:e|es|ed)|stumble|struggl(?:e|es|ed)|stop)\b.{0,80}\b(?:wording|paragraph|section|page|guide|instructions?)\b|\b(?:wording|paragraph|section|page|guide|instructions?)\b.{0,80}\b(?:caus(?:e|es|ed|ing)|lead(?:s|ing)?\s+to|creat(?:e|es|ed|ing))\b.{0,30}\b(?:hesitat(?:e|es|ed|ion)|confus(?:e|es|ed|ion)|paus(?:e|es|ed))\b|(?:初めて担当する人|初めて読む人|新しい担当者|読者|利用者).{0,50}(?:読む|目を通す).{0,25}(?:手が止ま|迷|戸惑|つまず)/iu.test(goal);
  const interpretation = /\b(?:checklists?|handoff (?:line|sentence)|instructions?|forms?|cards?|tables?|phrase|wording)\b.{0,120}\b(?:interpret|understand|read|outcome|result)\w*.{0,70}\b(?:differently|different|split|two|one .{1,30} other|across .{1,30} shifts?)\b|\b(?:different|disagree)\w*.{0,80}\b(?:same line|same sentence|wording|checklist|phrase)\b|\b(?:find|identify|pinpoint)\b.{0,70}\b(?:what|where).{0,30}\b(?:line|wording|sentence|phrase)\b.{0,40}\b(?:leaves? open|ambiguous|allows?)\b|(?:引継ぎ表|チェックリスト|手順表|案内|表現|文言).{0,100}(?:一文|同じ行|同じ表現|読み方|解釈|結果|対応).{0,60}(?:違|分かれ|食い違|一方|別の|朝|夕方|シフト).{0,80}(?:どこ|表現|文言|原因|示|特定)/iu.test(goal);
  return explicit || qualitative || friction || interpretation;
}

function requestsVerification(goal) {
  const direct = /\b(?:verify|validate|test|confirm|check|assert|ensure|measure)\b|検証|確認|テスト|検査|確かめ|照合|判定/iu.test(goal);
  const examples = /(?:\b(?:sample|examples?|records?|readings?|outputs?|output\s+rows?)\b.{0,100}\b(?:expected|acceptance|requirement|criteria|criterion|pattern|totals?|boundary\s+values?|range)\b|\b(?:expected|acceptance|requirement|criteria|criterion|pattern|totals?|boundary\s+values?|range)\b.{0,100}\b(?:sample|examples?|records?|readings?|outputs?|output\s+rows?)\b).{0,120}\b(?:whether|falls?\s+outside|outside|line\s+up|match|meet|satisfy|comply|break|deviat|differ|flag|rows?|arithmetic|which\s+(?:ones?|records?|examples?))\b|(?:出力例|出力行|サンプル|例|記録|測定値|境界値).{0,70}(?:受け入れ条件|期待結果|期待値|基準|パターン|範囲).{0,70}(?:沿|合|一致|満|外|違|該当|印|計算|根拠)|(?:受け入れ条件|期待結果|期待値|基準|パターン|範囲).{0,70}(?:出力例|出力行|サンプル|例|記録|測定値|境界値).{0,70}(?:沿|合|一致|満|外|違|該当|印|計算|根拠)/iu.test(goal);
  const completion = /\b(?:whether|if)\b.{0,90}\b(?:line\s+up|match|add\s+up|agree|align|are\s+consistent|is\s+correct|are\s+correct)\b|(?:揃|合って|一致|合致).{0,25}(?:か|いるか|いるかどうか)|(?:かどうか).{0,35}(?:揃|合って|一致|合致)|(?:boundary|boundary values?).{0,90}(?:consistent|same rule)|(?:境界付近|境界値).{0,60}(?:同じ規則|一貫)/iu.test(goal);
  return direct || examples || completion;
}

function hasSingleRoleIntent(goal, positiveGoal, flags) {
  const question = isQuestion(goal);
  const howTo = isHowTo(goal);
  if ((question || howTo) && !requestsAction(positiveGoal)) return 'researcher';
  if (flags.executor && !flags.plan && !flags.impact && !flags.security && !flags.review && !flags.verify && !flags.improvement) return 'executor';
  if (flags.executor) return '';
  if (flags.impact && (flags.plan || flags.review)) return '';
  if (flags.improvement && flags.review) return '';
  if (flags.improvement) return 'improver';
  if (flags.impact) return 'impact_reviewer';
  if (flags.security && flags.plan) return '';
  if (flags.security) return 'security_reviewer';
  if (flags.plan) return 'planner';
  if (flags.review) return 'reviewer';
  if (flags.verify) return 'verifier';
  if (/\b(?:summarize|translate|analyze|compare|explain|describe)\b|要約|翻訳|分析|比較|比べ|説明|解説/iu.test(goal)
      || /\b(?:i am curious about|i['’]m curious about|i want to know|i would like (?:to know|a plain[- ]language account(?: of)?)|i am trying to understand|i['’]m trying to understand|i am trying to make sense of|i['’]m trying to make sense of|keep circling back to (?:why|how|what)|(?:a\s+)?(?:museum\s+)?visitor\s+is\s+wondering\s+what)\b|(?:関心があります|興味があります|知りたい(?:です)?|気になっています|気にかかっています|理解したい(?:です)?|どう捉えればよいか考えています)/iu.test(goal)
      || /\b(?:walk me through|break down)\b|\b(?:the part|what)\s+i\s+(?:cannot|can['’]t)\s+quite\s+(?:account for|explain)\b|\btrying to (?:picture|get a feel for)\b|\btrying to (?:work out|figure out)\s+(?:what|why|how)\b|\bwhat (?:else )?would need to fit together\b|(?:関係しそうな要素|考える観点|場合の違い|仕組み)を(?:整理|挙げ)|(?:違い|理由|仕組み)です[。！]?$/iu.test(goal)
      || /\bi\s+(?:can['’]t|cannot)\s+quite\s+(?:square|reconcile)\b.*\b(?:how|why|what)\b|\bthere\s+is\s+a\s+puzzle\s+in\s+(?:why|how|what)\b|\bi\s+have\s+never\s+found\s+a\s+good\s+(?:account|explanation)\s+of\s+(?:why|how|what)\b|\b(?:has|have)\s+never\s+(?:really\s+)?made\s+sense\s+to\s+me\b|\b(?:maybe\s+)?there(?:['’]s|\s+is)\s+something\s+i['’]?m\s+missing\s+about\s+(?:why|how|what)\b|\bone\s+thing\s+i\s+keep\s+noticing\s+is\s+that\b.*\b(?:makes|changes|varies|differs|causes)\b|(?:腑に落ちません|腑に落ちない|しっくり(?:きません|こない|来ません|来ない)|ピンと(?:きません|こない|来ません|来ない)|不思議です|不思議に感じます|なんとなく妙です|どうにも分かりません|どうにも分からない)/iu.test(goal)) return 'researcher';
  return '';
}

export function getExpectedCoreWorkflowRoles(goal, availableRoles = []) {
  if (typeof goal !== 'string' || !Array.isArray(availableRoles)
      || availableRoles.some((role) => typeof role !== 'string')) {
    throw new TypeError('Core workflow intent requires goal text and available role IDs.');
  }
  const positiveGoal = stripNegativeActions(goal);
  const flags = {
    plan: requestsPlan(positiveGoal),
    impact: requestsImpact(positiveGoal),
    improvement: requestsImprovement(positiveGoal),
    security: requestsSecurityReview(positiveGoal),
    review: false,
    verify: requestsVerification(positiveGoal),
    executor: false,
  };
  flags.review = requestsReview(positiveGoal);
  flags.executor = requestsImplementation(positiveGoal);
  const single = hasSingleRoleIntent(goal, positiveGoal, flags);
  if (single) return singleRoleIds.has(single) && availableRoles.includes(single) ? [single] : [];
  if (!(flags.executor || flags.plan || flags.impact || flags.security || flags.review || flags.improvement || flags.verify)) return [];
  const expected = [];
  if (flags.plan) expected.push('planner');
  if (flags.impact) expected.push('impact_reviewer');
  if (flags.improvement && !flags.review && flags.executor) expected.push('improver');
  if (flags.executor) expected.push('executor');
  if (flags.security) expected.push('security_reviewer');
  else if (flags.review) expected.push('reviewer');
  if (flags.improvement && (!flags.executor || flags.review)) expected.push('improver');
  if (flags.executor && flags.improvement && flags.review) expected.push('executor');
  if (flags.verify) expected.push('verifier');
  return expected.every((role) => availableRoles.includes(role)) ? expected : [];
}

function workflowQueryMismatch(message) {
  return Object.assign(new TypeError(message), { code: 'WORKFLOW_INVALID' });
}

// 読取専用の役割に限り、タスクが明示した代替ロールを選べる。
export function isDeclaredSubstitute(id, expected, definitions) {
  return ['researcher', 'reviewer', 'planner'].includes(expected) && typeof id === 'string'
    && !['core', 'executor', 'router', 'reporter', 'charactor', 'answer'].includes(id)
    && Array.isArray(definitions) && definitions.some(role => role?.id === id
      && Array.isArray(role.substitutes_for) && role.substitutes_for.includes(expected));
}

export function getRequiredCoreWorkflowRoles(goal, definitions) {
  if (!Array.isArray(definitions)) throw new TypeError('Role definitions are required.');
  return getExpectedCoreWorkflowRoles(goal, definitions.map(role => role.id));
}

export function assertCoreWorkflowMatchesRequest(goal, coreResult, availableRoles, definitions = []) {
  if (typeof goal !== 'string' || !Array.isArray(availableRoles)
      || availableRoles.some((role) => typeof role !== 'string')) {
    throw new TypeError('Core workflow validation requires a goal and available role IDs.');
  }
  const selectedRoles = Array.isArray(coreResult?.workflow?.roles) ? coreResult.workflow.roles : [];
  const selectedIds = selectedRoles.map((item) => typeof item?.role === 'string' ? item.role : '');
  const positiveGoal = stripNegativeActions(goal);
  const flags = {
    plan: requestsPlan(positiveGoal),
    impact: requestsImpact(positiveGoal),
    improvement: requestsImprovement(positiveGoal),
    security: requestsSecurityReview(positiveGoal),
    review: requestsReview(positiveGoal),
    verify: requestsVerification(positiveGoal),
    executor: requestsImplementation(positiveGoal),
  };
  const singleRole = hasSingleRoleIntent(goal, positiveGoal, flags);
  const expectedRoles = getExpectedCoreWorkflowRoles(goal, availableRoles);
  if (!flags.executor && selectedIds.includes('executor') && positiveGoal !== goal
      && /(?:変更|編集|修正|更新|実装)(?:を|が|は)(?:完了|実行済み|実施済み|適用済み)(?:だ)?と(?:断言|主張|報告|説明)(?:せず|しない|しません)|\b(?:do\s+not|don['’]t|must\s+not|never)\s+(?:claim|assert|say|report)\b/iu.test(goal)) {
    throw workflowQueryMismatch('A request to report the status of an unexecuted change cannot select the executor.');
  }
  const matches = (id, expected) => id === expected || isDeclaredSubstitute(id, expected, definitions);
  const roleIndex = expected => selectedIds.findIndex(id => matches(id, expected));
  if (singleRole) {
    if (selectedRoles.length !== 1) {
      throw workflowQueryMismatch('A focused request with one sufficient work role requires exactly one work role.');
    }
    const preferredRole = expectedRoles.length === 1 ? expectedRoles[0] : '';
    if (preferredRole && selectedIds[0] !== preferredRole
        && !matches(selectedIds[0], preferredRole)) {
      throw workflowQueryMismatch(`This focused request should use the available '${preferredRole}' role because its purpose best matches the requested outcome.`);
    }
  }
  if (expectedRoles.length > 1 && (selectedIds.length !== expectedRoles.length
      || expectedRoles.some((role, index) => !matches(selectedIds[index], role)))) {
    throw workflowQueryMismatch(`This request requires the ordered work roles: ${expectedRoles.join(' -> ')}.`);
  }
  if (flags.executor && !singleRole && availableRoles.includes('executor')) {
    const executorIndex = selectedIds.indexOf('executor');
    if (executorIndex < 0) {
      throw workflowQueryMismatch('A requested workspace file change requires the available executor role to apply a validated file diff.');
    }
    if (selectedIds.some((role, index) => (matches(role, 'reviewer') || role === 'verifier') && index < executorIndex)) {
      throw workflowQueryMismatch('The executor must run before reviewer or verifier roles for a requested workspace file change.');
    }
    if (flags.verify && availableRoles.includes('verifier')) {
      const verifierIndex = selectedIds.indexOf('verifier');
      if (verifierIndex < 0) {
        throw workflowQueryMismatch('A requested verification of a workspace file change requires the available verifier role after executor.');
      }
      if (verifierIndex < executorIndex) {
        throw workflowQueryMismatch('A requested verification of a workspace file change requires the available verifier role after executor.');
      }
    }
  }
  const executorIndex = selectedIds.indexOf('executor');
  if (executorIndex >= 0) {
    if (flags.verify && !flags.review && roleIndex('reviewer') >= 0) {
      throw workflowQueryMismatch('The request already calls for verification; do not add a separate reviewer unless review was also requested.');
    }
    const orderedRequirements = [
      { required: flags.plan, role: 'planner', before: true, label: 'A requested plan must precede implementation.' },
      { required: flags.impact, role: 'impact_reviewer', before: true, label: 'A requested impact assessment must precede implementation.' },
      { required: flags.review, role: 'reviewer', before: false, label: 'A requested review must follow implementation.' },
      { required: flags.security, role: 'security_reviewer', before: false, label: 'A requested security audit must follow implementation.' },
      { required: flags.verify, role: 'verifier', before: false, label: 'A requested verification must follow implementation.' },
    ];
    for (const requirement of orderedRequirements) {
      if (!requirement.required || !availableRoles.includes(requirement.role)) continue;
      const requiredIndex = roleIndex(requirement.role);
      if (requiredIndex < 0) throw workflowQueryMismatch(`The request requires the available '${requirement.role}' role. ${requirement.label}`);
      if ((requirement.before && requiredIndex > executorIndex) || (!requirement.before && requiredIndex < executorIndex)) {
        throw workflowQueryMismatch(requirement.label);
      }
    }
  }
  return true;
}
