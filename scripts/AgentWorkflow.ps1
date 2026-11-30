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

function Get-AgentCoreSingleRoleIntent([object]$Task) {
    $goal=[string]$Task.goal
    $question=($goal -match '[?？]') -or ($goal -match '(?i)^\s*(what|who|when|where|why|how|which|is|are|do|does|did|can|could|would|should)\b') -or ($goal -match '(?:とは|何|なに|誰|だれ|なぜ|どうして|どうやって|いつ|どこ|どれ|どちら|ですか|ますか)[。！？?]?$')
    $verbs='(create|write|draft|edit|modify|change|update|fix|implement|build|make|delete|remove|move|rename|refactor|run|execute|install|send|book|schedule|publish|deploy|commit|plan|review|audit|inspect|verify|validate|test|check|summarize|translate|analyze|compare)'
    $actionRequest=($goal -match ("(?i)^\s*(?:please\s+)?$verbs\b")) -or ($goal -match ("(?i)\b(?:please|can you|could you|would you|will you|help me|i want you to)\s+(?:\S+\s+){0,4}$verbs\b")) -or ($goal -match '(?:作成|修正|変更|実装|編集|更新|削除|移動|実行|起動|送信|公開|デプロイ|計画|レビュー|監査|確認|検証|要約|翻訳|分析).{0,20}(?:してください|してくれ|してもらえますか|できますか|して|お願い)')
    if($question -and -not $actionRequest){return 'researcher'}
    if(Test-AgentCoreQueryNeedsExecutor $Task){
        if(-not (Test-AgentCoreQueryRequestsPlan $Task) -and -not (Test-AgentCoreQueryRequestsSecurityReview $Task) -and -not (Test-AgentCoreQueryRequestsReview $Task) -and -not (Test-AgentCoreQueryRequestsVerification $Task)){return 'executor'}
        return ''
    }
    if(Test-AgentCoreQueryRequestsSecurityReview $Task){return 'security_reviewer'}
    if(Test-AgentCoreQueryRequestsPlan $Task){return 'planner'}
    if(Test-AgentCoreQueryRequestsReview $Task){return 'reviewer'}
    if(Test-AgentCoreQueryRequestsVerification $Task){return 'verifier'}
    if($goal -match '(?i)\b(?:summarize|translate|analyze|compare|explain|describe)\b|要約|翻訳|分析|比較|説明|解説'){return 'researcher'}
    return ''
}

function Test-AgentCoreQueryNeedsSingleRole([object]$Task) {
    return (-not [string]::IsNullOrWhiteSpace((Get-AgentCoreSingleRoleIntent $Task)))
}

function Test-AgentCoreQueryNeedsExecutor([object]$Task) {
    $goal=[string]$Task.goal
    if($goal -match '(?i)^\s*(?:how\s+(?:do|can|should|would)\s+i|how\s+to)\b|(?:方法|やり方|手順).{0,12}(?:教えて|説明)'){return $false}
    $changeIntent='(?i)\b(?:implement|fix|refactor)\b|\b(?:create|write|edit|modify|change|update|delete|remove|move|rename|add|build)\b.{0,100}(?:\b(?:file|document|folder|directory|code|feature|bug|application|app|program|repository|source|script|class|function|module|test suite)\b|\.[a-z0-9]{1,8}\b)|(?:\b(?:file|document|folder|directory|code|feature|bug|application|app|program|repository|source|script|class|function|module|test suite)\b|\.[a-z0-9]{1,8}\b).{0,100}\b(?:create|write|edit|modify|change|update|delete|remove|move|rename|add|build)\b|(?:作成|記述|編集|修正|変更|更新|削除|移動|名前変更|追加|実装|リファクタ).{0,60}(?:ファイル|文書|フォルダー|ディレクトリー|コード|機能|バグ|アプリ|プログラム|リポジトリ|ソース|スクリプト|クラス|関数|テスト)|(?:ファイル|文書|フォルダー|ディレクトリー|コード|機能|バグ|アプリ|プログラム|リポジトリ|ソース|スクリプト|クラス|関数|テスト).{0,60}(?:作成|記述|編集|修正|変更|更新|削除|移動|名前変更|追加|実装|リファクタ)'
    return ($goal -match $changeIntent)
}

function Test-AgentCoreQueryRequestsPlan([object]$Task) {
    return ([string]$Task.goal -match '(?i)\b(?:plan|roadmap|itinerary|action plan|work plan)\b|計画|行程|ロードマップ|工程表')
}

function Test-AgentCoreQueryRequestsReview([object]$Task) {
    if(Test-AgentCoreQueryRequestsSecurityReview $Task){return $false}
    return ([string]$Task.goal -match '(?i)\b(?:review|inspect|critique)\b|レビュー|査読|点検')
}

function Test-AgentCoreQueryRequestsSecurityReview([object]$Task) {
    $goal=[string]$Task.goal
    $security=$goal -match '(?i)\b(?:security|secure|vulnerabilit(?:y|ies)|threat|injection|exploit|authentication|authorization)\b|セキュリティ|脆弱性|脅威|インジェクション|認証|認可'
    $review=$goal -match '(?i)\b(?:review|audit|inspect|assess|check|analyze)\b|監査|レビュー|点検|評価|確認|分析'
    return ($security -and $review)
}

function Test-AgentCoreQueryRequestsVerification([object]$Task) {
    return ([string]$Task.goal -match '(?i)\b(?:verify|validate|test|confirm|check)\b|検証|確認|テスト')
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
    if(-not (Test-AgentCoreQueryNeedsExecutor $Task)){return @()}
    $expected=[System.Collections.Generic.List[string]]::new()
    if(Test-AgentCoreQueryRequestsPlan $Task){$expected.Add('planner')}
    $expected.Add('executor')
    if(Test-AgentCoreQueryRequestsSecurityReview $Task){$expected.Add('security_reviewer')}
    elseif(Test-AgentCoreQueryRequestsReview $Task){$expected.Add('reviewer')}
    if(Test-AgentCoreQueryRequestsVerification $Task){$expected.Add('verifier')}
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

function Agent-NextState([object]$State, [object]$Workflow, [object]$Stage, [object]$Result) {
    $State.results | Add-Member -NotePropertyName ([string]$Stage.id) -NotePropertyValue $Result -Force
    if ($null -ne $Stage.PSObject.Properties['increment_cycle'] -and [bool]$Stage.increment_cycle) { $State.cycle = [int]$State.cycle + 1 }
    $stageRole=Get-StructuredProperty $Stage 'role'
    if($stageRole.exists -and [string]$stageRole.value -eq 'reporter'){$State.phase=[string]$Workflow.terminal_state}
    else{$State.phase = Agent-ResolveTransition $Workflow $Stage $Result}
    return $State
}
