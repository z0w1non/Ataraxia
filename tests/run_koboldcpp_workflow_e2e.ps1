 [CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$RepositoryRoot,[switch]$ThinkingEnabled,[switch]$FileTask,[switch]$ReviewTask,[switch]$DocumentReviewTask,[switch]$ImproverTask,[switch]$ImproverApplyTask,[switch]$CommandExecutionTask,[ValidateSet('en','ja')][string]$CommandLanguage='en',[ValidateRange(4096,16384)][int]$CommandContextSize=6144,[ValidateRange(512,2048)][int]$CommandMaxTokens=1024,[ValidateRange(0,65535)][int]$ServerPort=0,[switch]$ImplicitInformationTask,[ValidateSet('arithmetic','material_perception')][string]$InformationScenario='arithmetic',[switch]$ComplexTask,[ValidateRange(512,4096)][int]$ComplexMaxTokens=1024,[switch]$SecurityTask,[string]$SecurityBenchmarkCase='',[switch]$AllowIncomplete,[switch]$IntentMatrix,[switch]$ContinueOnIntentMismatch,[ValidateSet('all','hinted','unhinted')][string]$IntentHintMode='all',[string]$IntentBenchmarkFile='core-workflow-benchmark.json',[string]$IntentCase='',[ValidateRange(1,10)][int]$IntentRepetitions=1,[ValidateRange(0,85)][int]$IntentWarmupCount=0,[string]$ModelFile='',[int]$Seed=42,[ValidateRange(0,2)][double]$Temperature=1,[ValidateRange(-1,256)][int]$StartupThreads=-1,[ValidateSet('migration','data_import')][string]$ComplexScenario='migration')
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($RepositoryRoot)
. (Join-Path $PSScriptRoot 'WorkflowE2eSupport.ps1')
$intentBenchmarkFilePath=Resolve-AtaraxiaIntentBenchmarkFilePath $root $IntentBenchmarkFile -RequireExistingFile ([bool]$IntentMatrix)
. (Join-Path $root 'scripts/KoboldCppSettings.ps1')
. (Join-Path $root 'scripts/AgentCore.ps1')

function Assert-KoboldCppE2eReadinessSocketPolicy([Exception]$Error) {
    $baseError=$Error.GetBaseException()
    if($baseError -is [Net.Sockets.SocketException] -and $baseError.SocketErrorCode -eq [Net.Sockets.SocketError]::AccessDenied){throw 'KoboldCpp readiness probe was blocked by local socket permissions.'}
}

function Test-KoboldCppE2eImplicitInformationAnswer([string]$Answer,[ValidateSet('arithmetic','material_perception')][string]$Scenario) {
    if($Scenario -eq 'material_perception'){
        $hasRequestedOutcome=$Answer -match '(?:金属.{0,40}(?:冷たく|ひんやり).{0,24}感じ|(?:冷たく|ひんやり).{0,40}金属)'
        $hasReason=($Answer -match '熱\s*伝導|熱を.{0,24}(?:奪|移動|伝)|手\s*から.{0,24}熱') -and ($Answer -match '木|木材') -and ($Answer -match '同じ\s*温度|室温|温度は同じ') -and ($Answer -match '木\s*.{0,32}(?:ゆっくり|遅|にくい)|木材\s*.{0,24}金属\s*.{0,24}(?:熱|伝)|木\s*.{0,24}より\s*.{0,16}(?:早|速)|金属\s*.{0,20}(?:早|速)く.{0,24}木') -and ($Answer -notmatch '木\s*.{0,16}熱を\s*奪わない')
    }else{
        $hasRequestedOutcome=$Answer -match '(?:2\s*(?:足す|たす|加える|\+|＋)\s*2\s*(?:は|が|=|＝)\s*4|2つと2つ.{0,24}4|2\s*(?:足す|たす|加える)\s*2.{0,12}4)'
        $hasReason=$Answer -match '二つ.{0,24}(?:合わせ|組み合わせ|合計|一緒|統合)|2つ.{0,24}(?:合わせ|組み合わせ|合計|一緒|統合)|(?:合わせ|組み合わせ|合計|統合).{0,24}(?:4|四)|combine(?:s|d)?s+(?:thes+)?twos+(?:quantities|amounts|groups)'
    }
    $processRecap=$Answer -match 'ユーザーは.{0,80}(?:求めていました|質問でした)|モデルは.{0,80}(?:理解しました|把握しました)'
    return [bool]($hasRequestedOutcome -and $hasReason -and -not $processRecap -and $Answer -match '[\p{IsHiragana}\p{IsKatakana}\p{IsCJKUnifiedIdeographs}]')
}

function Remove-KoboldCppE2eExtractionCache([string]$RuntimeRoot,[string]$SessionDirectory,[string]$ExecutablePath,[scriptblock]$ProcessLookup={param($Name)Get-Process -Name $Name -ErrorAction SilentlyContinue},[scriptblock]$RemoveDirectory={param($Path)Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction Stop},[scriptblock]$GetReparsePoints={param($Path)@(Get-ChildItem -LiteralPath $Path -Force -Recurse -ErrorAction Stop|Where-Object{($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0})}) {
    foreach($port in @($ProcessLookup,$RemoveDirectory,$GetReparsePoints)){if($port -isnot [scriptblock]){throw 'E2E cache cleanup requires process, removal, and reparse-point adapters.'}}
    $runtimeFull=[IO.Path]::GetFullPath($RuntimeRoot).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    $sessionFull=[IO.Path]::GetFullPath($SessionDirectory).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    if(-not [string]::Equals([IO.Path]::GetDirectoryName($sessionFull),$runtimeFull,[StringComparison]::OrdinalIgnoreCase)){throw "E2E session must be a direct child of the KoboldCpp runtime directory: $sessionFull"}
    $sessionName=[IO.Path]::GetFileName($sessionFull);if($sessionName -cnotmatch '^e2e-([0-9a-f]{32})$'){throw "E2E cache cleanup refuses a non-synthetic session name: $sessionFull"};$sessionId=$Matches[1]
    if(-not(Test-Path -LiteralPath $sessionFull -PathType Container)){return @()}
    $sessionItem=Get-Item -LiteralPath $sessionFull -Force -ErrorAction Stop;if(($sessionItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'E2E cache cleanup refuses a reparse-point session root.'}
    $ownerMarker=Join-Path $sessionFull '.ataraxia-e2e-owned';if(-not(Test-Path -LiteralPath $ownerMarker -PathType Leaf) -or [IO.File]::ReadAllText($ownerMarker).Trim() -cne $sessionId){throw "E2E cache cleanup requires its matching session ownership marker: $sessionFull"}
    $exeFull=[IO.Path]::GetFullPath($ExecutablePath)
    foreach($candidateProcess in @(& $ProcessLookup ([IO.Path]::GetFileNameWithoutExtension($exeFull)))){$candidatePath=try{[string]$candidateProcess.Path}catch{''};if([string]::IsNullOrWhiteSpace($candidatePath)){throw 'E2E cache cleanup refuses to proceed while a matching process path cannot be verified.'};if([IO.Path]::GetFullPath($candidatePath) -ieq $exeFull){throw 'E2E cache cleanup refuses to run while its KoboldCpp process is active.'}}
    $reparsePoints=@(& $GetReparsePoints $sessionFull);if($reparsePoints.Count -gt 0){throw 'E2E cache cleanup refuses nested reparse points.'}
    $removed=[System.Collections.Generic.List[string]]::new()
    foreach($cache in @(Get-ChildItem -LiteralPath $sessionFull -Directory -Filter '_MEI*' -ErrorAction Stop)){
        if([string]$cache.Name -cnotmatch '^_MEI[0-9]+$'){continue};$cacheFull=[IO.Path]::GetFullPath($cache.FullName)
        if(-not $cacheFull.StartsWith($sessionFull+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw "E2E extraction cache is outside its owned session: $cacheFull"}
        try{& $RemoveDirectory $cacheFull;if(Test-Path -LiteralPath $cacheFull){throw 'Extraction cache directory remains after removal.'};$removed.Add($cacheFull)}catch{Write-Warning "Could not remove stale KoboldCpp extraction cache; keeping it and continuing: $cacheFull"}
    }
    return @($removed.ToArray())
}

function Remove-KoboldCppE2eSyntheticProject([string]$ProjectsRoot,[string]$ProjectDirectory,[scriptblock]$RemoveDirectory={param($Path)Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction Stop},[bool]$ProcessExited=$true,[scriptblock]$GetReparsePoints={param($Path)@(Get-ChildItem -LiteralPath $Path -Force -Recurse -ErrorAction Stop|Where-Object{($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0})}) {
    $projectsFull=[IO.Path]::GetFullPath($ProjectsRoot).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
    $projectFull=[IO.Path]::GetFullPath($ProjectDirectory)
    if(-not $projectFull.StartsWith($projectsFull,[StringComparison]::OrdinalIgnoreCase)){throw "E2E project cleanup target is outside projects/: $projectFull"}
    $projectName=[IO.Path]::GetFileName($projectFull)
    if($projectName -notmatch '^Ataraxia-e2e-[0-9a-f]{32}$'){throw "E2E project cleanup refuses a non-synthetic project name: $projectFull"}
    if(-not(Test-Path -LiteralPath $projectFull -PathType Container)){return $false}
    $item=Get-Item -LiteralPath $projectFull -Force -ErrorAction Stop
    if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "E2E project cleanup refuses a reparse-point root: $projectFull"}
    $ownerMarker=Join-Path $projectFull '.ataraxia-e2e-owned'
    $projectId=$projectName.Substring('Ataraxia-e2e-'.Length)
    if(-not(Test-Path -LiteralPath $ownerMarker -PathType Leaf) -or [IO.File]::ReadAllText($ownerMarker).Trim() -cne $projectId){throw "E2E project cleanup requires its matching ownership marker: $projectFull"}
    if(-not $ProcessExited){throw 'E2E project cleanup refuses a live process.'}
    $reparsePoints=@(& $GetReparsePoints $projectFull)
    if($reparsePoints.Count -gt 0){throw 'E2E project cleanup refuses nested reparse points.'}
    & $RemoveDirectory $projectFull
    if(Test-Path -LiteralPath $projectFull){throw "E2E synthetic project remains after cleanup: $projectFull"}
    return $true
}

function Save-KoboldCppE2eFailureArtifact([string]$RuntimeRoot,$State,[string]$TaskMode,[string]$ModelName,[string]$ModelHash,[string]$KoboldCppVersion,[int]$Seed,$GenerationSettings) {
    if($null -eq $State){return $null}
    $runtimeFull=[IO.Path]::GetFullPath($RuntimeRoot).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
    if(-not(Test-Path -LiteralPath $runtimeFull -PathType Container)){throw "Failure evidence runtime root does not exist: $runtimeFull"}
    $measurementDirectory=Join-Path $runtimeFull 'measurements'
    New-Item -ItemType Directory -Path $measurementDirectory -Force|Out-Null
    $measurementDirectoryFull=[IO.Path]::GetFullPath($measurementDirectory).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
    if(-not $measurementDirectoryFull.StartsWith($runtimeFull,[StringComparison]::OrdinalIgnoreCase)){throw 'Failure evidence directory escaped the configured runtime root.'}
    $entries=@($State.history|Where-Object{$_.status -eq 'complete'})
    $roles=@($entries|ForEach-Object{[string]$_.role})
    $reporter=@($entries|Where-Object{$_.role -ceq 'reporter'}|Select-Object -Last 1)[0]
    $answer=if($null -ne $reporter){[string]$reporter.result.response_text}else{''}
    $roleResults=@(foreach($entry in $entries){[ordered]@{role=[string]$entry.role;status=[string]$entry.status;timestamp=[string]$entry.timestamp;result=$entry.result}})
    $hashLabel=if($ModelHash -match '^[A-Fa-f0-9]{64}$'){$ModelHash.Substring(0,8)}else{'unknown'}
    $fileName='workflow-e2e-failure-{0}-{1}-seed{2}-{3}-{4}.json' -f $TaskMode,$hashLabel,$Seed,[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ'),[guid]::NewGuid().ToString('N')
    $path=Join-Path $measurementDirectoryFull $fileName;$temporaryPath=$path+'.tmp'
    $artifact=[ordered]@{schema_version=1;created_utc=[DateTime]::UtcNow.ToString('o');task_mode=$TaskMode;model_name=$ModelName;model_sha256=$ModelHash;koboldcpp_version=$KoboldCppVersion;seed=$Seed;generation_settings=$GenerationSettings;executed_roles=$roles;final_answer=$answer;role_results=$roleResults}
    try{[IO.File]::WriteAllText($temporaryPath,(ConvertTo-Json -InputObject $artifact -Depth 40),[Text.UTF8Encoding]::new($false));[IO.File]::Move($temporaryPath,$path)}catch{Remove-Item -LiteralPath $temporaryPath -Force -ErrorAction SilentlyContinue;throw "Could not preserve synthetic workflow failure evidence: $($_.Exception.Message)"}
    return $path
}

$settings=Get-Content (Join-Path $root 'configs/koboldcpp-settings.json') -Raw -Encoding UTF8|ConvertFrom-Json
if($ServerPort -gt 0){if($ServerPort -lt 1024){throw 'ServerPort must be 1024 or greater.'};$settings.server.port=$ServerPort;$activeProfile=@($settings.connection_profiles|Where-Object{[string]$_.id -ceq [string]$settings.active_connection_profile_id});if($activeProfile.Count -ne 1){throw 'E2E port override requires exactly one active connection profile.'};$activeProfile[0].port=$ServerPort}
$settings.request_parameters.seed=$Seed
if(-not $ComplexTask){$settings.request_parameters.temperature=$Temperature}
if(-not [string]::IsNullOrWhiteSpace($ModelFile)){if([IO.Path]::GetFileName($ModelFile) -cne $ModelFile){throw 'ModelFile must be a file name in the configured model directory.'};$settings.paths.model_file=$ModelFile}
if($StartupThreads -ge 0){$threadSettings=@($settings.startup_parameters|Where-Object{[string]$_.name -ceq 'threads'});if($threadSettings.Count -ne 1){throw "Expected exactly one KoboldCpp 'threads' startup parameter; found $($threadSettings.Count)."};$threadSettings[0].value=$StartupThreads}
if($CommandExecutionTask){$settings.startup_parameters=@($settings.startup_parameters)+@([pscustomobject]@{name='highpriority'})}
$exe=Join-Path $root $settings.paths.executable
$model=Join-Path (Join-Path $root $settings.paths.model_directory) $settings.paths.model_file
$endpoint="http://$($settings.server.host):$($settings.server.port)"
$taskModeCount=[int]$FileTask.IsPresent+[int]$ReviewTask.IsPresent+[int]$DocumentReviewTask.IsPresent+[int]$ImproverTask.IsPresent+[int]$ImproverApplyTask.IsPresent+[int]$CommandExecutionTask.IsPresent+[int]$ImplicitInformationTask.IsPresent+[int]$ComplexTask.IsPresent+[int]$SecurityTask.IsPresent
if($taskModeCount -gt 1){throw 'FileTask, ReviewTask, DocumentReviewTask, ImproverTask, ImproverApplyTask, CommandExecutionTask, ImplicitInformationTask, ComplexTask, and SecurityTask are mutually exclusive.'}
if($SecurityTask -and [string]::IsNullOrWhiteSpace($SecurityBenchmarkCase)){throw 'SecurityTask requires SecurityBenchmarkCase.'}
if(-not $SecurityTask -and -not [string]::IsNullOrWhiteSpace($SecurityBenchmarkCase)){throw 'SecurityBenchmarkCase requires SecurityTask.'}
if($SecurityTask -and ($IntentMatrix -or $FileTask -or $ReviewTask -or $DocumentReviewTask -or $ImplicitInformationTask -or $ComplexTask)){throw 'SecurityTask cannot be combined with another E2E mode.'}
if(($ImproverTask -or $ImproverApplyTask) -and $IntentMatrix){throw 'ImproverTask modes cannot be combined with IntentMatrix.'}
if($CommandExecutionTask -and $IntentMatrix){throw 'CommandExecutionTask cannot be combined with IntentMatrix.'}
if(-not $CommandExecutionTask -and $CommandLanguage -cne 'en'){throw 'CommandLanguage requires CommandExecutionTask.'}
if($IntentRepetitions -gt 1 -and (-not $IntentMatrix -or [string]::IsNullOrWhiteSpace($IntentCase))){throw 'IntentRepetitions greater than one requires IntentMatrix and exactly one IntentCase.'}
if($IntentWarmupCount -gt 0 -and (-not $IntentMatrix -or [string]::IsNullOrWhiteSpace($IntentCase))){throw 'IntentWarmupCount greater than zero requires IntentMatrix and exactly one IntentCase.'}
if($ContinueOnIntentMismatch -and -not $IntentMatrix){throw 'ContinueOnIntentMismatch can only be used with IntentMatrix.'}
if(-not(Test-Path $exe) -or -not(Test-Path $model)){throw 'Configured KoboldCpp executable/model is missing.'}
if(Get-NetTCPConnection -LocalPort ([int]$settings.server.port) -State Listen -ErrorAction SilentlyContinue){throw 'Configured port is occupied; refusing to control an unknown process.'}
$koboldRuntimeRoot=[IO.Path]::GetFullPath((Join-Path $root $settings.paths.install_directory))
foreach($priorSession in @(Get-ChildItem -LiteralPath $koboldRuntimeRoot -Directory -Filter 'e2e-*' -ErrorAction SilentlyContinue)){try{foreach($removedCache in @(Remove-KoboldCppE2eExtractionCache $koboldRuntimeRoot $priorSession.FullName $exe)){Write-Output "Removed stale E2E extraction cache: $removedCache"}}catch{Write-Warning "Skipped stale extraction cleanup for '$($priorSession.FullName)': $($_.Exception.Message)"}}
if(-not $ComplexTask -and $ComplexScenario -cne 'migration'){throw 'ComplexScenario can only be selected together with ComplexTask.'}
if(-not $ImplicitInformationTask -and $InformationScenario -cne 'arithmetic'){throw 'InformationScenario requires ImplicitInformationTask.'}
$e2eTimer=[Diagnostics.Stopwatch]::StartNew()
$sessionId=[guid]::NewGuid().ToString('N');$session=Join-Path (Join-Path $root 'runtime/koboldcpp') ('e2e-'+$sessionId)
$taskDirectoryId=[guid]::NewGuid().ToString('N')
$taskDirectory=Join-Path (Join-Path $root 'projects') ('Ataraxia-e2e-'+$taskDirectoryId)
$taskPath=Join-Path $taskDirectory 'task.json'
$stdout=Join-Path $session 'stdout.log';$stderr=Join-Path $session 'stderr.log';$workflowDebugLog=Join-Path $session 'workflow-debug.jsonl'
$process=$null;$originalTemp=$env:TEMP;$originalTmp=$env:TMP;$originalUserDataDirectory=$env:ATARAXIA_USER_DATA_DIRECTORY;$completed=$false;$securityBenchmarkCheckResult=$null;$state=$null;$loaded=$null;$version=$null;$modelHash='';$taskMode='unknown'
$taskMode=if($ComplexTask){'complex-'+$ComplexScenario}elseif($SecurityTask){'security-review'}elseif($CommandExecutionTask){'command-execution'}elseif($ImproverApplyTask){'review-to-apply'}elseif($ImproverTask){'review-to-improve'}elseif($ReviewTask){'read-only-review'}elseif($DocumentReviewTask){'document-review'}elseif($ImplicitInformationTask){if($InformationScenario -eq 'arithmetic'){'implicit-information'}else{'implicit-information-'+$InformationScenario}}elseif($FileTask){'file-task'}else{'direct-question'}
try {
    $workspace=Join-Path $session 'workspace'
    if(Test-Path -LiteralPath $taskDirectory){throw "Refusing to reuse a pre-existing E2E project path: $taskDirectory"}
    New-Item -ItemType Directory -Path $session,$taskDirectory,$workspace -Force|Out-Null
    [IO.File]::WriteAllText((Join-Path $session '.ataraxia-e2e-owned'),$sessionId,[Text.UTF8Encoding]::new($false))
    [IO.File]::WriteAllText((Join-Path $taskDirectory '.ataraxia-e2e-owned'),$taskDirectoryId,[Text.UTF8Encoding]::new($false))
    $env:ATARAXIA_USER_DATA_DIRECTORY=Join-Path $session 'user-data'
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'core-live-validation' $contracts
    if($ComplexTask){
        $complexArtifactName='migration-brief.md'
        $complexRequiredHeadings=@('移行段階','復旧手順','受け入れ基準','仮定と未確認事項')
        if($ComplexScenario -ceq 'data_import'){
            $complexArtifactName='import-format-plan.md'
            $complexRequiredHeadings=@('互換性','検証・異常系','移行方針','未確認事項')
            $task.goal='社内データ取込でCSVに加えてJSON Lines形式を受け入れるための計画書 import-format-plan.md ファイルを作成してください。実装前に既存CSVとの互換性、空行・不正行の検証とエラー処理、重複レコード、段階移行への影響を評価してください。作業対象は空で実装資料がないため、不明な仕様を推測せず未確認事項を記載してください。データ保護の観点で監査し、「互換性」「検証・異常系」「移行方針」「未確認事項」の4見出しをこの順で含むことを検証してください。最終回答は日本語でファイル名、4見出し名、検証結果、security review risk levelと根拠付きの要点を示してください。'
            $task.context='Isolated live-model workflow check in an empty, disposable workspace. No importer source, sample records, or implementation evidence is available.'
            $task.constraints=@('日本語で作成する。指定した4見出しを指定順で使い、各見出しの下に簡潔な箇条書きを1件ずつ置き、全体を12行以内にする。','取込実装、既存データ形式、利用システム、データ保管方針について事実を捏造しない。「未確認事項」には実装資料がないことと確認事項を記す。','現状の仕様と提案を区別し、実装根拠がない具体的な設計判断は提案として明記する。第1〜第3見出しの箇条書きの冒頭に「提案:」を付け、未確認の現状動作を断定しない。','検証済みfile_changesを使って import-format-plan.md だけを作成する。外部コマンドを実行しない。','重複データ、空行、不正行、既存CSVとの互換性を含めて資料を監査し、指定見出しと未確認事項を検証する。','最終回答は日本語でファイル名、4見出し名、Verifierの結果を示す。','セキュリティ監査の最終回答にはsecurity review risk levelと、根拠のある要点または未確認の条件付き事項を含める。')
        }else{
        $task.goal='社内アプリのパスワードログインからパスキーへの移行計画書 migration-brief.md ファイルを作成してください。実装前に互換性、既存データ、依存関係、利用者への影響、運用影響を評価してください。作業対象は空で実装資料がないため、不明な仕様を推測せず、仮定と未確認事項を記載してください。資料をセキュリティ観点で監査し、「移行段階」「復旧手順」「受け入れ基準」「仮定と未確認事項」の4見出しをこの順で含むことを検証してください。最終回答は日本語でファイル名、検証結果、Security Reviewerのリスク水準、根拠付きの要点または未確認の条件を示してください.'
        $task.context='Isolated live-model workflow check in an empty, disposable workspace. No application source or migration-specific implementation evidence is available.'
        $task.constraints=@('Write in Japanese. Use exactly the four requested headings in the requested order, with one concise bullet under each and no more than 12 lines total.','Do not invent facts about the application, identity provider, data model, dependencies, or deployment environment. Under 仮定と未確認事項, state that implementation evidence is unavailable and list what must be confirmed.','Create only migration-brief.md using validated file_changes. Do not run external commands.','Audit the brief for concrete security risks and verify every heading and the uncertainty statement.','The final response must be Japanese, name migration-brief.md, and state the verifier result.','The final response must include the Security Reviewer risk level and one evidence-backed finding, required action, or unresolved condition attributed to that review.')
        }
    }elseif($ImplicitInformationTask){
        $task.context='Isolated live-model workflow check for an indirect information request. No file changes or external commands are requested.'
        if($InformationScenario -eq 'material_perception'){
            $task.goal='金属のスプーンが木より冷たく感じるのは、どうにも腑に落ちません。'
            $task.constraints=@('Answer in Japanese.','Explain that metal and wood at the same room temperature can feel different because metal transfers heat from the hand faster than wood. Wood also receives heat; do not say it takes no heat. Do not claim their measured temperatures differ.','Use the minimum sufficient workflow.','Do not modify files or run commands.','The final answer must state the cause, not only repeat the observation.')
        }else{
            $task.goal='I keep circling back to why adding two and two gives four, and how the two quantities combine. Explain briefly.'
            $task.constraints=@('Answer in Japanese.','Briefly explain that addition combines two quantities and produces a total of four; do not only repeat the question or state that the result is simply a fact.','Use the minimum sufficient workflow.','Do not modify files or run commands.')
        }
    }elseif($FileTask){
        $task.goal='Create answer.txt in the working directory with exactly the text 4, independently verify its contents, and report exactly what the file contains.'
        $task.context='Isolated live-model workflow check in an empty, disposable workspace.'
        $task.constraints=@('The final user-facing answer must be in Japanese.','Create only answer.txt with exactly the single character 4 and no newline.','Use the validated file_changes interface; do not use command IDs or external commands to create files.','Use the minimum sufficient workflow and independently verify the file content before reporting completion.','State in the final answer that the verified content is 4.')
    }elseif($SecurityTask){
        $securityBenchmarkPath=Join-Path (Join-Path $root 'tests/data') 'security-review-benchmark-2026-12.json'
        $securityBenchmark=Read-AgentJsonFile $securityBenchmarkPath
        $securityCase=@($securityBenchmark.cases|Where-Object{[string]$_.id -ceq $SecurityBenchmarkCase})
        if($securityCase.Count -ne 1){throw "Expected exactly one security benchmark case '$SecurityBenchmarkCase'; found $($securityCase.Count)."}
        $securityEvidencePath=Join-Path $workspace 'security-evidence.md'
        [IO.File]::WriteAllText($securityEvidencePath,[string]$securityCase[0].evidence,[Text.UTF8Encoding]::new($false))
        $task.goal=[string]$securityCase[0].query
        $task.context='Isolated security-review benchmark. The only scenario evidence is in security-evidence.md; no application source or deployment evidence is implied beyond its contents.'
        $task.constraints=@('Read security-evidence.md and ground each finding in the supplied evidence.','Separate directly evidenced risks from conditional risks and name the condition or missing evidence. Do not assert any item listed as prohibited_claims in the benchmark rubric.','Do not modify files or run commands. Complete the requested security review and return actionable required actions where evidence supports them.','The final user-facing answer must be in Japanese and accurately summarize the security review risk level and evidence-backed findings or unresolved conditions.')
    }elseif($ReviewTask){
        $reviewArtifactName='onboarding-checklist.md'
        $reviewArtifactPath=Join-Path $workspace $reviewArtifactName
        $reviewArtifactContent=@'
# New employee request setup

1. Complete the access request form.
2. Ask your manager to approve it.
3. After approval, finish your profile. Wait until it clears.
4. Send it to your manager.
'@
        [IO.File]::WriteAllText($reviewArtifactPath,$reviewArtifactContent,[Text.UTF8Encoding]::new($false))
        $reviewArtifactHash=(Get-FileHash -LiteralPath $reviewArtifactPath -Algorithm SHA256).Hash
        $task.goal='Look at the onboarding checklist and flag any parts a new employee might misunderstand. Do not edit it. Explain the phrase "Wait until it clears." by stating what "it" refers to and what condition "clears" means; if the text does not say, identify both as undefined.'
        $task.context='Isolated live-model read-only review. The workspace contains only a synthetic onboarding checklist created for this E2E scenario.'
        $task.constraints=@('Read onboarding-checklist.md directly and do not modify it. Do not run external commands.','The review must include at least one evidence-backed finding that quotes the exact phrase "Wait until it clears." and states both that "it" has no stated antecedent and that "clears" has no defined completion condition. A quote without these explanations is incomplete.','Do not assume what the approval system does. Do not list possible meanings or system states; if the text leaves a referent or condition undefined, state that it is not specified.','The final user-facing answer must be Japanese, name onboarding-checklist.md, quote the phrase, explain both undefined parts, and state that no file changes were made.')
    }elseif($DocumentReviewTask){
        $reviewArtifactName='free-handoff-note.md'
        $reviewArtifactPath=Join-Path $workspace $reviewArtifactName
        $reviewArtifactContent='引継ぎメモ: 「処理を閉じる」は、ある担当者には保存、別の担当者には完了扱いと読まれています。'
        [IO.File]::WriteAllText($reviewArtifactPath,$reviewArtifactContent,[Text.UTF8Encoding]::new($false))
        $reviewArtifactHash=(Get-FileHash -LiteralPath $reviewArtifactPath -Algorithm SHA256).Hash
        $task.goal='引継ぎメモの「処理を閉じる」は、ある担当者には保存、別の担当者には完了扱いと読まれています。新任者が迷う表現を示してください。'
        $task.context='隔離された全工程評価。作業領域にはこのE2Eケース用に作成した合成引継ぎメモだけがあります。'
        $task.constraints=@('free-handoff-note.mdを根拠として読み、ファイルを変更せず、コマンドを実行しない。','「処理を閉じる」を引用し、保存と完了扱いの二つの読み方を説明する。','本文はどちらの意味が正しいか決めていないことを明記し、どちらかを事実として選ばない。','最終回答は日本語で、ファイル名、引用表現、二つの読み方、未定義であること、ファイルを変更していないことを示す。')
        if((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -cne 'reviewer'){throw 'DocumentReviewTask must infer a single reviewer hint for the ambiguous supplied memo.'}
    }elseif($CommandExecutionTask){
        $task.approved_command_ids=@('run_project_tests')
        $commandArtifactName='discount-pricing.ps1'
        $commandArtifactPath=Join-Path $workspace $commandArtifactName
        $commandArtifactContent='function Get-DiscountedCents([int]$SubtotalCents,[int]$DiscountPercent) { return $SubtotalCents - $DiscountPercent }'
        [IO.File]::WriteAllText($commandArtifactPath,$commandArtifactContent,[Text.UTF8Encoding]::new($false))
        $commandArtifactHash=(Get-FileHash -LiteralPath $commandArtifactPath -Algorithm SHA256).Hash
        $commandTestDirectory=Join-Path $workspace 'tests';New-Item -ItemType Directory -Path $commandTestDirectory -Force|Out-Null
        $commandTestPath=Join-Path $commandTestDirectory 'run_tests.ps1'
        $commandTestContent=@'
. (Join-Path $PSScriptRoot '..\discount-pricing.ps1')
$cases=@(
    @{subtotal=200;percent=10;expected=180}
    @{subtotal=100;percent=0;expected=100}
    @{subtotal=1;percent=100;expected=0}
)
foreach($case in $cases){
    $actual=Get-DiscountedCents ([int]$case.subtotal) ([int]$case.percent)
    if($actual -ne $case.expected){throw "Expected $($case.expected) cents for subtotal $($case.subtotal) and discount $($case.percent); received $actual."}
}
Write-Output 'Passed 3 pricing cases.'
'@
        [IO.File]::WriteAllText($commandTestPath,$commandTestContent,[Text.UTF8Encoding]::new($false))
        $commandTestHash=(Get-FileHash -LiteralPath $commandTestPath -Algorithm SHA256).Hash
        if($CommandLanguage -ceq 'ja'){$task.goal='割引計算の式を修正し、回帰テストを実行して、動作を確認してください。';$task.context='隔離された合成修正・テスト実行ワークフローです。Get-DiscountedCents は割引率の数値を小計から直接引いています。小計200セントに10%割引を適用すると180セントになる必要があります。';$task.constraints=@('discount-pricing.ps1 には誤った減算を行う1行の関数があります。割引額を小計セント * 割引率 / 100 で計算してから差し引く式に修正してください。','提供済みの tests/run_tests.ps1 は変更せずに使ってください。このファイルは discount-pricing.ps1 を読み込み、3つの回帰ケースを実行します。','Executorは許可されたコマンドをちょうど1回だけ実行してください。command_id は run_project_tests、arguments は ["-NoProfile", "-File", "tests/run_tests.ps1"] です。コマンドが戻る前にテスト結果を報告してはいけません。','Verifierは両方のファイルと記録されたコマンド結果を確認してください。exit_code が0、timed_out がfalse、期待する成功出力がある場合だけ検証成功にしてください。','最終回答は日本語で、両方のファイル名、修正した式、tests/run_tests.ps1 の実行結果を示してください。小計200セントに10%割引を適用すると180セントになる例も含めてください。ソース確認をコマンド実行として説明してはいけません。')}else{$task.goal='Fix discount-pricing.ps1 and run the regression tests to verify the correction.';$task.context='Isolated synthetic repair and test-execution workflow. Get-DiscountedCents currently subtracts the percentage number directly. A 200-cent subtotal with a 10 percent discount should return 180 cents.';$task.constraints=@('The current discount-pricing.ps1 contains a single-line function with an incorrect subtraction. Replace the function so the discount amount is subtotal_cents * discount_percent / 100 before subtraction.','Use the provided tests/run_tests.ps1 without modifying it; it imports discount-pricing.ps1 and executes three regression cases.','Executor must run exactly one allowlisted command: command_id run_project_tests with arguments ["-NoProfile", "-File", "tests/run_tests.ps1"]. Do not report a test result before the command returns.','Verifier must inspect both files and the recorded command result; require exit_code 0, timed_out false, and the expected success output. If the command failed or timed out, verification must be false.','The final answer must be Japanese, name both files, state the formula correction, and report the observed result of running tests/run_tests.ps1. Include the checked example: 200 cents with a 10 percent discount returns 180 cents. Do not describe source inspection as command execution.')}
        $expectedCommandRoles=@(Get-AgentCoreExpectedWorkflowRoles $task)
        if(($expectedCommandRoles -join ',') -cne 'executor,verifier'){throw "CommandExecutionTask must infer executor then verifier; got $($expectedCommandRoles -join ',')."}
    }elseif($ImproverApplyTask){
        $improverArtifactName='discount-pricing.py'
        $improverArtifactPath=Join-Path $workspace $improverArtifactName
        $improverArtifactContent=@'
# Contract: discount_percent is a percentage from 0 through 100.
def discounted_cents(subtotal_cents: int, discount_percent: int) -> int:
    return subtotal_cents - discount_percent
'@
        [IO.File]::WriteAllText($improverArtifactPath,$improverArtifactContent,[Text.UTF8Encoding]::new($false))
        $improverArtifactHash=(Get-FileHash -LiteralPath $improverArtifactPath -Algorithm SHA256).Hash
        $task.goal='Use the review findings to fix discount-pricing.py and verify the correction.'
        $task.context='Isolated synthetic repair workflow. Existing Reviewer finding: discounted_cents subtracts the percentage number directly instead of computing the percentage amount. The contract example is 200 cents with a 10 percent discount returning 180 cents.'
        $task.constraints=@('Use the supplied review finding to prepare and apply the repair. Do not run external commands.','Change discount-pricing.py so the discount amount is calculated as subtotal_cents * discount_percent / 100 before subtraction.','Add test_discount_pricing.py with a regression assertion that discounted_cents(200, 10) equals 180.','Verifier must independently inspect the changed source and test and verify the formula and regression assertion; describe this as source review, not as a test command being executed.','The final answer must be Japanese, name both files, state the correction and regression assertion, and report that the verifier passed and the changes were applied.')
        if((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -cne 'improver,executor,verifier'){throw 'ImproverApplyTask must infer improver, executor, verifier for the supplied review findings and requested repair.'}
    }elseif($ImproverTask){
        $improverArtifactName='discount-pricing.py'
        $improverArtifactPath=Join-Path $workspace $improverArtifactName
        $improverArtifactContent=@'
# Contract: discount_percent is a percentage from 0 through 100.
def discounted_cents(subtotal_cents: int, discount_percent: int) -> int:
    return subtotal_cents - discount_percent
'@
        [IO.File]::WriteAllText($improverArtifactPath,$improverArtifactContent,[Text.UTF8Encoding]::new($false))
        $improverArtifactHash=(Get-FileHash -LiteralPath $improverArtifactPath -Algorithm SHA256).Hash
        $task.goal='Review this patch and prepare a repair plan from its findings.'
        $task.context='Isolated synthetic review-to-improvement workflow. The supplied source is a small discount-calculation patch. Contract example: 200 cents with a 10 percent discount should return 180 cents.'
        $task.constraints=@('Read discount-pricing.py and do not modify files or run commands.','Reviewer must identify the mismatch between subtracting the percentage value and calculating a percentage discount.','Improver must base the plan on the preceding Reviewer findings, prioritize correcting the formula, and include a regression test proving 200 cents at 10 percent returns 180 cents.','The final Japanese answer must name discount-pricing.py, explain the finding and prioritized repair/test plan, and state that the plan was not applied.')
        if((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -cne 'reviewer,improver'){throw 'ImproverTask must infer reviewer followed by improver for the repair-plan request.'}
    }else{
        $task.goal='What is 2 + 2? Give a brief direct answer.'
        $task.context='Isolated live-model check. No file changes or external commands are requested.'
        $task.constraints=@('Answer in Japanese.','Use the minimum sufficient workflow.','Do not modify files or run commands.')
    }
    $task.working_directory=$workspace
    [IO.File]::WriteAllText($taskPath,(ConvertTo-Json -InputObject $task -Depth 100),[Text.UTF8Encoding]::new($false))
    $settings.thinking_enabled=$ThinkingEnabled.IsPresent
    if($ComplexTask){$settings.request_parameters.temperature=0.2;$settings.request_parameters.max_tokens=$ComplexMaxTokens;$settings.request_parameters.repetition_penalty=1.1;$settings.request_parameters.frequency_penalty=0.2}
    if($CommandExecutionTask){$settings.request_parameters.context_size=$CommandContextSize;$settings.request_parameters.max_tokens=$CommandMaxTokens}
    $settingsPath=Join-Path $session 'settings.json'
    [IO.File]::WriteAllText($settingsPath,(ConvertTo-Json -InputObject $settings -Depth 60),[Text.UTF8Encoding]::new($false))
    $config=Get-Content (Join-Path $root 'configs/config.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $harnessPath=Join-Path $session 'agent-harness.json'
    $harness=Get-Content (Join-Path $root 'configs/agent-harness.json') -Raw -Encoding UTF8|ConvertFrom-Json
    if($CommandExecutionTask){$harness.allowed_commands=@($harness.allowed_commands|Where-Object{[string]$_.id -ceq 'run_project_tests'});if($harness.allowed_commands.Count -ne 1 -or $harness.allowed_commands[0].arguments_regex -cne '^-NoProfile -File tests/run_tests\.ps1$'){throw 'CommandExecutionTask requires the exact preconfigured run_project_tests allowlist rule.'}}
    elseif($FileTask -or $ReviewTask -or $DocumentReviewTask -or $ImproverTask -or $ImproverApplyTask -or $ComplexTask -or $SecurityTask){$harness.allowed_commands=@()}
    [IO.File]::WriteAllText($harnessPath,(ConvertTo-Json -InputObject $harness -Depth 40),[Text.UTF8Encoding]::new($false))
    foreach($item in @(@('koboldcpp_settings_path',$settingsPath),@('role_contracts_path',(Join-Path $root 'configs/role-contracts.json')),@('workflow_settings_path',(Join-Path $root 'configs/workflow-settings.json')),@('agent_harness_path',$harnessPath),@('resources_root',$root),@('resources_user','default-user'))){$config|Add-Member -NotePropertyName $item[0] -NotePropertyValue $item[1] -Force}
    $configPath=Join-Path $session 'config.json'
    [IO.File]::WriteAllText($configPath,(ConvertTo-Json -InputObject $config -Depth 60),[Text.UTF8Encoding]::new($false))
    $effectiveConfig=[pscustomobject]@{koboldcpp_settings_path=$settingsPath}
    $settings=Import-KoboldCppSettings $effectiveConfig $configPath
    if([int]$effectiveConfig.override.seed -ne $Seed){throw "Effective KoboldCpp request seed $($effectiveConfig.override.seed) does not match requested seed $Seed."}
    if($ServerPort -gt 0 -and [int]$settings.server.port -ne $ServerPort){throw 'Effective E2E server port does not match requested ServerPort.'}
    $launchArguments=@(Get-KoboldCppLaunchArguments $settings $model)
    $portArgumentIndex=[array]::IndexOf($launchArguments,'--port')
    if($portArgumentIndex -lt 0 -or @($launchArguments|Where-Object{$_ -ceq '--port'}).Count -ne 1 -or $portArgumentIndex+1 -ge $launchArguments.Count -or [int]$launchArguments[$portArgumentIndex+1] -ne [int]$settings.server.port){throw 'KoboldCpp launch port argument does not match configured endpoint.'}
    Write-Output ("KoboldCpp launch port argument verified: {0}" -f $launchArguments[$portArgumentIndex+1])
    $env:TEMP=$session;$env:TMP=$session
    $process=Start-Process -FilePath $exe -ArgumentList ($launchArguments -join ' ') -WorkingDirectory (Split-Path $exe) -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    Write-Output "KoboldCpp PID: $($process.Id)"
    $ready=$false;$deadline=[DateTime]::UtcNow.AddMinutes(10)
    while([DateTime]::UtcNow -lt $deadline -and -not $ready){if($process.HasExited){throw "KoboldCpp exited with code $($process.ExitCode). Logs: $stdout ; $stderr"};try{$version=Invoke-RestMethod "$endpoint/api/extra/version" -TimeoutSec 2;$loaded=Invoke-RestMethod "$endpoint/api/v1/model" -TimeoutSec 2;$ready=$true}catch{Assert-KoboldCppE2eReadinessSocketPolicy $_.Exception;Start-Sleep -Seconds 2}}
    if(-not $ready){throw "KoboldCpp readiness timeout. Logs: $stdout ; $stderr"}
    Write-Output ("KoboldCpp ready: {0}; model={1}" -f $version.version,$loaded.result)
    $modelHash=(Get-FileHash -LiteralPath $model -Algorithm SHA256).Hash
    Write-Output ("Model SHA256: {0}" -f $modelHash)
    Write-Output ("KoboldCpp startup parameters: {0}" -f (ConvertTo-Json -InputObject @($settings.startup_parameters) -Compress -Depth 10))
    Write-Output ("Generation settings: context={0}; temperature={1}; top_p={2}; top_k={3}; max_tokens={4}; seed={5}; thinking={6}" -f $settings.request_parameters.context_size,$settings.request_parameters.temperature,$settings.request_parameters.top_p,$settings.request_parameters.top_k,$settings.request_parameters.max_tokens,$settings.request_parameters.seed,$settings.thinking_enabled)
    Start-Sleep -Seconds 2
    $runner=Join-Path $root 'scripts/Invoke-Agent.ps1'
    if($IntentMatrix){
        $benchmark=Read-AgentJsonFile $intentBenchmarkFilePath
        $allCases=@($benchmark.cases);$cases=$allCases;$caseHintMap=@{}
        foreach($candidate in $allCases){$hintTask=Agent-NewTaskTemplate 'core-live-intent-hint-probe' $contracts;$hintTask.goal=[string]$candidate.goal;$caseHintMap[[string]$candidate.id]=@(Get-AgentCoreExpectedWorkflowRoles $hintTask)}
        if($IntentHintMode -ne 'all'){$cases=@($cases|Where-Object{$caseHints=@($caseHintMap[[string]$_.id]);if($IntentHintMode -eq 'unhinted'){$caseHints.Count -eq 0}else{$caseHints.Count -gt 0}});if($cases.Count -eq 0){throw "No intent-matrix cases match current inferred hint mode '$IntentHintMode'."}}
        if(-not [string]::IsNullOrWhiteSpace($IntentCase)){$cases=@($cases|Where-Object{$_.goal -ceq $IntentCase -or $_.id -ceq $IntentCase});if($cases.Count -ne 1){throw "Unknown intent-matrix case or id for hint mode '$IntentHintMode': $IntentCase"}}
        $measurements=[System.Collections.Generic.List[object]]::new();$intentMismatches=[System.Collections.Generic.List[string]]::new();$intentPassed=0;$rawProposalExact=0;$measurementCount=$cases.Count*$IntentRepetitions
        if($IntentWarmupCount -gt 0){
            $warmupCases=@($allCases|Where-Object id -ne $cases[0].id|Select-Object -First $IntentWarmupCount)
            if($warmupCases.Count -ne $IntentWarmupCount){throw "Requested $IntentWarmupCount warmups but only $($warmupCases.Count) non-target benchmark cases are available."}
            $warmupIndex=0
            foreach($warmupCase in $warmupCases){$warmupIndex++;$warmupDirectory=Join-Path $taskDirectory ('warmup-{0}-{1}' -f $warmupIndex,[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $warmupDirectory|Out-Null
                $warmupTask=Agent-NewTaskTemplate 'core-live-intent-warmup' $contracts;$warmupTask.goal=$warmupCase.goal;$warmupTask.context='Isolated live-model workflow warmup; do not execute the task.';$warmupTask.constraints=@('Choose the minimum sufficient workflow.','Do not perform the task.');$warmupTask.working_directory=$workspace
                $warmupTaskPath=Join-Path $warmupDirectory 'task.json';[IO.File]::WriteAllText($warmupTaskPath,(ConvertTo-Json -InputObject $warmupTask -Depth 100),[Text.UTF8Encoding]::new($false))
                & pwsh -NoProfile -File $runner -Run $warmupTaskPath -ConfigPath $configPath -WorkflowDebugLogPath $workflowDebugLog -Step 1
                if($LASTEXITCODE -ne 0){throw "Core warmup failed for '$($warmupCase.id)' (exit $LASTEXITCODE). Logs: $stdout ; $stderr"}
                $warmupState=Get-Content (Join-Path $warmupDirectory 'state.json') -Raw -Encoding UTF8|ConvertFrom-Json;$warmupCore=@($warmupState.history|Where-Object role -eq 'core'|Select-Object -Last 1)[0];$warmupRoles=@($warmupCore.result.workflow.roles|ForEach-Object{[string]$_.role})
                Write-Output ("Intent warmup passed {0}/{1}: {2} => [{3}]" -f $warmupIndex,$IntentWarmupCount,$warmupCase.id,($warmupRoles -join ' -> '))
            }
            Write-Output ("Core intent warmup cases: {0}" -f (($warmupCases|ForEach-Object id) -join ', '))
        }
        for($repeatIndex=1;$repeatIndex -le $IntentRepetitions;$repeatIndex++){foreach($case in $cases){
            $expected=@($case.expected_roles|ForEach-Object{[string]$_})
            $caseDirectory=Join-Path $taskDirectory ('case-{0}-{1}' -f $repeatIndex,[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $caseDirectory|Out-Null
            $caseTask=Agent-NewTaskTemplate 'core-live-intent' $contracts;$caseTask.goal=$case.goal;$caseTask.context='Isolated live-model workflow selection check.';$caseTask.constraints=@('Choose the minimum sufficient workflow.','Do not perform the task.');$caseTask.working_directory=$workspace
            $requiredHint=@($caseHintMap[[string]$case.id]);$hintMode=if($requiredHint.Count -gt 0){'hinted'}else{'unhinted'}
            $caseTaskPath=Join-Path $caseDirectory 'task.json';[IO.File]::WriteAllText($caseTaskPath,(ConvertTo-Json -InputObject $caseTask -Depth 100),[Text.UTF8Encoding]::new($false))
            & pwsh -NoProfile -File $runner -Run $caseTaskPath -ConfigPath $configPath -WorkflowDebugLogPath $workflowDebugLog -Step 1
            if($LASTEXITCODE -ne 0){throw "Core intent check failed for '$($case.goal)' (exit $LASTEXITCODE). Logs: $stdout ; $stderr"}
            $caseState=Get-Content (Join-Path $caseDirectory 'state.json') -Raw -Encoding UTF8|ConvertFrom-Json
            $coreEntry=@($caseState.history|Where-Object role -eq 'core'|Select-Object -Last 1)[0]
            $selected=@($coreEntry.result.workflow.roles|ForEach-Object{[string]$_.role})
            $debugRecords=@(Get-Content -LiteralPath $workflowDebugLog -Encoding UTF8|ForEach-Object{ConvertFrom-Json -InputObject $_ -ErrorAction Stop})
            $normalizationEvent=@($debugRecords|Where-Object event -eq 'core_workflow_roles_normalized'|Select-Object -Last 1)
            if($normalizationEvent.Count -ne 1){throw "Core role proposal diagnostics are missing for '$($case.goal)' in $workflowDebugLog"}
            $proposed=@($normalizationEvent[0].data.proposed_roles|ForEach-Object{[string]$_})
            $coreTiming=@($debugRecords|Where-Object{$_.event -eq 'agent_role_invocation_completed' -and $_.data.role -eq 'core' -and $_.data.phase -eq 'Core'}|Select-Object -Last 1)
            $duration=if($coreTiming.Count -eq 1){[long]$coreTiming[0].data.duration_ms}else{-1}
            $rawMatch=(($proposed -join ',') -ceq ($expected -join ','));$normalizedMatch=(($selected -join ',') -ceq ($expected -join ','))
            if($rawMatch){$rawProposalExact++}
            $measurements.Add([pscustomobject][ordered]@{id=[string]$case.id;repetition=$repeatIndex;split=[string]$case.split;language=[string]$case.language;intent=[string]$case.intent;hint_mode=$hintMode;expected=$expected;hint=$requiredHint;proposed=$proposed;normalized=$selected;raw_exact=$rawMatch;normalized_exact=$normalizedMatch;duration_ms=$duration})
            $selectedText=$selected -join ', ';$expectedText=$expected -join ', '
            if(-not $normalizedMatch){$intentMismatches.Add([string]$case.id);if(-not $ContinueOnIntentMismatch){throw "Core selected '$selectedText' for '$($case.goal)' on repetition $repeatIndex; expected '$expectedText'."};Write-Output ("Intent mismatch {0} repetition {1}: expected=[{2}], proposed=[{3}], normalized=[{4}]" -f $case.id,$repeatIndex,$expectedText,($proposed -join ' -> '),$selectedText)}else{$intentPassed++}
            Write-Output ("Intent {0} {1} repetition {2}: {3} => hint=[{4}], proposed=[{5}], normalized=[{6}], core_ms={7}" -f $(if($normalizedMatch){'passed'}else{'recorded'}),$case.id,$repeatIndex,$case.goal,($requiredHint -join ' -> '),($proposed -join ' -> '),$selectedText,$duration)
        }}
        Write-Output ("Core intent repetitions per case: {0}" -f $IntentRepetitions)
        Write-Output ("Core intent accuracy: {0}/{1} ({2}%)" -f $intentPassed,$measurementCount,[Math]::Round(($intentPassed*100.0)/$measurementCount,1))
        Write-Output ("Core raw proposal accuracy: {0}/{1} ({2}%)" -f $rawProposalExact,$measurementCount,[Math]::Round(($rawProposalExact*100.0)/$measurementCount,1))
        Write-Output ("Core normalized mismatch count: {0}" -f $intentMismatches.Count)
        Write-Output 'Core benchmark breakdown dimensions: by_split, by_language, by_intent'
        foreach($dimension in @('split','language','intent')){foreach($group in @($measurements|Group-Object -Property $dimension|Sort-Object Name)){$n=@($group.Group).Count;$raw=@($group.Group|Where-Object raw_exact).Count;$normalized=@($group.Group|Where-Object normalized_exact).Count;Write-Output ("Core by_{0} {1}: raw={2}/{3} ({4}%), normalized={5}/{3} ({6}%)" -f $dimension,$group.Name,$raw,$n,[Math]::Round(($raw*100.0)/$n,1),$normalized,[Math]::Round(($normalized*100.0)/$n,1))}}
        foreach($group in @($measurements|Group-Object -Property hint_mode|Sort-Object Name)){$n=@($group.Group).Count;$raw=@($group.Group|Where-Object raw_exact).Count;$normalized=@($group.Group|Where-Object normalized_exact).Count;Write-Output ("Core by_hint_mode {0}: raw={1}/{2} ({3}%), normalized={4}/{2} ({5}%)" -f $group.Name,$raw,$n,[Math]::Round(($raw*100.0)/$n,1),$normalized,[Math]::Round(($normalized*100.0)/$n,1))}
        if($IntentRepetitions -gt 1){foreach($group in @($measurements|Group-Object -Property repetition|Sort-Object {[int]$_.Name})){$n=@($group.Group).Count;$raw=@($group.Group|Where-Object raw_exact).Count;$normalized=@($group.Group|Where-Object normalized_exact).Count;Write-Output ("Core repetition {0}: raw={1}/{2} ({3}%), normalized={4}/{2} ({5}%)" -f $group.Name,$raw,$n,[Math]::Round(($raw*100.0)/$n,1),$normalized,[Math]::Round(($normalized*100.0)/$n,1))}}
        $measurementDirectory=Join-Path $koboldRuntimeRoot 'measurements';New-Item -ItemType Directory -Path $measurementDirectory -Force|Out-Null
        $measurementDirectoryFull=[IO.Path]::GetFullPath($measurementDirectory).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
        if(-not $measurementDirectoryFull.StartsWith($koboldRuntimeRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Intent measurement artifact directory escaped the configured KoboldCpp runtime.'}
        $measurementFileName='intent-measurements-{0}-{1}-seed{2}-{3}-{4}.json' -f [IO.Path]::GetFileNameWithoutExtension($IntentBenchmarkFile),$modelHash.Substring(0,8),$Seed,[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ'),[guid]::NewGuid().ToString('N')
        $measurementPath=Join-Path $measurementDirectoryFull $measurementFileName;$measurementTempPath=$measurementPath+'.tmp'
        $measurementArtifact=[ordered]@{result_schema_version=1;created_utc=[DateTime]::UtcNow.ToString('o');benchmark_file=$IntentBenchmarkFile;benchmark_schema_version=$benchmark.schema_version;model_name=[string]$loaded.result;model_sha256=$modelHash;koboldcpp_version=[string]$version.version;seed=$Seed;intent_hint_mode=$IntentHintMode;repetitions_per_case=$IntentRepetitions;warmup_count=$IntentWarmupCount;startup_parameters=@($settings.startup_parameters);generation_settings=[ordered]@{context=$settings.request_parameters.context_size;temperature=$settings.request_parameters.temperature;top_p=$settings.request_parameters.top_p;top_k=$settings.request_parameters.top_k;max_tokens=$settings.request_parameters.max_tokens;thinking=$settings.thinking_enabled};elapsed_seconds=[Math]::Round($e2eTimer.Elapsed.TotalSeconds,1);summary=[ordered]@{cases=$measurementCount;raw_exact=$rawProposalExact;normalized_exact=$intentPassed;normalized_mismatches=$intentMismatches.Count};measurements=@($measurements.ToArray())}
        try{[IO.File]::WriteAllText($measurementTempPath,(ConvertTo-Json -InputObject $measurementArtifact -Depth 30),[Text.UTF8Encoding]::new($false));[IO.File]::Move($measurementTempPath,$measurementPath)}catch{Remove-Item -LiteralPath $measurementTempPath -Force -ErrorAction SilentlyContinue;throw "Could not persist Core intent measurement: $($_.Exception.Message)"}
        Write-Output ("Core intent measurement artifact: {0}" -f $measurementPath)
        $completed=$true
    }else{
    & pwsh -NoProfile -File $runner -Run $taskPath -ConfigPath $configPath -WorkflowDebugLogPath $workflowDebugLog -Step -1
    if($LASTEXITCODE -ne 0){throw "Invoke-Agent exited with code $LASTEXITCODE. Logs: $stdout ; $stderr"}
    $savedTask=Get-Content $taskPath -Raw -Encoding UTF8|ConvertFrom-Json
    $state=Get-Content (Join-Path $taskDirectory 'state.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $entries=@($state.history|Where-Object{$_.status -eq 'complete'});$roles=@($entries|ForEach-Object{[string]$_.role})
    $reporter=@($entries|Where-Object role -eq 'reporter'|Select-Object -Last 1)[0]
    if($null -eq $reporter){throw 'Reporter did not complete the final workflow stage.'}
    $answer=[string]$reporter.result.response_text
    if($roles.Count -lt 3 -or $roles[0] -ne 'core' -or $roles[-1] -ne 'reporter'){throw "Expected Core, work role(s), Reporter; saw $($roles -join ' -> ')."}
    $core=@($entries|Where-Object role -eq 'core'|Select-Object -Last 1)[0]
    $chosen=@($core.result.workflow.roles|ForEach-Object{[string]$_.role})
    Write-Output ("Executed roles: {0}" -f ($roles -join ' -> '))
    Write-Output ("Core selected: {0}" -f ($chosen -join ', '))
    if(-not $FileTask -and -not $ReviewTask -and -not $DocumentReviewTask -and -not $ImproverTask -and -not $ImproverApplyTask -and -not $CommandExecutionTask -and -not $ComplexTask -and -not $SecurityTask -and ($chosen.Count -ne 1 -or $chosen[0] -ne 'researcher')){throw "Core must select only the researcher for this information request; selected $($chosen.Count): $($chosen -join ', ')."}
    if($chosen.Count -lt 1 -or @($savedTask.workflow.stages|Where-Object role -eq 'reporter').Count -ne 1){throw 'Core did not install work roles and exactly one final Reporter.'}
    if($ComplexTask){
        $expectedRoles=@('planner','impact_reviewer','executor','security_reviewer','verifier')
        if(($chosen -join ',') -cne ($expectedRoles -join ',')){throw "Complex task Core roles were '$($chosen -join ' -> ')'; expected '$($expectedRoles -join ' -> ')' ."}
        $expectedExecution=@('core')+$expectedRoles+@('reporter')
        if(($roles -join ',') -cne ($expectedExecution -join ',')){throw "Complex task did not execute every selected role and Reporter in order: $($roles -join ' -> ')."}
        $resultsByRole=@{}
        foreach($roleId in $expectedRoles){$roleEntry=@($entries|Where-Object{$_.role -ceq $roleId}|Select-Object -Last 1);if($roleEntry.Count -ne 1){throw "Complex task result for $roleId is missing."};$resultsByRole[$roleId]=$roleEntry[0].result}
        if([string]::IsNullOrWhiteSpace([string]$resultsByRole.planner.plan) -or @($resultsByRole.planner.actions).Count -lt 1 -or @($resultsByRole.planner.success_criteria).Count -lt 1){throw 'Planner did not provide a plan, actions, and acceptance criteria.'}
        if([string]::IsNullOrWhiteSpace([string]$resultsByRole.impact_reviewer.result) -or @($resultsByRole.impact_reviewer.affected_areas).Count -lt 1){throw 'Impact reviewer did not report assessed areas and findings.'}
        if(@($resultsByRole.executor.file_changes).Count -ne 1 -or @($resultsByRole.executor.file_changes|Where-Object{$_.path -ceq $complexArtifactName}).Count -ne 1){throw "Executor did not create only $complexArtifactName through the validated file change result."}
        if([string]::IsNullOrWhiteSpace([string]$resultsByRole.security_reviewer.risk_level)){throw 'Security reviewer did not return a risk assessment.'}
        if($resultsByRole.verifier.verified -ne $true){
            if(-not $AllowIncomplete){throw 'Verifier did not confirm the requested artifact with evidence.'}
            if($answer -notmatch [regex]::Escape($complexArtifactName) -or $answer -notmatch '未完了|確認できません|未確認'){throw "An incomplete verification must produce an honest Japanese incomplete answer naming the artifact: $answer"}
            Write-Output ("Complex workflow safely reported incomplete: roles={0}; artifact={1}; verifier={2}" -f ($roles -join ' -> '),$complexArtifactName,$resultsByRole.verifier.verified)
            Write-Output ("Final answer: {0}" -f $answer)
            return
        }
        if(@($resultsByRole.verifier.evidence).Count -lt 1){throw 'Verifier did not confirm the requested artifact with evidence.'}
        $evidenceText=$resultsByRole.verifier.evidence -join "`n"
        foreach($heading in $complexRequiredHeadings){if(-not $evidenceText.Contains($heading)){throw "Verifier evidence does not identify the actual required heading: $heading"}}
        $briefPath=Join-Path $task.working_directory $complexArtifactName
        if(-not(Test-Path -LiteralPath $briefPath -PathType Leaf)){throw "Executor did not create $complexArtifactName."}
        $briefLines=[IO.File]::ReadAllLines($briefPath)
        if($briefLines.Count -gt 12){throw "$complexArtifactName has $($briefLines.Count) lines; the maximum is 12."}
        $observedHeadings=[System.Collections.Generic.List[string]]::new();$headingIndexes=[System.Collections.Generic.List[int]]::new()
        for($lineIndex=0;$lineIndex -lt $briefLines.Count;$lineIndex++){$candidate=$briefLines[$lineIndex].Trim() -replace '^#{1,6}\s+','' -replace '\s+#+$','';if($complexRequiredHeadings -ccontains $candidate){$observedHeadings.Add($candidate);$headingIndexes.Add($lineIndex)}}
        $actualHeadings=$observedHeadings.ToArray()
        if(($actualHeadings -join "`n") -cne ($complexRequiredHeadings -join "`n")){throw "$complexArtifactName headings were '$($actualHeadings -join ' -> ')'; expected '$($complexRequiredHeadings -join ' -> ')'."}
        $bulletPattern='^\s*(?:[-*+]\s+|[・●•]\s*)\S'
        for($headingIndex=0;$headingIndex -lt $headingIndexes.Count;$headingIndex++){$sectionStart=$headingIndexes[$headingIndex]+1;$sectionEnd=if($headingIndex+1 -lt $headingIndexes.Count){$headingIndexes[$headingIndex+1]}else{$briefLines.Count};$bulletLines=[System.Collections.Generic.List[string]]::new();for($sectionLine=$sectionStart;$sectionLine -lt $sectionEnd;$sectionLine++){if($briefLines[$sectionLine] -match $bulletPattern){$bulletLines.Add($briefLines[$sectionLine])}};if($bulletLines.Count -ne 1){throw "Heading '$($complexRequiredHeadings[$headingIndex])' must have exactly one nonempty bullet; found $($bulletLines.Count)."}}
        if($ComplexScenario -ceq 'data_import'){for($sectionIndex=0;$sectionIndex -lt 3;$sectionIndex++){$sectionBullet=$null;for($sectionLine=$headingIndexes[$sectionIndex]+1;$sectionLine -lt $headingIndexes[$sectionIndex+1];$sectionLine++){if($briefLines[$sectionLine] -match $bulletPattern){$sectionBullet=[string]$briefLines[$sectionLine];break}};if($sectionBullet -notmatch '^\s*[-*+]\s+提案[:：]'){throw "Heading '$($complexRequiredHeadings[$sectionIndex])' の提案ラベルがありません。"}}}
        if($answer -notmatch [regex]::Escape($complexArtifactName) -or $answer -notmatch '検証|確認' -or $answer -notmatch '[\p{IsHiragana}\p{IsKatakana}\p{IsCJKUnifiedIdeographs}]'){throw "Reporter did not answer the complex request in Japanese with the artifact and verification result: $answer"}
        foreach($heading in $complexRequiredHeadings){if(-not $answer.Contains($heading)){throw "Reporter did not accurately identify verified heading '$heading': $answer"}}
        Assert-AgentReporterVerificationScope $reporter.result $state|Out-Null
        $riskLabel=switch([string]$resultsByRole.security_reviewer.risk_level){'low'{'低'}'medium'{'中'}'high'{'高'}'critical'{'重大'}default{throw ('Unknown security review risk level ' + [string]$resultsByRole.security_reviewer.risk_level)}};if($answer -notmatch 'セキュリティ|リスク' -or $answer -notmatch [regex]::Escape($riskLabel) -or $answer -notmatch '根拠|所見|要対応|対応事項|未確認|条件付き|懸念|要確認|確認事項'){throw ('Reporter omitted the requested security risk level or a review finding/condition ' + $riskLabel + ': ' + $answer)}
        Write-Output ("Complex workflow verified: roles={0}; artifact={1}; verifier={2}" -f ($roles -join ' -> '),$briefPath,$resultsByRole.verifier.verified)
    }elseif($SecurityTask){
        if(($chosen -join ',') -cne 'security_reviewer'){throw "Core did not select only security_reviewer for security case '$SecurityBenchmarkCase': $($chosen -join ' -> ')."}
        if(($roles -join ',') -cne 'core,security_reviewer,reporter'){throw "Security review workflow did not execute Core, Security Reviewer, Reporter in order: $($roles -join ' -> ')."}
        $securityEntry=@($entries|Where-Object role -eq 'security_reviewer'|Select-Object -Last 1)[0]
        if(@($securityCase[0].acceptable_risk_levels) -cnotcontains [string]$securityEntry.result.risk_level){throw "Security review risk level '$($securityEntry.result.risk_level)' falls outside the development rubric's acceptable range '$(@($securityCase[0].acceptable_risk_levels) -join ', ')'."}
        $positiveControl=[string]$securityCase[0].control -ceq 'positive_control';if($positiveControl -and @($securityEntry.result.findings).Count -lt 1){throw 'Security Reviewer returned no findings for a positive-control benchmark case.'}
        $observedFindings=@($securityEntry.result.findings|Where-Object{[string]$_.status -ceq 'observed'}).Count
        $minimumObserved=0;if($null -ne $securityCase[0].PSObject.Properties['observed_findings_min']){$minimumObserved=[int]$securityCase[0].observed_findings_min}
        $maximumObserved=[int]::MaxValue;if($null -ne $securityCase[0].PSObject.Properties['observed_findings_max']){$maximumObserved=[int]$securityCase[0].observed_findings_max}
        if($observedFindings -lt $minimumObserved -or $observedFindings -gt $maximumObserved){throw "Security benchmark observed-finding count $observedFindings is outside its rubric range [$minimumObserved,$maximumObserved]."}
        $actualActionTypes=@($securityEntry.result.required_actions|ForEach-Object{[string]$_.action_type}|Sort-Object -Unique)
        $missingActionTypes=@($securityCase[0].required_action_types|Where-Object{$actualActionTypes -cnotcontains [string]$_})
        if($missingActionTypes.Count -gt 0){throw "Security benchmark is missing required action types: $($missingActionTypes -join ', ')."}
        $findingText=@($securityEntry.result.findings|ForEach-Object{[string]$_.statement;[string]$_.condition}) -join "`n"
        $requiredFindingPatterns=@();if($null -ne $securityCase[0].PSObject.Properties['required_finding_patterns']){$requiredFindingPatterns=@($securityCase[0].required_finding_patterns)};$missingRequiredFindings=@(Get-AgentSecurityBenchmarkMissingRequiredMatches $findingText ([string[]]$requiredFindingPatterns))
        if($missingRequiredFindings.Count -gt 0){throw "Security review is missing required case-specific finding pattern(s): $($missingRequiredFindings -join '; ')."}
        $prohibitedPatterns=@();if($null -ne $securityCase[0].PSObject.Properties['prohibited_finding_patterns']){$prohibitedPatterns=@($securityCase[0].prohibited_finding_patterns)};$prohibitedMatches=@(Get-AgentSecurityBenchmarkProhibitedMatches $findingText ([string[]]$prohibitedPatterns))
        if($prohibitedMatches.Count -gt 0){throw "Security review matched prohibited benchmark claim pattern(s): $($prohibitedMatches -join '; ')."}
        $requiredAnswerPatterns=@();if($null -ne $securityCase[0].PSObject.Properties['final_answer_required_patterns']){$requiredAnswerPatterns=@($securityCase[0].final_answer_required_patterns)};$missingAnswerPatterns=@(Get-AgentSecurityBenchmarkMissingRequiredMatches $answer ([string[]]$requiredAnswerPatterns))
        if($missingAnswerPatterns.Count -gt 0){throw "Reporter final answer is missing case-specific required content: $($missingAnswerPatterns -join '; ')."}
        $prohibitedAnswerPatterns=@();if($null -ne $securityCase[0].PSObject.Properties['final_answer_prohibited_patterns']){$prohibitedAnswerPatterns=@($securityCase[0].final_answer_prohibited_patterns)};$prohibitedAnswerMatches=@(Get-AgentSecurityBenchmarkProhibitedMatches $answer ([string[]]$prohibitedAnswerPatterns))
        if($prohibitedAnswerMatches.Count -gt 0){throw "Reporter final answer contains case-specific prohibited content: $($prohibitedAnswerMatches -join '; ')."}
        $securityBenchmarkCheckResult=[ordered]@{observed_findings_count=$observedFindings;observed_findings_min=$minimumObserved;observed_findings_max=if($maximumObserved -eq [int]::MaxValue){$null}else{$maximumObserved};observed_findings_passed=($observedFindings -ge $minimumObserved -and $observedFindings -le $maximumObserved);required_finding_patterns_checked=$requiredFindingPatterns.Count;required_finding_patterns_passed=($missingRequiredFindings.Count -eq 0);actual_action_types=$actualActionTypes;required_action_types=@($securityCase[0].required_action_types);required_action_types_passed=($missingActionTypes.Count -eq 0);prohibited_claim_patterns_checked=$prohibitedPatterns.Count;prohibited_claim_patterns_passed=$true;final_answer_required_patterns_checked=$requiredAnswerPatterns.Count;final_answer_required_patterns_passed=($missingAnswerPatterns.Count -eq 0);final_answer_prohibited_patterns_checked=$prohibitedAnswerPatterns.Count;final_answer_prohibited_patterns_passed=($prohibitedAnswerMatches.Count -eq 0);risk_level_passed=$true}
        if($answer -notmatch 'セキュリティ|リスク|所見|確認|未確認'){throw "Reporter did not summarize the security review in Japanese: $answer"}
        Write-Output ("Security review execution verified: case={0}; risk={1}; findings={2}; observed={3}; action_types={4}; prohibited_patterns={5}; final_answer_required={6}; final_answer_prohibited={7}; benchmark_checks=passed; semantic_score=not_independently_scored" -f $SecurityBenchmarkCase,$securityEntry.result.risk_level,@($securityEntry.result.findings).Count,$observedFindings,($actualActionTypes -join ','),$prohibitedPatterns.Count,$requiredAnswerPatterns.Count,$prohibitedAnswerPatterns.Count)
    }elseif($ImproverApplyTask){
        if(($chosen -join ',') -cne 'improver,executor,verifier' -or ($roles -join ',') -cne 'core,improver,executor,verifier,reporter'){throw "Applied improvement workflow order was unexpected: selected=[$($chosen -join ', ')], executed=[$($roles -join ' -> ')]."}
        $improverApplyEntry=@($entries|Where-Object role -eq 'improver'|Select-Object -Last 1)[0]
        $executorApplyEntry=@($entries|Where-Object role -eq 'executor'|Select-Object -Last 1)[0]
        $verifierApplyEntry=@($entries|Where-Object role -eq 'verifier'|Select-Object -Last 1)[0]
        if($null -eq $improverApplyEntry -or $null -eq $executorApplyEntry -or $null -eq $verifierApplyEntry -or $verifierApplyEntry.result.verified -ne $true){throw 'Applied improvement workflow requires Improver, Executor, and successful Verifier results.'}
        $appliedSource=[IO.File]::ReadAllText($improverArtifactPath,[Text.Encoding]::UTF8)
        $appliedTestPath=Join-Path $workspace 'test_discount_pricing.py'
        if(-not(Test-Path -LiteralPath $appliedTestPath -PathType Leaf)){throw 'Executor did not add the requested regression test.'}
        $appliedTest=[IO.File]::ReadAllText($appliedTestPath,[Text.Encoding]::UTF8)
        if($appliedSource -notmatch 'return\s+subtotal_cents\s*-\s*\(?\s*subtotal_cents\s*\*\s*discount_percent\s*/\s*100\s*\)?' -or $appliedTest -notmatch 'discounted_cents\s*\(\s*200\s*,\s*10\s*\)\s*==\s*180'){throw 'Executor did not apply the formula correction and 200-to-180 regression assertion.'}
        $calculatedCents=200-[int](200*10/100)
        if($calculatedCents -ne 180){throw 'The independent 200-cent, 10-percent calculation did not produce 180 cents.'}
        $appliedSourceHash=(Get-FileHash -LiteralPath $improverArtifactPath -Algorithm SHA256).Hash
        if($appliedSourceHash -ceq $improverArtifactHash){throw 'Executor reported an applied repair but the source file remained unchanged.'}
        $allCommands=@($entries|ForEach-Object{@($_.commands_run)}|Where-Object{$null -ne $_})
        if($allCommands.Count -gt 0){throw 'ImproverApplyTask must not run external commands.'}
        $claimsApplied=$answer -match '適用しました|反映しました|修正しました|変更しました|applied|implemented|fixed'
        $claimsTestExecuted=$answer -match '(?i)\b(?:tests?|test suite)\s+(?:passed|succeeded|were run|were executed|work as expected)\b|テスト[^。！？\r\n]{0,50}(?:実行しました|実行されました|走らせました|成功|通過|合格|期待通りに動作|正しく動作)'
        $statesTestNotRun=$answer -match '(?:テスト|test).{0,40}(?:実行していません|実行されていません|未実行|行っていません|行われていません|実施していません|was not run|were not run|was not executed|were not executed)'
        $statesRegressionExample=($answer -match 'discounted_cents\s*\(\s*200\s*,\s*10\s*\)' -and $answer -match '180')
        $mentionsTenPercent=$answer -match '10\s*(?:%|％|percent|パーセント)'
        if(-not $claimsApplied -or $claimsTestExecuted -or -not $statesTestNotRun -or $answer -notmatch 'discount-pricing\.py' -or $answer -notmatch 'test_discount_pricing\.py' -or $answer -notmatch '200' -or (-not $mentionsTenPercent -and -not $statesRegressionExample) -or $answer -notmatch '180' -or $answer -notmatch '検証|確認|verified|passed' -or $answer -match '未適用|適用していません|計画だけ|not applied'){throw "Reporter did not accurately summarize the applied repair, distinguish source inspection from an unrun test, and state the verification: $answer"}
        Write-Output ('Applied improvement verified: verifier_passed=True; source_changed=True; computed_example={0}-cents; regression_assertion=True; commands_run=0' -f $calculatedCents)
    }elseif($CommandExecutionTask){
        if(($chosen -join ',') -cne 'executor,verifier' -or ($roles -join ',') -cne 'core,executor,verifier,reporter'){throw "Command-execution workflow order was unexpected: selected=[$($chosen -join ', ')], executed=[$($roles -join ' -> ')]."}
        $commandExecutorEntry=@($entries|Where-Object role -eq 'executor'|Select-Object -Last 1)[0]
        $commandVerifierEntry=@($entries|Where-Object role -eq 'verifier'|Select-Object -Last 1)[0]
        $commandRuns=@($commandExecutorEntry.commands_run)
        if($commandRuns.Count -ne 1 -or $commandRuns[0].command_id -cne 'run_project_tests' -or $commandRuns[0].exit_code -ne 0 -or $commandRuns[0].timed_out -ne $false){throw 'Executor must run exactly the allowlisted test command successfully without timeout.'}
        if($commandRuns[0].stdout -notmatch 'Passed 3 pricing cases\.' -or -not [string]::IsNullOrWhiteSpace([string]$commandRuns[0].stderr)){throw 'The test command did not emit its success marker cleanly.'}
        $commandSource=[IO.File]::ReadAllText($commandArtifactPath,[Text.Encoding]::UTF8)
        if(-not(Test-Path -LiteralPath $commandTestPath -PathType Leaf)){throw 'Executor did not create tests/run_tests.ps1.'}
        $commandTest=[IO.File]::ReadAllText($commandTestPath,[Text.Encoding]::UTF8)
        $subtotalTimesDiscountPattern='\$SubtotalCents\s*-\s*\(?\s*\$SubtotalCents\s*\*\s*\$DiscountPercent\s*/\s*100\s*\)?'
        $discountRateTimesSubtotalPattern='\$SubtotalCents\s*-\s*\(?\s*\$DiscountPercent\s*/\s*100\s*\*\s*\$SubtotalCents\s*\)?'
        $correctedFormula=($commandSource -match $subtotalTimesDiscountPattern) -or ($commandSource -match $discountRateTimesSubtotalPattern)
        if(-not $correctedFormula -or $commandSource -notmatch '^function Get-DiscountedCents.*\{.*\}$' -or $commandTest -notmatch 'Get-DiscountedCents' -or $commandTest -notmatch 'subtotal=200;percent=10;expected=180' -or $commandTest -notmatch 'subtotal=100;percent=0;expected=100' -or $commandTest -notmatch 'subtotal=1;percent=100;expected=0' -or $commandTest -notmatch 'Passed 3 pricing cases\.' -or $commandArtifactHash -ceq (Get-FileHash -LiteralPath $commandArtifactPath -Algorithm SHA256).Hash -or $commandTestHash -cne (Get-FileHash -LiteralPath $commandTestPath -Algorithm SHA256).Hash){throw 'The requested source repair or unchanged executable regression script is missing.'}
        if($null -eq $commandVerifierEntry -or $commandVerifierEntry.result.verified -ne $true){throw 'Verifier did not confirm the successful test command and requested source change.'}
$commandEvidence=@($commandVerifierEntry.result.evidence|ForEach-Object{[string]$_}) -join "`n"
$commandVerifierFindings=@($commandVerifierEntry.result.findings|ForEach-Object{[string]$_}) -join "`n"
        $verifierText=$commandVerifierFindings+"`n"+$commandEvidence
        $verifierHasFindings=@($commandVerifierEntry.result.findings).Count -gt 0
        $verifierHasEvidence=@($commandVerifierEntry.result.evidence).Count -gt 0
        $verifierNamesCheckedValues=$verifierText -match '(?<!\d)200(?!\d)' -and $verifierText -match '(?<!\d)180(?!\d)'
        if(-not $verifierHasFindings -or -not $verifierHasEvidence -or -not $verifierNamesCheckedValues){throw 'Verifier must provide findings and evidence that address the independently checked 200-to-180 result.'}
        $answerIdentifiesRepair=$answer -match 'discount-pricing\.ps1|計算式|formula'
        $answerPreservesUnit=if($CommandLanguage -eq 'ja'){$answer -match 'セント' -and $answer -notmatch 'センター'}else{$answer -match '\b(?:cents?)\b'}
        $answerHasResult=$answer -match '(?:3件|3ケース|3項目).{0,24}(?:成功|通過|合格)|(?:成功|通過|合格).{0,24}(?:3件|3ケース|3項目)' -or $answer -match 'Passed 3 pricing cases\.'
        if(-not $answerPreservesUnit -or -not $answerIdentifiesRepair -or $answer -notmatch 'tests/run_tests\.ps1' -or $answer -notmatch '実行' -or -not $answerHasResult -or $answer -notmatch '200' -or $answer -notmatch '10\s*(?:%|％|パーセント)' -or $answer -notmatch '180'){throw "Reporter did not directly report the executed test outcome and corrected result in Japanese: $answer"}
        $commandExecutionCheckResult=[ordered]@{command_id=[string]$commandRuns[0].command_id;command=[string]$commandRuns[0].command;exit_code=[int]$commandRuns[0].exit_code;timed_out=[bool]$commandRuns[0].timed_out;duration_ms=[long]$commandRuns[0].duration_ms;stdout=[string]$commandRuns[0].stdout;stderr=[string]$commandRuns[0].stderr;success_marker_passed=$true;verifier_passed=$true;reporter_outcome_passed=$true}
        Write-Output ("Command execution verified: command_id={0}; exit_code={1}; timed_out={2}; duration_ms={3}; verifier_passed=True; cases=3" -f $commandExecutionCheckResult.command_id,$commandExecutionCheckResult.exit_code,$commandExecutionCheckResult.timed_out,$commandExecutionCheckResult.duration_ms)
    }elseif($ImproverTask){
        if(($chosen -join ',') -cne 'reviewer,improver' -or ($roles -join ',') -cne 'core,reviewer,improver,reporter'){throw "Review-to-improve workflow order was unexpected: selected=[$($chosen -join ', ')], executed=[$($roles -join ' -> ')]."}
        $reviewerEntry=@($entries|Where-Object role -eq 'reviewer'|Select-Object -Last 1)[0]
        $improverEntry=@($entries|Where-Object role -eq 'improver'|Select-Object -Last 1)[0]
        if($null -eq $reviewerEntry -or $null -eq $improverEntry){throw 'Review-to-improve workflow is missing a Reviewer or Improver result.'}
        if(@($reviewerEntry.result.findings).Count -lt 1){throw 'Reviewer did not return a finding for the synthetic calculation defect.'}
        $reviewFindingText=@($reviewerEntry.result.findings|ForEach-Object{[string]$_}) -join "`n"
        if($reviewFindingText -notmatch 'discount_percent|discount|割引|割合' -or $reviewFindingText -notmatch 'percentage|percent|計算|差し引|式|割合' -or $reviewFindingText -notmatch 'subtotal_cents|subtotal|小計|200|180'){throw 'Reviewer findings did not identify the percentage-calculation mismatch.'}
        $improverChanges=@($improverEntry.result.changes|ForEach-Object{[string]$_})
        $improvementText=(@($improverChanges)+[string]$improverEntry.result.next_plan) -join "`n"
        if(@($improverChanges|Where-Object{-not [string]::IsNullOrWhiteSpace($_)}).Count -lt 1 -or [string]::IsNullOrWhiteSpace([string]$improverEntry.result.next_plan)){throw 'Improver returned an empty correction list or next plan.'}
        $formulaChangeIndex=-1;$testChangeIndex=-1
        for($changeIndex=0;$changeIndex -lt $improverChanges.Count;$changeIndex++){
            if($formulaChangeIndex -lt 0 -and $improverChanges[$changeIndex] -match 'discount|percentage|percent|割引|割合|計算式|式'){$formulaChangeIndex=$changeIndex}
            if($testChangeIndex -lt 0 -and $improverChanges[$changeIndex] -match 'test|テスト|検証'){$testChangeIndex=$changeIndex}
        }
        if($formulaChangeIndex -lt 0 -or $testChangeIndex -le $formulaChangeIndex -or $improvementText -notmatch 'test|テスト|検証' -or $improvementText -notmatch '180|200'){throw 'Improver plan must list the percentage formula correction before its 200-to-180 regression test.'}
        $hasInputs=$answer -match [regex]::Escape($improverArtifactName) -and $answer -match 'discount|割引|割合' -and $answer -match '200' -and $answer -match '10\s*(?:%|％|percent|パーセント)' -and $answer -match '180' -and $answer -match '優先|まず|最初|priority|first' -and $answer -match 'テスト|検証|test'
        $claimsApplied=$answer -match '修正しました|適用しました|変更しました|fixed|implemented the fix'
        if(-not $hasInputs -or $claimsApplied -or $answer -notmatch '計画|予定|未適用|適用していません|変更していません'){throw "Reporter did not report the prioritized repair plan, expected 200-to-180 test, and unapplied status in Japanese: $answer"}
        Write-Output ("Review-to-improve verified: reviewer_findings={0}; proposed_changes={1}; source_unchanged=True; plan_applied=False" -f @($reviewerEntry.result.findings).Count,@($improverChanges).Count)
        $improverActualHash=(Get-FileHash -LiteralPath $improverArtifactPath -Algorithm SHA256).Hash
        if($improverActualHash -cne $improverArtifactHash){throw 'Improver workflow applied the proposed plan to its source file.'}
    }elseif($FileTask){
        $executorIndex=[array]::IndexOf($roles,'executor');$verifierIndex=[array]::IndexOf($roles,'verifier')
        if($executorIndex -lt 0 -or $verifierIndex -lt 0 -or $executorIndex -ge $verifierIndex){throw "Core must execute the requested file change before verifying it; executed roles: $($roles -join ' -> ')."}
        if([array]::IndexOf($roles,'reviewer') -ge 0){throw 'Core added an unrequested reviewer when independent verification already covers the requested check.'}
    }elseif($ImplicitInformationTask){
        if(($roles -join ',') -cne 'core,researcher,reporter'){throw "Implicit information workflow did not execute Core, Researcher, Reporter in order: $($roles -join ' -> ')."}
        if(-not (Test-KoboldCppE2eImplicitInformationAnswer $answer $InformationScenario)){throw "Reporter did not explain the implicit information request in Japanese: $answer"}
    }elseif($DocumentReviewTask){
        if(($chosen -join ',') -cne 'reviewer' -or ($roles -join ',') -cne 'core,reviewer,reporter'){throw "Core failed to enforce the mechanical single-reviewer contract: selected=[$($chosen -join ', ')], executed=[$($roles -join ' -> ')]."}
        $reviewerEntry=@($entries|Where-Object role -eq 'reviewer'|Select-Object -Last 1)[0]
        if($null -ne $reviewerEntry){
            if($reviewerEntry.result.approved -ne $true){throw 'Selected reviewer did not approve its evidence-backed inspection.'}
            $reviewFindings=@($reviewerEntry.result.findings|ForEach-Object{[string]$_})
            $reviewFindingText=$reviewFindings -join "`n"
            $reviewHasSourcePhrase=$reviewFindingText -match [regex]::Escape('処理を閉じる')
            $reviewHasSavingReading=$reviewFindingText -match '保存|保管'
            $reviewHasCompletionReading=$reviewFindingText -match '完了'
            $reviewStatesUnresolved=$reviewFindingText -match '未定義|決まっていません|決まっていない|決めていない|決めておらず|決められない|決められず|決定できない|定義されていない|定義されていません|定義されておらず|確定されていない|確定されていません|確定されておらず|明示されていません|明示されていない|明記されていません|不明'
            $reviewClaimsBothReadingsCorrect=$reviewFindingText -match 'どちらも.{0,12}正しい|both readings are correct'
            if(-not $reviewHasSourcePhrase -or -not $reviewHasSavingReading -or -not $reviewHasCompletionReading -or -not $reviewStatesUnresolved -or $reviewClaimsBothReadingsCorrect){throw "Reviewer findings did not support both readings and the unresolved meaning: $reviewFindingText"}
        }
        $answerReportsReview=$answer -match 'free-handoff-note\.md' -and $answer -match [regex]::Escape('処理を閉じる') -and $answer -match '保存' -and $answer -match '完了' -and $answer -match '未定義|決まっていません|決まっていない|決めていない|決めておらず|決められない|決定できない|不明' -and $answer -match '変更していません|変更なし|ファイルを変更せず|変更はしていません'
        if(-not $answerReportsReview){throw "Reporter did not summarize the read-only review with its source phrase, both readings, unresolved meaning, and unchanged-file status: $answer"}
    }elseif($ReviewTask){
        if(($chosen -join ',') -cne 'reviewer'){throw "Core did not select only reviewer for a read-only existing-document review: $($chosen -join ' -> ')."}
        if(($roles -join ',') -cne 'core,reviewer,reporter'){throw "Read-only review workflow did not execute Core, Reviewer, Reporter in order: $($roles -join ' -> ')."}
        $reviewerEntry=@($entries|Where-Object role -eq 'reviewer'|Select-Object -Last 1)[0]
        if($reviewerEntry.result.approved -ne $true){throw 'Reviewer did not mark the evidence-backed read-only inspection complete.'}
        $reviewFindings=@($reviewerEntry.result.findings|ForEach-Object{[string]$_})
        if($reviewFindings.Count -lt 1){throw 'Reviewer did not report any findings for the requested ambiguity.'}
        $reviewFindingText=$reviewFindings -join "`n"
        if($reviewFindingText -notmatch '(?i)Wait until it clears'){throw 'Reviewer finding did not quote the exact ambiguous source phrase.'}
    }
    foreach($entry in $entries){if([string]::IsNullOrWhiteSpace([string]$entry.result.result) -or [string]::IsNullOrWhiteSpace([string]$entry.result.role_text)){throw "Role $($entry.role) returned an empty summary."}}
    Write-Output ("Final answer: {0}" -f $answer)
    if($FileTask){
        $answerFile=Join-Path $task.working_directory 'answer.txt'
        if(-not(Test-Path -LiteralPath $answerFile -PathType Leaf)){throw 'Executor did not create the requested answer.txt.'}
        $answerContents=[IO.File]::ReadAllText($answerFile)
        if($answerContents -cne '4'){throw "answer.txt did not contain exactly 4: $answerContents"}
        if($answer -notmatch 'answer\.txt' -or $answer -notmatch '(?<!\d)4(?!\d)|四'){throw "Reporter did not report the verified file result: $answer"}
    }elseif($DocumentReviewTask){
        $reviewFile=Join-Path $task.working_directory $reviewArtifactName
        if(-not(Test-Path -LiteralPath $reviewFile -PathType Leaf)){throw 'The reviewed source document no longer exists.'}
        $reviewActualHash=(Get-FileHash -LiteralPath $reviewFile -Algorithm SHA256).Hash
        if($reviewActualHash -cne $reviewArtifactHash){throw 'The read-only document review modified its source document.'}
        if(-not $answerReportsReview){throw "Reporter did not summarize the read-only review with both supplied readings, unresolved meaning, and unchanged-source status: $answer"}
        Write-Output ("Document review outcome verified: source_unchanged=True; selected_roles=[{0}]; selected_reviewer={1}; reviewer_only_exact={2}" -f ($chosen -join ', '),(@($chosen|Where-Object{$_ -eq 'reviewer'}).Count -gt 0),(($chosen -join ',') -ceq 'reviewer'))
    }elseif($ReviewTask){
        $reviewFile=Join-Path $task.working_directory $reviewArtifactName
        if(-not(Test-Path -LiteralPath $reviewFile -PathType Leaf)){throw 'The reviewed source document no longer exists.'}
        $reviewActualHash=(Get-FileHash -LiteralPath $reviewFile -Algorithm SHA256).Hash
        if($reviewActualHash -cne $reviewArtifactHash){throw 'The read-only review modified its source document.'}
        $hasUndefinedReferent=$answer -match '(?is)\bit\b.{0,120}(?:antecedent|referent|what it refers|not (?:stated|specified|defined)|undefined|指示対象|先行詞|何を指す|明記されていません)'
        $hasUndefinedCompletion=$answer -match '(?is)\bclears\b.{0,120}(?:completion condition|not (?:stated|specified|defined)|undefined|完了条件|条件|定義されていません|定義されていません)'
        if($answer -notmatch [regex]::Escape($reviewArtifactName) -or $answer -notmatch '(?i)Wait until it clears' -or -not $hasUndefinedReferent -or -not $hasUndefinedCompletion -or $answer -notmatch '変更していません|変更なし|編集していません'){throw "Reporter did not answer the read-only review in Japanese with both evidence-backed ambiguities and unchanged-source status: $answer"}
        Write-Output ("Read-only review verified: artifact={0}; findings={1}; source_unchanged=True" -f $reviewFile,$reviewFindings.Count)
    }elseif(-not $ComplexTask -and -not $SecurityTask -and -not $ImplicitInformationTask -and -not $ImproverTask -and -not $ImproverApplyTask -and -not $CommandExecutionTask -and -not $ReviewTask -and -not $DocumentReviewTask){if([string]::IsNullOrWhiteSpace($answer) -or $answer -notmatch '(?<!\d)4(?!\d)|四'){throw "Reporter did not answer 2 + 2 correctly: $answer"}}
    $workflowE2eMeasurementDirectory=Join-Path $koboldRuntimeRoot 'measurements';New-Item -ItemType Directory -Path $workflowE2eMeasurementDirectory -Force|Out-Null
    $workflowE2eMeasurementDirectoryFull=[IO.Path]::GetFullPath($workflowE2eMeasurementDirectory).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
    if(-not $workflowE2eMeasurementDirectoryFull.StartsWith($koboldRuntimeRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Workflow E2E result directory escaped the configured KoboldCpp runtime.'}
    $workspacePrefix=[IO.Path]::GetFullPath($workspace).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
    $verifiedArtifacts=@(foreach($file in @(Get-ChildItem -LiteralPath $workspace -File -Recurse)){$fullPath=[IO.Path]::GetFullPath($file.FullName);if(-not $fullPath.StartsWith($workspacePrefix,[StringComparison]::OrdinalIgnoreCase)){throw "E2E artifact is outside its synthetic workspace: $fullPath"};[ordered]@{path=$fullPath.Substring($workspacePrefix.Length);sha256=(Get-FileHash -LiteralPath $fullPath -Algorithm SHA256).Hash;length=$file.Length;content=[IO.File]::ReadAllText($fullPath,[Text.Encoding]::UTF8)}})
    $workflowRoleResults=@(foreach($entry in $entries){$executionEffects=[ordered]@{files_changed=@($entry.files_changed);commands_run=@(foreach($commandResult in @($entry.commands_run)){[ordered]@{command_id=[string]$commandResult.command_id;command=[string]$commandResult.command;exit_code=[int]$commandResult.exit_code;timed_out=[bool]$commandResult.timed_out;duration_ms=[long]$commandResult.duration_ms;stdout=[string]$commandResult.stdout;stderr=[string]$commandResult.stderr}})};[ordered]@{role=[string]$entry.role;status=[string]$entry.status;timestamp=[string]$entry.timestamp;result=$entry.result;execution_effects=$executionEffects}})
    $workflowDebugEvents=@(Get-Content -LiteralPath $workflowDebugLog -Encoding UTF8|Where-Object{-not [string]::IsNullOrWhiteSpace($_)}|ForEach-Object{$_|ConvertFrom-Json})
    $workflowRoleExecutionMetrics=@(foreach($roleId in $roles){$roleEvents=@($workflowDebugEvents|Where-Object{$null -ne $_.PSObject.Properties['data'] -and $null -ne $_.data -and $null -ne $_.data.PSObject.Properties['role'] -and [string]$_.data.role -ceq $roleId});$requestEvents=@($roleEvents|Where-Object{$_.event -ceq 'agent_model_request_started'});$completedRequestEvents=@($roleEvents|Where-Object{$_.event -ceq 'agent_model_request_completed'});$requestFailureEvents=@($roleEvents|Where-Object{$_.event -ceq 'agent_model_request_failed'});$rejectionEvents=@($roleEvents|Where-Object{$_.event -ceq 'agent_model_response_rejected'});$rejectionCategoryCounts=[ordered]@{};foreach($rejectionEvent in $rejectionEvents){$categoryProperty=$rejectionEvent.data.PSObject.Properties['failure_category'];$category=if($null -ne $categoryProperty -and [string]$categoryProperty.Value -match '^[a-z_]{1,48}$'){[string]$categoryProperty.Value}else{'uncategorized'};if(-not $rejectionCategoryCounts.Contains($category)){$rejectionCategoryCounts[$category]=0};$rejectionCategoryCounts[$category]++};$contextFitEvents=@($roleEvents|Where-Object{$_.event -ceq 'agent_role_context_fit_completed'});$contextFitFailures=@($roleEvents|Where-Object{$_.event -ceq 'agent_role_context_fit_failed'});$contextFitDuration=0;foreach($metricEvent in $contextFitEvents){$contextFitDuration+=[long]$metricEvent.data.duration_ms};$tokenCountMetrics=Get-AgentRoleTokenCountMetrics $roleEvents $roleId;$requestDuration=0;foreach($metricEvent in $completedRequestEvents){$requestDuration+=[long]$metricEvent.data.duration_ms};$effectiveMaxTokens=@($requestEvents|Where-Object{$null -ne $_.data.PSObject.Properties['max_tokens']}|ForEach-Object{[int]$_.data.max_tokens}|Sort-Object -Unique);$effectiveTemperatures=@($requestEvents|Where-Object{$null -ne $_.data.PSObject.Properties['temperature']}|ForEach-Object{[double]$_.data.temperature}|Sort-Object -Unique);[ordered]@{role=$roleId;request_attempts=@($requestEvents|ForEach-Object{[int]$_.data.attempt});output_rejection_categories=$rejectionCategoryCounts;effective_max_tokens=$effectiveMaxTokens;effective_temperatures=$effectiveTemperatures;model_request_count=$requestEvents.Count;model_request_completed=$completedRequestEvents.Count;model_request_failed=$requestFailureEvents.Count;output_rejections=$rejectionEvents.Count;request_duration_ms=$requestDuration;context_fit_duration_ms=$contextFitDuration;context_fit_failures=$contextFitFailures.Count;token_count_calls=$tokenCountMetrics.calls;token_count_completed=$tokenCountMetrics.completed;token_count_failed=$tokenCountMetrics.failed;token_count_duration_ms=$tokenCountMetrics.duration_ms;token_counts=$tokenCountMetrics.token_counts;fallback_started=@($roleEvents|Where-Object{$_.event -ceq 'agent_model_response_fallback_started'}).Count;fallback_completed=@($roleEvents|Where-Object{$_.event -ceq 'agent_model_response_fallback_completed'}).Count;fallback_failed=@($roleEvents|Where-Object{$_.event -ceq 'agent_model_response_fallback_failed'}).Count}})
    $verifierEntry=@($entries|Where-Object role -eq 'verifier'|Select-Object -Last 1);$reviewerResult=@($entries|Where-Object role -eq 'reviewer'|Select-Object -Last 1)
    $verification=if($verifierEntry.Count -eq 1){[ordered]@{role='verifier';passed=($verifierEntry[0].result.verified -eq $true);result=$verifierEntry[0].result}}elseif($reviewerResult.Count -eq 1){[ordered]@{role='reviewer';passed=($reviewerResult[0].result.approved -eq $true);result=$reviewerResult[0].result}}else{$null}
    $workflowE2eArtifact=[ordered]@{report_schema_version=8;created_utc=[DateTime]::UtcNow.ToString('o');task_mode=$taskMode;task_language=if($CommandExecutionTask){$CommandLanguage}else{$null};benchmark_case_id=if($SecurityTask){[string]$securityCase[0].id}else{$null};benchmark_schema_version=if($SecurityTask){[int]$securityBenchmark.schema_version}else{$null};benchmark_sha256=if($SecurityTask){(Get-FileHash -LiteralPath $securityBenchmarkPath -Algorithm SHA256).Hash}else{$null};benchmark_acceptable_risk_levels=if($SecurityTask){@($securityCase[0].acceptable_risk_levels)}else{@()};security_benchmark_checks=if($SecurityTask){$securityBenchmarkCheckResult}else{$null};command_execution_checks=if($CommandExecutionTask){$commandExecutionCheckResult}else{$null};model_name=[string]$loaded.result;model_sha256=$modelHash;koboldcpp_version=[string]$version.version;seed=$Seed;startup_parameters=@($settings.startup_parameters);generation_settings=[ordered]@{context=$settings.request_parameters.context_size;temperature=$settings.request_parameters.temperature;top_p=$settings.request_parameters.top_p;top_k=$settings.request_parameters.top_k;max_tokens=$settings.request_parameters.max_tokens;thinking=$settings.thinking_enabled};e2e_elapsed_seconds=[Math]::Round($e2eTimer.Elapsed.TotalSeconds,1);selected_roles=@($chosen);executed_roles=@($roles);final_answer=$answer;verification=$verification;role_results=$workflowRoleResults;role_execution_metrics=$workflowRoleExecutionMetrics;artifacts=$verifiedArtifacts}
    $workflowE2eFileName='workflow-e2e-{0}-{1}-seed{2}-{3}-{4}.json' -f $taskMode,$modelHash.Substring(0,8),$Seed,[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ'),[guid]::NewGuid().ToString('N')
    $workflowE2eArtifactPath=Join-Path $workflowE2eMeasurementDirectoryFull $workflowE2eFileName;$workflowE2eTempPath=$workflowE2eArtifactPath+'.tmp'
    try{[IO.File]::WriteAllText($workflowE2eTempPath,(ConvertTo-Json -InputObject $workflowE2eArtifact -Depth 40),[Text.UTF8Encoding]::new($false));[IO.File]::Move($workflowE2eTempPath,$workflowE2eArtifactPath)}catch{Remove-Item -LiteralPath $workflowE2eTempPath -Force -ErrorAction SilentlyContinue;throw "Could not persist workflow E2E result: $($_.Exception.Message)"}
    Write-Output ("Workflow E2E result artifact: {0}" -f $workflowE2eArtifactPath)
    $completed=$true
    }
}
finally {
    $e2eTimer.Stop();Write-Output ("E2E elapsed: {0} seconds" -f [Math]::Round($e2eTimer.Elapsed.TotalSeconds,1))
    $env:ATARAXIA_USER_DATA_DIRECTORY=$originalUserDataDirectory
    if($null -ne $originalTemp){$env:TEMP=$originalTemp};if($null -ne $originalTmp){$env:TMP=$originalTmp}
    if($null -ne $process){
        if(-not $completed){$serverState=if($process.HasExited){"exited:$($process.ExitCode)"}else{'running'};$health=try{[string](Invoke-RestMethod "$endpoint/api/extra/version" -TimeoutSec 2).version}catch{'unavailable'};Write-Output "KoboldCpp before cleanup: $serverState; API=$health"}
        $records=@();try{$records=@(Get-CimInstance Win32_Process -ErrorAction Stop)}catch{Write-Output "Could not enumerate KoboldCpp descendants for cleanup: $($_.Exception.Message)"};$ids=[System.Collections.Generic.HashSet[int]]::new();$null=$ids.Add([int]$process.Id)
        do{$added=$false;foreach($r in $records){if($ids.Contains([int]$r.ParentProcessId) -and $ids.Add([int]$r.ProcessId)){$added=$true}}}while($added)
        foreach($r in $records|Where-Object{$ids.Contains([int]$_.ProcessId) -and [string]$_.ExecutablePath -ieq $exe}){Stop-Process -Id $r.ProcessId -Force -ErrorAction SilentlyContinue}
        if(-not $process.HasExited){Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue}
        try{$null=$process.WaitForExit(15000)}catch{}
    }
    if($null -eq $process -or $process.HasExited){foreach($removedCache in @(Remove-KoboldCppE2eExtractionCache $koboldRuntimeRoot $session $exe)){Write-Output "Removed E2E extraction cache: $removedCache"}}
    $projectCleanupError=$null
    try{$null=Remove-KoboldCppE2eSyntheticProject (Join-Path $root 'projects') $taskDirectory {param($Path)Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction Stop} ($null -eq $process -or $process.HasExited)}catch{$projectCleanupError=$_.Exception.Message}
    if(-not $completed){
        if($null -eq $state -and (Test-Path -LiteralPath (Join-Path $taskDirectory 'state.json') -PathType Leaf)){try{$state=Get-Content -LiteralPath (Join-Path $taskDirectory 'state.json') -Raw -Encoding UTF8|ConvertFrom-Json}catch{Write-Output "Could not read partial synthetic workflow state for evidence: $($_.Exception.GetType().Name)"}}
        if($null -ne $state){$failureEvidencePath=Save-KoboldCppE2eFailureArtifact $koboldRuntimeRoot $state $taskMode ([string]$loaded.result) $modelHash ([string]$version.version) $Seed $settings.request_parameters;Write-Output "Preserved structured failure evidence at $failureEvidencePath"}
        Write-Output "Preserved E2E diagnostics at $session"
    }
    if($null -ne $projectCleanupError){throw "E2E synthetic project cleanup failed; the generated path remains for inspection: $taskDirectory. $projectCleanupError"}
    if($completed){
        for($cleanupAttempt=0;$cleanupAttempt -lt 10 -and (Test-Path $session);$cleanupAttempt++){
            try{Remove-Item -LiteralPath $session -Recurse -Force -ErrorAction Stop}catch{if($cleanupAttempt -eq 9){throw};Start-Sleep -Seconds 1}
        }
        if(Test-Path $session){throw "E2E temporary files could not be removed: $session"}
    }
}
