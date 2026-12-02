[CmdletBinding()]
param(
    [Parameter(ParameterSetName='New', Mandatory=$true)] [string]$New,
    [Parameter(ParameterSetName='Run', Mandatory=$true)] [string]$Run,
    [Parameter(ParameterSetName='Resume', Mandatory=$true)] [string]$Resume,
    [Parameter(ParameterSetName='Rollback', Mandatory=$true)] [string]$Rollback,
    [string]$ConfigPath = (Join-Path (Join-Path $PSScriptRoot '..\configs') 'config.json'),
    [int]$Step = 1,
    [string]$WorkflowDebugLogPath = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'WorkflowDebugLogging.ps1')
$script:workflowDebugLogPath=$WorkflowDebugLogPath
function Write-AgentWorkflowDebug([string]$Event,[System.Collections.IDictionary]$Data){$result=Write-AtaraxiaWorkflowDebugEvent $Event $Data $script:workflowDebugLogPath;if(-not $result.written){[Console]::Error.WriteLine("Workflow debug log write failed: $($result.error)")}}
trap { $failureMessage=[string]$_.Exception.Message;$failureOutput=Format-AgentFailureOutput $_;Write-AgentWorkflowDebug 'agent_runner_failed' ([ordered]@{exception_type=$_.Exception.GetType().FullName;exception=$failureMessage;script=[string]$_.InvocationInfo.ScriptName;line=[int]$_.InvocationInfo.ScriptLineNumber});[Console]::Error.WriteLine($failureOutput);$Host.SetShouldExit(1);exit 1 }
Write-AgentWorkflowDebug 'agent_runner_started' ([ordered]@{parameter_set=$PSCmdlet.ParameterSetName;step=$Step})
. (Join-Path $PSScriptRoot 'AgentCore.ps1')
. (Join-Path $PSScriptRoot 'AgentHarness.ps1')
. (Join-Path $PSScriptRoot 'PowerShellProcessRunner.ps1')
. (Join-Path $PSScriptRoot 'FileSystemWorkspaceStore.ps1')
. (Join-Path $PSScriptRoot 'Logging.ps1')
. (Join-Path $PSScriptRoot 'KoboldCppSettings.ps1')
. (Join-Path $PSScriptRoot 'KoboldCppApi.ps1')
. (Join-Path $PSScriptRoot 'SessionStore.ps1')
. (Join-Path $PSScriptRoot 'CommonPrompts.ps1')
. (Join-Path $PSScriptRoot 'TaskExecutionLock.ps1')

$harnessFileStore=New-AtaraxiaJsonFileStoreDependencies
if (-not (Test-AtaraxiaJsonStoreFile $ConfigPath $harnessFileStore)) { throw (Get-AppText 'config_file_missing' @($ConfigPath)) }
$config = Read-AtaraxiaJsonStoreFile $ConfigPath $harnessFileStore
if ([string]::IsNullOrWhiteSpace([string]$config.interface_language)) { throw (Get-AppText 'config_language_required') }
Set-AppLanguage ([string]$config.interface_language)
$koboldcppSettings = Import-KoboldCppSettings $config $ConfigPath
Agent-ValidateExecutionConfig $config
$config | Add-Member -NotePropertyName role_contracts -NotePropertyValue (Import-RoleContracts $config $ConfigPath) -Force
$workspaceReaderDependencies=New-AgentWorkspaceFileSystemDependencies
$harnessSettings = Import-AgentHarnessSettings $config $ConfigPath $harnessFileStore
$workspaceFileStore=New-AgentWorkspaceFileStoreDependencies
$processRunnerAdapter={param($Resolved,$WorkspaceDirectory)Invoke-AtaraxiaPowerShellProcess $Resolved $WorkspaceDirectory}.GetNewClosure()
$commandExecutionDependencies=New-AgentHarnessDependencies -RunCommand $processRunnerAdapter
if ([string]::IsNullOrWhiteSpace([string]$config.user_output_language)) { throw (Get-AppText 'output_language_required') }
$projectName = [string]$config.project_name
if ($projectName -notmatch '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$') { throw 'config.project_name must be a safe project folder name.' }
$projectDirectory = Join-Path (Join-Path $projectRoot 'projects') $projectName
$taskPath = if ($PSCmdlet.ParameterSetName -eq 'New') { Join-Path $projectDirectory "$New.task.json" } else { if ($PSCmdlet.ParameterSetName -eq 'Run') { $Run } elseif($PSCmdlet.ParameterSetName -eq 'Rollback'){$Rollback}else{$Resume} }
if ($PSCmdlet.ParameterSetName -eq 'New') {
    if ($New -notmatch '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$') { throw (Get-AppText 'task_name_invalid') }
    if (Test-AtaraxiaJsonStoreFile $taskPath $harnessFileStore) { throw "Task already exists: $taskPath" }
    Ensure-AtaraxiaJsonStoreDirectory (Split-Path -Parent $taskPath) $harnessFileStore
    $task = Agent-NewTaskTemplate $New $config.role_contracts
    Write-AtaraxiaJsonStoreFile $taskPath $task $harnessFileStore 20
    Write-AppLogEvent (New-AppLogEvent -Kind 'result' -Data ([ordered]@{ task_created=$true; path=$taskPath }))
    exit 0
}

$taskLockPath=Join-Path (Split-Path -Parent ([IO.Path]::GetFullPath($taskPath))) '.ataraxia-run.lock'
$taskLockDependencies=New-AgentTaskExecutionLockDependencies
$taskLock=Enter-AgentTaskExecutionLock $taskLockPath $taskLockDependencies
$state=[pscustomobject]@{phase='initializing'}
$stepCount=0
try {
$task = Read-AtaraxiaJsonStoreFile $taskPath $harnessFileStore
Write-AgentWorkflowDebug 'agent_task_loaded' ([ordered]@{task_path=[IO.Path]::GetFullPath($taskPath);goal_length=([string]$task.goal).Length;roles=@($task.roles|ForEach-Object{[string]$_.id});stage_ids=@($task.workflow.stages|ForEach-Object{[string]$_.id})})
$coreSupportChanged=$false
if($PSCmdlet.ParameterSetName -ne 'Rollback'){$coreSupportChanged=Agent-EnsureCoreWorkflow $task $config.role_contracts}
Agent-ValidateTask $task
if($coreSupportChanged){Write-AtaraxiaJsonStoreFile $taskPath $task $harnessFileStore 100}
if ($Step -eq 0 -or $Step -lt -1) { throw (Get-AppText 'step_invalid') }
$taskDir = Split-Path -Parent $taskPath
$config | Add-Member -NotePropertyName agent_common_prompt -NotePropertyValue (Get-AtaraxiaCommonPromptForTaskDirectory $taskDir) -Force
$workspaceDirectory = Resolve-AgentWorkspaceDirectory ([string]$task.working_directory) $taskDir $workspaceReaderDependencies
$statePath = Join-Path $taskDir 'state.json'
$journalPath = Join-Path $taskDir 'run-changes.json'
if($PSCmdlet.ParameterSetName -eq 'Rollback'){
    $restored=Restore-AgentRunChanges $workspaceDirectory $journalPath $statePath $workspaceFileStore
    Write-AppLogEvent (New-AppLogEvent -Kind 'result' -Data ([ordered]@{run_stopped=$true;restored_files=@($restored.restored_files);state_restored=[bool]$restored.state_restored}))
    exit 0
}
$sessionMetadataPath=Join-Path $taskDir 'session.json'
if(Test-AtaraxiaJsonStoreFile $sessionMetadataPath $harnessFileStore){
    $sessionMetadata=Read-AtaraxiaJsonStoreFile $sessionMetadataPath $harnessFileStore
    $generatedProperty=$sessionMetadata.PSObject.Properties['title_generated']
    if($null -ne $generatedProperty -and -not [bool]$generatedProperty.Value -and -not [string]::IsNullOrWhiteSpace([string]$task.goal)){
        $namer=@($task.roles|Where-Object{$_.id -eq 'session_namer'}|Select-Object -First 1)
        if($namer.Count -eq 0){$contract=@($config.role_contracts.generic_agent.roles|Where-Object{$_.id -eq 'session_namer'}|Select-Object -First 1);if($contract.Count -gt 0){$namer=@([pscustomobject]@{id='session_namer';system_prompt=$contract[0].system_prompt;purpose=$contract[0].purpose;input_schema=(Resolve-RoleContractSchema $config.role_contracts $contract[0].input_schema_ref);output_schema=(Resolve-RoleContractSchema $config.role_contracts $contract[0].output_schema_ref)})}}
        if($namer.Count -gt 0){
            $namerRole=$namer[0]
            $namerInput=[pscustomobject][ordered]@{first_prompt=[string]$task.goal}
            $namerInput=Agent-SelectRoleInput $namerInput $namerRole $config
            $namerSystem=Agent-GetRoleSystemPrompt $config $namerRole ([string]$namerRole.purpose)
            $namerMessages=@([pscustomobject]@{role='system';content=$namerSystem},[pscustomobject]@{role='user';content=(Agent-FormatInput $namerInput $config)})
            Write-AppLogEvent (New-AppLogEvent -Kind 'run' -Data ([ordered]@{role='session_namer'}))
            $compressorRole=@($task.roles|Where-Object{$_.id -eq 'context_compressor'}|Select-Object -First 1)
            Write-AgentWorkflowDebug 'agent_role_invocation_started' ([ordered]@{role='session_namer';phase='SessionNaming';message_count=$namerMessages.Count;query_length=([string]$task.goal).Length})
            try{$nameResult=Agent-InvokeRole $config $namerMessages (Agent-GetSchema 'session_namer' $namerRole) $namerRole.output_schema 'session_namer' $(if($compressorRole.Count -gt 0){$compressorRole[0]}else{$null});Write-AgentWorkflowDebug 'agent_role_invocation_completed' ([ordered]@{role='session_namer';phase='SessionNaming';output_fields=@($nameResult.PSObject.Properties|ForEach-Object{$_.Name})})}catch{Write-AgentWorkflowDebug 'agent_role_invocation_failed' ([ordered]@{role='session_namer';phase='SessionNaming';exception_type=$_.Exception.GetType().FullName;exception=$_.Exception.Message});throw}
            Set-AtaraxiaSessionTitle $taskDir ([string]$nameResult.title) 'agent' $harnessFileStore|Out-Null
        }
    }
}
function Save-AgentTaskState([string]$Path,[object]$State,[string]$Journal) { Agent-SaveState $Path $State $Journal $workspaceFileStore }
function Apply-AgentTaskWorkspaceChanges([string]$Workspace,[object[]]$Changes,[string]$Journal,[switch]$ValidateOnly) { Apply-AgentWorkspaceChanges $Workspace $Changes $Journal $workspaceFileStore -ValidateOnly:$ValidateOnly }
$null=New-AgentChangeJournal $journalPath $workspaceDirectory $statePath $workspaceFileStore
$state = if (Test-AtaraxiaJsonStoreFile $statePath $harnessFileStore) { Read-AtaraxiaJsonStoreFile $statePath $harnessFileStore 2097152 } else { [pscustomobject]@{ cycle=0; phase=[string]$task.workflow.stages[0].id; history=@(); results=[pscustomobject]@{} } }
$conversationPath=Join-Path $taskDir 'conversation.json'
$conversation=if(Test-AtaraxiaJsonStoreFile $conversationPath $harnessFileStore){Read-AtaraxiaJsonStoreFile $conversationPath 4194304}else{$null}
$state = Agent-ValidateState $state $task
$hasCoreRole=(@($task.roles|Where-Object{$_.id -eq 'core'}).Count -gt 0 -and $null -ne (Agent-GetWorkflowStage $task.workflow 'Core'))
$coreConfiguredProperty=Get-StructuredProperty $task.workflow 'core_configured'
if($hasCoreRole -and -not $coreConfiguredProperty.exists -and [string]$state.phase -ne 'Core'){
    $state.phase='Core';$state|Add-Member -NotePropertyName core_request_id -NotePropertyValue ([guid]::NewGuid().ToString('N')) -Force;Save-AgentTaskState $statePath $state $journalPath
}
if($hasCoreRole -and $coreConfiguredProperty.exists -and [bool]$coreConfiguredProperty.value){
    $goalChanged=([string](Get-StructuredProperty $task 'core_request_goal').value -cne [string]$task.goal)
    $atTerminal=([string]$state.phase -eq [string]$task.workflow.terminal_state)
    $waitingState=Get-StructuredProperty $task.workflow 'waiting_state';$awaitingUser=($waitingState.exists -and [string]$state.phase -eq [string]$waitingState.value)
    if($goalChanged -or (($atTerminal -or $awaitingUser) -and $PSCmdlet.ParameterSetName -eq 'Run')){
        $state.phase='Core';$state|Add-Member -NotePropertyName core_request_id -NotePropertyValue ([guid]::NewGuid().ToString('N')) -Force
        $state|Add-Member -NotePropertyName core_replans_this_query -NotePropertyValue 0 -Force
        Save-AgentTaskState $statePath $state $journalPath
    }
}
if($hasCoreRole -and [string]$state.phase -eq 'Core'){
    $stateRequestId=Get-StructuredProperty $state 'core_request_id'
    if(-not $stateRequestId.exists){$stateRequestId=[pscustomobject]@{exists=$true;value=[guid]::NewGuid().ToString('N')};$state|Add-Member -NotePropertyName core_request_id -NotePropertyValue $stateRequestId.value -Force;Save-AgentTaskState $statePath $state $journalPath}
    $taskRequestId=Get-StructuredProperty $task.workflow 'core_request_id'
    if($coreConfiguredProperty.exists -and [bool]$coreConfiguredProperty.value -and $taskRequestId.exists -and [string]$taskRequestId.value -ceq [string]$stateRequestId.value){
        $configuredCore=Agent-GetWorkflowStage $task.workflow 'Core';$state.phase=[string]$configuredCore.default_next;Save-AgentTaskState $statePath $state $journalPath
    }
}
$steps = if ($Step -eq -1) { [int]::MaxValue } else { $Step }
$stepCount = 0
$waitingState=Get-StructuredProperty $task.workflow 'waiting_state'
for ($i = 0; $i -lt $steps; $i++) {
    if ([string]$state.phase -eq [string]$task.workflow.terminal_state) { break }
    $replanState=Get-StructuredProperty $task.workflow 'replan_state'
    if($replanState.exists -and [string]$state.phase -eq [string]$replanState.value){
        $replanCount=Get-StructuredProperty $state 'core_replans_this_query';$count=if($replanCount.exists){[int]$replanCount.value}else{0}
        $replanLimit=Get-StructuredProperty $task.workflow 'max_core_replans_per_query';$limit=if($replanLimit.exists){[int]$replanLimit.value}else{2}
        if($count -ge $limit){throw 'The workflow reached its configured Core replan limit for this user query.'}
        $state.phase='Core';$state|Add-Member -NotePropertyName core_replans_this_query -NotePropertyValue ($count+1) -Force;$state|Add-Member -NotePropertyName core_request_id -NotePropertyValue ([guid]::NewGuid().ToString('N')) -Force;Save-AgentTaskState $statePath $state $journalPath
    }
    $phase = [string]$state.phase
    $stage = Agent-GetWorkflowStage $task.workflow $phase
    if ($null -eq $stage) { throw (Get-AppText 'stage_not_defined' @($phase)) }
    $role = [string]$stage.role
    $roleConfig = @($task.roles | Where-Object { $_.id -eq $role })[0]
    if ($null -eq $roleConfig) { throw (Get-AppText 'task_role_not_defined' @($role)) }
    $compressionConfig = if ($null -ne $config.PSObject.Properties['context_compression']) { $config.context_compression } else { $null }
    $compressorRoleId = if ($null -ne $compressionConfig -and $null -ne $compressionConfig.PSObject.Properties['role']) { [string]$compressionConfig.role } else { 'context_compressor' }
    $compressorRoleConfig = @($task.roles | Where-Object { $_.id -eq $compressorRoleId })[0]
    if ($null -ne $compressionConfig -and [bool]$compressionConfig.enabled) {
        $threshold = [int]$compressionConfig.trigger_tokens
        $estimatedTokens = Agent-EstimateTokens $config $state.results
        if ($estimatedTokens -gt $threshold) {
            if ($null -eq $compressorRoleConfig) { throw (Get-AppText 'task_role_not_defined' @($compressorRoleId)) }
            $state = Agent-CompressContext $config $task $state $compressorRoleConfig $phase ([int]$compressionConfig.target_tokens)
            Save-AgentTaskState $statePath $state $journalPath
        }
    }
    $system = Agent-GetRoleSystemPrompt $config $roleConfig ([string]$roleConfig.purpose)
    $phaseInput = Agent-GetPhaseInput $task $state $phase
    $workspaceContext=Get-AgentWorkspaceContext $workspaceDirectory $harnessSettings $workspaceReaderDependencies
    $phaseInput | Add-Member -NotePropertyName workspace_files -NotePropertyValue $workspaceContext.files -Force
    $mediaPayloads = @($workspaceContext.media)
    $phaseInput | Add-Member -NotePropertyName workspace_media -NotePropertyValue @($mediaPayloads | ForEach-Object { [pscustomobject][ordered]@{ path=$_.path; mime_type=$_.mime_type; sha256=$_.sha256; byte_length=$_.byte_length } }) -Force
    if ($phase -eq 'Route') {
        $routeOptions = @(Agent-GetRoutingOptions $task $state)
        if ($routeOptions.Count -eq 0) { throw 'The previous stage has no eligible routing options.' }
        $phaseInput | Add-Member -NotePropertyName available_next_stages -NotePropertyValue $routeOptions -Force
        $stage | Add-Member -NotePropertyName allowed_next_stages -NotePropertyValue @($routeOptions | ForEach-Object { [string]$_.id }) -Force
    }
    if($phase -eq 'Core'){
        $availableRoles=@(Agent-GetAvailableWorkflowRoles $task)
        $phaseInput|Add-Member -NotePropertyName available_roles -NotePropertyValue $availableRoles -Force
        $requiredWorkflowRoles=@(Get-AgentCoreExpectedWorkflowRoles $task)
        $phaseInput|Add-Member -NotePropertyName required_workflow_roles -NotePropertyValue $requiredWorkflowRoles -Force
    }
    if($role -eq 'executor'){$requiredHeadings=@(Get-AgentExplicitArtifactHeadings $task);$requiredPaths=@(Get-AgentExplicitArtifactPaths $task);$requiredMaximumLines=Get-AgentExplicitArtifactMaximumLines $task;if($null -eq $requiredMaximumLines){$requiredMaximumLines=0};$phaseInput|Add-Member -NotePropertyName required_artifact_headings -NotePropertyValue $requiredHeadings -Force;$phaseInput|Add-Member -NotePropertyName required_artifact_paths -NotePropertyValue $requiredPaths -Force;$phaseInput|Add-Member -NotePropertyName required_artifact_max_lines -NotePropertyValue ([int]$requiredMaximumLines) -Force}
    $phaseInput | Add-Member -NotePropertyName allowed_commands -NotePropertyValue @($harnessSettings.allowed_commands | ForEach-Object { [pscustomobject][ordered]@{ id=[string]$_.id; executable=[string]$_.executable; arguments_regex=[string]$_.arguments_regex } }) -Force
    $input = Agent-SelectRoleInput $phaseInput $roleConfig $config
    $userContent = Agent-FormatInput $input $config
    if ($mediaPayloads.Count -gt 0) { $userContent = ConvertTo-AgentMessageContent $userContent $mediaPayloads }
    $conversationMessages=Agent-GetConversationMessages $conversation $state
    $messages = @([pscustomobject]@{ role='system'; content=$system }) + @($conversationMessages) + @([pscustomobject]@{ role='user'; content=$userContent })
    $pendingIndex=-1
    for($historyIndex=$state.history.Count-1;$historyIndex -ge 0;$historyIndex--){$candidate=$state.history[$historyIndex];$candidateStatus=Get-StructuredProperty $candidate 'status';if([string]$candidate.phase -ceq $phase -and [string]$candidate.role -ceq $role -and $candidateStatus.exists -and [string]$candidateStatus.value -ceq 'running'){$pendingIndex=$historyIndex;break}}
    $pendingEntry=[pscustomobject][ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');cycle=$state.cycle;phase=$phase;role=$role;status='running';result=$null}
    if($pendingIndex -ge 0){$state.history[$pendingIndex]=$pendingEntry}else{$state.history=@($state.history)+@($pendingEntry)}
    Save-AgentTaskState $statePath $state $journalPath
    Write-AppLogEvent (New-AppLogEvent -Kind 'run' -Data ([ordered]@{ role=$role }))
    Write-AgentWorkflowDebug 'agent_role_invocation_started' ([ordered]@{role=$role;phase=$phase;message_count=$messages.Count;input_fields=@($input.PSObject.Properties|ForEach-Object{$_.Name});query_length=([string]$task.goal).Length})
    $outputValidator=$null;$outputNormalizer=$null;$outputFallback=$null
    if($phase -eq 'Core'){
        $outputValidator={param($coreOutput)Agent-ValidateDesignedWorkflow $task $coreOutput $state $config $ConfigPath|Out-Null}.GetNewClosure()
        $outputNormalizer={
            param($coreOutput)
            [string[]]$proposedRoles=@()
            if($null -ne $coreOutput.PSObject.Properties['workflow'] -and $null -ne $coreOutput.workflow -and $null -ne $coreOutput.workflow.PSObject.Properties['roles']){$proposedRoles=@($coreOutput.workflow.roles|ForEach-Object{[string]$_.role})}
            $normalized=Repair-AgentCoreWorkflowRoles $task $coreOutput
            [string[]]$normalizedRoles=@()
            if($null -ne $normalized.PSObject.Properties['workflow'] -and $null -ne $normalized.workflow -and $null -ne $normalized.workflow.PSObject.Properties['roles']){$normalizedRoles=@($normalized.workflow.roles|ForEach-Object{[string]$_.role})}
            Write-AgentWorkflowDebug 'core_workflow_roles_normalized' ([ordered]@{proposed_roles=$proposedRoles;normalized_roles=$normalizedRoles;changed=(($proposedRoles -join ',') -cne ($normalizedRoles -join ','))})
            return $normalized
        }.GetNewClosure()
    }
    elseif($role -eq 'executor'){$workspaceSnapshots=@($phaseInput.workspace_files);$outputNormalizer={param($executorOutput)$normalized=Normalize-AgentOperationLineTerminators $executorOutput;Normalize-AgentRequestedArtifactHeadings $task $normalized}.GetNewClosure();$outputValidator={param($executorOutput)Assert-AgentRequestedArtifactChanges $task $executorOutput|Out-Null;Assert-AgentRequestedArtifactLineLimit $task $executorOutput $workspaceSnapshots|Out-Null;Assert-AgentRequestedArtifactHeadings $task $executorOutput $workspaceSnapshots|Out-Null;$preview=Apply-AgentTaskWorkspaceChanges $workspaceDirectory @($executorOutput.file_changes) '' -ValidateOnly;if(-not $preview.valid){throw 'Workspace changes failed dry-run validation.'}}.GetNewClosure()}
    elseif($role -eq 'improver'){$userOutputLanguage=Get-AgentReporterOutputLanguage $task $config;$outputNormalizer={param($improverOutput)Normalize-AgentImproverPendingSummary $improverOutput $userOutputLanguage}.GetNewClosure()}
    elseif($role -eq 'researcher'){$outputValidator={param($researcherOutput)Assert-AgentResearcherResponseCompleteness $researcherOutput $task|Out-Null}.GetNewClosure()}
    elseif($role -eq 'security_reviewer'){$userOutputLanguage='Japanese';if($null -ne $config.PSObject.Properties['user_output_language']){$userOutputLanguage=[string]$config.user_output_language};$securityInput=$phaseInput;$outputNormalizer={param($securityOutput)Normalize-AgentSecurityReviewOutput $securityOutput $userOutputLanguage $securityInput}.GetNewClosure();$outputValidator={param($securityOutput)Assert-AgentSecurityReviewConsistency $securityOutput|Out-Null;Assert-AgentSecurityReviewCompleteness $securityOutput|Out-Null;Assert-AgentSecurityReviewEvidenceContract $securityOutput $securityInput|Out-Null}.GetNewClosure();$outputFallback={param($securityOutput,$reason)New-AgentSecurityReviewEvidenceLimitedFallback $securityInput $userOutputLanguage}.GetNewClosure()}
    elseif($role -eq 'verifier'){$workspaceSnapshots=@($phaseInput.workspace_files);$userOutputLanguage='Japanese';if($null -ne $config.PSObject.Properties['user_output_language']){$userOutputLanguage=[string]$config.user_output_language};$outputNormalizer={param($verifierOutput)Normalize-AgentRequestedArtifactVerification $task $verifierOutput $workspaceSnapshots $userOutputLanguage}.GetNewClosure();$outputValidator={param($verifierOutput)Assert-AgentRequestedArtifactVerification $task $verifierOutput $workspaceSnapshots|Out-Null}.GetNewClosure()}
    elseif($role -eq 'reporter'){$workspaceFiles=@($phaseInput.workspace_files);$outputNormalizer={param($reporterOutput)$incomplete=Normalize-AgentIncompleteReporterOutput $task $state $config $reporterOutput;$review=Normalize-AgentReadOnlyReviewReporterOutput $task $state $config $workspaceFiles $incomplete;$complete=Normalize-AgentReporterResponseCompleteness $task $review;Normalize-AgentReporterImprovementSummary $state $complete}.GetNewClosure();$outputValidator={param($reporterOutput)Assert-AgentReporterVerificationScope $reporterOutput $state (Get-AgentReporterOutputLanguage $task $config) $task|Out-Null;Assert-AgentReporterResponseCompleteness $reporterOutput $task|Out-Null}.GetNewClosure();$outputFallback={param($reporterOutput,$reason)Normalize-AgentReporterVerificationFallback $task $state $config $reporterOutput $reason}.GetNewClosure()}
    $requiredActions=@();if($role -eq 'executor'){$requiredActions=@($phaseInput.required_artifact_paths|ForEach-Object{Get-AgentExplicitArtifactAction $task ([string]$_)}|Where-Object{-not [string]::IsNullOrWhiteSpace($_)}|Select-Object -Unique)}
    $responseFormat=if($role -eq 'executor'){Agent-GetSchema -Role $role -RoleConfig $roleConfig -AllowedCommandIds @($phaseInput.allowed_commands|ForEach-Object{[string]$_.id}) -WorkspaceFiles @($phaseInput.workspace_files) -RequiredArtifactHeadings @($phaseInput.required_artifact_headings) -RequiredArtifactPaths @($phaseInput.required_artifact_paths) -RequiredArtifactActions $requiredActions}else{Agent-GetSchema $role $roleConfig}
    if($phase -eq 'Core'){$workflowRoleLimit=Get-AgentCoreWorkflowRoleLimit $task $config $ConfigPath;$preferredWorkflowRole=Get-AgentCorePreferredWorkflowRole $task;$expectedWorkflowRoles=@(Get-AgentCoreExpectedWorkflowRoles $task);$responseFormat=Agent-GetSchema $role $roleConfig $workflowRoleLimit $preferredWorkflowRole $null $null $expectedWorkflowRoles}
    $roleTimer=[Diagnostics.Stopwatch]::StartNew()
    try{$result = Agent-InvokeRole $config $messages $responseFormat $roleConfig.output_schema $role $compressorRoleConfig $null $outputValidator $outputNormalizer $outputFallback;$roleTimer.Stop();Write-AgentWorkflowDebug 'agent_role_invocation_completed' ([ordered]@{role=$role;phase=$phase;duration_ms=$roleTimer.ElapsedMilliseconds;output_fields=@($result.PSObject.Properties|ForEach-Object{$_.Name})})}catch{$roleTimer.Stop();Write-AgentWorkflowDebug 'agent_role_invocation_failed' ([ordered]@{role=$role;phase=$phase;duration_ms=$roleTimer.ElapsedMilliseconds;exception_type=$_.Exception.GetType().FullName;exception=$_.Exception.Message});throw}
    if($phase -eq 'Core'){
        Write-AgentWorkflowDebug 'core_workflow_install_started' ([ordered]@{planned_role_count=@($result.workflow.roles).Count;planned_roles=@($result.workflow.roles|ForEach-Object{[string]$_.role})})
        try{$task=Agent-InstallDesignedWorkflow $task $result $state $config $ConfigPath;$taskJson=$task|ConvertTo-Json -Depth 100;if([Text.Encoding]::UTF8.GetByteCount($taskJson) -gt 4194304){throw 'Task definition exceeds the 4 MiB safety limit.'};Write-AtaraxiaJsonStoreFile $taskPath $task $harnessFileStore 100;$stage=Agent-GetWorkflowStage $task.workflow 'Core';Write-AgentWorkflowDebug 'core_workflow_installed' ([ordered]@{stage_count=@($task.workflow.stages).Count;stage_ids=@($task.workflow.stages|ForEach-Object{[string]$_.id});next_stage=[string]$stage.default_next;terminal_state=[string]$task.workflow.terminal_state})}catch{Write-AgentWorkflowDebug 'core_workflow_install_failed' ([ordered]@{exception_type=$_.Exception.GetType().FullName;exception=$_.Exception.Message});throw}
    }
    $filesChanged = @()
    $commandsRun = @()
    if ($null -ne $stage.PSObject.Properties['changes_field']) {
        $changesProperty = $result.PSObject.Properties[[string]$stage.changes_field]
        $commandsProperty = $result.PSObject.Properties[[string]$stage.commands_field]
        if ($null -eq $changesProperty -or $null -eq $commandsProperty) { throw 'Executor result is missing configured file changes or commands.' }
        foreach ($command in @($commandsProperty.Value)) { Resolve-AgentAllowedCommand $harnessSettings $command | Out-Null }
        $changeResult = Apply-AgentTaskWorkspaceChanges $workspaceDirectory @($changesProperty.Value) $journalPath
        $filesChanged = @($changeResult.changed_files)
        $commandsRun = @(Invoke-AgentCommandBatch $harnessSettings $workspaceDirectory @($commandsProperty.Value) $commandExecutionDependencies)
        Sync-AgentChangeJournal $journalPath $workspaceDirectory $workspaceFileStore
    }
    $entry = [pscustomobject][ordered]@{ timestamp=[DateTime]::UtcNow.ToString('o'); cycle=$state.cycle; phase=$phase; role=$role; status='complete'; result=$result; files_changed=$filesChanged; commands_run=$commandsRun }
    $pendingIndex=-1
    for($historyIndex=$state.history.Count-1;$historyIndex -ge 0;$historyIndex--){$candidate=$state.history[$historyIndex];$candidateStatus=Get-StructuredProperty $candidate 'status';if([string]$candidate.phase -ceq $phase -and [string]$candidate.role -ceq $role -and $candidateStatus.exists -and [string]$candidateStatus.value -ceq 'running'){$pendingIndex=$historyIndex;break}}
    if($pendingIndex -ge 0){$state.history[$pendingIndex]=$entry}else{$state.history=@($state.history)+@($entry)}
    $state = Agent-NextState $state $task.workflow $stage $result
    Save-AgentTaskState $statePath $state $journalPath
    $stepCount++
    Write-AppLogEvent (New-AppLogEvent -Kind 'result' -Data ([ordered]@{ cycle=$state.cycle; phase=$phase; role=$role }))
    Write-AgentWorkflowDebug 'agent_role_state_advanced' ([ordered]@{role=$role;phase=$phase;next_phase=[string]$state.phase;step_count=$stepCount})
    if ($state.phase -eq $task.workflow.terminal_state) { Write-AppLogEvent (New-AppLogEvent -Kind 'result' -Data ([ordered]@{ task_completed=$true; step_count=$stepCount })); break }
    if($waitingState.exists -and [string]$state.phase -eq [string]$waitingState.value){Write-AppLogEvent (New-AppLogEvent -Kind 'result' -Data ([ordered]@{awaiting_user_query=$true;step_count=$stepCount}));break}
}
if(Test-AgentWorkspaceStoreFile $workspaceFileStore $journalPath){Remove-AgentWorkspaceStoreFile $workspaceFileStore $journalPath}
} finally {
    Write-AgentWorkflowDebug 'agent_runner_finished' ([ordered]@{final_phase=[string]$state.phase;step_count=$stepCount})
    Exit-AgentTaskExecutionLock $taskLock $taskLockDependencies
}
