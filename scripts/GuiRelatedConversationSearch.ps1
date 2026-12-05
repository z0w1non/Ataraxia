Set-StrictMode -Version Latest

function Start-AtaraxiaGuiRelatedConversationSearchAsync([string]$RepositoryRoot,[object[]]$Entries,[string]$Query,[string]$ApiServer,[string]$ModelId,[string]$EmbeddingPath='/v1/embeddings') {
    if([string]::IsNullOrWhiteSpace($RepositoryRoot) -or $null -eq $Entries -or [string]::IsNullOrWhiteSpace($Query) -or [string]::IsNullOrWhiteSpace($ModelId)){throw 'Related conversation search requires a repository root, conversation entries, query, and local embedding model.'}
    $root=[IO.Path]::GetFullPath($RepositoryRoot);$entriesJson=ConvertTo-Json -InputObject @($Entries) -Depth 40 -Compress
    $worker=@'
param($Root,$EntriesJson,$QueryText,$Endpoint,$EmbeddingModel,$Path)
. (Join-Path $Root 'scripts/WorkspaceReferenceRetrieval.ps1')
. (Join-Path $Root 'scripts/GuiApplication.ps1')
$entries=ConvertFrom-Json -InputObject $EntriesJson
$provider={param($Texts)Invoke-AtaraxiaLocalWorkspaceEmbeddings $Endpoint $EmbeddingModel ([string[]]$Texts) $Path 32}.GetNewClosure()
$results=@(Find-AtaraxiaGuiRelatedConversationEntries @($entries) $QueryText $provider 5)
ConvertTo-Json -InputObject ([pscustomobject]@{results=$results}) -Depth 12 -Compress
'@
    $runspace=[System.Management.Automation.Runspaces.RunspaceFactory]::CreateRunspace();$runspace.ApartmentState=[Threading.ApartmentState]::MTA;$runspace.ThreadOptions=[System.Management.Automation.Runspaces.PSThreadOptions]::ReuseThread;$runspace.Open()
    $powershell=[PowerShell]::Create();$powershell.Runspace=$runspace
    try{$null=$powershell.AddScript($worker).AddArgument($root).AddArgument($entriesJson).AddArgument($Query).AddArgument($ApiServer).AddArgument($ModelId).AddArgument($EmbeddingPath);$async=$powershell.BeginInvoke();return [pscustomobject]@{powershell=$powershell;runspace=$runspace;async=$async;disposed=$false}}
    catch{$powershell.Dispose();$runspace.Dispose();throw}
}

function Complete-AtaraxiaGuiRelatedConversationSearch([object]$Operation) {
    if($null -eq $Operation -or $null -eq $Operation.powershell -or $null -eq $Operation.runspace -or $null -eq $Operation.async){throw 'Related conversation search operation is invalid.'}
    if(-not [bool]$Operation.async.IsCompleted){return [pscustomobject]@{completed=$false;results=@();error=''}}
    try{$output=$Operation.powershell.EndInvoke($Operation.async);if($Operation.powershell.Streams.Error.Count -gt 0){throw [string]$Operation.powershell.Streams.Error[0]};$json=[string](@($output|ForEach-Object{[string]$_}) -join '');if([string]::IsNullOrWhiteSpace($json)){throw 'Related conversation search returned no results.'};$payload=ConvertFrom-Json -InputObject $json;if($null -eq $payload.PSObject.Properties['results'] -or $payload.results -isnot [array]){throw 'Related conversation search returned an invalid result envelope.'};return [pscustomobject]@{completed=$true;results=@($payload.results);error=''}}
    finally{if(-not [bool]$Operation.disposed){$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.disposed=$true}}
}

function Stop-AtaraxiaGuiRelatedConversationSearch([object]$Operation) {
    if($null -eq $Operation -or [bool]$Operation.disposed){return}
    try{$Operation.powershell.Stop();if($null -ne $Operation.async -and $Operation.async.IsCompleted){try{$null=$Operation.powershell.EndInvoke($Operation.async)}catch{}}}finally{$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.disposed=$true}
}
