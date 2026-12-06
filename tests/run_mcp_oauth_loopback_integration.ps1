Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot '..\scripts\GuiMcp.ps1')

function Assert-McpOAuthLoopback([bool]$Condition,[string]$Message) {
    if(-not $Condition){throw $Message}
}

$listener=Start-AtaraxiaMcpOAuthLoopbackListener 'oauth-integration'
$client=$null
try{
    Assert-McpOAuthLoopback ($listener.redirect_uri.IsLoopback -and $listener.redirect_uri.Host -ceq '127.0.0.1' -and $listener.redirect_uri.Port -ge 1024 -and $listener.redirect_uri.AbsolutePath -ceq '/oauth/callback') 'OAuth callback listener did not bind a dynamic IPv4 loopback callback.'
    $send={param($Target,$HostValue,$Method='GET',$ExtraHeader='')$tcp=[Net.Sockets.TcpClient]::new();$tcp.Connect([Net.IPAddress]::Loopback,$listener.redirect_uri.Port);$stream=$tcp.GetStream();$extra=if([string]::IsNullOrEmpty($ExtraHeader)){''}else{"$ExtraHeader`r`n"};$request="$Method $Target HTTP/1.1`r`nHost: $HostValue`r`n${extra}Connection: close`r`n`r`n";$bytes=[Text.Encoding]::ASCII.GetBytes($request);$stream.Write($bytes,0,$bytes.Length);$stream.Flush();$tcp.Client.Shutdown([Net.Sockets.SocketShutdown]::Send);return $tcp}.GetNewClosure()
    $client=& $send '/wrong?code=ignored' ("127.0.0.1:{0}" -f $listener.redirect_uri.Port)
    $state=Receive-AtaraxiaMcpOAuthLoopbackCallback $listener;$client.Dispose();$client=$null
    Assert-McpOAuthLoopback (-not $state.completed -and $state.rejected) 'OAuth callback listener accepted a request outside its registered callback path.'
    $client=& $send '/oauth/callback?code=ignored' 'attacker.example:443'
    $state=Receive-AtaraxiaMcpOAuthLoopbackCallback $listener;$client.Dispose();$client=$null
    Assert-McpOAuthLoopback (-not $state.completed -and $state.rejected) 'OAuth callback listener accepted a mismatched Host header.'
    $client=& $send '/oauth/callback?code=ignored' ("127.0.0.1:{0}" -f $listener.redirect_uri.Port) 'POST'
    $state=Receive-AtaraxiaMcpOAuthLoopbackCallback $listener;$client.Dispose();$client=$null
    Assert-McpOAuthLoopback (-not $state.completed -and $state.rejected) 'OAuth callback listener accepted a method other than GET.'
    $client=& $send '/oauth/callback?code=ignored' ("127.0.0.1:{0}" -f $listener.redirect_uri.Port) 'GET' ('X-Padding: '+('x'*17000))
    $state=Receive-AtaraxiaMcpOAuthLoopbackCallback $listener;$client.Dispose();$client=$null
    Assert-McpOAuthLoopback (-not $state.completed -and $state.rejected) 'OAuth callback listener accepted oversized request headers.'
    $client=[Net.Sockets.TcpClient]::new();$client.Connect([Net.IPAddress]::Loopback,$listener.redirect_uri.Port);$stream=$client.GetStream();$partial=[Text.Encoding]::ASCII.GetBytes(("GET /oauth/callback HTTP/1.1`r`nHost: 127.0.0.1:{0}`r`nX-Slow: " -f $listener.redirect_uri.Port));$stream.Write($partial,0,$partial.Length);$stream.Flush();$timer=[Diagnostics.Stopwatch]::StartNew();$state=Receive-AtaraxiaMcpOAuthLoopbackCallback $listener;$timer.Stop();$client.Dispose();$client=$null
    Assert-McpOAuthLoopback (-not $state.completed -and $state.rejected -and $timer.Elapsed.TotalSeconds -lt 4) 'OAuth callback listener did not reject a slow incomplete header within a bounded interval.'
    $client=& $send ('/oauth/callback?code=code-123&state='+('s'*43)) ("127.0.0.1:{0}" -f $listener.redirect_uri.Port)
    $deadline=[DateTime]::UtcNow.AddSeconds(3)
    do{$state=Receive-AtaraxiaMcpOAuthLoopbackCallback $listener;if(-not $state.completed -and -not $state.rejected){Start-Sleep -Milliseconds 10}}while(-not $state.completed -and -not $state.rejected -and [DateTime]::UtcNow -lt $deadline)
    $client.Dispose();$client=$null
    Assert-McpOAuthLoopback ($state.completed -and $state.callback_uri.AbsolutePath -ceq '/oauth/callback' -and $state.callback_uri.Query -match 'state=') 'OAuth callback listener did not return one complete bounded authorization request.'
    Assert-McpOAuthLoopback ($listener.rejected_requests -eq 5) 'OAuth callback listener did not count all malformed requests before accepting the valid callback.'
    $replayRejected=$false;try{$null=Receive-AtaraxiaMcpOAuthLoopbackCallback $listener}catch{$replayRejected=$true}
    Assert-McpOAuthLoopback $replayRejected 'OAuth callback listener accepted or polled after its single callback was consumed.'
    Write-Output 'PASS: MCP OAuth loopback callback listener accepted one valid local callback and rejected malformed requests.'

    $metadataListener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0);$metadataListener.Start(1);$metadataPort=([Net.IPEndPoint]$metadataListener.LocalEndpoint).Port;$metadataRunspace=[RunspaceFactory]::CreateRunspace();$metadataRunspace.Open();$metadataPowerShell=[PowerShell]::Create();$metadataPowerShell.Runspace=$metadataRunspace
    $metadataServerScript=@'
param($Listener)
$client=$Listener.AcceptTcpClient()
try{$stream=$client.GetStream();$stream.ReadTimeout=5000;$bytes=[Collections.Generic.List[byte]]::new();$one=[byte[]]::new(1);$marker=0;while($bytes.Count -lt 16384){$read=$stream.Read($one,0,1);if($read -eq 0){break};$bytes.Add($one[0]);switch($one[0]){13 {if($marker -in @(0,2)){$marker++}else{$marker=1}} 10 {if($marker -in @(1,3)){$marker++}else{$marker=0}} default {$marker=0}};if($marker -ge 4){break}};$header=[Text.Encoding]::ASCII.GetString($bytes.ToArray());$body=[Text.Encoding]::UTF8.GetBytes('{"metadata":"loopback"}');$responseHeaders=[Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`nContent-Type: application/json`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n");$stream.Write($responseHeaders,0,$responseHeaders.Length);$stream.Write($body,0,$body.Length);$stream.Flush();Start-Sleep -Milliseconds 200;return $header}finally{$client.Dispose()}
'@
    $metadataAsync=$metadataPowerShell.AddScript($metadataServerScript).AddArgument($metadataListener).BeginInvoke()
    try{$metadataResponse=Invoke-AtaraxiaMcpOAuthMetadataHttpGet ([Uri]('http://127.0.0.1:{0}/.well-known/oauth-protected-resource/mcp' -f $metadataPort));$metadataHeader=@($metadataPowerShell.EndInvoke($metadataAsync))[0];Assert-McpOAuthLoopback ($metadataResponse.status_code -eq 200 -and $metadataResponse.content_type -match 'application/json' -and $metadataResponse.body -ceq '{"metadata":"loopback"}' -and $metadataHeader.StartsWith('GET /.well-known/oauth-protected-resource/mcp HTTP/1.1') -and $metadataHeader -notmatch '(?im)^Authorization:') 'OAuth production metadata GET did not fetch bounded JSON over local HTTP without sending credentials.';Write-Output 'PASS: MCP OAuth production metadata adapter fetched JSON over loopback HTTP without credentials.'}finally{if($null -ne $metadataListener){$metadataListener.Stop()};if($null -ne $metadataPowerShell -and $null -ne $metadataAsync -and -not $metadataAsync.IsCompleted){try{$metadataPowerShell.Stop()}catch{}};if($null -ne $metadataPowerShell){$metadataPowerShell.Dispose()};if($null -ne $metadataRunspace){$metadataRunspace.Dispose()}}

    $tokenListener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0);$tokenListener.Start(1);$tokenPort=([Net.IPEndPoint]$tokenListener.LocalEndpoint).Port;$runspace=[RunspaceFactory]::CreateRunspace();$runspace.Open();$serverPowerShell=[PowerShell]::Create();$serverPowerShell.Runspace=$runspace
    $serverScript=@'
param($Listener)
$client=$Listener.AcceptTcpClient()
try{$stream=$client.GetStream();$stream.ReadTimeout=5000;$bytes=[Collections.Generic.List[byte]]::new();$one=[byte[]]::new(1);$marker=0;while($bytes.Count -lt 16384){$read=$stream.Read($one,0,1);if($read -eq 0){break};$bytes.Add($one[0]);switch($one[0]){13 {if($marker -in @(0,2)){$marker++}else{$marker=1}} 10 {if($marker -in @(1,3)){$marker++}else{$marker=0}} default {$marker=0}};if($marker -ge 4){break}};$header=[Text.Encoding]::ASCII.GetString($bytes.ToArray());$requestLine=($header -split "`r?`n",2)[0];$lengthMatch=[regex]::Match($header,'(?im)^Content-Length:\s*(\d+)\s*$');if(-not $lengthMatch.Success){throw 'Test token request omitted Content-Length.'};$length=[int]$lengthMatch.Groups[1].Value;if($length -gt 65536){throw 'Test token request exceeded its body bound.'};$bodyBytes=[byte[]]::new($length);$offset=0;while($offset -lt $length){$read=$stream.Read($bodyBytes,$offset,$length-$offset);if($read -eq 0){throw 'Test token request body ended early.'};$offset+=$read};$body=[Text.Encoding]::UTF8.GetString($bodyBytes);$response=[Text.Encoding]::UTF8.GetBytes('{"access_token":"loopback-access-123","token_type":"Bearer","expires_in":3600,"scope":"tools:read"}');$responseHeaders=[Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`nContent-Type: application/json`r`nContent-Length: $($response.Length)`r`nConnection: close`r`n`r`n");$stream.Write($responseHeaders,0,$responseHeaders.Length);$stream.Write($response,0,$response.Length);$stream.Flush();Start-Sleep -Milliseconds 100;[pscustomobject]@{header=$header;request_line=$requestLine;body=$body}}finally{$client.Dispose()}
'@
    $serverAsync=$serverPowerShell.AddScript($serverScript).AddArgument($tokenListener).BeginInvoke()
    try{
        $tokenEndpoint=[Uri]('http://127.0.0.1:{0}/token' -f $tokenPort);$tokenCommand=Get-Command Invoke-AtaraxiaMcpOAuthTokenHttpPost -ErrorAction SilentlyContinue;$tokenPostAdapter={param($Uri,$Headers,$Body,$TimeoutSeconds,$MaximumResponseBytes)& $tokenCommand $Uri $Headers $Body $TimeoutSeconds $MaximumResponseBytes}.GetNewClosure();$tokenResult=Invoke-AtaraxiaMcpOAuthTokenExchange $tokenEndpoint 'registered-client' ([Uri]'http://127.0.0.1:47621/oauth/callback') 'authorization-code' ('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN0123456789') 'https://tools.example.test/mcp' @('tools:read') $tokenPostAdapter
        $serverResult=@($serverPowerShell.EndInvoke($serverAsync))[0];$form=[System.Web.HttpUtility]::ParseQueryString($serverResult.body)
        $methodValid=$serverResult.request_line -match '^POST /token HTTP/1\.[01]$' -or $serverResult.request_line -match ('^POST http://127\.0\.0\.1:{0}/token HTTP/1\.[01]$' -f $tokenPort);$contentTypeValid=$serverResult.header -match '(?im)^Content-Type:\s*application/x-www-form-urlencoded\s*$';$acceptValid=$serverResult.header -match '(?im)^Accept:\s*application/json\s*$';$formValid=$form.Get('grant_type') -ceq 'authorization_code' -and $form.Get('client_id') -ceq 'registered-client' -and $form.Get('code') -ceq 'authorization-code' -and $form.Get('code_verifier') -ceq 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN0123456789' -and $form.Get('resource') -ceq 'https://tools.example.test/mcp' -and $null -eq $form.Get('client_secret')
        Assert-McpOAuthLoopback ($tokenResult.access_token -ceq 'loopback-access-123' -and $methodValid -and $contentTypeValid -and $acceptValid -and $formValid) ("OAuth production HTTP adapter did not exchange a bounded public-client form request (token={0}, method={1}, contentType={2}, accept={3}, form={4})." -f ($tokenResult.access_token -ceq 'loopback-access-123'),$methodValid,$contentTypeValid,$acceptValid,$formValid)
        Write-Output 'PASS: MCP OAuth production token adapter exchanged a PKCE form through loopback HTTP.'
    }finally{if($null -ne $tokenListener){$tokenListener.Stop()};if($null -ne $serverPowerShell -and $null -ne $serverAsync -and -not $serverAsync.IsCompleted){try{$serverPowerShell.Stop()}catch{}};if($null -ne $serverPowerShell){$serverPowerShell.Dispose()};if($null -ne $runspace){$runspace.Dispose()}}
}finally{if($null -ne $client){$client.Dispose()};Stop-AtaraxiaMcpOAuthLoopbackListener $listener}
