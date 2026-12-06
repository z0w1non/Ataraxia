Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
. (Join-Path $root 'scripts/AgentHarness.ps1')
. (Join-Path $root 'scripts/GuiMcp.ps1')
. (Join-Path $root 'scripts/GuiMcpCredentials.ps1')
. (Join-Path $root 'scripts/GuiMcpStdio.ps1')
. (Join-Path $root 'scripts/adapters/McpStdioProcessAdapter.ps1')

function Assert-McpStdioProcessIntegration([bool]$Condition,[string]$Message) {
    if(-not $Condition){throw $Message}
}

$helper=Join-Path $PSScriptRoot 'fixtures/mcp_stdio_process_server.ps1'
$executable=Join-Path $PSHOME 'pwsh.exe'
$arguments=[string[]]@('-NoLogo','-NoProfile','-NonInteractive','-File',$helper)
$argumentText=ConvertTo-AgentArgumentText $arguments
$policy=[pscustomobject]@{allowed_commands=@([pscustomobject]@{id='mcp_stdio_fixture';executable=$executable;arguments_regex=('^'+[regex]::Escape($argumentText)+'$');timeout_seconds=15})}
$server=[pscustomobject]@{transport='stdio';id='process-integration';name='Process integration fixture';endpoint='';command_id='mcp_stdio_fixture';arguments=$arguments;environment_variable_names=@('ATARAXIA_TEST_SECRET_ENV');enabled=$true}
$processPort=New-AtaraxiaMcpStdioProcessPort
$transport=New-AtaraxiaMcpStdioTransport $server $policy $processPort $root
$previousSentinel=[Environment]::GetEnvironmentVariable('ATARAXIA_TEST_SECRET_ENV')
$previousUnconfiguredSentinel=[Environment]::GetEnvironmentVariable('ATARAXIA_TEST_UNCONFIGURED_SECRET')
[Environment]::SetEnvironmentVariable('ATARAXIA_TEST_UNCONFIGURED_SECRET','unconfigured-sentinel')
[Environment]::SetEnvironmentVariable('ATARAXIA_TEST_SECRET_ENV','sentinel-not-for-child')
$session=$null
try{
    $list=New-AtaraxiaMcpRequest 'tools/list' ([pscustomobject]@{}) 900000002
    $call=New-AtaraxiaMcpRequest 'tools/call' ([pscustomobject]@{name='local_echo';arguments=[pscustomobject]@{}}) 900000003
    $listed=& $transport.invoke $server $list
    $called=& $transport.invoke $server $call
    Assert-McpStdioProcessIntegration ($listed.result.configured_secret_received -and -not $listed.result.unconfigured_secret_received -and $listed.result.tools.Count -eq 1 -and $listed.result.tools[0].name -ceq 'local_echo' -and $called.result.content[0].text -ceq 'stdio process integration result') 'The real MCP stdio process did not receive only the explicitly configured environment variable or complete its JSONL exchange.'
    Write-Output 'PASS: MCP stdio adapter passed only its declared environment value to a local child process.'
}finally{Stop-AtaraxiaMcpStdioTransport $transport;[Environment]::SetEnvironmentVariable('ATARAXIA_TEST_SECRET_ENV',$previousSentinel);[Environment]::SetEnvironmentVariable('ATARAXIA_TEST_UNCONFIGURED_SECRET',$previousUnconfiguredSentinel)}

$hangArguments=[string[]]@('-NoLogo','-NoProfile','-NonInteractive','-File',$helper,'hang-on-tools-list')
$hangArgumentText=ConvertTo-AgentArgumentText $hangArguments
$hangPolicy=[pscustomobject]@{allowed_commands=@([pscustomobject]@{id='mcp_stdio_hang_fixture';executable=$executable;arguments_regex=('^'+[regex]::Escape($hangArgumentText)+'$');timeout_seconds=30})}
$hangServer=[pscustomobject]@{transport='stdio';id='process-cancel-integration';name='Process cancellation fixture';endpoint='';command_id='mcp_stdio_hang_fixture';arguments=$hangArguments;enabled=$true}
$operation=Start-AtaraxiaGuiMcpOperationAsync $root 'discover' $hangServer $null $null $null $hangPolicy
$processId=$null
try{
    $deadline=[DateTime]::UtcNow.AddSeconds(10)
    while([DateTime]::UtcNow -lt $deadline){$stdioState=$operation.stdio_state;if($null -ne $stdioState.process){$processId=[int]$stdioState.process.process.Id;break};Start-Sleep -Milliseconds 20}
    Assert-McpStdioProcessIntegration ($null -ne $processId) 'The async MCP operation did not start its allowlisted local fixture process.'
    Start-Sleep -Milliseconds 150
}finally{Stop-AtaraxiaGuiMcpOperationAsync $operation}
$remaining=Get-Process -Id $processId -ErrorAction SilentlyContinue
Assert-McpStdioProcessIntegration ($null -eq $remaining) 'Cancelling the async MCP operation left the actual child process running.'
Write-Output 'PASS: Cancelling MCP stdio discovery terminated the actual child process.'
