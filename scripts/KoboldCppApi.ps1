Set-StrictMode -Version Latest

function Get-KoboldCppTokenCount([object]$Config, [object]$Value,[scriptblock]$InvokeRequest=$null,[scriptblock]$SleepAction=$null) {
    $uri = New-AgentHttpUri ([string]$Config.api_server) '/api/extra/tokencount'
    $request = if ($Value -is [string]) { @{ prompt=$Value } } else { @{ messages=@($Value) } }
    $body = $request | ConvertTo-Json -Depth 40 -Compress
    if($null -eq $InvokeRequest){$InvokeRequest={param($Uri,$Body,$TimeoutSeconds)Invoke-RestMethod -Uri $Uri -Method Post -ContentType 'application/json; charset=utf-8' -Body $Body -TimeoutSec $TimeoutSeconds -DisableKeepAlive -MaximumRedirection 0}.GetNewClosure()}
    if($null -eq $SleepAction){$SleepAction={param($Milliseconds)Start-Sleep -Milliseconds $Milliseconds}.GetNewClosure()}
    $textOnlyMessages=($Value -isnot [string] -and @($Value|Where-Object{$null -eq $_ -or $null -eq $_.PSObject.Properties['content'] -or $_.content -isnot [string]}).Count -eq 0)
    $prompt=if($textOnlyMessages){@($Value|ForEach-Object{"$([string]$_.role): $([string]$_.content)"}) -join "`n`n"}else{''}
    $fallbackBody=if($textOnlyMessages){@{prompt=$prompt}|ConvertTo-Json -Depth 40 -Compress}else{''}
    $response=$null;$messageError='';$fallbackError='';$requestTimeoutSeconds=15
    for($attempt=0;$attempt -lt 3;$attempt++){
        try{$response=& $InvokeRequest $uri $body $requestTimeoutSeconds;break}catch{$messageError=$_.Exception.Message}
        if($textOnlyMessages){try{$response=& $InvokeRequest $uri $fallbackBody $requestTimeoutSeconds;break}catch{$fallbackError=$_.Exception.Message}}
        if($attempt -lt 2){& $SleepAction $(if($attempt -eq 0){200}else{500})}
    }
    if($null -eq $response){if($textOnlyMessages){throw "KoboldCpp token counting request failed after 3 attempts for messages and prompt fallback: $messageError; $fallbackError"};throw "KoboldCpp token counting request failed after 3 attempts: $messageError"}
    $countProperty = if ($null -ne $response -and $null -ne $response.PSObject.Properties['value']) { $response.PSObject.Properties['value'] } else { $null }
    if ($null -eq $countProperty -or $countProperty.Value -isnot [ValueType] -or [int]$countProperty.Value -lt 0) {
        throw 'KoboldCpp token counting response did not contain a valid non-negative value.'
    }
    return [int]$countProperty.Value
}

