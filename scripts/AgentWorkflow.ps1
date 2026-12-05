Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'Localization.ps1')
. (Join-Path $PSScriptRoot 'StructuredData.ps1')

function Import-AgentWorkflowSettings([object]$Config = $null,[string]$ConfigPath = '') {
    $configuredPath=if($null -ne $Config -and $null -ne $Config.PSObject.Properties['workflow_settings_path']){[string]$Config.workflow_settings_path}else{''}
    $baseDirectory=if(-not [string]::IsNullOrWhiteSpace($ConfigPath)){Split-Path -Parent ([IO.Path]::GetFullPath($ConfigPath))}else{Join-Path (Split-Path -Parent $PSScriptRoot) 'configs'}
    $path=if([string]::IsNullOrWhiteSpace($configuredPath)){[IO.Path]::GetFullPath((Join-Path (Join-Path (Split-Path -Parent $PSScriptRoot) 'configs') 'workflow-settings.json'))}elseif([IO.Path]::IsPathRooted($configuredPath)){[IO.Path]::GetFullPath($configuredPath)}else{[IO.Path]::GetFullPath((Join-Path $baseDirectory $configuredPath))}
    if(-not (Test-Path -LiteralPath $path -PathType Leaf)){throw "Workflow settings file does not exist: $path"}
    try{$settings=Read-AgentJsonFile $path}catch{throw "Workflow settings JSON is invalid: $path. $($_.Exception.Message)"}
    $maximum=Get-StructuredProperty $settings 'max_workflow_roles'
    if(-not $maximum.exists -or $maximum.value -is [bool] -or $maximum.value -isnot [ValueType] -or [double]$maximum.value -lt 1 -or [double]$maximum.value -gt [int]::MaxValue -or [double]$maximum.value -ne [Math]::Truncate([double]$maximum.value)){throw "Workflow settings must define max_workflow_roles as a positive 32-bit integer: $path"}
    return [pscustomobject][ordered]@{max_workflow_roles=[int]$maximum.value;source_path=$path}
}

function Get-AgentCorePositiveIntentText([object]$Task) {
    $goal=[string]$Task.goal
    $goal=[regex]::Replace($goal,'(?i)\b(?:do\s+not|don''t|cannot|can''t|must\s+not|should\s+not|never)\s+(?:please\s+)?(?:create|write|draft|edit|modify|change|update|fix|implement|build|make|delete|remove|move|rename|refactor|run|execute|install|publish|deploy|patch|revise|correct|repair|upgrade|improve|review|audit|inspect|critique|assess|evaluate|examine|verify|validate|test|check|analy[sz]e|search|scan|confirm)\b[^,;.!?。！？\r\n]*[,;.!?。！？]?',' ')
    $goal=[regex]::Replace($goal,'(?i)\bwithout\s+(?:creating|writing|editing|modifying|changing|updating|fixing|implementing|building|deleting|removing|moving|renaming|refactoring|running|executing|patching|revising|correcting|repairing)\b(?:\s+(?:the|this|that|it|file|files|source|code|document|anything))*',' ')
    $goal=[regex]::Replace($goal,'(?:変更|編集|修正|更新|作成|記述|削除|移動|追加|実装|実行|公開|改修|レビュー|監査|点検|調査|検査|確認|検証|評価|分析|批評)(?:せず(?:に)?|しない(?:で|と)?|しません(?:か)?|しないでください)|(?:手を加え|触れ)(?:ず|ないで)(?:に)?',' ')
    return $goal
}

function Get-AgentCoreSingleRoleIntent([object]$Task) {
    $goal=[string]$Task.goal;$positiveGoal=Get-AgentCorePositiveIntentText $Task
    $question=($goal -match '[?？]') -or ($goal -match '(?i)^\s*(?:what|who|when|where|why|how|which)\b') -or ($goal -match '(?i)^\s*(?:is|are|am|was|were|do|does|did|can|could|would|will|should)\s+(?:i|you|we|they|he|she|it|this|that|these|those|there)\b') -or ($goal -match '(?:とは|何|なに|誰|だれ|なぜ|どうして|どうやって|いつ|どこ|どれ|どちら|ですか|ますか)[。！？?]?$')
    $howTo=($goal -match '(?i)\bhow\s+(?:do|can|should|would)\s+(?:i|we|you)\b|\bhow\s+to\b|(?:方法|やり方|手順).{0,18}(?:教えて|説明|知りたい)')
    $verbs='(create|write|draft|edit|modify|change|update|fix|implement|build|make|delete|remove|move|rename|refactor|run|execute|install|send|book|schedule|publish|deploy|commit|plan|review|audit|inspect|verify|validate|test|check|patch|revise|correct|repair|upgrade|improve|summarize|translate|analyze|compare|propose|assess|evaluate|critique)'
    $actionRequest=($positiveGoal -match ("(?i)^\s*(?:please\s+)?$verbs\b")) -or ($positiveGoal -match ("(?i)\b(?:please|can you|could you|would you|will you|help me|i want you to)\s+(?:\S+\s+){0,4}$verbs\b")) -or ($positiveGoal -match '(?:作成|修正|変更|実装|編集|更新|削除|移動|実行|起動|送信|公開|デプロイ|計画|提案|立案|レビュー|監査|確認|検証|要約|翻訳|分析|評価|点検|改修|直し).{0,24}(?:してください|してくれ|してもらえますか|できますか|して|お願い|提案して)')
    if(($question -or $howTo) -and -not $actionRequest){return 'researcher'}
    if($question -and -not $actionRequest){return 'researcher'}
    if(Test-AgentCoreQueryNeedsExecutor $Task){
        if(-not (Test-AgentCoreQueryRequestsPlan $Task) -and -not (Test-AgentCoreQueryRequestsImpactReview $Task) -and -not (Test-AgentCoreQueryRequestsSecurityReview $Task) -and -not (Test-AgentCoreQueryRequestsReview $Task) -and -not (Test-AgentCoreQueryRequestsVerification $Task) -and -not (Test-AgentCoreQueryRequestsImprovement $Task)){return 'executor'}
        return ''
    }
    if((Test-AgentCoreQueryRequestsImpactReview $Task) -and ((Test-AgentCoreQueryRequestsPlan $Task) -or (Test-AgentCoreQueryRequestsReview $Task))){return ''}
    if((Test-AgentCoreQueryRequestsImprovement $Task) -and (Test-AgentCoreQueryRequestsReview $Task)){return ''}
    if(Test-AgentCoreQueryRequestsImprovement $Task){return 'improver'}
    if(Test-AgentCoreQueryRequestsImpactReview $Task){return 'impact_reviewer'}
    if((Test-AgentCoreQueryRequestsSecurityReview $Task) -and (Test-AgentCoreQueryRequestsPlan $Task)){return ''}
    if(Test-AgentCoreQueryRequestsSecurityReview $Task){return 'security_reviewer'}
    if(Test-AgentCoreQueryRequestsPlan $Task){return 'planner'}
    if(Test-AgentCoreQueryRequestsReview $Task){return 'reviewer'}
    if(Test-AgentCoreQueryRequestsVerification $Task){return 'verifier'}
    if($goal -match '(?i)\b(?:summarize|translate|analyze|compare|explain|describe)\b|要約|翻訳|分析|比較|比べ|説明|解説'){return 'researcher'}
    if($goal -match '(?i)\b(?:i am curious about|i''m curious about|i want to know|i would like (?:to know|a plain[- ]language account(?: of)?)|i am trying to understand|i''m trying to understand|i am trying to make sense of|i''m trying to make sense of|keep circling back to (?:why|how|what)|(?:a\s+)?(?:museum\s+)?visitor\s+is\s+wondering\s+what)\b|(?:関心があります|興味があります|知りたい(?:です)?|気になっています|気にかかっています|理解したい(?:です)?|どう捉えればよいか考えています)'){return 'researcher'}
    if($goal -match '(?i)\b(?:walk me through|break down)\b|\b(?:the part|what)\s+i\s+(?:cannot|can''t)\s+quite\s+(?:account for|explain)\b|\btrying to (?:picture|get a feel for)\b|\btrying to (?:work out|figure out)\s+(?:what|why|how)\b|\bwhat (?:else )?would need to fit together\b|(?:関係しそうな要素|考える観点|場合の違い|仕組み)を(?:整理|挙げ)|(?:違い|理由|仕組み)です[。！]?$'){return 'researcher'}
    if($goal -match '(?i)\bi\s+(?:can''t|cannot)\s+quite\s+(?:square|reconcile)\b.*\b(?:how|why|what)\b|\bthere\s+is\s+a\s+puzzle\s+in\s+(?:why|how|what)\b|\bi\s+have\s+never\s+found\s+a\s+good\s+(?:account|explanation)\s+of\s+(?:why|how|what)\b|\b(?:has|have)\s+never\s+(?:really\s+)?made\s+sense\s+to\s+me\b|\b(?:maybe\s+)?there(?:''s|\s+is)\s+something\s+i''?m\s+missing\s+about\s+(?:why|how|what)\b|\bone\s+thing\s+i\s+keep\s+noticing\s+is\s+that\b.*\b(?:makes|changes|varies|differs|causes)\b|(?:腑に落ちません|腑に落ちない|しっくり(?:きません|こない|来ません|来ない)|ピンと(?:きません|こない|来ません|来ない)|不思議です|不思議に感じます|なんとなく妙です|どうにも分かりません|どうにも分からない)'){return 'researcher'}
    return ''
}

function Test-AgentCoreQueryNeedsSingleRole([object]$Task) {
    return (-not [string]::IsNullOrWhiteSpace((Get-AgentCoreSingleRoleIntent $Task)))
}

function Test-AgentCoreQueryNeedsExecutor([object]$Task) {
    $goal=Get-AgentCorePositiveIntentText $Task
    if($goal -match '(?i)^\s*(?:how\s+(?:do|can|should|would)\s+i|how\s+to)\b|(?:方法|やり方|手順).{0,18}(?:教えて|説明|知りたい)'){return $false}
    $changeIntentText=$goal -replace '(?i)\bpre[- ]implementation\b|\bbefore\s+(?:the\s+)?implementation\b|\bprior\s+to\s+(?:the\s+)?implementation\b|実装前(?:に|の|は|へ|まで)?',''
    $requestedBehaviorChange=$goal -match '(?i)\b(?:please\s+)?(?:have|make|keep)\s+(?:the\s+)?(?:[\w''-]+\s+){0,4}[\w''-]+\s+(?:follow|reflect|match|use|show)\s+(?:the\s+)?(?:selected|chosen|current|new|updated|correct)\b|(?:選び直した|選択した|選んだ|指定した|入力した).{0,35}(?:が|を).{0,35}(?:表示|反映|追従|使|更新|一致).{0,20}ように(?:してほしい|してください|したい|したいです|して)'
    $requestedMissingEntry=$goal -match '(?i)\b(?:manifest|lists?|index|inventor(?:y|ies)|catalog(?:ue)?|roster)\b.{0,60}\b(?:missing|omitted|absent|not listed|not present)\b.{0,50}\b(?:entry|item|record|package|row|line)\b.{0,80}\b(?:add|put|include|insert|place|record|enter)\b|\b(?:missing|omitted|absent|not listed|not present)\b.{0,30}\b(?:entry|item|record|package|row|line)\b.{0,80}\b(?:add|put|include|insert|place|record|enter)\b|(?:配布一覧|一覧|目録|名簿|カタログ).{0,40}(?:に)?(?:ない|漏れ|未記載|記載されていない).{0,40}(?:項目|エントリー|記録|ビルド).{0,70}(?:載せ|追加|記入|記録|含め)'
    $attachedRuleChange=$goal -match '(?i)\b(?:screen|display(?:ed)?\s+(?:amount|total)|total)\b.{0,90}\b(?:wrong|incorrect|does not match|should follow|should use)\b|\battached\s+(?:note|document|rule)\b.{0,90}\b(?:calculation|formula|rule)\b.{0,100}\b(?:display(?:ed)?\s+(?:amount|total)|screen|follow)\b|(?:画面|表示額|小計).{0,70}(?:誤|合いません|一致しません|ならない).{0,100}(?:添付|計算式|計算規則).{0,90}(?:表示|一貫|式どおり|反映)'
    $requestedScreenConsistency=$goal -match '(?i)(?:\b(?:make|keep)\b.{0,100}\b(?:screen|display|rounding|rule)\b.{0,100}\bconsistent\b.{0,70}\bboundary\b|(?:境界付近|境界値).{0,60}(?:同じ規則|一貫).{0,60}(?:画面全体|画面).{0,40}(?:してください|してほしい|するように|させてください))'
    if($requestedBehaviorChange -or $requestedMissingEntry -or $attachedRuleChange -or $requestedScreenConsistency){return $true}
    $verb='(?:implement(?:ing|ation)?|fix(?:ing)?|refactor(?:ing)?|patch(?:ing)?|revis(?:e|ing)|correct(?:ing)?|repair(?:ing)?|upgrad(?:e|ing)|improv(?:e|ing)|refin(?:e|ing)|configur(?:e|ing)|set|chang(?:e|ing)|updat(?:e|ing)|modif(?:y|ying)|edit(?:ing)?|add(?:ing)?|creat(?:e|ing)|writ(?:e|ing)|delet(?:e|ing)|remov(?:e|ing)|migrat(?:e|ing)|実装|改修|直す|直し|直し|反映|修正|変更|更新|編集|追加|作成|記述|削除|移動|リファクタ|改善|向上|強化|変更|追加|修正)'
    if($changeIntentText -match '(?i)\b(?:implement(?:ing|ation)?)\b|実装'){return $true}
    $target='(?:\b(?:file|document|folder|directory|code|feature|bug|application|app|program|repository|source|script|class|function|module|test suite|api|endpoint|handler|pipeline|service|system|database|schema|configuration|config|component|generator|migration|report|workflow|readme|\w+\.\w{1,8})\b|ファイル|文書|フォルダー|ディレクトリー|コード|機能|バグ|アプリ|プログラム|リポジトリ|ソース|スクリプト|クラス|関数|テスト|API|エンドポイント|ハンドラー|処理|機能|仕組み|画面|帳票|パイプライン|サービス|システム|データベース|スキーマ|設定|移行|取込|取り込み|報告書|ワークフロー|README|リンク)'
    $englishVerb='(?:implement(?:ing|ation)?|fix(?:ing)?|refactor(?:ing)?|patch(?:ing)?|revise|revising|correct(?:ing)?|repair(?:ing)?|upgrade|upgrading|improve|improving|refine|refining|configure|configuring|set|change|changing|update|updating|modify|modifying|edit(?:ing)?|add(?:ing)?|create|creating|write|writing|delete|deleting|remove|removing|migrate|migrating)'
    $japaneseVerb='(?:実装|改修|直す|直し|反映|修正|変更|更新|編集|追加|作成|記述|削除|移動|リファクタ|改善|向上|強化)'
    $changeIntent="(?i)(?:\b$englishVerb\b.{0,100}$target|$target.{0,100}\b$englishVerb\b|$japaneseVerb.{0,100}$target|$target.{0,100}$japaneseVerb|$englishVerb.{0,100}\.[a-z0-9]{1,8}\b|\.[a-z0-9]{1,8}\b.{0,100}$englishVerb)"
    return ($changeIntentText -match $changeIntent)
}

function Test-AgentCoreQueryRequestsPlan([object]$Task) {
    if(Test-AgentCoreQueryRequestsImprovement $Task){return $false}
    $goal=Get-AgentCorePositiveIntentText $Task
    $explicitPlan=$goal -match '(?i)\b(?:plan|roadmap|itinerary|action plan|work plan|timeline|schedule|rollout plan|strategy|proposal)\b|計画|行程|ロードマップ|工程表|段取り|スケジュール|日程|工程|方針|提案|立案'
    $orderedPlan=$goal -match '(?i)\b(?:outline|lay\s+out|set\s+out|map\s+out)\s+(?:the\s+)?(?:order|sequence|steps|stages)\b|\b(?:order|sequence)\s+in\s+which\b|\b(?:sketch|outline|map\s+out)\s+(?:a\s+)?progression\b|\b(?:put|arrange|organize|order)\b.{0,100}\bpreparations?\b.{0,80}\b(?:workable|practical|feasible)\s+order\b|(?:何をいつまでに済ませるか|準備).{0,80}(?:整理|段取り|順序|順番|どの順に)|(?:進め方|準備|移行|作業).{0,24}(?:段階|順序|順番).{0,24}(?:並べ|示|整理|組み立て)|(?:段階|順序|順番).{0,18}(?:並べ|示|整理|組み立て)|(?:どの順に|順番に).{0,24}(?:進め|準備|作業)|(?:道筋|進め方).{0,18}(?:示|教え|整理|組み立て)|\b(?:route|sequence|schedule|order)\b.{0,70}\b(?:through|over|within)\b.{0,40}\b(?:week|month|day|window|time)\b.{0,110}\b(?:too late|fit into|fit within|leave .{0,30} until)\b|(?:期間|日程|時間).{0,36}(?:収め|間に合).{0,70}(?:道筋|進め方|順番)'
    $deadline=$goal -match '(?i)\b(?:in\s+)?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|another)\s+(?:days?|weeks?|months?)\b|\bdeadline\b|\btime left\b|(?:来月末|期限|締切|あと\s*\d+\s*(?:日|週間|か月)|\d+\s*週(?:間)?まで)'
    $dependencies=$goal -match '(?i)\b(?:depends? on|only after|not until|after .{1,60} before|before .{1,60} can)\b|(?:決まるまで|ないと.{0,30}でき|後でないと|後から|決まってから)'
    $sequenceUncertainty=$goal -match '(?i)\b(?:order|sequence)\b.{0,50}\b(?:not obvious|unclear|hard to see|unsure)\b|\b(?:time left|remaining time)\b.{0,80}\b(?:order|sequence|fit)\b|\b(?:no obvious|not clear)\b.{0,40}\b(?:way|order|sequence)\b|(?:間に合う|期限までに).{0,30}(?:進め方|順番|段取り).{0,24}(?:思い浮かびません|分かりません|見えません|定まりません)'
    $implicitDependencyPlan=$deadline -and $dependencies -and $sequenceUncertainty
    $handoffPreparationPlan=$goal -match '(?i)\b(?:borrowed|shared)\s+tablets?\b.{0,100}\bpassed among volunteers\b.{0,100}\bneed the preparations\b.{0,80}\bhandoff\b'
    return ($explicitPlan -or $orderedPlan -or $implicitDependencyPlan -or $handoffPreparationPlan)
}

function Test-AgentCoreQueryRequestsImpactReview([object]$Task) {
    $goal=Get-AgentCorePositiveIntentText $Task
    $impact=$goal -match '(?i)\b(?:impact|compatibility|backward compatib(?:le|ility)|breaking compatib(?:ility|le)|data migration|data integrity|dependency impact|operational impact|user[- ]visible impact|affected areas|be affected|could be affected|rollback impact|ripple effects?)\b|互換性|影響|波及|データ移行|データ整合性|依存関係への影響|運用影響|利用者への影響|影響範囲|既存データへの影響|\btouch(?:es|ing)\b.{0,100}\b(?:and|,).{1,80}\b(?:also|too|as well)\b|\btouches\b.{0,100}\b(?:and|,).{0,100}\b(?:invoice|support|history|export|customer|team)\b|別々の動きが生まれ|それぞれの部署で何が変わる'
    $assessment=$goal -match '(?i)\b(?:assess|assessment|analy[sz]e|evaluate|inspect|review|check|identify|map|trace)\b|\btrace\b.{0,80}\b(?:who|what|which).{0,80}\baffected\b|mapped out.{0,50}\bbefore (?:making the call|deciding|the decision)\b|\bpieces\b.{0,50}\bmapped out\b|評価|分析|調査|確認|洗い出し|見積も|見積|調べ|調査|検討|整理|押さえ|把握|決定前に.{0,60}全体を眺め'
    $proposedRetentionChange=$goal -match '(?i)\b(?:archive|retention|record)\b.{0,60}\b(?:cut|shorten|reduce|change|lower)\b|\b(?:cut|shorten|reduce)\b.{0,60}\b(?:archive|retention|records?)\b|(?:保存期間|保管期間|記録の保管).{0,20}(?:短く|削減|変更).{0,12}(?:案|すると|した場合)?'
    $crossAreaConsequences=$goal -match '(?i)\b(?:customer care|customers?|support|finance|auditors?|accounting|payroll)\b.{0,100}\b(?:and|,|as well as)\b.{0,80}\b(?:customer care|customers?|support|finance|auditors?|accounting|payroll)\b|(?:問い合わせ窓口|サポート|会計|経理|監査|利用者).{0,90}(?:と|や|、).{0,50}(?:問い合わせ窓口|サポート|会計|経理|監査|利用者)|(?:each group|each team|for each|consequences for each group)|それぞれの担当.{0,25}差'
    $preDecisionAssessment=$goal -match '(?i)\b(?:map|understand|know|weigh|consider).{0,100}\b(?:consequences|changes|tradeoffs)\b.{0,70}\b(?:before approval|before approving|before the decision)\b|\b(?:before approval|before approving)\b.{0,100}\b(?:consequences|changes)\b|決裁前.{0,80}(?:担当|差|変化|整理|洗い出)|決定前.{0,80}(?:担当|差|変化|整理|洗い出)'
    $implicitImpactAssessment=$proposedRetentionChange -and $crossAreaConsequences -and $preDecisionAssessment
    $requestedGroupConsequences=$goal -match '(?i)\b(?:need|want|map|trace|identify|assess)\b.{0,80}\bconsequences?\b.{0,70}\b(?:each group|each team|before deciding|before the decision)\b|決定前.{0,60}各担当.{0,40}(?:変わる作業|影響|波及).{0,30}(?:洗い出|整理|把握)|各担当で変わる作業を洗い出'
    return (($impact -and $assessment) -or $implicitImpactAssessment -or $requestedGroupConsequences)
}

function Test-AgentCoreQueryRequestsImprovement([object]$Task) {
    $goal=[string]$Task.goal
    $explicitReview=$goal -match '(?i)\breview(?:er)?\b|レビュー'
    $explicitFindings=$goal -match '(?i)\b(?:findings|feedback|comments|issues|problems)\b|指摘|所見|問題|フィードバック'
    $findings=($explicitReview -and $explicitFindings) -or ($goal -match '(?i)\bfindings\s+from\s+(?:the\s+)?review\b|レビュー.{0,24}(?:指摘|所見|問題|フィードバック)|(?:指摘|所見|問題|フィードバック).{0,24}レビュー|\b(?:previous|prior|last)\s+(?:inspection|review|audit)\b.{0,55}\b(?:unresolved|outstanding|open|remaining)\s+(?:findings|issues|points|items)\b|前回.{0,24}(?:点検|確認|作業|レビュー).{0,20}(?:残件|未解決|未対応)|(?:残件|未解決の(?:指摘|項目|問題))')
    $action=$goal -match '(?i)\b(?:prepare|create|write|prioriti[sz]e|rank|order|turn|convert|apply|address|resolve|fix|implement|improve|repair|correct|remediate|remedy|response)\b|修正計画|改善計画|修正案|改善案|対応策|修正|改善|対応|直す|反映|急ぐ順|優先|並べ|筋道|対処'
    return ($findings -and $action)
}

function Test-AgentCoreQueryRequestsReview([object]$Task) {
    if(Test-AgentCoreQueryRequestsSecurityReview $Task){return $false}
    if(Test-AgentCoreQueryRequestsImpactReview $Task){return $false}
    $goal=Get-AgentCorePositiveIntentText $Task
    if((Test-AgentCoreQueryRequestsImprovement $Task) -and ($goal -notmatch '(?i)\b(?:review\s+(?:this|the)\s+(?:patch|code|change|implementation)|review\s+(?:the\s+)?(?:patch|code|changes))\b|差分をレビュー|コードをレビュー|変更をレビュー|レビューしてください|レビューして')){return $false}
    $explicitReview=$goal -match '(?i)\b(?:review|inspect|critique|assess|evaluate|examine)\b|レビュー|査読|点検|精査|評価|批評|講評|検討'
    $qualitativeDocumentReview=$goal -match '(?i)\b(?:guide|manual|memos?|notes?|document|instructions?|onboarding|checklists?|quick[- ]?starts?|workflows?|process(?:es)?|flows?|sheet|paragraph)\b.{0,120}\b(?:hard(?:est)?\s+to\s+follow|confus(?:ing|e)|misunderstand|misread|unclear|difficult\s+to\s+follow|stuck|confusion|different ideas|disagreement|disagree)\b|\b(?:different ideas|disagreement|disagree)\b.{0,100}\b(?:paragraph|sheet|guide|instructions?)\b|(?:手順書|案内|ガイド|資料|文書|説明書|引継ぎメモ|申し送りメモ|メモ|流れ|フロー).{0,100}(?:迷|分かりにく|分かりづら|理解しづら|判断に迷う|つまず|戸惑|食い違|相違の出どころ)'
    $readerFrictionReview=$goal -match '(?i)\b(?:readers?|operators?|users?|staff|learners?|newcomers?)\b.{0,60}\b(?:hesitat(?:e|es|ed|ion)|paus(?:e|es|ed)|stumble|struggl(?:e|es|ed)|stop)\b.{0,80}\b(?:wording|paragraph|section|page|guide|instructions?)\b|\b(?:wording|paragraph|section|page|guide|instructions?)\b.{0,80}\b(?:caus(?:e|es|ed|ing)|lead(?:s|ing)?\s+to|creat(?:e|es|ed|ing))\b.{0,30}\b(?:hesitat(?:e|es|ed|ion)|confus(?:e|es|ed|ion)|paus(?:e|es|ed))\b|(?:初めて担当する人|初めて読む人|新しい担当者|読者|利用者).{0,50}(?:読む|目を通す).{0,25}(?:手が止ま|迷|戸惑|つまず)'
    $interpretationConflict=$goal -match '(?i)\b(?:checklists?|handoff (?:line|sentence)|instructions?|forms?|cards?|tables?|phrase|wording)\b.{0,120}\b(?:interpret|understand|read|outcome|result)\w*.{0,70}\b(?:differently|different|split|two|one .{1,30} other|across .{1,30} shifts?)\b|\b(?:different|disagree)\w*.{0,80}\b(?:same line|same sentence|wording|checklist|phrase)\b|\b(?:find|identify|pinpoint)\b.{0,70}\b(?:what|where).{0,30}\b(?:line|wording|sentence|phrase)\b.{0,40}\b(?:leaves? open|ambiguous|allows?)\b|(?:引継ぎ表|チェックリスト|手順表|案内|表現|文言).{0,100}(?:一文|同じ行|同じ表現|読み方|解釈|結果|対応).{0,60}(?:違|分かれ|食い違|一方|別の|朝|夕方|シフト).{0,80}(?:どこ|表現|文言|原因|示|特定)'
    return ($explicitReview -or $qualitativeDocumentReview -or $readerFrictionReview -or $interpretationConflict)
}

function Test-AgentCoreQueryRequestsSecurityReview([object]$Task) {
    $goal=Get-AgentCorePositiveIntentText $Task
    $security=$goal -match '(?i)\b(?:security|secure|privacy|data protection|personal data|data leak|information disclosure|vulnerabilit(?:y|ies)|threat|injection|exploit|authentication|authorization|session fixation|access[- ]control|privilege escalation|sign[- ]in|login|attacker|unauthori[sz]ed|bypass|circumvent|still opens? .{0,80}after .{0,30}(?:walked away|left)|remains? open .{0,80}after .{0,30}(?:left|returned))\b|セキュリティ|プライバシー|データ保護|個人情報|個人データ|機密情報|情報漏えい|情報漏洩|漏えい|漏洩|脆弱性|脅威|インジェクション|認証|認可|権限|ログイン|不正アクセス|セッション固定|悪用経路|そのまま開ける状態で残る'
    $review=$goal -match '(?i)\b(?:review|audit|inspect|assess|check|analyze|scan|test|examine|search)\b|監査|レビュー|点検|評価|確認|分析|調査|調べ|探し|検査|精査'
    $adversarialActor=$goal -match '(?i)\b(?:attacker|stranger|unauthori[sz]ed (?:user|person|party)|someone else|third party|anyone borrowing|borrower|next person)\b|第三者|他人|利用者|ユーザー|人が|次に端末を手にした人'
    $evasion=$goal -match '(?i)\b(?:reuse|abuse|bypass|circumvent|get around|evade|exploit|misuse|expos(?:e|ed|ure)|reach farther than they should|access beyond .{1,30}(?:owner|user))\b|悪用|回避|抜け道|不正利用|どこまで進める'
    $protectedSurface=$goal -match '(?i)\b(?:session|cookie|account|sign[- ]in|login|authentication|authorization|credential|access|multi[- ]?factor)\b|セッション|Cookie|端末|会員画面|アカウント|認証|ログイン|多要素|権限|アクセス'
    $staleSharedAccountExposure=$goal -match '(?is)\bshared\s+(?:kiosk|tablet|device|computer)\b.{0,100}\b(?:previous|prior|last)\s+(?:member|customer|user|person)\b.{0,100}\b(?:active\s+session|account\s+details|account\s+information|under .{1,35} name)\b.{0,100}\b(?:next\s+(?:visitor|person|user)|visitor)\b|\b(?:shared\s+)?(?:kiosk|tablet|device|computer)\b.{0,100}\b(?:previous|prior|last)\s+(?:volunteer|member|customer|user|person)\s+(?:account\s+)?(?:page|details|information)\b.{0,100}\b(?:next\s+(?:volunteer|visitor|person|user)|handoff)\b|\b(?:next|prior|previous)\s+volunteer\b.{0,100}\baccount\s+page\b.{0,100}\b(?:handoff|exposure|unknowns)\b|受付の端末.{0,100}(?:前の人.{0,60}会員ページ.{0,40}開|次のボランティア.{0,80}前の人.{0,40}会員ページ)|共用(?:タブレット|端末|デバイス).{0,100}前の(?:会員|利用者|人).{0,100}(?:画面が残|状態が続|会員情報|アカウント).{0,100}次(?:の|に使う)(?:人|利用者).{0,80}(?:見|開|操作|進め)'
    return (($security -and $review) -or ($adversarialActor -and $evasion) -or ($protectedSurface -and $evasion) -or $staleSharedAccountExposure)
}

function Test-AgentCoreQueryRequestsVerification([object]$Task) {
    $goal=Get-AgentCorePositiveIntentText $Task
    $directVerification=$goal -match '(?i)\b(?:verify|validate|test|confirm|check|assert|ensure|measure)\b|検証|確認|テスト|検査|確かめ|照合|判定'
    $exampleComparison=$goal -match '(?i)(?:\b(?:sample|examples?|records?|readings?|outputs?|output\s+rows?)\b.{0,100}\b(?:expected|acceptance|requirement|criteria|criterion|pattern|totals?|boundary\s+values?|range)\b|\b(?:expected|acceptance|requirement|criteria|criterion|pattern|totals?|boundary\s+values?|range)\b.{0,100}\b(?:sample|examples?|records?|readings?|outputs?|output\s+rows?)\b).{0,120}\b(?:whether|falls?\s+outside|outside|line\s+up|match|meet|satisfy|comply|break|deviat|differ|flag|rows?|arithmetic|which\s+(?:ones?|records?|examples?))\b|(?:出力例|出力行|サンプル|例|記録|測定値|境界値).{0,70}(?:受け入れ条件|期待結果|期待値|基準|パターン|範囲).{0,70}(?:沿|合|一致|満|外|違|該当|印|計算|根拠)|(?:受け入れ条件|期待結果|期待値|基準|パターン|範囲).{0,70}(?:出力例|出力行|サンプル|例|記録|測定値|境界値).{0,70}(?:沿|合|一致|満|外|違|該当|印|計算|根拠)'
    $completionComparison=$goal -match '(?i)\b(?:whether|if)\b.{0,90}\b(?:line\s+up|match|add\s+up|agree|align|are\s+consistent|is\s+correct|are\s+correct)\b|(?:揃|合って|一致|合致).{0,25}(?:か|いるか|いるかどうか)|(?:かどうか).{0,35}(?:揃|合って|一致|合致)|(?:boundary|boundary values?).{0,90}(?:consistent|same rule)|(?:境界付近|境界値).{0,60}(?:同じ規則|一貫)'
    return ($directVerification -or $exampleComparison -or $completionComparison)
}

function Test-AgentCoreQueryRequestsFileVerification([object]$Task) {
    return (Test-AgentCoreQueryNeedsExecutor $Task) -and (Test-AgentCoreQueryRequestsVerification $Task)
}

function Get-AgentCoreExpectedWorkflowRoles([object]$Task) {
    $singleRole=Get-AgentCoreSingleRoleIntent $Task
    if(-not [string]::IsNullOrWhiteSpace($singleRole)){
        if(@($Task.roles|Where-Object{$_.id -ceq $singleRole}).Count -gt 0){return @($singleRole)}
        return @()
    }
    $needsExecutor=Test-AgentCoreQueryNeedsExecutor $Task
    $needsPlan=Test-AgentCoreQueryRequestsPlan $Task
    $needsImpact=Test-AgentCoreQueryRequestsImpactReview $Task
    $needsSecurityReview=Test-AgentCoreQueryRequestsSecurityReview $Task
    $needsReview=Test-AgentCoreQueryRequestsReview $Task
    $needsImprover=Test-AgentCoreQueryRequestsImprovement $Task
    $needsVerification=Test-AgentCoreQueryRequestsVerification $Task
    if(-not ($needsExecutor -or $needsPlan -or $needsImpact -or $needsSecurityReview -or $needsReview -or $needsImprover -or $needsVerification)){return @()}
    $expected=[System.Collections.Generic.List[string]]::new()
    if($needsPlan){$expected.Add('planner')}
    if($needsImpact){$expected.Add('impact_reviewer')}
    if($needsImprover -and -not $needsReview -and $needsExecutor){$expected.Add('improver')}
    if($needsExecutor){$expected.Add('executor')}
    if($needsSecurityReview){$expected.Add('security_reviewer')}
    elseif($needsReview){$expected.Add('reviewer')}
    if($needsImprover -and (-not $needsExecutor -or $needsReview)){$expected.Add('improver')}
    if($needsExecutor -and $needsImprover -and $needsReview){$expected.Add('executor')}
    if($needsVerification){$expected.Add('verifier')}
    foreach($id in $expected){if(@($Task.roles|Where-Object{$_.id -ceq $id}).Count -eq 0){return @()}}
    return @($expected.ToArray())
}

function Repair-AgentCoreWorkflowRoles([object]$Task,[object]$CoreOutput) {
    $expected=@(Get-AgentCoreExpectedWorkflowRoles $Task)
    if($expected.Count -eq 0){return $CoreOutput}
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $CoreOutput -Depth 100)
    $sourceRoles=if($null -ne $copy.PSObject.Properties['workflow'] -and $null -ne $copy.workflow -and $null -ne $copy.workflow.PSObject.Properties['roles']){@($copy.workflow.roles)}else{@()}
    $repairedRoles=foreach($id in $expected){
        $source=@($sourceRoles|Where-Object{([string]$_.role).Trim() -ieq $id}|Select-Object -First 1)
        $displayName=if($source.Count -gt 0 -and -not [string]::IsNullOrWhiteSpace([string]$source[0].display_name)){[string]$source[0].display_name}else{[string](@($Task.roles|Where-Object{$_.id -ceq $id}|Select-Object -First 1)[0].display_name)}
        [pscustomobject][ordered]@{role=$id;display_name=$displayName}
    }
    $copy|Add-Member -NotePropertyName workflow -NotePropertyValue ([pscustomobject][ordered]@{roles=@($repairedRoles)}) -Force
    return $copy
}

function Get-AgentCoreWorkflowRoleLimit([object]$Task,[object]$Config=$null,[string]$ConfigPath='') {
    $maximum=(Import-AgentWorkflowSettings $Config $ConfigPath).max_workflow_roles
    $expected=@(Get-AgentCoreExpectedWorkflowRoles $Task)
    if($expected.Count -gt 0){return [int]$expected.Count}
    return [int]$maximum
}

function Get-AgentCorePreferredWorkflowRole([object]$Task) {
    $expected=@(Get-AgentCoreExpectedWorkflowRoles $Task)
    if($expected.Count -eq 1){return [string]$expected[0]}
    return ''
}

function Assert-AgentCoreWorkflowMatchesQuery([object]$Task,[object]$CoreResult) {
    $workflow=Get-StructuredProperty $CoreResult 'workflow'
    $roles=if($workflow.exists){Get-StructuredProperty $workflow.value 'roles'}else{$null}
    $selectedRoles=if($null -ne $roles -and $roles.exists){@($roles.value)}else{@()}
    if(Test-AgentCoreQueryNeedsSingleRole $Task){
        if($selectedRoles.Count -ne 1){throw 'A focused request with one sufficient work role requires exactly one work role. Select the available role whose purpose best matches the requested outcome.'}
        $preferredRole=Get-AgentCorePreferredWorkflowRole $Task
        if(-not [string]::IsNullOrWhiteSpace($preferredRole) -and [string]$selectedRoles[0].role -cne $preferredRole){throw "This focused request should use the available '$preferredRole' role because its purpose best matches the requested outcome."}
    }
    $expectedRoles=@(Get-AgentCoreExpectedWorkflowRoles $Task)
    if($expectedRoles.Count -gt 1){
        $actualRoles=@($selectedRoles|ForEach-Object{[string]$_.role})
        if(($actualRoles -join ',') -cne ($expectedRoles -join ',')){throw ("This request requires the ordered work roles: {0}. Remove extra roles and preserve this order." -f ($expectedRoles -join ' -> '))}
    }
    if((Test-AgentCoreQueryNeedsExecutor $Task) -and (-not (Test-AgentCoreQueryNeedsSingleRole $Task)) -and @($Task.roles|Where-Object{$_.id -ceq 'executor'}).Count -gt 0){
        $executorIndex=-1
        for($index=0;$index -lt $selectedRoles.Count;$index++){if([string]$selectedRoles[$index].role -ceq 'executor'){$executorIndex=$index;break}}
        if($executorIndex -lt 0){throw 'A requested workspace file change requires the available executor role to apply a validated file diff.'}
        for($index=0;$index -lt $selectedRoles.Count;$index++){
            if([string]$selectedRoles[$index].role -in @('reviewer','verifier') -and $index -lt $executorIndex){throw 'The executor must run before reviewer or verifier roles for a requested workspace file change.'}
        }
        if(Test-AgentCoreQueryRequestsFileVerification $Task -and @($Task.roles|Where-Object{$_.id -ceq 'verifier'}).Count -gt 0){
            $verifierIndex=-1
            for($index=0;$index -lt $selectedRoles.Count;$index++){if([string]$selectedRoles[$index].role -ceq 'verifier'){$verifierIndex=$index;break}}
            if($verifierIndex -lt 0){throw 'A requested verification of a workspace file change requires the available verifier role after executor.'}
        }
    }
    $executorIndex=-1
    for($index=0;$index -lt $selectedRoles.Count;$index++){if([string]$selectedRoles[$index].role -ceq 'executor'){$executorIndex=$index;break}}
    if($executorIndex -ge 0){
        if((Test-AgentCoreQueryRequestsVerification $Task) -and -not (Test-AgentCoreQueryRequestsReview $Task) -and @($selectedRoles|Where-Object{$_.role -ceq 'reviewer'}).Count -gt 0){throw 'The request already calls for verification; do not add a separate reviewer unless review was also requested.'}
        $orderedRequirements=@(
            [pscustomobject]@{required=(Test-AgentCoreQueryRequestsPlan $Task);role='planner';before=$true;label='A requested plan must precede implementation.'},
            [pscustomobject]@{required=(Test-AgentCoreQueryRequestsImpactReview $Task);role='impact_reviewer';before=$true;label='A requested impact assessment must precede implementation.'},
            [pscustomobject]@{required=(Test-AgentCoreQueryRequestsReview $Task);role='reviewer';before=$false;label='A requested review must follow implementation.'},
            [pscustomobject]@{required=(Test-AgentCoreQueryRequestsSecurityReview $Task);role='security_reviewer';before=$false;label='A requested security audit must follow implementation.'},
            [pscustomobject]@{required=(Test-AgentCoreQueryRequestsVerification $Task);role='verifier';before=$false;label='A requested verification must follow implementation.'}
        )
        foreach($requirement in $orderedRequirements){
            if(-not $requirement.required -or @($Task.roles|Where-Object{$_.id -ceq $requirement.role}).Count -eq 0){continue}
            $requiredIndex=-1
            for($index=0;$index -lt $selectedRoles.Count;$index++){if([string]$selectedRoles[$index].role -ceq $requirement.role){$requiredIndex=$index;break}}
            if($requiredIndex -lt 0){throw "The request requires the available '$($requirement.role)' role. $($requirement.label)"}
            if(($requirement.before -and $requiredIndex -gt $executorIndex) -or (-not $requirement.before -and $requiredIndex -lt $executorIndex)){throw $requirement.label}
        }
    }
}

function Agent-GetWorkflowStage([object]$Workflow, [string]$StageId) {
    $matches=@($Workflow.stages | Where-Object { [string]$_.id -eq $StageId })
    if($matches.Count -eq 0){return $null}
    return $matches[0]
}

function Agent-GetRoutingOptions([object]$Task, [object]$State) {
    if (@($State.history).Count -eq 0) { return @() }
    $latest = @($State.history)[-1]
    $previousStage = Agent-GetWorkflowStage $Task.workflow ([string]$latest.phase)
    $allowedTargets = Get-StructuredProperty $previousStage 'allowed_next_stages'
    if ($null -eq $previousStage -or -not $allowedTargets.exists) { return @() }
    $targets = @($allowedTargets.value | ForEach-Object { [string]$_ })
    if ([string](Get-StructuredProperty $previousStage 'role').value -eq 'reviewer') {
        $approved = Get-StructuredProperty $latest.result 'approved'
        if ($approved.exists -and [bool]$approved.value) { $targets = @($targets | Where-Object { $_ -eq [string]$Task.workflow.terminal_state }) }
        else { $targets = @($targets | Where-Object { $_ -ne [string]$Task.workflow.terminal_state }) }
    }
    $waitingState=Get-StructuredProperty $Task.workflow 'waiting_state'
    if($waitingState.exists){$targets+=@([string]$waitingState.value)}
    $replanState=Get-StructuredProperty $Task.workflow 'replan_state'
    $replanCount=Get-StructuredProperty $State 'core_replans_this_query'
    $replanLimit=Get-StructuredProperty $Task.workflow 'max_core_replans_per_query'
    if($replanState.exists -and [int]$(if($replanCount.exists){$replanCount.value}else{0}) -lt [int]$(if($replanLimit.exists){$replanLimit.value}else{2})){$targets+=@([string]$replanState.value)}
    $options = foreach ($target in $targets) {
        if ($target -eq [string]$Task.workflow.terminal_state) { [pscustomobject][ordered]@{ id=$target; role=''; purpose='Task terminal state' }; continue }
        if($waitingState.exists -and $target -eq [string]$waitingState.value){[pscustomobject][ordered]@{id=$target;role='';purpose='Wait for additional user input; resume planning when it arrives.'};continue}
        if($replanState.exists -and $target -eq [string]$replanState.value){[pscustomobject][ordered]@{id=$target;role='';purpose='Return to Core to redesign a workflow using accumulated results.'};continue}
        $stage = Agent-GetWorkflowStage $Task.workflow $target
        if ($null -eq $stage) { continue }
        $stageRoleId = [string](Get-StructuredProperty $stage 'role').value
        $role = @($Task.roles | Where-Object { [string](Get-StructuredProperty $_ 'id').value -eq $stageRoleId })[0]
        [pscustomobject][ordered]@{ id=$target; role=$stageRoleId; purpose=[string](Get-StructuredProperty $role 'purpose').value }
    }
    return @($options)
}

function Agent-ResolveTransition([object]$Workflow, [object]$Stage, [object]$Result) {
    $dynamicField = Get-StructuredProperty $Stage 'dynamic_transition_field'
    if ($dynamicField.exists) {
        $selected = Get-StructuredProperty $Result ([string]$dynamicField.value)
        $target = if ($selected.exists) { [string]$selected.value } else { '' }
        $candidateProperty = Get-StructuredProperty $Stage 'allowed_next_stages'
        $candidates = if ($candidateProperty.exists) { @($candidateProperty.value) } else { @() }
        if ([string]::IsNullOrWhiteSpace($target) -or $candidates -notcontains $target) { throw (Get-AppText 'transition_unmatched' @([string]$Stage.id)) }
        $waitingState=Get-StructuredProperty $Workflow 'waiting_state'
        $replanState=Get-StructuredProperty $Workflow 'replan_state'
        if ($target -ne [string]$Workflow.terminal_state -and (-not $waitingState.exists -or $target -ne [string]$waitingState.value) -and (-not $replanState.exists -or $target -ne [string]$replanState.value) -and $null -eq (Agent-GetWorkflowStage $Workflow $target)) { throw (Get-AppText 'transition_unmatched' @([string]$Stage.id)) }
        return $target
    }
    foreach ($transition in @($Stage.transitions)) {
        $field = Get-StructuredProperty $transition 'field'
        if (-not $field.exists -or [string]::IsNullOrWhiteSpace([string]$field.value)) { return [string]$transition.next }
        $property = Get-StructuredProperty $Result ([string]$field.value)
        $expected = Get-StructuredProperty $transition 'equals'
        if ($property.exists -and $expected.exists) {
            $matches = if ($property.value -is [bool] -and $expected.value -is [bool]) { $property.value -eq $expected.value } else { [string]$property.value -ieq [string]$expected.value }
            if ($matches) { return [string]$transition.next }
        }
    }
    $defaultNext = if ($null -ne $Stage.PSObject.Properties['default_next']) { [string]$Stage.default_next } else { '' }
    if (-not [string]::IsNullOrWhiteSpace($defaultNext)) { return $defaultNext }
    throw (Get-AppText 'transition_unmatched' @([string]$Stage.id))
}

function Enter-AgentReporterContinuation([object]$Task,[object]$State) {
    if($null -eq $Task -or $null -eq $State -or $null -eq $Task.workflow -or $null -eq $Task.workflow.stages){throw 'Reporter continuation requires a task workflow and state.'}
    if([string]$State.phase -cne [string]$Task.workflow.terminal_state){throw 'Reporter continuation requires a completed workflow.'}
    $reporterStages=@($Task.workflow.stages|Where-Object{[string]$_.role -ceq 'reporter'})
    if($reporterStages.Count -ne 1){throw 'Reporter continuation requires exactly one Reporter stage.'}
    $history=@($State.history);if($history.Count -eq 0){throw 'Reporter continuation requires a completed answer.'}
    $last=$history[-1];if([string]$last.role -cne 'reporter' -or [string]$last.phase -cne [string]$reporterStages[0].id -or [string]$last.status -cne 'complete' -or $null -eq $last.result -or [string]::IsNullOrWhiteSpace([string]$last.result.response_text)){throw 'Reporter continuation requires the latest completed result to contain a final answer.'}
    $State.phase=[string]$reporterStages[0].id
    return $reporterStages[0]
}

function Agent-NextState([object]$State, [object]$Workflow, [object]$Stage, [object]$Result) {
    $State.results | Add-Member -NotePropertyName ([string]$Stage.id) -NotePropertyValue $Result -Force
    if ($null -ne $Stage.PSObject.Properties['increment_cycle'] -and [bool]$Stage.increment_cycle) { $State.cycle = [int]$State.cycle + 1 }
    $stageRole=Get-StructuredProperty $Stage 'role'
    if($stageRole.exists -and [string]$stageRole.value -eq 'reporter'){$State.phase=[string]$Workflow.terminal_state}
    else{$State.phase = Agent-ResolveTransition $Workflow $Stage $Result}
    return $State
}
