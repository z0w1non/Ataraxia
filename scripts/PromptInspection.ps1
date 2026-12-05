Set-StrictMode -Version Latest

$script:AtaraxiaPromptInspectionEventPrefix='[ATARAXIA_PROMPT_INSPECTION_V1]'
$script:AtaraxiaPromptInspectionMaximumBytes=524288

function ConvertTo-AtaraxiaPromptInspectionEventLine([object]$Inspection) {
    if($null -eq $Inspection -or $Inspection -isnot [pscustomobject]){throw 'Prompt inspection payload must be an object.'}
    $json=ConvertTo-Json -InputObject $Inspection -Depth 60 -Compress
    $bytes=[Text.UTF8Encoding]::new($false,$true).GetBytes($json)
    if($bytes.Length -gt $script:AtaraxiaPromptInspectionMaximumBytes){throw 'Prompt inspection payload exceeds the transient event size limit.'}
    return $script:AtaraxiaPromptInspectionEventPrefix+[Convert]::ToBase64String($bytes)
}

function ConvertFrom-AtaraxiaPromptInspectionEventLine([string]$Line) {
    if([string]::IsNullOrWhiteSpace($Line) -or -not $Line.StartsWith($script:AtaraxiaPromptInspectionEventPrefix,[StringComparison]::Ordinal)){return $null}
    $encoded=$Line.Substring($script:AtaraxiaPromptInspectionEventPrefix.Length)
    if([string]::IsNullOrWhiteSpace($encoded) -or $encoded.Length -gt [int][Math]::Ceiling($script:AtaraxiaPromptInspectionMaximumBytes*4/3)+8){throw 'Prompt inspection event encoding is invalid or too large.'}
    try{$bytes=[Convert]::FromBase64String($encoded);$json=[Text.UTF8Encoding]::new($false,$true).GetString($bytes)}catch{throw 'Prompt inspection event encoding is invalid.'}
    if($bytes.Length -gt $script:AtaraxiaPromptInspectionMaximumBytes){throw 'Prompt inspection event exceeds the transient event size limit.'}
    try{$payload=ConvertFrom-Json -InputObject $json -ErrorAction Stop}catch{throw 'Prompt inspection event JSON is invalid.'}
    if($payload -isnot [pscustomobject] -or $null -eq $payload.PSObject.Properties['schema_version'] -or [int]$payload.schema_version -ne 1 -or [string]::IsNullOrWhiteSpace([string]$payload.phase) -or [string]::IsNullOrWhiteSpace([string]$payload.role) -or [string]$payload.event_kind -notin @('role_input','completion_request','tokenizer_request','tokenizer_result','capture_status')){throw 'Prompt inspection event structure is invalid.'}
    if($payload.event_kind -eq 'role_input'){
        if($payload.messages -isnot [array] -or $payload.messages.Count -lt 1 -or $payload.messages.Count -gt 64){throw 'Prompt inspection role input structure is invalid.'}
        foreach($message in $payload.messages){if($message -isnot [pscustomobject] -or [string]$message.role -notin @('system','user','assistant','tool') -or $null -eq $message.PSObject.Properties['content']){throw 'Prompt inspection message structure is invalid.'}}
        if($null -eq $payload.PSObject.Properties['response_format']){throw 'Prompt inspection response format is missing.'}
    }elseif($payload.event_kind -eq 'completion_request'){
        if($null -eq $payload.PSObject.Properties['attempt'] -or [int]$payload.attempt -lt 0 -or $payload.request -isnot [pscustomobject] -or [string]::IsNullOrWhiteSpace([string]$payload.endpoint)){throw 'Prompt inspection completion request structure is invalid.'}
    }elseif($payload.event_kind -eq 'tokenizer_request'){
        if($payload.request -isnot [pscustomobject] -or [string]::IsNullOrWhiteSpace([string]$payload.protocol) -or [string]::IsNullOrWhiteSpace([string]$payload.endpoint)){throw 'Prompt inspection tokenizer request structure is invalid.'}
    }elseif($payload.event_kind -eq 'tokenizer_result'){
        if([string]$payload.kind -notin @('prompt','messages') -or $null -eq $payload.PSObject.Properties['token_count'] -or $payload.token_count -isnot [ValueType] -or [long]$payload.token_count -lt 0 -or [long]$payload.token_count -gt 10000000 -or $null -eq $payload.PSObject.Properties['duration_ms'] -or $payload.duration_ms -isnot [ValueType] -or [long]$payload.duration_ms -lt 0 -or [long]$payload.duration_ms -gt 604800000){throw 'Prompt inspection tokenizer result structure is invalid.'}
    }else{
        if($payload.role -ne 'prompt_inspector' -or [int]$payload.omitted_events -lt 1 -or [int]$payload.maximum_bytes -lt 1){throw 'Prompt inspection capture status structure is invalid.'}
    }
    return $payload
}

function Write-AgentPromptInspectionEvent([object]$Inspection,[bool]$Enabled,[object]$Budget) {
    if(-not $Enabled){return $false}
    if($null -eq $Budget -or $null -eq $Budget.PSObject.Properties['remaining']){return $false}
    if([int]$Budget.remaining -le 0){$Budget.omitted_events=[int]$Budget.omitted_events+1;return $false}
    try{$line=ConvertTo-AtaraxiaPromptInspectionEventLine $Inspection}catch{$Budget.omitted_events=[int]$Budget.omitted_events+1;return $false}
    $lineBytes=[Text.Encoding]::UTF8.GetByteCount($line)+2
    if($lineBytes -gt [int]$Budget.remaining){$Budget.omitted_events=[int]$Budget.omitted_events+1;return $false}
    try{[Console]::Out.WriteLine($line);$Budget.remaining=[int]$Budget.remaining-$lineBytes;return $true}catch{$Budget.omitted_events=[int]$Budget.omitted_events+1;return $false}
}

function New-AtaraxiaPromptInspectionStatusEvent([object]$Budget,[int]$MaximumBytes) {
    if($null -eq $Budget -or [int]$Budget.omitted_events -lt 1){return $null}
    return [pscustomobject][ordered]@{schema_version=1;event_kind='capture_status';phase='Capture';role='prompt_inspector';omitted_events=[int]$Budget.omitted_events;maximum_bytes=$MaximumBytes}
}

function Write-AgentPromptInspectionStatusEvent([object]$Budget) {
    $status=New-AtaraxiaPromptInspectionStatusEvent $Budget ([int]$Budget.maximum_bytes)
    if($null -eq $status){return $false}
    try{$line=ConvertTo-AtaraxiaPromptInspectionEventLine $status;$lineBytes=[Text.Encoding]::UTF8.GetByteCount($line)+2;if($lineBytes -gt [int]$Budget.status_reserve){return $false};[Console]::Out.WriteLine($line);$Budget.status_reserve=[int]$Budget.status_reserve-$lineBytes;return $true}catch{return $false}
}

function ConvertTo-AtaraxiaPromptInspectionDisplay([object[]]$Events) {
    $lines=[Collections.Generic.List[string]]::new();$seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach($event in @($Events)){
        if($null -eq $event){continue}
        if([string]$event.event_kind -eq 'capture_status'){$lines.Add("注意: サイズ上限のため $([int]$event.omitted_events)件のイベントを省略しました（上限 $([int]$event.maximum_bytes) bytes）。");continue}
        $group=[string]$event.phase+' / '+[string]$event.role
        if($seen.Add($group)){$lines.Add("工程: $([string]$event.phase)    ロール: $([string]$event.role)")}
        if([string]$event.event_kind -eq 'tokenizer_result'){$lines.Add(('Tokenizer計測結果: {0} tokens（{1} ms、入力形式: {2}）' -f [int]$event.token_count,[long]$event.duration_ms,[string]$event.kind));continue}
        $label=switch([string]$event.event_kind){'role_input'{'入力メッセージと応答形式'}'completion_request'{'Completion要求（送信直前）'}'tokenizer_request'{"Tokenizer要求（$([string]$event.protocol)、送信直前）"}default{'要求イベント'}}
        $lines.Add('--- '+$label+' ---');$lines.Add((ConvertTo-Json -InputObject $event -Depth 60))
    }
    return [string]::Join("`r`n",$lines)
}
