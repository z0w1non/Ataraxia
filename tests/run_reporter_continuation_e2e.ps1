[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$RepositoryRoot,[switch]$FailureMode)

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($RepositoryRoot)
$projectsRoot=[IO.Path]::GetFullPath((Join-Path $root 'projects'))
$runtimeRoot=[IO.Path]::GetFullPath((Join-Path $root 'runtime/reporter-continuation-e2e'))
$id=[guid]::NewGuid().ToString('N')
$projectName="Ataraxia-e2e-$id"
$project=Join-Path $projectsRoot $projectName
$marker=Join-Path $project '.ataraxia-e2e-owned'
$taskDirectory=Join-Path (Join-Path $project 'sessions') ('session-'+$id)
$workspace=Join-Path $taskDirectory 'workspace'
$taskPath=Join-Path $taskDirectory 'task.task.json'
$configPath=Join-Path $project 'config.json'
$statePath=Join-Path $taskDirectory 'state.json'
$conversationPath=Join-Path $taskDirectory 'conversation.json'
$debugPath=Join-Path $runtimeRoot "$id-workflow.jsonl"
$stdoutPath=Join-Path $runtimeRoot "$id-stdout.log"
$stderrPath=Join-Path $runtimeRoot "$id-stderr.log"
$child=$null
$api=$null
$finished=$false
$originalUserDataDirectory=$env:ATARAXIA_USER_DATA_DIRECTORY

function Quote-ContinuationArgument([string]$Value) { return '"'+$Value.Replace('"','\"')+'"' }

try {
    New-Item -ItemType Directory -Path $runtimeRoot -Force|Out-Null
    New-Item -ItemType Directory -Path $taskDirectory -Force|Out-Null
    New-Item -ItemType Directory -Path $workspace -Force|Out-Null
    [IO.File]::WriteAllText($marker,$id,[Text.UTF8Encoding]::new($false))

    if(-not ('AtaraxiaReporterContinuationFakeApi' -as [type])) {
        Add-Type -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
public sealed class AtaraxiaReporterContinuationFakeApi : IDisposable {
    private readonly TcpListener listener;
    private readonly Thread worker;
    private volatile bool stopping;
    public readonly ConcurrentQueue<string> CompletionRequests = new ConcurrentQueue<string>();
    public readonly ConcurrentQueue<string> UnexpectedRequests = new ConcurrentQueue<string>();
    private readonly bool failReporter;
    public string Prefix { get; private set; }
    public AtaraxiaReporterContinuationFakeApi(bool fail) {
        failReporter = fail;
        listener = new TcpListener(IPAddress.Loopback, 0); listener.Start();
        int port = ((IPEndPoint)listener.LocalEndpoint).Port;
        Prefix = "http://127.0.0.1:" + port.ToString() + "/";
        worker = new Thread(Serve); worker.IsBackground = true; worker.Start();
    }
    private static string ReadRequest(NetworkStream stream) {
        var headerBytes = new MemoryStream(); int matched = 0;
        byte[] delimiter = new byte[] { 13, 10, 13, 10 };
        while (headerBytes.Length < 65536) {
            int next = stream.ReadByte(); if (next < 0) throw new IOException("Incomplete HTTP headers.");
            headerBytes.WriteByte((byte)next);
            if ((byte)next == delimiter[matched]) matched++; else matched = ((byte)next == delimiter[0]) ? 1 : 0;
            if (matched == delimiter.Length) break;
        }
        string headers = Encoding.ASCII.GetString(headerBytes.ToArray()); int length = 0;
        foreach (string line in headers.Split(new string[] { "\r\n" }, StringSplitOptions.None))
            if (line.StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase)) int.TryParse(line.Substring(15).Trim(), out length);
        if (length < 0 || length > 4194304) throw new IOException("Invalid request length.");
        byte[] body = new byte[length]; int offset = 0;
        while (offset < length) { int count = stream.Read(body, offset, length - offset); if (count <= 0) throw new IOException("Incomplete HTTP body."); offset += count; }
        return headers + Encoding.UTF8.GetString(body);
    }
    private static void Reply(NetworkStream stream, string body) {
        byte[] bytes = Encoding.UTF8.GetBytes(body);
        byte[] header = Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: " + bytes.Length.ToString() + "\r\nConnection: close\r\n\r\n");
        stream.Write(header, 0, header.Length); stream.Write(bytes, 0, bytes.Length); stream.Flush();
    }
    private void Serve() {
        while (!stopping) {
            TcpClient client = null;
            try { client = listener.AcceptTcpClient(); }
            catch { if (stopping) return; continue; }
            try { using (client) using (NetworkStream stream = client.GetStream()) {
                string request = ReadRequest(stream); int firstSpace = request.IndexOf(' '); int secondSpace = request.IndexOf(' ', firstSpace + 1);
                string path = firstSpace >= 0 && secondSpace > firstSpace ? request.Substring(firstSpace + 1, secondSpace - firstSpace - 1) : "";
                if (path == "/api/extra/tokencount") Reply(stream, "{\"value\":16}");
                else if (path == "/v1/chat/completions") {
                    CompletionRequests.Enqueue(request.Substring(request.IndexOf("\r\n\r\n", StringComparison.Ordinal) + 4));
                    string answer = failReporter ? "{}" : "{\\\"role_text\\\":\\\"回答を補足しました。\\\",\\\"response_text\\\":\\\"計算結果は42です。\\\",\\\"result\\\":\\\"Reporterが前回の結果を使って回答を続けました。\\\"}";
                    Reply(stream, "{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\"" + answer + "\"},\"finish_reason\":\"stop\"}]}");
                } else { UnexpectedRequests.Enqueue(request); Reply(stream, "{\"error\":\"unexpected request\"}"); }
            }} catch { try { client.Close(); } catch { } }
        }
    }
    public void Dispose() { stopping = true; try { listener.Stop(); } catch { } try { worker.Join(2000); } catch { } }
}
'@ -Language CSharp
    }
    $api=[AtaraxiaReporterContinuationFakeApi]::new([bool]$FailureMode)

    . (Join-Path $root 'scripts/AgentCore.ps1')
    Set-AppLanguage 'Japanese'
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'reporter-continuation-e2e' $contracts|ConvertTo-Json -Depth 100|ConvertFrom-Json
    $task.goal='What is 6 multiplied by 7?'
    $task.context='Synthetic completed turn used to verify reporter-only continuation.'
    $task.working_directory=$workspace
    $core=[pscustomobject]@{id='Core';role='core';allowed_next_stages=@('Q1_Role01');default_next='Q1_Role01';transitions=@(@{next='Q1_Role01'})}
    $researcher=[pscustomobject]@{id='Q1_Role01';role='researcher';display_name='Researcher';allowed_next_stages=@('Q1_Report');default_next='Q1_Report';transitions=@(@{next='Q1_Report'})}
    $reporter=[pscustomobject]@{id='Q1_Report';role='reporter';display_name='Reporter';allowed_next_stages=@('Complete');default_next='Complete';transitions=@(@{next='Complete'})}
    $task.workflow=[pscustomobject][ordered]@{terminal_state='Complete';waiting_state='AwaitUser';replan_state='ReplanCore';max_core_replans_per_query=2;core_configured=$true;request_count=1;core_request_id=$id;stages=@($core,$researcher,$reporter)}
    $task|Add-Member -NotePropertyName core_request_goal -NotePropertyValue $task.goal -Force
    Agent-ValidateTask $task
    $answer=[pscustomobject][ordered]@{role_text='計算結果を確認しました。';response_text='6 × 7 = 42です。';result='6に7を掛けると42です。'}
    $research=[pscustomobject][ordered]@{findings=@('6 × 7 = 42です。');workspace_sources=@();open_questions=@();role_text='積を確認しました。';result='6と7の積は42です。'}
    $now=[DateTime]::UtcNow.ToString('o')
    $history=@(
        [pscustomobject][ordered]@{timestamp=$now;cycle=1;phase='Q1_Role01';role='researcher';status='complete';result=$research;files_changed=@();commands_run=@()},
        [pscustomobject][ordered]@{timestamp=$now;cycle=1;phase='Q1_Report';role='reporter';status='complete';result=$answer;files_changed=@();commands_run=@()}
    )
    $state=[pscustomobject][ordered]@{cycle=1;phase='Complete';history=$history;results=[pscustomobject][ordered]@{Q1_Role01=$research;Q1_Report=$answer}}
    [IO.File]::WriteAllText($taskPath,($task|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    [IO.File]::WriteAllText($statePath,($state|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    $conversation=[pscustomobject][ordered]@{artifact_type='conversation';session_id=$id;entries=@(
        [pscustomobject][ordered]@{entry_id=[guid]::NewGuid().ToString();kind='user_query';body='PRIVACY_SENTINEL_EXCLUDED_REQUEST';timestamp=$now;included_in_context=$false;response_candidates=@()},
        [pscustomobject][ordered]@{entry_id=[guid]::NewGuid().ToString();kind='assistant_report';body='PRIVACY_SENTINEL_EXCLUDED_ANSWER';timestamp=$now;included_in_context=$false;response_candidates=@()},
        [pscustomobject][ordered]@{entry_id=[guid]::NewGuid().ToString();kind='user_query';body=$task.goal;timestamp=$now;response_candidates=@()},
        [pscustomobject][ordered]@{entry_id=[guid]::NewGuid().ToString();kind='assistant_report';body=$answer.response_text;timestamp=$now;response_candidates=@()}
    )}
    [IO.File]::WriteAllText($conversationPath,($conversation|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    $session=[pscustomobject][ordered]@{schema_version=1;artifact_type='session';id=$id;title='Reporter continuation E2E';title_generated=$true;created_at=$now;updated_at=$now;task_file='task.task.json'}
    [IO.File]::WriteAllText((Join-Path $taskDirectory 'session.json'),($session|ConvertTo-Json -Depth 20),[Text.UTF8Encoding]::new($false))
    . (Join-Path $root 'scripts/SessionStore.ps1')
    . (Join-Path $root 'scripts/GuiRequestApplication.ps1')
    $continuationPrompt='直前の最終回答の末尾から自然に続きを書いてください。'
    $null=Save-AtaraxiaSessionTurnSnapshot $taskDirectory $null 'base' $continuationPrompt @($conversation.entries).Count
    $readJson={param($Path)Read-AtaraxiaJsonStoreFile $Path}.GetNewClosure()
    $writeJson={param($Path,$Value)Write-AtaraxiaJsonStoreFile $Path $Value}.GetNewClosure()
    $testFile={param($Path)Test-Path -LiteralPath $Path -PathType Leaf}.GetNewClosure()
    $removeFile={param($Path)if(Test-Path -LiteralPath $Path -PathType Leaf){Remove-Item -LiteralPath $Path -Force}}.GetNewClosure()
    $requestPersistence=New-AtaraxiaGuiRequestPersistenceDependencies $readJson $writeJson $testFile $removeFile { [DateTime]::UtcNow }
    $null=Save-AtaraxiaGuiRequestTransaction $taskPath (Join-Path $taskDirectory 'session.json') $conversationPath (Join-Path $taskDirectory 'request-transaction.json') $continuationPrompt $requestPersistence
    $config=Get-Content -LiteralPath (Join-Path $root 'configs/config.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $settingsPath=Join-Path $project 'koboldcpp-settings.json'
    Copy-Item -LiteralPath (Join-Path $root 'configs/koboldcpp-settings.json') -Destination $settingsPath
    $localSettings=Get-Content -LiteralPath $settingsPath -Raw -Encoding UTF8|ConvertFrom-Json
    $apiUri=[uri]$api.Prefix
    $localSettings.server.host='127.0.0.1';$localSettings.server.port=$apiUri.Port;$localSettings.server.generate_path='/v1/chat/completions'
    foreach($profile in @($localSettings.connection_profiles)){$profile.host='127.0.0.1';$profile.port=$apiUri.Port;$profile.generate_path='/v1/chat/completions'}
    [IO.File]::WriteAllText($settingsPath,($localSettings|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    $config.api_server=$api.Prefix.TrimEnd('/')
    $config.project_name=$projectName
    if($FailureMode){$config.json_retry_limit=0}
    $config.resources_root=$root
    $config.resources_user='default-user'
    $config|Add-Member -NotePropertyName koboldcpp_settings_path -NotePropertyValue $settingsPath -Force
    $config|Add-Member -NotePropertyName role_contracts_path -NotePropertyValue (Join-Path $root 'configs/role-contracts.json') -Force
    $config|Add-Member -NotePropertyName workflow_settings_path -NotePropertyValue (Join-Path $root 'configs/workflow-settings.json') -Force
    $config|Add-Member -NotePropertyName agent_harness_path -NotePropertyValue (Join-Path $root 'configs/agent-harness.json') -Force
    [IO.File]::WriteAllText($configPath,($config|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))

    $pwsh=(Get-Command pwsh -ErrorAction Stop).Source
    $env:ATARAXIA_USER_DATA_DIRECTORY=Join-Path $project 'user-data'
    $runner=Join-Path $root 'scripts/Invoke-Agent.ps1'
    $argumentLine=@('-NoProfile','-File',(Quote-ContinuationArgument $runner),'-Run',(Quote-ContinuationArgument $taskPath),'-ConfigPath',(Quote-ContinuationArgument $configPath),'-ContinueReporter','-Step','-1','-WorkflowDebugLogPath',(Quote-ContinuationArgument $debugPath)) -join ' '
    $child=Start-Process -FilePath $pwsh -ArgumentList $argumentLine -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath
    if(-not $child.WaitForExit(90000)){try{$child.Kill()}catch{};throw 'Fake API Reporter continuation exceeded 90 seconds.'}
    $child.Refresh()
    $reporterCalls=@($api.CompletionRequests.ToArray())
    $unexpected=@($api.UnexpectedRequests.ToArray())
    if($reporterCalls.Count -ne 1){throw "Expected exactly one chat completion request for Reporter, got $($reporterCalls.Count)."}
    if($unexpected.Count -gt 0){throw "Fake API received unexpected requests: $($unexpected -join ', ')"}
    $request=$reporterCalls[0]|ConvertFrom-Json
    if(@($request.messages|Where-Object role -eq 'user'|Select-Object -ExpandProperty content|Where-Object{$_ -match '前回の結果|42'}).Count -eq 0){throw 'Reporter request did not carry the prior answer as conversation context.'}
    $serializedRequest=$reporterCalls[0]
    if($serializedRequest -match 'PRIVACY_SENTINEL_EXCLUDED_'){throw 'Reporter request included a conversation entry explicitly excluded from agent context.'}
    if($FailureMode){
        if($child.ExitCode -eq 0){throw 'The invalid Fake API response unexpectedly completed the Reporter continuation.'}
        . (Join-Path $root 'scripts/GuiProcessApplication.ps1')
        $rollback={param($Path)$rollbackStdout=Join-Path $runtimeRoot "$id-rollback-stdout.log";$rollbackStderr=Join-Path $runtimeRoot "$id-rollback-stderr.log";$rollbackArguments=@('-NoProfile','-File',(Quote-ContinuationArgument $runner),'-Rollback',(Quote-ContinuationArgument $Path),'-ConfigPath',(Quote-ContinuationArgument $configPath)) -join ' ';$rollbackProcess=Start-Process -FilePath $pwsh -ArgumentList $rollbackArguments -WindowStyle Hidden -PassThru -RedirectStandardOutput $rollbackStdout -RedirectStandardError $rollbackStderr;if(-not $rollbackProcess.WaitForExit(90000)){try{$rollbackProcess.Kill()}catch{};throw 'Failed-turn workspace rollback exceeded 90 seconds.'};$rollbackProcess.Refresh();$rollbackError=if(Test-Path $rollbackStderr){[IO.File]::ReadAllText($rollbackStderr)}else{''};return [pscustomobject]@{exit_code=[int]$rollbackProcess.ExitCode;error_text=$rollbackError}}.GetNewClosure()
        $readConversation={param($Path)Get-AtaraxiaConversation $Path}.GetNewClosure()
        $restoreBase={param($SessionPath,$SavedConversation,$EntryIndex,$Stage)Restore-AtaraxiaSessionTurnSnapshot $SessionPath $SavedConversation $EntryIndex $Stage ''}.GetNewClosure()
        $recovery=Invoke-AtaraxiaGuiFailedTurnRecovery $taskPath ([pscustomobject]@{rollback=$rollback;read_conversation=$readConversation;restore_base=$restoreBase})
        if($recovery.status -cne 'restored'){throw "Failed-turn recovery returned '$($recovery.status)': $($recovery.error_text)"}
        $savedTask=Get-Content -LiteralPath $taskPath -Raw -Encoding UTF8|ConvertFrom-Json;$savedState=Get-Content -LiteralPath $statePath -Raw -Encoding UTF8|ConvertFrom-Json;$savedConversation=Get-AtaraxiaConversation $conversationPath
        if([string]$savedState.phase -cne 'Complete' -or [string]$savedTask.goal -cne 'What is 6 multiplied by 7?'){throw 'Failed-turn recovery did not restore the pre-send task and terminal state.'}
        $savedQueries=@($savedConversation.entries|Where-Object{$_.kind -ceq 'user_query'});$savedReports=@($savedConversation.entries|Where-Object{$_.kind -ceq 'assistant_report'})
        if($savedQueries.Count -ne 3 -or $savedReports.Count -ne 2 -or [string]$savedQueries[-1].body -cne $continuationPrompt){throw ("Failed-turn recovery did not retain the retry request and original conversation (queries={0}, reports={1}, latest_query_matches={2})." -f $savedQueries.Count,$savedReports.Count,([string]$savedQueries[-1].body -ceq $continuationPrompt))}
        if(Test-Path -LiteralPath (Join-Path $taskDirectory 'run-changes.json')){throw 'Failed-turn recovery left the workflow change journal behind.'}
        Write-Output 'PASS: A rejected Fake API answer triggers workflow rollback and restores the pre-send task and terminal state while retaining the failed request for retry.'
        Write-Output ("Evidence: project={0}; request_count={1}; phase={2}; retained_queries={3}; restored_goal={4}" -f $projectName,$reporterCalls.Count,$savedState.phase,@($savedConversation.entries|Where-Object kind -eq 'user_query').Count,$savedTask.goal)
    } else {
        if($child.ExitCode -ne 0){$stderr=if(Test-Path $stderrPath){[IO.File]::ReadAllText($stderrPath)}else{''};throw "Reporter continuation runner failed with exit $($child.ExitCode): $stderr"}
        $savedTask=Get-Content -LiteralPath $taskPath -Raw -Encoding UTF8|ConvertFrom-Json
        $savedState=Get-Content -LiteralPath $statePath -Raw -Encoding UTF8|ConvertFrom-Json
        if([string]$savedState.phase -cne 'Complete'){throw "Continuation left workflow phase at '$($savedState.phase)'."}
        $newReporter=@($savedState.history|Where-Object{$_.role -eq 'reporter' -and $_.phase -eq 'Q1_Report' -and $_.status -eq 'complete'})
        if($newReporter.Count -ne 2){throw "Expected prior and continued Reporter results in state history, got $($newReporter.Count)."}
        if([string]$savedState.results.Q1_Report.response_text -cne '計算結果は42です。'){throw 'The validated final answer was not persisted in state results.'}
        if([string]$savedTask.goal -notmatch '直前の最終回答'){throw 'The continuation request was not persisted to the task before execution.'}
        Write-Output 'PASS: Fake API Reporter continuation sends prior context, runs one Reporter completion, validates the result, and persists terminal state.'
        Write-Output ("Evidence: project={0}; request_count={1}; reporter_history={2}; phase={3}; answer={4}" -f $projectName,$reporterCalls.Count,$newReporter.Count,$savedState.phase,$savedState.results.Q1_Report.response_text)
    }
    $finished=$true
} finally {
    $env:ATARAXIA_USER_DATA_DIRECTORY=$originalUserDataDirectory
    if($null -ne $child -and -not $child.HasExited){try{$child.Kill();$child.WaitForExit(5000)}catch{}}
    if($null -ne $api){$api.Dispose()}
    if(Test-Path -LiteralPath $project -PathType Container){
        $projectFull=[IO.Path]::GetFullPath($project)
        $projectsFull=$projectsRoot.TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
        $owner=if(Test-Path -LiteralPath $marker -PathType Leaf){[IO.File]::ReadAllText($marker).Trim()}else{''}
        if(-not $projectFull.StartsWith($projectsFull,[StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($projectFull) -cne $projectName -or $owner -cne $id){throw "Cleanup ownership check failed; project retained: $projectFull"}
        $reparse=@(Get-ChildItem -LiteralPath $projectFull -Force -Recurse -ErrorAction Stop|Where-Object{($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0})
        if($reparse.Count -gt 0){throw "Cleanup refused because project contains a reparse point: $projectFull"}
        Remove-Item -LiteralPath $projectFull -Recurse -Force -ErrorAction Stop
        if(Test-Path -LiteralPath $projectFull){throw "Synthetic project remains after cleanup: $projectFull"}
    }
    if(-not $finished){Write-Output ("Diagnostic logs: {0}" -f $runtimeRoot)}
}
