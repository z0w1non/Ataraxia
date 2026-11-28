param(
    [string]$Path = '',
    [switch]$AsJson
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'WorkflowDebugLogging.ps1')

function Get-AtaraxiaWorkflowDiagnosis([string]$LogPath) {
    $resolvedPath = Get-AtaraxiaWorkflowDebugLogPath $LogPath
    if ([string]::IsNullOrWhiteSpace($LogPath) -and -not [IO.File]::Exists($resolvedPath)) {
        $userProfile = [Environment]::GetEnvironmentVariable('USERPROFILE')
        if (-not [string]::IsNullOrWhiteSpace($userProfile)) {
            $profileLogPath = Join-Path $userProfile 'AppData/Local/Ataraxia/logs/gui-workflow-debug.jsonl'
            if ([IO.File]::Exists($profileLogPath)) { $resolvedPath = [IO.Path]::GetFullPath($profileLogPath) }
        }
    }
    if (-not [IO.File]::Exists($resolvedPath)) { throw "ワークフローログが見つかりません: $resolvedPath" }

    $events = [System.Collections.Generic.List[object]]::new()
    $invalidLines = 0
    foreach ($line in [IO.File]::ReadLines($resolvedPath)) {
        if ([string]::IsNullOrWhiteSpace($line)) { continue }
        try {
            $record = ConvertFrom-Json -InputObject $line -ErrorAction Stop
            if ($null -ne $record.event -and $null -ne $record.timestamp_utc) { $events.Add($record) }
        } catch { $invalidLines++ }
    }
    if ($events.Count -eq 0) { throw "有効なワークフローイベントがありません: $resolvedPath" }

    $requests = @($events | Where-Object { $_.event -eq 'gui_request_received' } | Sort-Object timestamp_utc)
    $runEvents = @()
    $requestTime = ''
    $childProcessId = 0
    if ($requests.Count -gt 0) {
        $request = $requests[-1]
        $requestTime = [string]$request.timestamp_utc
        $guiProcessId = [int]$request.process_id
        $requestEvents = @($events | Where-Object { [string]$_.timestamp_utc -ge $requestTime -and [int]$_.process_id -eq $guiProcessId } | Sort-Object timestamp_utc)
        $child = @($requestEvents | Where-Object { $_.event -eq 'gui_agent_process_started' } | Select-Object -First 1)
        if ($child.Count -gt 0) { $childProcessId = [int]$child[0].data.process_id }
        $runEvents = @($events | Where-Object {
            [string]$_.timestamp_utc -ge $requestTime -and
            (([int]$_.process_id -eq $guiProcessId) -or ($childProcessId -gt 0 -and [int]$_.process_id -eq $childProcessId))
        } | Sort-Object timestamp_utc)
    } else {
        $starts = @($events | Where-Object { $_.event -eq 'agent_runner_started' } | Sort-Object timestamp_utc)
        if ($starts.Count -gt 0) {
            $runner = $starts[-1]
            $requestTime = [string]$runner.timestamp_utc
            $childProcessId = [int]$runner.process_id
            $runEvents = @($events | Where-Object { [string]$_.timestamp_utc -ge $requestTime -and [int]$_.process_id -eq $childProcessId } | Sort-Object timestamp_utc)
        } else { $runEvents = @($events | Sort-Object timestamp_utc) }
    }

    $errorNames = @('agent_runner_failed','agent_role_invocation_failed','core_workflow_install_failed','gui_run_action_failed')
    $failure = @($runEvents | Where-Object { $errorNames -contains [string]$_.event } | Select-Object -Last 1)
    $lastPhase = @($runEvents | Where-Object { $_.event -eq 'agent_runner_finished' } | Select-Object -Last 1)
    $completedRoles = @($runEvents | Where-Object { $_.event -eq 'agent_role_invocation_completed' } | ForEach-Object { [string]$_.data.role })
    $startedRoles = @($runEvents | Where-Object { $_.event -eq 'agent_role_invocation_started' } | ForEach-Object { [string]$_.data.role })
    $hasAgentRun = @($runEvents | Where-Object { $_.event -in @('gui_agent_process_started','agent_runner_started','agent_role_invocation_started') }).Count -gt 0
    $summary = if ($hasAgentRun) { '実行エラーは記録されていません。' } else { 'エージェント実行イベントが見つかりません。' }
    $failureInfo = $null
    if ($failure.Count -gt 0) {
        $item = $failure[0]
        $data = $item.data
        $exceptionProperty = $data.PSObject.Properties['exception']
        $errorProperty = $data.PSObject.Properties['error']
        $typeProperty = $data.PSObject.Properties['exception_type']
        $roleProperty = $data.PSObject.Properties['role']
        $scriptProperty = $data.PSObject.Properties['script']
        $lineProperty = $data.PSObject.Properties['line']
        $message = if ($null -ne $exceptionProperty) { [string]$exceptionProperty.Value } else { '' }
        if ([string]::IsNullOrWhiteSpace($message) -and $null -ne $errorProperty) { $message = [string]$errorProperty.Value }
        $failureInfo = [pscustomobject][ordered]@{
            event = [string]$item.event
            role = if ($null -ne $roleProperty) { [string]$roleProperty.Value } else { '' }
            exception_type = if ($null -ne $typeProperty) { [string]$typeProperty.Value } else { '' }
            message = $message
            script = if ($null -ne $scriptProperty) { [string]$scriptProperty.Value } else { '' }
            line = if ($null -ne $lineProperty) { [int]$lineProperty.Value } else { 0 }
        }
        $summary = if (-not [string]::IsNullOrWhiteSpace($message)) { $message } else { [string]$item.event }
    } elseif ($lastPhase.Count -gt 0) { $summary = "実行は終了しました。最終フェーズ: $([string]$lastPhase[0].data.PSObject.Properties['final_phase'].Value)" }

    return [pscustomobject][ordered]@{
        log_path = $resolvedPath
        run_started_utc = $requestTime
        gui_process_id = if ($requests.Count -gt 0) { [int]$requests[-1].process_id } else { 0 }
        agent_process_id = $childProcessId
        event_count = $runEvents.Count
        invalid_line_count = $invalidLines
        roles_started = $startedRoles
        roles_completed = $completedRoles
        failure = $failureInfo
        summary = $summary
    }
}

if ($MyInvocation.InvocationName -ne '.') {
    $diagnosis = Get-AtaraxiaWorkflowDiagnosis $Path
    if ($AsJson) { $diagnosis | ConvertTo-Json -Depth 8 }
    else {
        "ログ: $($diagnosis.log_path)"
        "イベント数: $($diagnosis.event_count)"
        if ($diagnosis.roles_started.Count -gt 0) { "開始ロール: $($diagnosis.roles_started -join ' → ')" }
        if ($diagnosis.roles_completed.Count -gt 0) { "完了ロール: $($diagnosis.roles_completed -join ' → ')" }
        if ($null -ne $diagnosis.failure) {
            "失敗: $($diagnosis.summary)"
            if ($diagnosis.failure.script) { "発生箇所: $($diagnosis.failure.script):$($diagnosis.failure.line)" }
        } else { "結果: $($diagnosis.summary)" }
        if ($diagnosis.invalid_line_count -gt 0) { "読み飛ばした不正行: $($diagnosis.invalid_line_count)" }
    }
}
