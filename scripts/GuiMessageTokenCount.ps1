Set-StrictMode -Version Latest

function Get-AtaraxiaGuiMessageTokenCount([object]$Config,[string]$Text,[scriptblock]$CountTokens,[ValidateSet('user','assistant')][string]$Role='user') {
    if($null -eq $Config -or $null -eq $Config.PSObject.Properties['api_server']){throw 'Message token count requires the active local model configuration.'}
    if($CountTokens -isnot [scriptblock]){throw 'Message token count requires an injected local tokenizer.'}
    if([string]::IsNullOrWhiteSpace($Text)){throw 'An empty message has no token count to display.'}
    if($Text.Length -gt 65536 -or [Text.Encoding]::UTF8.GetByteCount($Text) -gt 262144 -or $Text -match '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]'){throw 'Message token count input exceeds its size limit or contains unsupported control characters.'}
    $endpoint=[Uri]([string]$Config.api_server)
    if($endpoint.Scheme -cne 'http' -or -not $endpoint.IsLoopback -or -not [string]::IsNullOrEmpty($endpoint.UserInfo)){throw 'Message token counting is restricted to an HTTP loopback model endpoint.'}
    $count=& $CountTokens $Config $Text $Role
    if($count -isnot [ValueType] -or $count -is [bool] -or [long]$count -lt 0 -or [long]$count -gt 10000000){throw 'Local tokenizer returned an invalid message token count.'}
    return [int]$count
}

function Invoke-AtaraxiaGuiLocalMessageTokenizer([object]$Config,[string]$Text,[ValidateSet('user','assistant')][string]$Role,[scriptblock]$CountKoboldMessages,[scriptblock]$CountLmStudioText) {
    if($null -eq $Config -or $null -eq $Config.PSObject.Properties['token_count_request_format']){throw 'Message token count requires a configured tokenizer request format.'}
    if($CountKoboldMessages -isnot [scriptblock] -or $CountLmStudioText -isnot [scriptblock]){throw 'Message token count requires both local tokenizer adapters.'}
    if([string]$Config.token_count_request_format -ceq 'lmstudio-sdk'){return [int](& $CountLmStudioText $Config $Text)}
    if([string]$Config.token_count_request_format -cne 'messages'){throw 'Message token count request format is unsupported.'}
    $message=[pscustomobject][ordered]@{role=$Role;content=$Text}
    return [int](& $CountKoboldMessages $Config @($message))
}

function Start-AtaraxiaGuiMessageTokenCountAsync([string]$RepositoryRoot,[object]$Config,[string]$Text,[scriptblock]$CountTokens=$null,[ValidateSet('user','assistant')][string]$Role='user') {
    if($null -eq $Config){throw 'Message token count requires the active local model configuration.'}
    $json=ConvertTo-Json -InputObject $Config -Depth 10 -Compress
    if([Text.Encoding]::UTF8.GetByteCount($json) -gt 65536){throw 'Message token count configuration exceeds its size limit.'}
    $root=[IO.Path]::GetFullPath($RepositoryRoot)
    $worker=@"
param(`$Root,`$ConfigJson,`$Text,`$InjectedCountTokens,`$Role)
. (Join-Path `$Root 'scripts/StructuredData.ps1')
. (Join-Path `$Root 'scripts/KoboldCppApi.ps1')
. (Join-Path `$Root 'scripts/LmStudioTokenizer.ps1')
. (Join-Path `$Root 'scripts/GuiMessageTokenCount.ps1')
`$config=ConvertFrom-Json -InputObject `$ConfigJson
`$counter=if(`$InjectedCountTokens -is [scriptblock]){`$InjectedCountTokens}else{{param(`$SelectedConfig,`$Body,`$MessageRole)`$koboldCounter={param(`$ConfigValue,`$Messages)Get-KoboldCppTokenCount `$ConfigValue `$Messages}.GetNewClosure();`$lmStudioCounter={param(`$ConfigValue,`$TextValue)`$runtime=New-AtaraxiaLmStudioTokenizerRuntime;try{& `$runtime.count_tokens `$ConfigValue `$TextValue}finally{& `$runtime.dispose}}.GetNewClosure();Invoke-AtaraxiaGuiLocalMessageTokenizer `$SelectedConfig `$Body `$MessageRole `$koboldCounter `$lmStudioCounter}.GetNewClosure()}
`$count=Get-AtaraxiaGuiMessageTokenCount `$config `$Text `$counter `$Role
ConvertTo-Json -InputObject ([pscustomobject]@{token_count=`$count}) -Compress
"@
    $runspace=[Management.Automation.Runspaces.RunspaceFactory]::CreateRunspace();$runspace.ApartmentState=[Threading.ApartmentState]::MTA;$runspace.ThreadOptions=[Management.Automation.Runspaces.PSThreadOptions]::ReuseThread;$runspace.Open();$powershell=[PowerShell]::Create();$powershell.Runspace=$runspace
    try{$null=$powershell.AddScript($worker).AddArgument($root).AddArgument($json).AddArgument($Text).AddArgument($CountTokens).AddArgument($Role);$async=$powershell.BeginInvoke();return [pscustomobject]@{powershell=$powershell;runspace=$runspace;async=$async;disposed=$false}}
    catch{$powershell.Dispose();$runspace.Dispose();throw}
}

function Complete-AtaraxiaGuiMessageTokenCount([object]$Operation) {
    if($null -eq $Operation -or $null -eq $Operation.powershell -or $null -eq $Operation.async){throw 'Message token count operation is invalid.'}
    if(-not [bool]$Operation.async.IsCompleted){return [pscustomobject]@{completed=$false;token_count=$null}}
    try{$output=$Operation.powershell.EndInvoke($Operation.async);if($Operation.powershell.Streams.Error.Count -gt 0){throw [string]$Operation.powershell.Streams.Error[0]};$json=[string](@($output|ForEach-Object{[string]$_}) -join '');if([string]::IsNullOrWhiteSpace($json)){throw 'Local tokenizer returned no result.'};$result=ConvertFrom-Json -InputObject $json;if($null -eq $result -or $null -eq $result.PSObject.Properties['token_count'] -or $result.token_count -isnot [ValueType] -or $result.token_count -is [bool] -or [long]$result.token_count -lt 0 -or [long]$result.token_count -gt 10000000){throw 'Local tokenizer returned an invalid message token count.'};return [pscustomobject]@{completed=$true;token_count=[int]$result.token_count}}
    finally{if(-not [bool]$Operation.disposed){$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.disposed=$true}}
}

function Stop-AtaraxiaGuiMessageTokenCount([object]$Operation) {
    if($null -eq $Operation -or [bool]$Operation.disposed){return};if($null -ne $Operation.async -and -not $Operation.async.IsCompleted -and -not $Operation.async.AsyncWaitHandle.WaitOne(5000)){return};try{if($null -ne $Operation.async -and $Operation.async.IsCompleted){try{$null=$Operation.powershell.EndInvoke($Operation.async)}catch{}}}finally{$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.disposed=$true}
}
