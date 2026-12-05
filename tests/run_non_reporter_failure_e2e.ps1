[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$RepositoryRoot)

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($RepositoryRoot)
$projectsRoot=[IO.Path]::GetFullPath((Join-Path $root 'projects'))
$runtimeRoot=[IO.Path]::GetFullPath((Join-Path $root 'runtime/non-reporter-failure-e2e'))
$id=[guid]::NewGuid().ToString('N')
$projectName="Ataraxia-e2e-$id"
$project=Join-Path $projectsRoot $projectName
$marker=Join-Path $project '.ataraxia-e2e-owned'
$runtimeLog=Join-Path $runtimeRoot "$id.jsonl"
$stdoutPath=Join-Path $runtimeRoot "$id-stdout.log"
$stderrPath=Join-Path $runtimeRoot "$id-stderr.log"
$api=$null;$child=$null;$rollbackProcess=$null;$approvalChild=$null;$approvalRollback=$null;$unapprovedRollback=$null;$finished=$false
$originalUserDataDirectory=$env:ATARAXIA_USER_DATA_DIRECTORY

function Quote-NonReporterArgument([string]$Value){return '"'+$Value.Replace('"','\"')+'"'}

try {
    New-Item -ItemType Directory -Path $runtimeRoot,$project -Force|Out-Null
    [IO.File]::WriteAllText($marker,$id,[Text.UTF8Encoding]::new($false))
    if(-not ('AtaraxiaNonReporterFailureFakeApi' -as [type])){
        Add-Type -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
public sealed class AtaraxiaNonReporterFailureFakeApi : IDisposable {
    private readonly TcpListener listener;
    private readonly Thread worker;
    private readonly string executorAnswer;
    private readonly int executorResponses;
    private volatile bool stopping;
    private int completionCount;
    public readonly ConcurrentQueue<string> CompletionRequests=new ConcurrentQueue<string>();
    public readonly ConcurrentQueue<string> UnexpectedRequests=new ConcurrentQueue<string>();
    public string Prefix{get;private set;}
    public AtaraxiaNonReporterFailureFakeApi(string existingHash,string emptyHash,int executorResponses,string commandId){
        this.executorResponses=executorResponses;
        listener=new TcpListener(IPAddress.Loopback,0);listener.Start();Prefix="http://127.0.0.1:"+((IPEndPoint)listener.LocalEndpoint).Port.ToString()+"/";
        string commands=String.IsNullOrEmpty(commandId)?"\"commands\":[]":"\"commands\":[{\"command_id\":\""+Escape(commandId)+"\",\"arguments\":[\"-NoProfile\",\"-File\",\"mark-command.ps1\"]}]";
        executorAnswer="{\"file_changes\":[{\"path\":\"existing.txt\",\"action\":\"modify\",\"base_hash\":\""+existingHash+"\",\"operations\":[{\"op\":\"replace\",\"count\":0,\"lines\":[\"partial executor value\"]}]},{\"path\":\"partial.txt\",\"action\":\"create\",\"base_hash\":\""+emptyHash+"\",\"operations\":[{\"op\":\"insert\",\"count\":0,\"lines\":[\"partial artifact\"]}]}],"+commands+",\"status\":\"completed\",\"role_text\":\"部分的な変更を適用しました。\",\"result\":\"Verifierが次の応答を拒否するための合成ケースです。\"}";
        worker=new Thread(Serve);worker.IsBackground=true;worker.Start();
    }
    private static string ReadRequest(NetworkStream stream){
        var headerBytes=new MemoryStream();int matched=0;byte[] delimiter=new byte[]{13,10,13,10};
        while(headerBytes.Length<65536){int next=stream.ReadByte();if(next<0)throw new IOException("Incomplete HTTP headers.");headerBytes.WriteByte((byte)next);if((byte)next==delimiter[matched])matched++;else matched=((byte)next==delimiter[0])?1:0;if(matched==delimiter.Length)break;}
        string headers=Encoding.ASCII.GetString(headerBytes.ToArray());int length=0;foreach(string line in headers.Split(new string[]{"\r\n"},StringSplitOptions.None))if(line.StartsWith("Content-Length:",StringComparison.OrdinalIgnoreCase))int.TryParse(line.Substring(15).Trim(),out length);
        if(length<0||length>4194304)throw new IOException("Invalid request length.");byte[] body=new byte[length];int offset=0;while(offset<length){int count=stream.Read(body,offset,length-offset);if(count<=0)throw new IOException("Incomplete HTTP body.");offset+=count;}return headers+Encoding.UTF8.GetString(body);
    }
    private static void Reply(NetworkStream stream,string body){byte[] bytes=Encoding.UTF8.GetBytes(body);byte[] header=Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: "+bytes.Length.ToString()+"\r\nConnection: close\r\n\r\n");stream.Write(header,0,header.Length);stream.Write(bytes,0,bytes.Length);stream.Flush();}
    private static string Escape(string value){return value.Replace("\\","\\\\").Replace("\"","\\\"").Replace("\r","\\r").Replace("\n","\\n");}
    private void Serve(){while(!stopping){TcpClient client=null;try{client=listener.AcceptTcpClient();}catch{if(stopping)return;continue;}try{using(client)using(NetworkStream stream=client.GetStream()){string request=ReadRequest(stream);int first=request.IndexOf(' ');int second=request.IndexOf(' ',first+1);string path=first>=0&&second>first?request.Substring(first+1,second-first-1):"";if(path=="/api/extra/tokencount")Reply(stream,"{\"value\":16}");else if(path=="/v1/chat/completions"){string body=request.Substring(request.IndexOf("\r\n\r\n",StringComparison.Ordinal)+4);CompletionRequests.Enqueue(body);int count=Interlocked.Increment(ref completionCount);string content=count==1?executorAnswer:"{}";string envelope="{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\""+Escape(content)+"\"},\"finish_reason\":\"stop\"}]}";Reply(stream,envelope);}else{UnexpectedRequests.Enqueue(request);Reply(stream,"{\"error\":\"unexpected request\"}");}}}catch{try{client.Close();}catch{}}}}
    public void Dispose(){stopping=true;try{listener.Stop();}catch{}try{worker.Join(2000);}catch{}}
}
'@ -Language CSharp
    }

    . (Join-Path $root 'scripts/AgentCore.ps1')
    . (Join-Path $root 'scripts/SessionStore.ps1')
    . (Join-Path $root 'scripts/ConversationStore.ps1')
    . (Join-Path $root 'scripts/GuiRequestApplication.ps1')
    . (Join-Path $root 'scripts/AgentHarness.ps1')
    . (Join-Path $root 'scripts/WorkspaceDiff.ps1')
    . (Join-Path $root 'scripts/FileSystemWorkspaceStore.ps1')
    . (Join-Path $root 'scripts/GuiProcessApplication.ps1')
    Set-AppLanguage 'Japanese'
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $session=New-AtaraxiaSession $project $contracts 'Non Reporter failure E2E'
    $sessionMetadataPath=Join-Path $session.path 'session.json';$sessionMetadata=Read-AtaraxiaJsonStoreFile $sessionMetadataPath;$sessionMetadata.title_generated=$true;Write-AtaraxiaJsonStoreFile $sessionMetadataPath $sessionMetadata
    $taskPath=Join-Path $session.path $session.task_file;$workspace=Join-Path $session.path 'workspace';New-Item -ItemType Directory -Path $workspace -Force|Out-Null
    $existing=Join-Path $workspace 'existing.txt';$created=Join-Path $workspace 'partial.txt';$originalContent='unchanged baseline';[IO.File]::WriteAllText($existing,$originalContent,[Text.UTF8Encoding]::new($false))
    $request='Update existing.txt and create partial.txt, then verify both changes.'
    $task=Read-AtaraxiaJsonStoreFile $taskPath;$task.goal='Previous completed work';$task|Add-Member -NotePropertyName core_request_goal -NotePropertyValue $request -Force;$task.context='Synthetic pre-run task state.';$task.working_directory=$workspace
    $core=[pscustomobject]@{id='Core';role='core';allowed_next_stages=@('Q1_Executor');default_next='Q1_Executor';transitions=@(@{next='Q1_Executor'})}
    $executor=[pscustomobject]@{id='Q1_Executor';role='executor';display_name='Executor';changes_field='file_changes';commands_field='commands';allowed_next_stages=@('Q1_Verifier');default_next='Q1_Verifier';transitions=@(@{next='Q1_Verifier'})}
    $verifier=[pscustomobject]@{id='Q1_Verifier';role='verifier';display_name='Verifier';allowed_next_stages=@('Q1_Report');default_next='Q1_Report';transitions=@(@{next='Q1_Report'})}
    $reporter=[pscustomobject]@{id='Q1_Report';role='reporter';display_name='Reporter';allowed_next_stages=@('Complete');default_next='Complete';transitions=@(@{next='Complete'})}
    $task.workflow=[pscustomobject][ordered]@{terminal_state='Complete';waiting_state='AwaitUser';replan_state='ReplanCore';max_core_replans_per_query=2;core_configured=$true;stages=@($core,$executor,$verifier,$reporter)}
    Agent-ValidateTask $task;Write-AtaraxiaJsonStoreFile $taskPath $task
    $statePath=Join-Path $session.path 'state.json';$baseState=[pscustomobject][ordered]@{cycle=1;phase='Q1_Executor';history=@();results=[pscustomobject]@{}};Write-AtaraxiaJsonStoreFile $statePath $baseState
    $conversationPath=Join-Path $session.path 'conversation.json';$conversation=Get-AtaraxiaConversation $conversationPath;$entryIndex=@($conversation.entries).Count;$null=Save-AtaraxiaSessionTurnSnapshot $session.path $null 'base' $request $entryIndex
    $readJson={param($Path)Read-AtaraxiaJsonStoreFile $Path}.GetNewClosure();$writeJson={param($Path,$Value)Write-AtaraxiaJsonStoreFile $Path $Value}.GetNewClosure();$testFile={param($Path)Test-Path -LiteralPath $Path -PathType Leaf}.GetNewClosure();$removeFile={param($Path)if(Test-Path -LiteralPath $Path -PathType Leaf){Remove-Item -LiteralPath $Path -Force}}.GetNewClosure();$requestPersistence=New-AtaraxiaGuiRequestPersistenceDependencies $readJson $writeJson $testFile $removeFile { [DateTime]::UtcNow }
    $null=Save-AtaraxiaGuiRequestTransaction $taskPath (Join-Path $session.path 'session.json') $conversationPath (Join-Path $session.path 'request-transaction.json') $request $requestPersistence
    $api=[AtaraxiaNonReporterFailureFakeApi]::new((Get-AgentWorkspaceHash $originalContent),(Get-AgentWorkspaceHash ''),1,$null)
    $config=Get-Content -LiteralPath (Join-Path $root 'configs/config.json') -Raw -Encoding UTF8|ConvertFrom-Json;$settingsPath=Join-Path $project 'koboldcpp-settings.json';Copy-Item -LiteralPath (Join-Path $root 'configs/koboldcpp-settings.json') -Destination $settingsPath;$settings=Get-Content -LiteralPath $settingsPath -Raw -Encoding UTF8|ConvertFrom-Json;$apiUri=[uri]$api.Prefix
    $settings.server.host='127.0.0.1';$settings.server.port=$apiUri.Port;$settings.server.generate_path='/v1/chat/completions';foreach($profile in @($settings.connection_profiles)){$profile.host='127.0.0.1';$profile.port=$apiUri.Port;$profile.generate_path='/v1/chat/completions'};[IO.File]::WriteAllText($settingsPath,($settings|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    $config.api_server=$api.Prefix.TrimEnd('/');$config.project_name=$projectName;$config.json_retry_limit=0;$config.resources_root=$root;$config.resources_user='default-user';$config|Add-Member -NotePropertyName koboldcpp_settings_path -NotePropertyValue $settingsPath -Force;$config|Add-Member -NotePropertyName role_contracts_path -NotePropertyValue (Join-Path $root 'configs/role-contracts.json') -Force;$config|Add-Member -NotePropertyName workflow_settings_path -NotePropertyValue (Join-Path $root 'configs/workflow-settings.json') -Force;$config|Add-Member -NotePropertyName agent_harness_path -NotePropertyValue (Join-Path $root 'configs/agent-harness.json') -Force;[IO.File]::WriteAllText((Join-Path $project 'config.json'),($config|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    $runtimeConfig=Join-Path $project 'config.json';$pwsh=(Get-Command pwsh -ErrorAction Stop).Source;$env:ATARAXIA_USER_DATA_DIRECTORY=Join-Path $project 'user-data';$runner=Join-Path $root 'scripts/Invoke-Agent.ps1'
    $arguments=@('-NoProfile','-File',(Quote-NonReporterArgument $runner),'-Run',(Quote-NonReporterArgument $taskPath),'-ConfigPath',(Quote-NonReporterArgument $runtimeConfig),'-Step','-1','-WorkflowDebugLogPath',(Quote-NonReporterArgument $runtimeLog)) -join ' '
    $child=Start-Process -FilePath $pwsh -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath
    if(-not $child.WaitForExit(90000)){try{$child.Kill()}catch{};throw 'Non-Reporter failure workflow exceeded 90 seconds.'};$child.Refresh()
    $requests=@($api.CompletionRequests.ToArray());if($requests.Count -ne 2){throw "Expected Executor and Verifier requests, received $($requests.Count)."};if(@($api.UnexpectedRequests.ToArray()).Count -gt 0){throw 'Fake API received an unexpected route.'};if($child.ExitCode -eq 0){throw 'The invalid Verifier response unexpectedly completed the workflow.'}
    $afterFailure=Get-Content -LiteralPath $taskPath -Raw -Encoding UTF8|ConvertFrom-Json;$failedState=Get-Content -LiteralPath $statePath -Raw -Encoding UTF8|ConvertFrom-Json
    $partialExisting=[IO.File]::ReadAllText($existing);$partialCreated=Test-Path -LiteralPath $created;$journalPresent=Test-Path -LiteralPath (Join-Path $session.path 'run-changes.json');if($partialExisting.TrimEnd("`r","`n") -cne 'partial executor value' -or -not $partialCreated -or [string]$failedState.phase -cne 'Q1_Verifier' -or -not $journalPresent){throw "Executor changes or failure journal were not present before recovery: existing=[$partialExisting]; created=$partialCreated; phase=$($failedState.phase); journal=$journalPresent"}
    $api.Dispose();$api=$null
    $rollbackOut=Join-Path $runtimeRoot "$id-rollback-stdout.log";$rollbackErr=Join-Path $runtimeRoot "$id-rollback-stderr.log";$rollbackArgs=@('-NoProfile','-File',(Quote-NonReporterArgument $runner),'-Rollback',(Quote-NonReporterArgument $taskPath),'-ConfigPath',(Quote-NonReporterArgument $runtimeConfig),'-WorkflowDebugLogPath',(Quote-NonReporterArgument $runtimeLog)) -join ' '
    $rollbackProcess=Start-Process -FilePath $pwsh -ArgumentList $rollbackArgs -WindowStyle Hidden -PassThru -RedirectStandardOutput $rollbackOut -RedirectStandardError $rollbackErr
    if(-not $rollbackProcess.WaitForExit(90000)){try{$rollbackProcess.Kill()}catch{};throw 'Non-Reporter workflow rollback exceeded 90 seconds.'};$rollbackProcess.Refresh()
    $readConversation={param($Path)Get-AtaraxiaConversation $Path}.GetNewClosure();$restoreBase={param($SessionPath,$SavedConversation,$Index,$Stage)Restore-AtaraxiaSessionTurnSnapshot $SessionPath $SavedConversation $Index $Stage ''}.GetNewClosure();$recovery=Invoke-AtaraxiaGuiFailedTurnRecovery $taskPath ([pscustomobject]@{rollback={param($Path)[pscustomobject]@{exit_code=[int]$rollbackProcess.ExitCode;error_text=if(Test-Path $rollbackErr){[IO.File]::ReadAllText($rollbackErr)}else{''}}}.GetNewClosure();read_conversation=$readConversation;restore_base=$restoreBase})
    if($rollbackProcess.ExitCode -ne 0 -or $recovery.status -cne 'restored'){throw "GUI failure recovery failed: rollback=$($rollbackProcess.ExitCode); status=$($recovery.status); error=$($recovery.error_text)"}
    $restoredTask=Get-Content -LiteralPath $taskPath -Raw -Encoding UTF8|ConvertFrom-Json;$restoredState=Get-Content -LiteralPath $statePath -Raw -Encoding UTF8|ConvertFrom-Json;$restoredConversation=Get-AtaraxiaConversation $conversationPath
    if([string]$restoredTask.goal -cne 'Previous completed work' -or [string]$restoredState.phase -cne 'Q1_Executor' -or [IO.File]::ReadAllText($existing) -cne $originalContent -or (Test-Path -LiteralPath $created) -or @($restoredConversation.entries|Where-Object{$_.kind -eq 'user_query' -and $_.body -eq $request}).Count -ne 1 -or (Test-Path -LiteralPath (Join-Path $session.path 'run-changes.json'))){throw 'Failed non-Reporter turn was not fully restored while preserving the retryable request.'}
    $task=Read-AtaraxiaJsonStoreFile $taskPath;$task.goal='A local command requires explicit task approval.';$task.core_request_goal=$task.goal;$task.approved_command_ids=@();$task.approved_command_policy_hashes=[ordered]@{};Write-AtaraxiaJsonStoreFile $taskPath $task
    $approvalState=[pscustomobject][ordered]@{cycle=1;phase='Q1_Executor';history=@();results=[pscustomobject]@{}};Write-AtaraxiaJsonStoreFile $statePath $approvalState
    $commandScript=Join-Path $workspace 'mark-command.ps1';$commandMarker=$created;$commandScriptText='$marker=Join-Path $PSScriptRoot ''partial.txt'';[IO.File]::WriteAllText($marker,''executed'',[Text.UTF8Encoding]::new($false))';[IO.File]::WriteAllText($commandScript,$commandScriptText,[Text.UTF8Encoding]::new($false))
    $pwsh=(Get-Command pwsh -ErrorAction Stop).Source;$harnessPath=Join-Path $project 'agent-harness.json';$harness=Get-Content -LiteralPath (Join-Path $root 'configs/agent-harness.json') -Raw -Encoding UTF8|ConvertFrom-Json;$harness.allowed_commands=@([pscustomobject]@{id='probe_local_action';executable=$pwsh;arguments_regex='^-NoProfile -File mark-command\.ps1$';timeout_seconds=30});[IO.File]::WriteAllText($harnessPath,($harness|ConvertTo-Json -Depth 80),[Text.UTF8Encoding]::new($false));$config.agent_harness_path=$harnessPath
    $api=[AtaraxiaNonReporterFailureFakeApi]::new((Get-AgentWorkspaceHash $originalContent),(Get-AgentWorkspaceHash ''),1,'probe_local_action');$apiUri=[uri]$api.Prefix;$settings.server.host='127.0.0.1';$settings.server.port=$apiUri.Port;foreach($profile in @($settings.connection_profiles)){$profile.host='127.0.0.1';$profile.port=$apiUri.Port};[IO.File]::WriteAllText($settingsPath,($settings|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false));$config.api_server=$api.Prefix.TrimEnd('/');[IO.File]::WriteAllText($runtimeConfig,($config|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    $unapprovedOut=Join-Path $runtimeRoot "$id-unapproved-stdout.log";$unapprovedErr=Join-Path $runtimeRoot "$id-unapproved-stderr.log";$unapprovedArgs=@('-NoProfile','-File',(Quote-NonReporterArgument $runner),'-Run',(Quote-NonReporterArgument $taskPath),'-ConfigPath',(Quote-NonReporterArgument $runtimeConfig),'-Step','-1','-WorkflowDebugLogPath',(Quote-NonReporterArgument $runtimeLog)) -join ' ';$approvalChild=Start-Process -FilePath $pwsh -ArgumentList $unapprovedArgs -WindowStyle Hidden -PassThru -RedirectStandardOutput $unapprovedOut -RedirectStandardError $unapprovedErr
    if(-not $approvalChild.WaitForExit(90000)){try{$approvalChild.Kill()}catch{};throw 'Unapproved command workflow exceeded 90 seconds.'};$approvalChild.Refresh();$unapprovedState=Get-Content -LiteralPath $statePath -Raw -Encoding UTF8|ConvertFrom-Json
    if($approvalChild.ExitCode -eq 0 -or @($api.CompletionRequests.ToArray()).Count -ne 1 -or [string]$unapprovedState.phase -cne 'Q1_Executor' -or [IO.File]::ReadAllText($existing) -cne $originalContent -or (Test-Path -LiteralPath $created) -or (Test-Path -LiteralPath $commandMarker)){throw 'An unapproved Fake API command proposal applied file changes, executed a process, or advanced task state.'}
    $api.Dispose();$api=$null;$unapprovedRollbackOut=Join-Path $runtimeRoot "$id-unapproved-rollback-stdout.log";$unapprovedRollbackErr=Join-Path $runtimeRoot "$id-unapproved-rollback-stderr.log";$unapprovedRollbackArgs=@('-NoProfile','-File',(Quote-NonReporterArgument $runner),'-Rollback',(Quote-NonReporterArgument $taskPath),'-ConfigPath',(Quote-NonReporterArgument $runtimeConfig),'-WorkflowDebugLogPath',(Quote-NonReporterArgument $runtimeLog)) -join ' ';$unapprovedRollback=Start-Process -FilePath $pwsh -ArgumentList $unapprovedRollbackArgs -WindowStyle Hidden -PassThru -RedirectStandardOutput $unapprovedRollbackOut -RedirectStandardError $unapprovedRollbackErr
    if(-not $unapprovedRollback.WaitForExit(90000)){try{$unapprovedRollback.Kill()}catch{};throw 'Unapproved command workflow rollback exceeded 90 seconds.'};$unapprovedRollback.Refresh();if($unapprovedRollback.ExitCode -ne 0 -or [IO.File]::ReadAllText($existing) -cne $originalContent -or (Test-Path -LiteralPath $created) -or (Test-Path -LiteralPath $commandMarker)){throw 'Unapproved command workflow rollback failed before the approved retry.'}
    $api=[AtaraxiaNonReporterFailureFakeApi]::new((Get-AgentWorkspaceHash $originalContent),(Get-AgentWorkspaceHash ''),1,'probe_local_action');$apiUri=[uri]$api.Prefix;$settings.server.host='127.0.0.1';$settings.server.port=$apiUri.Port;foreach($profile in @($settings.connection_profiles)){$profile.host='127.0.0.1';$profile.port=$apiUri.Port};[IO.File]::WriteAllText($settingsPath,($settings|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false));$config.api_server=$api.Prefix.TrimEnd('/');[IO.File]::WriteAllText($runtimeConfig,($config|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    $task=Read-AtaraxiaJsonStoreFile $taskPath;$harnessSettings=Import-AgentHarnessSettings $config $runtimeConfig;$saveApproval={param($Value)Write-AtaraxiaJsonStoreFile $taskPath $Value}.GetNewClosure();$null=Update-AgentTaskCommandApprovals $harnessSettings $task '["probe_local_action"]' $saveApproval
    $approvedOut=Join-Path $runtimeRoot "$id-approved-stdout.log";$approvedErr=Join-Path $runtimeRoot "$id-approved-stderr.log";$approvedArgs=@('-NoProfile','-File',(Quote-NonReporterArgument $runner),'-Run',(Quote-NonReporterArgument $taskPath),'-ConfigPath',(Quote-NonReporterArgument $runtimeConfig),'-Step','-1','-WorkflowDebugLogPath',(Quote-NonReporterArgument $runtimeLog)) -join ' ';$approvalChild=Start-Process -FilePath $pwsh -ArgumentList $approvedArgs -WindowStyle Hidden -PassThru -RedirectStandardOutput $approvedOut -RedirectStandardError $approvedErr
    if(-not $approvalChild.WaitForExit(90000)){try{$approvalChild.Kill()}catch{};throw 'Approved command workflow exceeded 90 seconds.'};$approvalChild.Refresh();$approvedState=Get-Content -LiteralPath $statePath -Raw -Encoding UTF8|ConvertFrom-Json;$executorEntry=@($approvedState.history|Where-Object{$_.phase -eq 'Q1_Executor' -and $_.status -eq 'complete'}|Select-Object -Last 1);$commandRun=if($executorEntry.Count -eq 1){@($executorEntry[0].commands_run|Where-Object{$_.command_id -eq 'probe_local_action'}|Select-Object -First 1)}else{@()}
    if($approvalChild.ExitCode -eq 0 -or @($api.CompletionRequests.ToArray()).Count -ne 2 -or [string]$approvedState.phase -cne 'Q1_Verifier' -or -not (Test-Path -LiteralPath $commandMarker) -or [IO.File]::ReadAllText($commandMarker) -cne 'executed' -or $commandRun.Count -ne 1 -or $commandRun[0].exit_code -ne 0){throw 'A task-approved command did not execute and persist its result before the verifier failure.'}
    $api.Dispose();$api=$null;$approvalRollbackOut=Join-Path $runtimeRoot "$id-approval-rollback-stdout.log";$approvalRollbackErr=Join-Path $runtimeRoot "$id-approval-rollback-stderr.log";$approvalRollbackArgs=@('-NoProfile','-File',(Quote-NonReporterArgument $runner),'-Rollback',(Quote-NonReporterArgument $taskPath),'-ConfigPath',(Quote-NonReporterArgument $runtimeConfig),'-WorkflowDebugLogPath',(Quote-NonReporterArgument $runtimeLog)) -join ' ';$approvalRollback=Start-Process -FilePath $pwsh -ArgumentList $approvalRollbackArgs -WindowStyle Hidden -PassThru -RedirectStandardOutput $approvalRollbackOut -RedirectStandardError $approvalRollbackErr
    if(-not $approvalRollback.WaitForExit(90000)){try{$approvalRollback.Kill()}catch{};throw 'Command approval E2E rollback exceeded 90 seconds.'};$approvalRollback.Refresh();if($approvalRollback.ExitCode -ne 0 -or [IO.File]::ReadAllText($existing) -cne $originalContent -or (Test-Path -LiteralPath $created) -or (Test-Path -LiteralPath $commandMarker) -or (Test-Path -LiteralPath (Join-Path $session.path 'run-changes.json'))){throw 'Command approval E2E rollback did not restore workspace side effects.'}
    Write-Output 'PASS: Fake API command execution is denied by default, constrained by task-scoped approval, executed only after approval, and recoverable by rollback.'
    Write-Output 'PASS: Fake API lets Executor apply partial changes, rejects Verifier output, and the GUI recovery path restores task state and workspace while retaining the request.'
    Write-Output ("Evidence: project={0}; completion_requests={1}; failed_phase={2}; restored_phase={3}; restored_existing_file={4}; partial_file_removed={5}; retained_requests={6}" -f $projectName,$requests.Count,$failedState.phase,$restoredState.phase,$existing,(-not(Test-Path -LiteralPath $created)),@($restoredConversation.entries|Where-Object kind -eq 'user_query').Count)
    $finished=$true
} finally {
    $env:ATARAXIA_USER_DATA_DIRECTORY=$originalUserDataDirectory
    if($null -ne $child -and -not $child.HasExited){try{$child.Kill();$child.WaitForExit(5000)}catch{}}
    if($null -ne $rollbackProcess -and -not $rollbackProcess.HasExited){try{$rollbackProcess.Kill();$rollbackProcess.WaitForExit(5000)}catch{}}
    if($null -ne $approvalChild -and -not $approvalChild.HasExited){try{$approvalChild.Kill();$approvalChild.WaitForExit(5000)}catch{}}
    if($null -ne $approvalRollback -and -not $approvalRollback.HasExited){try{$approvalRollback.Kill();$approvalRollback.WaitForExit(5000)}catch{}}
    if($null -ne $unapprovedRollback -and -not $unapprovedRollback.HasExited){try{$unapprovedRollback.Kill();$unapprovedRollback.WaitForExit(5000)}catch{}}
    if($null -ne $api){$api.Dispose()}
    if(Test-Path -LiteralPath $project -PathType Container){$projectFull=[IO.Path]::GetFullPath($project);$projectsFull=$projectsRoot.TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar;$owner=if(Test-Path -LiteralPath $marker -PathType Leaf){[IO.File]::ReadAllText($marker).Trim()}else{''};$item=Get-Item -LiteralPath $projectFull -Force;$reparse=@(Get-ChildItem -LiteralPath $projectFull -Force -Recurse -ErrorAction Stop|Where-Object{($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0});if(-not $projectFull.StartsWith($projectsFull,[StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($projectFull) -cne $projectName -or $owner -cne $id -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or $reparse.Count -gt 0 -or ($null -ne $child -and -not $child.HasExited) -or ($null -ne $rollbackProcess -and -not $rollbackProcess.HasExited) -or ($null -ne $approvalChild -and -not $approvalChild.HasExited) -or ($null -ne $approvalRollback -and -not $approvalRollback.HasExited) -or ($null -ne $unapprovedRollback -and -not $unapprovedRollback.HasExited)){throw "Cleanup ownership or process check failed; project retained: $projectFull"};Remove-Item -LiteralPath $projectFull -Recurse -Force -ErrorAction Stop;if(Test-Path -LiteralPath $projectFull){throw "Synthetic project remains: $projectFull"}}
    if(-not $finished){Write-Output ("Diagnostic logs: {0}" -f $runtimeRoot)}
}
