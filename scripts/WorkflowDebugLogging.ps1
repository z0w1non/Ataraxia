Set-StrictMode -Version Latest

function Get-AtaraxiaWorkflowDebugLogPath([string]$Path='') {
    if(-not [string]::IsNullOrWhiteSpace($Path)){return [IO.Path]::GetFullPath($Path)}
    $root=[Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
    if([string]::IsNullOrWhiteSpace($root)){$root=[IO.Path]::GetTempPath()}
    return Join-Path (Join-Path $root 'Ataraxia/logs') 'gui-workflow-debug.jsonl'
}

function New-AtaraxiaWorkflowDebugLogDependencies([scriptblock]$AppendText=$null) {
    if($null -eq $AppendText){$AppendText={param($Path,$Contents)$directory=Split-Path -Parent $Path;if(-not [string]::IsNullOrWhiteSpace($directory)){[IO.Directory]::CreateDirectory($directory)|Out-Null};[IO.File]::AppendAllText($Path,$Contents,[Text.UTF8Encoding]::new($false))}.GetNewClosure()}
    if($AppendText -isnot [scriptblock]){throw 'Workflow debug log writer must be a script block.'}
    return [pscustomobject]@{append_text=$AppendText}
}

function Write-AtaraxiaWorkflowDebugEvent([string]$Event,[System.Collections.IDictionary]$Data,[string]$Path='', [object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($Event) -or $null -eq $Data){throw 'Workflow debug event requires a name and structured data.'}
    if($null -eq $Dependencies){$Dependencies=New-AtaraxiaWorkflowDebugLogDependencies}
    if($null -eq $Dependencies.append_text -or $Dependencies.append_text -isnot [scriptblock]){throw 'Workflow debug log writer is not configured.'}
    $resolvedPath=Get-AtaraxiaWorkflowDebugLogPath $Path
    $record=[ordered]@{timestamp_utc=[DateTime]::UtcNow.ToString('o');process_id=$PID;event=$Event;data=$Data}
    try{$line=ConvertTo-Json -InputObject $record -Depth 12 -Compress -ErrorAction Stop;& $Dependencies.append_text $resolvedPath ($line+[Environment]::NewLine);return [pscustomobject]@{written=$true;path=$resolvedPath;error=''}}catch{return [pscustomobject]@{written=$false;path=$resolvedPath;error=$_.Exception.Message}}
}
