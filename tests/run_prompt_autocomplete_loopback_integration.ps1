[CmdletBinding()]
param([string]$RepositoryRoot=(Split-Path -Parent $PSScriptRoot))

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$RepositoryRoot=[IO.Path]::GetFullPath($RepositoryRoot)
. (Join-Path $RepositoryRoot 'scripts/StructuredData.ps1')
. (Join-Path $RepositoryRoot 'scripts/GuiPromptAutocomplete.ps1')

function Assert-LoopbackIntegration([bool]$Condition,[string]$Message) { if(-not $Condition){throw $Message} }

$config=[pscustomobject]@{api_server='http://127.0.0.1:5001';generate_path='/v1/chat/completions';protocol='openai-chat-completions';model_id='local/fast';request_parameters=[pscustomobject]@{max_tokens=256;temperature=0.2};thinking_enabled=$false}
$draft='Explain the results in'

function Start-LoopbackAutocompleteServer([object]$BaseConfig,[string]$RequestText,[int]$TimeoutSeconds=30) {
    $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0);$listener.Start()
    $operation=$null;$client=$null
    try {
        $port=([Net.IPEndPoint]$listener.LocalEndpoint).Port;$connection=$BaseConfig.PSObject.Copy();$connection.api_server="http://127.0.0.1:$port"
        $operation=Start-AtaraxiaGuiPromptAutocompleteAsync $RepositoryRoot $RequestText $connection $TimeoutSeconds
        $accept=$listener.AcceptTcpClientAsync()
        if(-not $accept.Wait(10000)) {
            $detail='The listener did not accept a request within 10 seconds.'
            if([bool]$operation.async.IsCompleted){try{$null=Complete-AtaraxiaGuiPromptAutocompleteAsync $operation}catch{$detail=$_.Exception.Message}}
            throw "Prompt autocomplete loopback connection failed. $detail Verify the test process has loopback socket permission."
        }
        $client=$accept.Result
        return [pscustomobject]@{listener=$listener;client=$client;operation=$operation;stream=$client.GetStream()}
    } catch {
        if($null -ne $operation -and -not [bool]$operation.disposed){Stop-AtaraxiaGuiPromptAutocompleteAsync $operation}
        if($null -ne $client){$client.Dispose()};$listener.Stop();throw
    }
}

function Read-LoopbackHttpRequest([System.Net.Sockets.NetworkStream]$Stream) {
    $requestBytes=[Collections.Generic.List[byte]]::new();$headerEnd=-1
    while($headerEnd -lt 0){$byte=$Stream.ReadByte();if($byte -lt 0){throw 'Prompt autocomplete closed its loopback request before completing headers.'};$requestBytes.Add([byte]$byte);$count=$requestBytes.Count;if($count -gt 16384){throw 'Prompt autocomplete request headers exceeded 16 KiB.'};if($count -ge 4 -and $requestBytes[$count-4] -eq 13 -and $requestBytes[$count-3] -eq 10 -and $requestBytes[$count-2] -eq 13 -and $requestBytes[$count-1] -eq 10){$headerEnd=$count}}
    $headerText=[Text.Encoding]::ASCII.GetString($requestBytes.ToArray());$lengthMatch=[regex]::Match($headerText,'(?im)^Content-Length:\s*(\d+)\s*$');if(-not $lengthMatch.Success){throw 'Prompt autocomplete omitted a bounded Content-Length.'};$contentLength=[int]$lengthMatch.Groups[1].Value;if($contentLength -lt 1 -or $contentLength -gt 65536){throw 'Prompt autocomplete request body exceeded its 64 KiB limit.'}
    $bodyBytes=[byte[]]::new($contentLength);$offset=0;while($offset -lt $contentLength){$read=$Stream.Read($bodyBytes,$offset,$contentLength-$offset);if($read -le 0){throw 'Prompt autocomplete loopback body ended early.'};$offset+=$read}
    return [Text.Encoding]::UTF8.GetString($bodyBytes)|ConvertFrom-Json -ErrorAction Stop
}

function Send-LoopbackHttpResponse([System.Net.Sockets.NetworkStream]$Stream,[string]$Body) {
    $responseBytes=[Text.Encoding]::UTF8.GetBytes($Body);$header=[Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`nContent-Type: application/json`r`nContent-Length: $($responseBytes.Length)`r`nConnection: close`r`n`r`n");$Stream.Write($header,0,$header.Length);$Stream.Write($responseBytes,0,$responseBytes.Length);$Stream.Flush()
}

$successful=$null
try {
    $successful=Start-LoopbackAutocompleteServer $config $draft
    $capturedRequest=Read-LoopbackHttpRequest $successful.stream
    $response=ConvertTo-Json -InputObject ([pscustomobject]@{choices=@([pscustomobject]@{finish_reason='stop';message=[pscustomobject]@{content=' plain language.'}})}) -Depth 8 -Compress
    Send-LoopbackHttpResponse $successful.stream $response
    $result=$null
    for($attempt=0;$attempt -lt 100 -and $null -eq $result;$attempt++){try{$envelope=Complete-AtaraxiaGuiPromptAutocompleteAsync $successful.operation;if($envelope.completed){$result=$envelope.result}else{Start-Sleep -Milliseconds 20}}catch{throw}}
    Assert-LoopbackIntegration ($null -ne $result -and $result.completion -ceq ' plain language.' -and $capturedRequest.model -ceq 'local/fast' -and $capturedRequest.messages[1].content.Contains($draft)) 'The loopback request did not preserve the selected model and bounded draft or accept the fake completion.'
    Write-Output 'PASS: Prompt autocomplete sends a bounded request to the injected loopback HTTP endpoint.'
} finally {
    if($null -ne $successful){if(-not [bool]$successful.operation.disposed){Stop-AtaraxiaGuiPromptAutocompleteAsync $successful.operation};$successful.client.Dispose();$successful.listener.Stop()}
}

$cancelServer=$null
try {
    $cancelServer=Start-LoopbackAutocompleteServer $config $draft
    $clock=[Diagnostics.Stopwatch]::StartNew();Stop-AtaraxiaGuiPromptAutocompleteAsync $cancelServer.operation;$clock.Stop()
    Assert-LoopbackIntegration ([bool]$cancelServer.operation.disposed -and [bool]$cancelServer.operation.async.IsCompleted -and $clock.Elapsed.TotalSeconds -lt 5) 'Cancelling the loopback autocomplete request did not promptly complete and dispose its worker.'
    Write-Output 'PASS: Prompt autocomplete cancellation promptly disposes its loopback worker.'
} finally {
    if($null -ne $cancelServer){if(-not [bool]$cancelServer.operation.disposed){Stop-AtaraxiaGuiPromptAutocompleteAsync $cancelServer.operation};$cancelServer.client.Dispose();$cancelServer.listener.Stop()}
}

Write-Output 'Result: 2 passed, 0 failed'
