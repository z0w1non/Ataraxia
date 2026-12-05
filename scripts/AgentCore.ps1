Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'Localization.ps1')
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'WorkspaceFileStorePort.ps1')
. (Join-Path $PSScriptRoot 'RoleContracts.ps1')
. (Join-Path $PSScriptRoot 'CommonPrompts.ps1')
. (Join-Path $PSScriptRoot 'AgentWorkflow.ps1')
. (Join-Path $PSScriptRoot 'AgentRoleExecution.ps1')
. (Join-Path $PSScriptRoot 'AgentState.ps1')
. (Join-Path $PSScriptRoot 'AgentValidation.ps1')

function Agent-NewTaskTemplate([string]$Name, [object]$RoleContracts = $null) {
    if ($null -eq $RoleContracts) { $RoleContracts = Import-RoleContracts ([pscustomobject]@{}) }
    $roleSpecs = @($RoleContracts.generic_agent.roles | ForEach-Object {
        [pscustomobject][ordered]@{
            id=[string]$_.id
            display_name=[string](Get-AppText ("gui_role_$($_.id)"))
            system_prompt=[string]$_.system_prompt
            purpose=[string]$_.purpose
            input_schema=Resolve-RoleContractSchema $RoleContracts $_.input_schema_ref
            output_schema=Resolve-RoleContractSchema $RoleContracts $_.output_schema_ref
        }
    })
    $stages = @(@{ id='Core'; role='core'; allowed_next_stages=@('Core'); default_next='Core'; transitions=@(@{ next='Core' }) })
    return [ordered]@{ name=$Name; goal=''; context=''; constraints=@(); working_directory=''; approved_command_ids=@(); approved_command_policy_hashes=[ordered]@{}; workflow=[ordered]@{ terminal_state='Complete'; waiting_state='AwaitUser'; replan_state='ReplanCore'; max_core_replans_per_query=2; stages=$stages }; roles=$roleSpecs }
}

function Agent-GetAvailableWorkflowRoles([object]$Task) {
    $nonWorkRoles=@('core','router','context_compressor','session_namer','reporter')
    return @($Task.roles|Where-Object{$_.id -notin $nonWorkRoles}|ForEach-Object{[pscustomobject][ordered]@{id=[string]$_.id;system_prompt=[string]$_.system_prompt;purpose=[string]$_.purpose}})
}

function Agent-EnsureCoreWorkflow([object]$Task,[object]$RoleContracts) {
    $changed=$false
    foreach($roleId in @('core','reporter')){
        $contract=@($RoleContracts.generic_agent.roles|Where-Object{$_.id -eq $roleId}|Select-Object -First 1)
        if($contract.Count -eq 0){throw "Required system role contract is missing: $roleId"}
        $existing=@($Task.roles|Where-Object{$_.id -eq $roleId}|Select-Object -First 1)
        if($existing.Count -eq 0){
            $Task.roles=@($Task.roles)+@([pscustomobject][ordered]@{id=$roleId;system_prompt=[string]$contract[0].system_prompt;purpose=[string]$contract[0].purpose;input_schema=Resolve-RoleContractSchema $RoleContracts $contract[0].input_schema_ref;output_schema=Resolve-RoleContractSchema $RoleContracts $contract[0].output_schema_ref})
            $changed=$true
        }
    }
    foreach($role in @($Task.roles)){
        $displayName=Get-StructuredProperty $role 'display_name'
        if(-not $displayName.exists -or [string]::IsNullOrWhiteSpace([string]$displayName.value)){$role|Add-Member -NotePropertyName display_name -NotePropertyValue (Get-AppText ("gui_role_$($role.id)")) -Force;$changed=$true}
    }
    $stages=@($Task.workflow.stages);$core=@($stages|Where-Object{$_.id -eq 'Core'}|Select-Object -First 1)
    if($null -eq $Task.workflow.PSObject.Properties['waiting_state']){$Task.workflow|Add-Member -NotePropertyName waiting_state -NotePropertyValue 'AwaitUser' -Force;$changed=$true}
    if($null -eq $Task.workflow.PSObject.Properties['replan_state']){$Task.workflow|Add-Member -NotePropertyName replan_state -NotePropertyValue 'ReplanCore' -Force;$changed=$true}
    if($null -eq $Task.workflow.PSObject.Properties['max_core_replans_per_query']){$Task.workflow|Add-Member -NotePropertyName max_core_replans_per_query -NotePropertyValue 2 -Force;$changed=$true}
    if($core.Count -eq 0){
        $firstStage=if($stages.Count -gt 0){[string]$stages[0].id}else{[string]$Task.workflow.terminal_state}
        $stages=@([pscustomobject][ordered]@{id='Core';role='core';allowed_next_stages=@($firstStage);default_next=$firstStage;transitions=@(@{next=$firstStage})})+@($stages)
        $changed=$true
    }elseif([string]$core[0].role -ne 'core'){throw 'The reserved Core stage is assigned to another role.'}
    elseif([string]$stages[0].id -ne 'Core'){$stages=@($core[0])+@($stages|Where-Object{$_.id -ne 'Core'});$changed=$true}
    if($null -ne $Task.workflow.PSObject.Properties['initial_stage']){$Task.workflow.PSObject.Properties.Remove('initial_stage');$changed=$true}
    $Task.workflow.stages=$stages
    return $changed
}

function Agent-InstallDesignedWorkflow([object]$Task,[object]$CoreResult,[object]$State=$null,[object]$Config=$null,[string]$ConfigPath='') {
    $design=Get-StructuredProperty $CoreResult 'workflow'
    if(-not $design.exists){throw 'Core role did not provide a workflow design.'}
    $rolesProperty=Get-StructuredProperty $design.value 'roles'
    if(-not $rolesProperty.exists){throw 'Core role did not provide workflow.roles.'}
    $specs=@($rolesProperty.value)
    $workflowSettings=Import-AgentWorkflowSettings $Config $ConfigPath
    if($specs.Count -lt 1 -or $specs.Count -gt $workflowSettings.max_workflow_roles){throw "Designed workflow must contain between 1 and the configured maximum of $($workflowSettings.max_workflow_roles) roles before the reporter is appended."}
    $roleIds=@(Agent-GetAvailableWorkflowRoles $Task|ForEach-Object{[string]$_.id})
    $internalRoles=@('core','router','context_compressor','session_namer')
    $requestNumber=1
    if($null -ne $Task.workflow.PSObject.Properties['request_count']){$requestNumber=[int]$Task.workflow.request_count+1}
    $prefix="Q${requestNumber}_"
    $mappedIds=@{};$stages=[System.Collections.Generic.List[object]]::new()
    $terminalState=[string]$Task.workflow.terminal_state
    for($specIndex=0;$specIndex -lt $specs.Count;$specIndex++){
        $spec=$specs[$specIndex];$roleId=[string]$spec.role;$displayProperty=Get-StructuredProperty $spec 'display_name';$displayName=if($displayProperty.exists){[string]$displayProperty.value}else{''}
        if($roleId -notin $roleIds -or $roleId -in $internalRoles -or $roleId -eq 'reporter'){throw "Core selected a role that is not available for workflow work: $roleId"}
        $mappedId="${prefix}Role$('{0:D2}' -f ($specIndex+1))"
        if($mappedId.Length -gt 32 -or $mappedId -in @('Core','Route','Complete','AwaitUser','ReplanCore') -or $mappedId -in $mappedIds.Values){throw 'Generated workflow role identifiers collide or exceed the stage identifier limit.'}
        $mappedIds[[string]$specIndex]=$mappedId
    }
    $reporterRole=@($Task.roles|Where-Object{[string]$_.id -eq 'reporter'}|Select-Object -First 1)
    if($reporterRole.Count -ne 1){throw 'Required reporter role definition is missing.'}
    $reporterDisplayProperty=Get-StructuredProperty $reporterRole[0] 'display_name'
    if(-not $reporterDisplayProperty.exists -or [string]::IsNullOrWhiteSpace([string]$reporterDisplayProperty.value)){throw 'Reporter role definition must provide a display_name.'}
    $reporterDisplayName=[string]$reporterDisplayProperty.value
    $reporterId='Report'
    do{$mappedReporterId=$prefix+$reporterId;if($mappedReporterId.Length -gt 32){$mappedReporterId=$mappedReporterId.Substring(0,32)};if(@($mappedIds.Values|Where-Object{$_ -ceq $mappedReporterId}).Count -gt 0){$reporterId+='Final'}}while(@($mappedIds.Values|Where-Object{$_ -ceq $mappedReporterId}).Count -gt 0)
    $mappedIds[[string]$specs.Count]=$mappedReporterId
    $allSpecs=@($specs)+@([pscustomobject]@{role='reporter';display_name=$reporterDisplayName})
    for($stageIndex=0;$stageIndex -lt $allSpecs.Count;$stageIndex++){
        $spec=$allSpecs[$stageIndex];$id=[string]$mappedIds[[string]$stageIndex];$roleId=[string]$spec.role;$displayProperty=Get-StructuredProperty $spec 'display_name';$displayName=if($displayProperty.exists){[string]$displayProperty.value}else{''}
        $nextId=if($stageIndex -lt ($allSpecs.Count-1)){[string]$mappedIds[[string]($stageIndex+1)]}else{$terminalState}
        $stage=[ordered]@{id=$id;role=$roleId;display_name=$displayName;allowed_next_stages=@($nextId);default_next=$nextId;transitions=@(@{next=$nextId})}
        if($roleId -eq 'executor'){$stage.changes_field='file_changes';$stage.commands_field='commands'}
        if($roleId -eq 'improver'){$stage.increment_cycle=$true}
        $stages.Add([pscustomobject]$stage)
    }
    $mappedInitial=[string]$mappedIds['0']
    $reachable=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    $pending=[System.Collections.Generic.Queue[string]]::new();$pending.Enqueue($mappedInitial)
    while($pending.Count -gt 0){$current=$pending.Dequeue();if(-not $reachable.Add($current)){continue};$currentStage=@($stages|Where-Object{$_.id -ceq $current})[0];foreach($target in @($currentStage.allowed_next_stages)){if($target -ne $terminalState -and $target -notin @('AwaitUser','ReplanCore')){$pending.Enqueue([string]$target)}}}
    foreach($stage in $stages){if(-not $reachable.Contains([string]$stage.id)){throw "Workflow stage '$($stage.id)' is unreachable from '$mappedInitial'."}}
    foreach($id in @($stages|ForEach-Object{[string]$_.id})){
        $canComplete=$false;$seen=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal);$todo=[System.Collections.Generic.Stack[string]]::new();$todo.Push($id)
        while($todo.Count -gt 0){$current=$todo.Pop();$currentStage=@($stages|Where-Object{$_.id -ceq $current})[0];foreach($target in @($currentStage.allowed_next_stages)){if($target -eq $terminalState){$canComplete=$true;break};if($target -notin @('AwaitUser','ReplanCore') -and $seen.Add([string]$target)){$todo.Push([string]$target)}};if($canComplete){break}}
        if(-not $canComplete){throw "No completion path exists from workflow stage '$id'."}
    }
    $coreStage=Agent-GetWorkflowStage $Task.workflow 'Core';$coreStage.allowed_next_stages=@($mappedInitial);$coreStage.default_next=$mappedInitial;$coreStage.transitions=@(@{next=$mappedInitial})
    $routeStage=Agent-GetWorkflowStage $Task.workflow 'Route'
    $retainedStages=[System.Collections.Generic.List[object]]::new()
    if($null -ne $State){
        $keepStageIds=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
        foreach($usedStageId in @($State.history|ForEach-Object{[string]$_.phase})){$null=$keepStageIds.Add($usedStageId)}
        $completedResultKeys=@($State.results.PSObject.Properties|ForEach-Object{[string]$_.Name})
        foreach($oldStage in @($Task.workflow.stages)){if([string]$oldStage.id -in $completedResultKeys){$null=$keepStageIds.Add([string]$oldStage.id)}}
        do{$added=$false;foreach($oldStage in @($Task.workflow.stages)){if(-not $keepStageIds.Contains([string]$oldStage.id)){continue};$allowed=Get-StructuredProperty $oldStage 'allowed_next_stages';if($allowed.exists){foreach($targetId in @($allowed.value)){if(@($Task.workflow.stages|Where-Object{$_.id -ceq [string]$targetId}).Count -gt 0 -and $keepStageIds.Add([string]$targetId)){$added=$true}}};$transitions=Get-StructuredProperty $oldStage 'transitions';if($transitions.exists){foreach($transition in @($transitions.value)){$target=Get-StructuredProperty $transition 'next';if($target.exists -and @($Task.workflow.stages|Where-Object{$_.id -ceq [string]$target.value}).Count -gt 0 -and $keepStageIds.Add([string]$target.value)){$added=$true}}}}}while($added)
        foreach($oldStage in @($Task.workflow.stages)){if($oldStage.id -in @('Core','Route')){continue};if($keepStageIds.Contains([string]$oldStage.id)){$retainedStages.Add($oldStage)}}
    }
    $requestId=if($null -ne $State -and $null -ne $State.PSObject.Properties['core_request_id']){[string]$State.core_request_id}else{[guid]::NewGuid().ToString('N')}
    $Task|Add-Member -NotePropertyName core_request_goal -NotePropertyValue ([string]$Task.goal) -Force
    $allStages=@($coreStage)+@($retainedStages.ToArray())+@($stages.ToArray());if($null -ne $routeStage){$allStages+=@($routeStage)}
    $Task.workflow=[pscustomobject][ordered]@{terminal_state='Complete';waiting_state='AwaitUser';replan_state='ReplanCore';max_core_replans_per_query=2;core_configured=$true;request_count=$requestNumber;core_request_id=$requestId;stages=$allStages}
    Agent-ValidateTask $Task
    return $Task
}

function Agent-ValidateDesignedWorkflow([object]$Task,[object]$CoreResult,[object]$State=$null,[object]$Config=$null,[string]$ConfigPath='') {
    Assert-AgentCoreWorkflowMatchesQuery $Task $CoreResult
    $taskJson=ConvertTo-Json -InputObject $Task -Depth 100
    $validationTask=ConvertFrom-Json -InputObject $taskJson
    $null=Agent-InstallDesignedWorkflow $validationTask $CoreResult $State $Config $ConfigPath
    return $true
}
