Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$mode='normal'
if($args.Count -gt 0){$mode=[string]$args[0]}
while($null -ne ($line=[Console]::In.ReadLine())){
    try{$request=ConvertFrom-Json -InputObject $line -ErrorAction Stop}catch{exit 2}
    if($null -eq $request -or [string]$request.jsonrpc -cne '2.0'){exit 3}
    if([string]$request.method -ceq 'notifications/initialized'){continue}
    if($mode -ceq 'hang-on-tools-list' -and [string]$request.method -ceq 'tools/list'){while($true){Start-Sleep -Seconds 1}}
    $response=$null
    switch([string]$request.method){
        'initialize'{$response=[ordered]@{jsonrpc='2.0';id=$request.id;result=[ordered]@{protocolVersion='2026-07-28';capabilities=[ordered]@{tools=[ordered]@{}};serverInfo=[ordered]@{name='Ataraxia test MCP server';version='1.0'}}}}
        'tools/list'{$response=[ordered]@{jsonrpc='2.0';id=$request.id;result=[ordered]@{configured_secret_received=([Environment]::GetEnvironmentVariable('ATARAXIA_TEST_SECRET_ENV') -ceq 'sentinel-not-for-child');unconfigured_secret_received=([Environment]::GetEnvironmentVariable('ATARAXIA_TEST_UNCONFIGURED_SECRET') -ceq 'unconfigured-sentinel');tools=@([ordered]@{name='local_echo';description='Returns a fixed test value.';inputSchema=[ordered]@{type='object';properties=[ordered]@{};additionalProperties=$false}})}}}
        'tools/call'{$response=[ordered]@{jsonrpc='2.0';id=$request.id;result=[ordered]@{content=@([ordered]@{type='text';text='stdio process integration result'});isError=$false}}}
        default{exit 4}
    }
    [Console]::Out.WriteLine((ConvertTo-Json -InputObject $response -Depth 12 -Compress))
    [Console]::Out.Flush()
}
