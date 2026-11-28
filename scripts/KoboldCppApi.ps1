Set-StrictMode -Version Latest

function Get-KoboldCppTokenCount([object]$Config, [object]$Value,[scriptblock]$InvokeRequest=$null) {
    $uri = New-AgentHttpUri ([string]$Config.api_server) '/api/extra/tokencount'
    $request = if ($Value -is [string]) { @{ prompt=$Value } } else { @{ messages=@($Value) } }
    $body = $request | ConvertTo-Json -Depth 40 -Compress
    if($null -eq $InvokeRequest){$InvokeRequest={param($Uri,$Body,$TimeoutSeconds)Invoke-RestMethod -Uri $Uri -Method Post -ContentType 'application/json; charset=utf-8' -Body $Body -TimeoutSec $TimeoutSeconds -MaximumRedirection 0}.GetNewClosure()}
    try {
        $response = & $InvokeRequest $uri $body 60
    } catch {
        $messageError=$_.Exception.Message
        $textOnlyMessages=($Value -isnot [string] -and @($Value|Where-Object{$null -eq $_ -or $null -eq $_.PSObject.Properties['content'] -or $_.content -isnot [string]}).Count -eq 0)
        if(-not $textOnlyMessages){throw "KoboldCpp token counting request failed: $messageError"}
        $prompt=@($Value|ForEach-Object{"$([string]$_.role): $([string]$_.content)"}) -join "`n`n"
        $fallbackBody=@{prompt=$prompt}|ConvertTo-Json -Depth 40 -Compress
        try{$response=& $InvokeRequest $uri $fallbackBody 60}catch{throw "KoboldCpp token counting request failed for messages and prompt fallback: $messageError; $($_.Exception.Message)"}
    }
    $countProperty = if ($null -ne $response -and $null -ne $response.PSObject.Properties['value']) { $response.PSObject.Properties['value'] } else { $null }
    if ($null -eq $countProperty -or $countProperty.Value -isnot [ValueType] -or [int]$countProperty.Value -lt 0) {
        throw 'KoboldCpp token counting response did not contain a valid non-negative value.'
    }
    return [int]$countProperty.Value
}

