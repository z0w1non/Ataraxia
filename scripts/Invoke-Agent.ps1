[CmdletBinding()]
param(
    [Parameter(ParameterSetName='New', Mandatory=$true)] [string]$New,
    [Parameter(ParameterSetName='Run', Mandatory=$true)] [string]$Run,
    [Parameter(ParameterSetName='Resume', Mandatory=$true)] [string]$Resume,
    [Parameter(ParameterSetName='Rollback', Mandatory=$true)] [string]$Rollback,
    [string]$ConfigPath = (Join-Path (Join-Path $PSScriptRoot '..\configs') 'config.json'),
    [int]$Step = 1,
    [switch]$ContinueReporter,
    [switch]$CapturePromptInspection,
    [string]$WorkflowDebugLogPath = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'WorkflowDebugLogging.ps1')
$script:workflowDebugLogPath=$WorkflowDebugLogPath
function Write-AgentWorkflowDebug([string]$Event,[System.Collections.IDictionary]$Data){$result=Write-AtaraxiaWorkflowDebugEvent $Event $Data $script:workflowDebugLogPath;if(-not $result.written){[Console]::Error.WriteLine("Workflow debug log write failed: $($result.error)")}}
trap { $failureMessage=[string]$_.Exception.Message;$failureOutput=Format-AgentFailureOutput $_;Write-AgentWorkflowDebug 'agent_runner_failed' ([ordered]@{exception_type=$_.Exception.GetType().FullName;exception=$failureMessage;script=[string]$_.InvocationInfo.ScriptName;line=[int]$_.InvocationInfo.ScriptLineNumber});[Console]::Error.WriteLine($failureOutput);$Host.SetShouldExit(1);exit 1 }
Write-AgentWorkflowDebug 'agent_runner_started' ([ordered]@{parameter_set=$PSCmdlet.ParameterSetName;step=$Step;continue_reporter=[bool]$ContinueReporter})
if($ContinueReporter -and $PSCmdlet.ParameterSetName -ne 'Run'){throw 'Reporter continuation is supported only for an existing run.'}
. (Join-Path $PSScriptRoot 'AgentCore.ps1')
. (Join-Path $PSScriptRoot 'PromptInspection.ps1')
$promptInspectionBudget=[pscustomobject]@{maximum_bytes=4194304;remaining=4193792;status_reserve=512;omitted_events=0}
. (Join-Path $PSScriptRoot 'AgentHarness.ps1')
. (Join-Path $PSScriptRoot 'PowerShellProcessRunner.ps1')
. (Join-Path $PSScriptRoot 'FileSystemWorkspaceStore.ps1')
. (Join-Path $PSScriptRoot 'Logging.ps1')
. (Join-Path $PSScriptRoot 'KoboldCppSettings.ps1')
. (Join-Path $PSScriptRoot 'KoboldCppApi.ps1')
. (Join-Path $PSScriptRoot 'LmStudioTokenizer.ps1')
. (Join-Path $PSScriptRoot 'SessionStore.ps1')
. (Join-Path $PSScriptRoot 'ConversationStore.ps1')
. (Join-Path $PSScriptRoot 'CommonPrompts.ps1')
. (Join-Path $PSScriptRoot 'AgentProfiles.ps1')
. (Join-Path $PSScriptRoot 'AgentKnowledgeNotes.ps1')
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
if(-not [string]::IsNullOrWhiteSpace([string]$config.embedding_model_id)){$embeddingServer=[string]$config.api_server;$embeddingModel=[string]$config.embedding_model_id;$embeddingPath=[string]$config.embedding_path;$embeddingProvider={param($Texts)Invoke-AtaraxiaLocalWorkspaceEmbeddings $embeddingServer $embeddingModel $Texts $embeddingPath}.GetNewClosure();$workspaceReaderDependencies|Add-Member -NotePropertyName reference_embedding_provider -NotePropertyValue $embeddingProvider -Force;$workspaceReaderDependencies|Add-Member -NotePropertyName reference_embedding_fingerprint -NotePropertyValue ($embeddingServer+'|'+$embeddingModel+'|'+$embeddingPath) -Force}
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
$tokenizerRuntime=$null
try {
if([string]$config.token_count_request_format -ceq 'lmstudio-sdk'){$tokenizerRuntime=New-AtaraxiaLmStudioTokenizerRuntime;$config|Add-Member -NotePropertyName lmstudio_token_counter -NotePropertyValue $tokenizerRuntime.count_tokens -Force}
$task = Read-AtaraxiaJsonStoreFile $taskPath $harnessFileStore
Write-AgentWorkflowDebug 'agent_task_loaded' ([ordered]@{task_path=[IO.Path]::GetFullPath($taskPath);goal_length=([string]$task.goal).Length;roles=@($task.roles|ForEach-Object{[string]$_.id});stage_ids=@($task.workflow.stages|ForEach-Object{[string]$_.id})})
$coreSupportChanged=$false
if($PSCmdlet.ParameterSetName -ne 'Rollback'){$coreSupportChanged=Agent-EnsureCoreWorkflow $task $config.role_contracts}
Agent-ValidateTask $task
$taskApprovedCommandIds=@(Get-AgentTaskApprovedCommandIds $harnessSettings $task)
if($coreSupportChanged){Write-AtaraxiaJsonStoreFile $taskPath $task $harnessFileStore 100}
if ($Step -eq 0 -or $Step -lt -1) { throw (Get-AppText 'step_invalid') }
$taskDir = Split-Path -Parent $taskPath
$coreWorkflowEnabled=$true
$projectPath=''
$sessionParent=Split-Path -Parent $taskDir
if((Split-Path -Leaf $sessionParent) -ieq 'sessions'){$projectPath=Split-Path -Parent $sessionParent;$coreWorkflowEnabled=Get-AtaraxiaProjectCoreWorkflowEnabled $projectPath $harnessFileStore}
$commonPrompt=Get-AtaraxiaCommonPromptForTaskDirectory $taskDir
$profileCatalogPath=Get-AtaraxiaUserAgentProfileCatalogPath;$profileCatalog=if(Test-AtaraxiaJsonStoreFile $profileCatalogPath $harnessFileStore){Read-AtaraxiaJsonStoreFile $profileCatalogPath $harnessFileStore 1048576}else{New-AtaraxiaAgentProfileCatalog};$sessionMetadataPath=Join-Path $taskDir 'session.json';$sessionMetadata=if(Test-AtaraxiaJsonStoreFile $sessionMetadataPath $harnessFileStore){Read-AtaraxiaJsonStoreFile $sessionMetadataPath $harnessFileStore 262144}else{$null};$projectMetadataPath=if(-not [string]::IsNullOrWhiteSpace([string]$projectPath)){Join-Path $projectPath 'project.json'}else{''};$projectMetadata=if(-not [string]::IsNullOrWhiteSpace($projectMetadataPath) -and (Test-AtaraxiaJsonStoreFile $projectMetadataPath $harnessFileStore)){Read-AtaraxiaJsonStoreFile $projectMetadataPath $harnessFileStore 262144}else{$null};$sessionMacroName=if($null -ne $sessionMetadata -and $null -ne $sessionMetadata.PSObject.Properties['title']){[string]$sessionMetadata.title}else{''};$promptMacroContext=New-AtaraxiaPromptMacroContext $projectName $sessionMacroName ([string]$task.goal) ([DateTimeOffset]::Now);$commonPrompt=Expand-AtaraxiaPromptMacros $commonPrompt $promptMacroContext;$profilePrompt=Expand-AtaraxiaPromptMacros (Format-AtaraxiaAgentProfilePrompt (Get-AtaraxiaAgentProfileForSession $profileCatalog $sessionMetadata $projectMetadata)) $promptMacroContext;$promptSections=[System.Collections.Generic.List[string]]::new();if(-not [string]::IsNullOrWhiteSpace($commonPrompt)){$promptSections.Add($commonPrompt)};if(-not [string]::IsNullOrWhiteSpace($profilePrompt)){$promptSections.Add($profilePrompt)}
$knowledgeQuery=[string]$task.goal;$knowledgeEvidence=@();if(-not $ContinueReporter){$conversationPath=Join-Path $taskDir 'conversation.json';$conversation=if(Test-AtaraxiaJsonStoreFile $conversationPath $harnessFileStore){Get-AtaraxiaConversation $conversationPath}else{$null};$projectKnowledgeCatalog=Read-AtaraxiaProjectKnowledgeNoteCatalog $taskDir $harnessFileStore;$knowledgeScan=Get-AtaraxiaKnowledgeNoteScanText $projectKnowledgeCatalog $conversation $knowledgeQuery -ReplaceLatest;$knowledgeNoteQueries=[ordered]@{};$knowledgeScanState=[System.Collections.Generic.List[object]]::new();foreach($note in $projectKnowledgeCatalog.notes){if($null -ne $note.scan_depth){$noteScan=Get-AtaraxiaKnowledgeNoteScanText $projectKnowledgeCatalog $conversation $knowledgeQuery -ReplaceLatest -ScanDepth ([int]$note.scan_depth);$knowledgeNoteQueries[[string]$note.id]=$noteScan;$knowledgeScanState.Add([pscustomobject][ordered]@{id=[string]$note.id;scan_depth=[int]$note.scan_depth;query=$noteScan})}};$knowledgeTriggerContext=ConvertTo-Json -InputObject ([pscustomobject][ordered]@{default_scan=$knowledgeScan;note_scans=@($knowledgeScanState.ToArray());catalog_sha256=(Get-AtaraxiaKnowledgeNoteCatalogFingerprint $projectKnowledgeCatalog)}) -Depth 8 -Compress;$knowledgeEvidence=Get-AtaraxiaSessionKnowledgeEvidence $sessionMetadata $knowledgeQuery $knowledgeTriggerContext;if($null -eq $knowledgeEvidence){$knowledgeEvidence=@(Find-AtaraxiaKnowledgeNotes $projectKnowledgeCatalog $knowledgeScan -NoteQueries $knowledgeNoteQueries);if($null -ne $sessionMetadata){$knowledgeRead={param($Path)Read-AtaraxiaJsonStoreFile $Path $harnessFileStore}.GetNewClosure();$knowledgeWrite={param($Path,$Value)Write-AtaraxiaJsonStoreFile $Path $Value $harnessFileStore}.GetNewClosure();$sessionMetadata=Set-AtaraxiaSessionKnowledgeEvidence $taskDir $knowledgeQuery $knowledgeEvidence ([pscustomobject]@{read_json=$knowledgeRead;write_json=$knowledgeWrite}) $knowledgeTriggerContext}}}
$knowledgeEvidence=@($knowledgeEvidence)
$sessionParameterPreset=Get-AtaraxiaSessionModelParameterPreset $sessionMetadata;if($null -ne $sessionParameterPreset){$config|Add-Member -NotePropertyName override -NotePropertyValue (Copy-AtaraxiaModelParameterPresetValue $sessionParameterPreset.request_parameters) -Force}
$profilePrompt=Expand-AtaraxiaPromptMacros (Format-AtaraxiaAgentProfilePrompt (Get-AtaraxiaAgentProfileForSession $profileCatalog $sessionMetadata $projectMetadata)) $promptMacroContext;$promptSections=[System.Collections.Generic.List[string]]::new();if(-not [string]::IsNullOrWhiteSpace($commonPrompt)){$promptSections.Add($commonPrompt)};if(-not [string]::IsNullOrWhiteSpace($profilePrompt)){$promptSections.Add($profilePrompt)}
$config | Add-Member -NotePropertyName agent_common_prompt -NotePropertyValue ($promptSections -join "`r`n`r`n") -Force
$components=Get-AtaraxiaPromptComponentsForTaskDirectory $taskDir $harnessFileStore;$expandedComponents=ConvertTo-AtaraxiaExpandedPromptComponents @($components) $promptMacroContext;$config | Add-Member -NotePropertyName agent_prompt_components -NotePropertyValue @($expandedComponents) -Force
$config | Add-Member -NotePropertyName available_workflow_role_ids -NotePropertyValue @($task.roles|Where-Object{$_.id -notin @('core','router','context_compressor','session_namer')}|ForEach-Object{[string]$_.id}) -Force
$workspaceDirectory = Resolve-AgentWorkspaceDirectory ([string]$task.working_directory) $taskDir $workspaceReaderDependencies
$statePath = Join-Path $taskDir 'state.json'
$journalPath = Join-Path $taskDir 'run-changes.json'
if($PSCmdlet.ParameterSetName -eq 'Rollback'){
    $restored=Restore-AgentRunChanges $workspaceDirectory $journalPath $statePath $workspaceFileStore
    Write-AppLogEvent (New-AppLogEvent -Kind 'result' -Data ([ordered]@{run_stopped=$true;restored_files=@($restored.restored_files);state_restored=[bool]$restored.state_restored}))
    exit 0
}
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
if($ContinueReporter){$continuationStage=Enter-AgentReporterContinuation $task $state;Save-AgentTaskState $statePath $state $journalPath;Write-AgentWorkflowDebug 'reporter_continuation_started' ([ordered]@{stage=[string]$continuationStage.id;cycle=[int]$state.cycle})}
$hasCoreRole=(@($task.roles|Where-Object{$_.id -eq 'core'}).Count -gt 0 -and $null -ne (Agent-GetWorkflowStage $task.workflow 'Core'))
$coreConfiguredProperty=Get-StructuredProperty $task.workflow 'core_configured'
if(-not $ContinueReporter -and $hasCoreRole -and -not $coreConfiguredProperty.exists -and [string]$state.phase -ne 'Core'){
    $state.phase='Core';$state|Add-Member -NotePropertyName core_request_id -NotePropertyValue ([guid]::NewGuid().ToString('N')) -Force;Save-AgentTaskState $statePath $state $journalPath
}
if(-not $ContinueReporter -and $hasCoreRole -and $coreConfiguredProperty.exists -and [bool]$coreConfiguredProperty.value){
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
    if($coreWorkflowEnabled -and $coreConfiguredProperty.exists -and [bool]$coreConfiguredProperty.value -and $taskRequestId.exists -and [string]$taskRequestId.value -ceq [string]$stateRequestId.value){
        $configuredCore=Agent-GetWorkflowStage $task.workflow 'Core';$state.phase=[string]$configuredCore.default_next;Save-AgentTaskState $statePath $state $journalPath
    }
}
$steps = if ($Step -eq -1) { [int]::MaxValue } else { $Step }
$stepCount = 0
$workspaceReferenceCache=@{}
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
    if($phase -eq 'Core' -and -not $coreWorkflowEnabled){
        $researcher=@($task.roles|Where-Object{[string]$_.id -ceq 'researcher'}|Select-Object -First 1)
        if($researcher.Count -ne 1){throw 'Disabling the Core workflow requires the researcher role for a read-only direct answer.'}
        $bypassResult=[pscustomobject][ordered]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='researcher';display_name='調査して回答'})};result='Coreによる役割連鎖はプロジェクト設定で無効です。読み取り専用の調査と回答を実行します。'}
        $task=Agent-InstallDesignedWorkflow $task $bypassResult $state $config $ConfigPath
        $coreStage=Agent-GetWorkflowStage $task.workflow 'Core';$state.phase=[string]$coreStage.default_next
        $phase=[string]$state.phase;$stage=Agent-GetWorkflowStage $task.workflow $phase;$role=[string]$stage.role
        $taskJson=$task|ConvertTo-Json -Depth 100;if([Text.Encoding]::UTF8.GetByteCount($taskJson) -gt 4194304){throw 'Task definition exceeds the 4 MiB safety limit.'};Write-AtaraxiaJsonStoreFile $taskPath $task $harnessFileStore 100;Save-AgentTaskState $statePath $state $journalPath
        Write-AgentWorkflowDebug 'core_workflow_bypassed' ([ordered]@{reason='project_setting_disabled';selected_roles=@('researcher','reporter');side_effect_roles_excluded=@('executor','improver')})
    }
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
    $phaseInput = Agent-GetPhaseInput $task $state $phase $role
    $mediaSelection=$task.PSObject.Properties['request_media_paths'];$referenceSelection=$task.PSObject.Properties['request_reference_paths'];$referenceHashSelection=$task.PSObject.Properties['request_reference_hashes'];$workspaceArguments=@{WorkspaceDirectory=$workspaceDirectory;Settings=$harnessSettings;Dependencies=$workspaceReaderDependencies;Query=[string]$task.goal;ReferenceCache=$workspaceReferenceCache}
    if($null -ne $mediaSelection){$workspaceArguments.MediaPaths=@($mediaSelection.Value);$workspaceArguments.OnlySelectedMedia=$true};if($null -ne $referenceSelection){$workspaceArguments.ReferencePaths=@($referenceSelection.Value)};if($null -ne $referenceHashSelection){$workspaceArguments.ExpectedSourceHashes=$referenceHashSelection.Value}
    $workspaceContext=Get-AgentWorkspaceContext @workspaceArguments
    $phaseInput | Add-Member -NotePropertyName workspace_files -NotePropertyValue $workspaceContext.files -Force
    $mediaPayloads = @($workspaceContext.media)
    Assert-AgentInputMediaCapabilities $mediaPayloads $config
    $phaseInput | Add-Member -NotePropertyName workspace_media -NotePropertyValue @($mediaPayloads | ForEach-Object { [pscustomobject][ordered]@{ path=$_.path; mime_type=$_.mime_type; sha256=$_.sha256; byte_length=$_.byte_length } }) -Force
    if($knowledgeEvidence.Count -gt 0 -and $role -in @($config.available_workflow_role_ids)){$phaseInput=Add-AtaraxiaKnowledgeEvidenceToRoleInput $phaseInput $knowledgeEvidence}
    if(@($workspaceContext.references).Count -gt 0 -and $role -in @($config.available_workflow_role_ids)){$phaseInput=Add-AtaraxiaWorkspaceReferenceContext $phaseInput @($workspaceContext.references)}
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
    $phaseInput | Add-Member -NotePropertyName allowed_commands -NotePropertyValue @($harnessSettings.allowed_commands | Where-Object{[string]$_.id -in $taskApprovedCommandIds} | ForEach-Object { [pscustomobject][ordered]@{ id=[string]$_.id; executable=[string]$_.executable; arguments_regex=[string]$_.arguments_regex } }) -Force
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
    elseif($role -eq 'executor'){$workspaceSnapshots=@($phaseInput.workspace_files);$outputNormalizer={param($executorOutput)$normalized=Normalize-AgentOperationLineTerminators $executorOutput;$structured=Convert-AgentArtifactSectionsToWorkspaceChanges $task $workspaceSnapshots $normalized;Normalize-AgentRequestedArtifactHeadings $task $structured}.GetNewClosure();$outputValidator={param($executorOutput)Assert-AgentRequestedArtifactChanges $task $executorOutput|Out-Null;Assert-AgentRequestedArtifactLineLimit $task $executorOutput $workspaceSnapshots|Out-Null;Assert-AgentRequestedArtifactHeadings $task $executorOutput $workspaceSnapshots|Out-Null;$preview=Apply-AgentTaskWorkspaceChanges $workspaceDirectory @($executorOutput.file_changes) '' -ValidateOnly;if(-not $preview.valid){throw 'Workspace changes failed dry-run validation.'}}.GetNewClosure()}
    elseif($role -eq 'improver'){$userOutputLanguage=Get-AgentReporterOutputLanguage $task $config;$outputNormalizer={param($improverOutput)Normalize-AgentImproverPendingSummary $improverOutput $userOutputLanguage}.GetNewClosure()}
    elseif($role -eq 'researcher'){$outputValidator={param($researcherOutput)Assert-AgentResearcherResponseCompleteness $researcherOutput $task|Out-Null}.GetNewClosure()}
    elseif($role -eq 'security_reviewer'){$userOutputLanguage='Japanese';if($null -ne $config.PSObject.Properties['user_output_language']){$userOutputLanguage=[string]$config.user_output_language};$securityInput=$phaseInput;$outputNormalizer={param($securityOutput)Normalize-AgentSecurityReviewOutput $securityOutput $userOutputLanguage $securityInput}.GetNewClosure();$outputValidator={param($securityOutput)Assert-AgentSecurityReviewConsistency $securityOutput|Out-Null;Assert-AgentSecurityReviewCompleteness $securityOutput|Out-Null;Assert-AgentSecurityReviewEvidenceContract $securityOutput $securityInput|Out-Null}.GetNewClosure();$outputFallback={param($securityOutput,$reason)New-AgentSecurityReviewEvidenceLimitedFallback $securityInput $userOutputLanguage}.GetNewClosure()}
    elseif($role -eq 'verifier'){$workspaceSnapshots=@($phaseInput.workspace_files);$userOutputLanguage='Japanese';if($null -ne $config.PSObject.Properties['user_output_language']){$userOutputLanguage=[string]$config.user_output_language};$outputNormalizer={param($verifierOutput)Normalize-AgentRequestedArtifactVerification $task $verifierOutput $workspaceSnapshots $userOutputLanguage}.GetNewClosure();$outputValidator={param($verifierOutput)Assert-AgentRequestedArtifactVerification $task $verifierOutput $workspaceSnapshots|Out-Null}.GetNewClosure()}
    elseif($role -eq 'reporter'){$workspaceFiles=@($phaseInput.workspace_files);$outputNormalizer={param($reporterOutput)$incomplete=Normalize-AgentIncompleteReporterOutput $task $state $config $reporterOutput;$review=Normalize-AgentReadOnlyReviewReporterOutput $task $state $config $workspaceFiles $incomplete;$complete=Normalize-AgentReporterResponseCompleteness $task $review;$summary=Normalize-AgentReporterImprovementSummary $state $complete;$units=Normalize-AgentReporterUnitTerminology $task $summary (Get-AgentReporterOutputLanguage $task $config);Normalize-AgentReporterCommandEvidence $state $units (Get-AgentReporterOutputLanguage $task $config) $task}.GetNewClosure();$outputValidator={param($reporterOutput)Assert-AgentReporterVerificationScope $reporterOutput $state (Get-AgentReporterOutputLanguage $task $config) $task|Out-Null;Assert-AgentReporterCommandResultCompleteness $reporterOutput $state $task|Out-Null;Assert-AgentReporterResponseCompleteness $reporterOutput $task|Out-Null}.GetNewClosure();$outputFallback={param($reporterOutput,$reason)Normalize-AgentReporterVerificationFallback $task $state $config $reporterOutput $reason}.GetNewClosure()}
    $outputValidator=New-AgentUserVisibleOutputValidator (Get-AgentReporterOutputLanguage $task $config) $role $outputValidator
    $requiredActions=@();if($role -eq 'executor'){$requiredActions=@($phaseInput.required_artifact_paths|ForEach-Object{Get-AgentExplicitArtifactAction $task ([string]$_)}|Where-Object{-not [string]::IsNullOrWhiteSpace($_)}|Select-Object -Unique)}
    $responseFormat=if($role -eq 'executor'){Agent-GetSchema -Role $role -RoleConfig $roleConfig -AllowedCommandIds $taskApprovedCommandIds -WorkspaceFiles @($phaseInput.workspace_files) -RequiredArtifactHeadings @($phaseInput.required_artifact_headings) -RequiredArtifactPaths @($phaseInput.required_artifact_paths) -RequiredArtifactActions $requiredActions -RequiredArtifactMaxLines ([int]$phaseInput.required_artifact_max_lines)}else{Agent-GetSchema $role $roleConfig}
    if($phase -eq 'Core'){$workflowRoleLimit=Get-AgentCoreWorkflowRoleLimit $task $config $ConfigPath;$preferredWorkflowRole=Get-AgentCorePreferredWorkflowRole $task;$expectedWorkflowRoles=@(Get-AgentCoreExpectedWorkflowRoles $task);$responseFormat=Agent-GetSchema $role $roleConfig $workflowRoleLimit $preferredWorkflowRole $null $null $expectedWorkflowRoles}
    $roleDependencies=$null
    if($CapturePromptInspection){
        $inspection=[pscustomobject][ordered]@{schema_version=1;event_kind='role_input';phase=[string]$phase;role=[string]$role;messages=@($messages);response_format=$responseFormat};$null=Write-AgentPromptInspectionEvent $inspection $true $promptInspectionBudget
        $onRequestPrepared={param($ObservedRole,$Attempt,$Request)$event=[pscustomobject][ordered]@{schema_version=1;event_kind='completion_request';phase=[string]$phase;role=[string]$ObservedRole;attempt=[int]$Attempt;endpoint=([string]$config.api_server+[string]$config.generate_path);request=$Request};$null=Write-AgentPromptInspectionEvent $event $true $promptInspectionBudget}.GetNewClosure()
        $onTokenCountPrepared={param($ObservedRole,$Protocol,$Endpoint,$Request)$event=[pscustomobject][ordered]@{schema_version=1;event_kind='tokenizer_request';phase=[string]$phase;role=[string]$ObservedRole;protocol=[string]$Protocol;endpoint=[string]$Endpoint;request=$Request};$null=Write-AgentPromptInspectionEvent $event $true $promptInspectionBudget}.GetNewClosure()
        $onTokenCountCompleted={param($ObservedRole,$Kind,$TokenCount,$DurationMs)$event=[pscustomobject][ordered]@{schema_version=1;event_kind='tokenizer_result';phase=[string]$phase;role=[string]$ObservedRole;kind=[string]$Kind;token_count=[int]$TokenCount;duration_ms=[long]$DurationMs};$null=Write-AgentPromptInspectionEvent $event $true $promptInspectionBudget}.GetNewClosure()
        $roleDependencies=New-AgentDependencies -OnRequestPrepared $onRequestPrepared -OnTokenCountPrepared $onTokenCountPrepared -OnTokenCountCompleted $onTokenCountCompleted
    }
    $roleTimer=[Diagnostics.Stopwatch]::StartNew()
    try{$result = Agent-InvokeRole $config $messages $responseFormat $roleConfig.output_schema $role $compressorRoleConfig $roleDependencies $outputValidator $outputNormalizer $outputFallback;$roleTimer.Stop();Write-AgentWorkflowDebug 'agent_role_invocation_completed' ([ordered]@{role=$role;phase=$phase;duration_ms=$roleTimer.ElapsedMilliseconds;output_fields=@($result.PSObject.Properties|ForEach-Object{$_.Name})})}catch{$roleTimer.Stop();Write-AgentWorkflowDebug 'agent_role_invocation_failed' ([ordered]@{role=$role;phase=$phase;duration_ms=$roleTimer.ElapsedMilliseconds;exception_type=$_.Exception.GetType().FullName;exception=$_.Exception.Message});throw}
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
        $null=Resolve-AgentTaskCommandBatch $harnessSettings $task @($commandsProperty.Value)
        $changeResult = Apply-AgentTaskWorkspaceChanges $workspaceDirectory @($changesProperty.Value) $journalPath
        $filesChanged = @($changeResult.changed_files)
        $commandsRun = @(Invoke-AgentTaskCommandBatch $harnessSettings $task $workspaceDirectory @($commandsProperty.Value) $commandExecutionDependencies)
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
    if($CapturePromptInspection){$null=Write-AgentPromptInspectionStatusEvent $promptInspectionBudget}
    Write-AgentWorkflowDebug 'agent_runner_finished' ([ordered]@{final_phase=[string]$state.phase;step_count=$stepCount})
    if($null -ne $tokenizerRuntime){try{& $tokenizerRuntime.dispose}catch{Write-AgentWorkflowDebug 'agent_tokenizer_shutdown_failed' ([ordered]@{exception_type=$_.Exception.GetType().FullName})}}
    Exit-AgentTaskExecutionLock $taskLock $taskLockDependencies
}
