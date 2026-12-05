Set-StrictMode -Version Latest

function New-AtaraxiaLmStudioTokenizerRuntime([string]$BridgePath=(Join-Path $PSScriptRoot 'lmstudio-tokenizer-bridge.mjs')) {
    $resolvedBridge=[IO.Path]::GetFullPath($BridgePath);if(-not [IO.File]::Exists($resolvedBridge)){throw 'LM Studio tokenizer bridge script is missing.'}
    $nodeCommand=Get-Command node -ErrorAction SilentlyContinue;if($null -eq $nodeCommand -or [string]::IsNullOrWhiteSpace([string]$nodeCommand.Source)){throw 'Node.js is required for the LM Studio SDK tokenizer adapter.'}
    $sdkRoot=if(-not [string]::IsNullOrWhiteSpace([string]$env:ATARAXIA_LMSTUDIO_SDK_ROOT)){[IO.Path]::GetFullPath([string]$env:ATARAXIA_LMSTUDIO_SDK_ROOT)}elseif(-not [string]::IsNullOrWhiteSpace([string]$env:APPDATA)){Join-Path $env:APPDATA 'npm\node_modules'}else{''}
    if([string]::IsNullOrWhiteSpace($sdkRoot)){throw 'Set ATARAXIA_LMSTUDIO_SDK_ROOT to the Node modules directory that contains @lmstudio/sdk.'}
    $state=[pscustomobject]@{process=$null;disposed=$false}
    $count={
        param($Config,$Value,$OnRequestPrepared=$null)
        if($state.disposed){throw 'LM Studio tokenizer runtime has already been disposed.'}
        if([string]::IsNullOrWhiteSpace([string]$Config.model_id)){throw 'LM Studio tokenizer requires an explicit model ID.'}
        $apiUri=[Uri]([string]$Config.api_server);if($apiUri.Scheme -cne 'http' -or -not $apiUri.IsLoopback){throw 'LM Studio SDK tokenizer is restricted to a loopback HTTP endpoint.'}
        if($Value -isnot [string] -and $Value -isnot [array]){throw 'LM Studio SDK tokenizer accepts text or a chat message array.'}
        if($null -eq $state.process -or $state.process.HasExited){$start=[Diagnostics.ProcessStartInfo]::new();$start.FileName=[string]$nodeCommand.Source;$start.Arguments=('"{0}"' -f $resolvedBridge.Replace('"','\"'));$start.WorkingDirectory=Split-Path -Parent $resolvedBridge;$start.UseShellExecute=$false;$start.CreateNoWindow=$true;$start.RedirectStandardInput=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$false;$start.EnvironmentVariables['ATARAXIA_LMSTUDIO_SDK_ROOT']=$sdkRoot;$process=[Diagnostics.Process]::new();$process.StartInfo=$start;if(-not $process.Start()){throw 'LM Studio tokenizer bridge process did not start.'};$state.process=$process}
        $hostName=$apiUri.Host;$parsedAddress=$null;if([Net.IPAddress]::TryParse($hostName,[ref]$parsedAddress) -and $parsedAddress.AddressFamily -eq [Net.Sockets.AddressFamily]::InterNetworkV6){$hostName='['+$hostName+']'};$baseUrl='ws://{0}:{1}' -f $hostName,$apiUri.Port;$request=[ordered]@{base_url=$baseUrl;model_id=[string]$Config.model_id;value=$Value};if($OnRequestPrepared -is [scriptblock]){& $OnRequestPrepared 'lmstudio-sdk' $baseUrl ([pscustomobject]$request)};$json=ConvertTo-Json -InputObject $request -Depth 50 -Compress
        try{$state.process.StandardInput.WriteLine($json);$state.process.StandardInput.Flush();$readTask=$state.process.StandardOutput.ReadLineAsync();if(-not $readTask.Wait(60000)){$state.process.Kill();$state.process.WaitForExit();$state.process.Dispose();$state.process=$null;throw 'LM Studio SDK token counting timed out.'};$line=[string]$readTask.Result;if([string]::IsNullOrWhiteSpace($line)){throw 'LM Studio SDK tokenizer bridge exited without a response.'};$response=ConvertFrom-Json -InputObject $line;if($null -eq $response -or $null -eq $response.PSObject.Properties['token_count'] -or $response.token_count -isnot [ValueType] -or $response.token_count -is [bool] -or [long]$response.token_count -lt 0 -or [long]$response.token_count -gt [int]::MaxValue){throw 'LM Studio SDK tokenizer bridge returned an invalid token count.'};return [int]$response.token_count}catch{if($null -ne $state.process -and $state.process.HasExited){$state.process.Dispose();$state.process=$null};throw}
    }.GetNewClosure()
    $dispose={if(-not $state.disposed){$state.disposed=$true;if($null -ne $state.process){try{if(-not $state.process.HasExited){$state.process.StandardInput.WriteLine('{"action":"close"}');$state.process.StandardInput.Flush();if(-not $state.process.WaitForExit(5000)){$state.process.Kill();$state.process.WaitForExit()}}}finally{$state.process.Dispose();$state.process=$null}}}}.GetNewClosure()
    return [pscustomobject]@{count_tokens=$count;dispose=$dispose}
}

function Invoke-AtaraxiaLmStudioTokenCountOnce([object]$Profile,[object]$Messages) {
    $runtime=New-AtaraxiaLmStudioTokenizerRuntime;$config=[pscustomobject]@{api_server=('http://{0}:{1}' -f [string]$Profile.host,[int]$Profile.port);model_id=[string]$Profile.model_id}
    try{return [int](& $runtime.count_tokens $config $Messages)}finally{& $runtime.dispose}
}
