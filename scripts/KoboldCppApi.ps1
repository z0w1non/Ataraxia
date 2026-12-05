Set-StrictMode -Version Latest

function Get-KoboldCppTokenCount([object]$Config, [object]$Value,[scriptblock]$InvokeRequest=$null,[scriptblock]$SleepAction=$null,[scriptblock]$OnRequestPrepared=$null) {
    $tokenCountPath=if($null -ne $Config.PSObject.Properties['token_count_path'] -and -not [string]::IsNullOrWhiteSpace([string]$Config.token_count_path)){[string]$Config.token_count_path}else{'/api/extra/tokencount'};$uri = New-AgentHttpUri ([string]$Config.api_server) $tokenCountPath
    $requestFormat=if($null -ne $Config.PSObject.Properties['token_count_request_format']){[string]$Config.token_count_request_format}else{'messages'}
    if($Value -is [string]){$request=@{prompt=$Value}}elseif($requestFormat -eq 'messages'){$request=@{messages=@($Value)}}else{throw 'The selected local token-count request format is unsupported.'}
    if($OnRequestPrepared -is [scriptblock]){& $OnRequestPrepared 'koboldcpp' $uri ([pscustomobject]$request)}
    $body = $request | ConvertTo-Json -Depth 40 -Compress
    if($null -eq $InvokeRequest){$InvokeRequest={param($Uri,$Body,$TimeoutSeconds)Invoke-RestMethod -Uri $Uri -Method Post -ContentType 'application/json; charset=utf-8' -Body $Body -TimeoutSec $TimeoutSeconds -DisableKeepAlive -MaximumRedirection 0}.GetNewClosure()}
    if($null -eq $SleepAction){$SleepAction={param($Milliseconds)Start-Sleep -Milliseconds $Milliseconds}.GetNewClosure()}
    $response=$null;$requestError='';$requestTimeoutSeconds=15
    for($attempt=0;$attempt -lt 3;$attempt++){
        try{$response=& $InvokeRequest $uri $body $requestTimeoutSeconds;break}catch{$requestError=$_.Exception.Message}
        if($attempt -lt 2){& $SleepAction $(if($attempt -eq 0){200}else{500})}
    }
    if($null -eq $response){throw "Local token counting request failed after 3 attempts: $requestError"}
    $resultField=if($null -ne $Config.PSObject.Properties['token_count_response_field']){[string]$Config.token_count_response_field}else{'value'};$countProperty=if($null -ne $response -and $null -ne $response.PSObject.Properties[$resultField]){$response.PSObject.Properties[$resultField]}else{$null}
    if($null -eq $countProperty){throw 'Local token-count response did not contain the configured count field.'}
    if($resultField -eq 'tokens' -and $countProperty.Value -is [array]){return [int]$countProperty.Value.Count}
    if($countProperty.Value -isnot [ValueType] -or [int]$countProperty.Value -lt 0){throw 'Local token-count response did not contain a valid non-negative count.'}
    return [int]$countProperty.Value
}

