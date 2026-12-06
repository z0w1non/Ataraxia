Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')

function ConvertFrom-OpenWebUIModelParameterPresetsJson([string]$Json) {
    if($null -eq $Json -or [Text.Encoding]::UTF8.GetByteCount($Json) -gt 4194304){throw 'Open WebUI model JSON is empty or exceeds the 4 MiB limit.'}
    if($Json.Length -gt 0 -and $Json[0] -eq [char]0xFEFF){$Json=$Json.Substring(1)}
    try{$document=ConvertFrom-AgentJsonText $Json 'Open WebUI model JSON' 4194304}catch{throw "Open WebUI model JSON is invalid: $($_.Exception.Message)"}
    if($document -is [array]){$entries=@($document)}elseif($document -is [pscustomobject]){$entries=@($document)}else{throw 'Open WebUI model JSON root must be a model object or an array of model objects.'}
    if($entries.Count -gt 64){throw 'Open WebUI model JSON contains more than 64 models.'}
    $ids=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$names=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$presets=[Collections.Generic.List[object]]::new();$ignored=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    $supported=@('temperature','top_p','top_k','max_tokens','seed','stop','presence_penalty','frequency_penalty')
    foreach($entry in $entries){
        if($entry -isnot [pscustomobject]){throw 'Each Open WebUI model must be an object.'}
        foreach($field in @('id','name','params')){if($null -eq $entry.PSObject.Properties[$field]){throw "Open WebUI model is missing '$field'."}}
        if($entry.id -isnot [string] -or [string]::IsNullOrWhiteSpace([string]$entry.id) -or $entry.id.Length -gt 256 -or $entry.id -match '[\x00-\x1F\x7F]' -or -not $ids.Add([string]$entry.id)){throw 'Open WebUI model IDs must be unique non-empty strings of at most 256 visible characters.'}
        if($entry.name -isnot [string] -or [string]::IsNullOrWhiteSpace([string]$entry.name) -or $entry.name.Length -gt 256 -or $entry.name -match '[\x00-\x1F\x7F]'){throw 'Open WebUI model names must contain 1 to 256 visible characters.'}
        if($entry.params -isnot [pscustomobject]){throw 'Open WebUI model params must be an object.'}
        $values=[ordered]@{}
        foreach($property in $entry.params.PSObject.Properties){
            if($property.Name -notin $supported){$null=$ignored.Add([string]$property.Name);continue}
            try{
                $value=$property.Value
                if($property.Name -eq 'stop' -and $value -is [string]){$value=@($value -split ','|ForEach-Object{$_.Trim()}|Where-Object{$_ -ne ''})}
                $values[$property.Name]=Assert-AtaraxiaModelParameterValue $property.Name $value
            }catch{$null=$ignored.Add([string]$property.Name)}
        }
        foreach($field in @('base_model_id','meta','access_grants','user_id','is_active','updated_at','created_at')){if($null -ne $entry.PSObject.Properties[$field]){$null=$ignored.Add($field)}}
        if($values.Count -eq 0){$null=$ignored.Add('model_without_portable_parameters');continue}
        $name=([string]$entry.name).Trim();$baseName=$name;if($name.Length -gt 64){$name=$name.Substring(0,64).TrimEnd()};$suffix=2
        while(-not $names.Add($name)){$tail=" ($suffix)";$name=$baseName.Substring(0,[Math]::Min($baseName.Length,64-$tail.Length)).TrimEnd()+$tail;$suffix++}
        $hash=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes(([string]$entry.id).ToLowerInvariant()))).Replace('-','').ToLowerInvariant()
        $presets.Add([pscustomobject][ordered]@{id=('openwebui-'+$hash.Substring(0,24));name=$name;request_parameters=[pscustomobject]$values})
    }
    return [pscustomobject][ordered]@{presets=@($presets.ToArray());ignored_fields=@($ignored|Sort-Object -Culture 'en-US')}
}

function ConvertFrom-LMStudioModelParameterPresetJson([string]$Json) {
    if($null -eq $Json -or [Text.Encoding]::UTF8.GetByteCount($Json) -gt 4194304){throw 'LM Studio preset JSON is empty or exceeds the 4 MiB limit.'}
    if($Json.Length -gt 0 -and $Json[0] -eq [char]0xFEFF){$Json=$Json.Substring(1)}
    try{$preset=ConvertFrom-AgentJsonText $Json 'LM Studio preset JSON' 4194304}catch{throw "LM Studio preset JSON is invalid: $($_.Exception.Message)"}
    if($preset -isnot [pscustomobject] -or $preset.name -isnot [string] -or [string]::IsNullOrWhiteSpace([string]$preset.name) -or $preset.name.Length -gt 256 -or $preset.name -match '[\x00-\x1F\x7F]' -or $preset.operation -isnot [pscustomobject] -or $preset.operation.fields -isnot [array] -or $preset.operation.fields.Count -gt 512){throw 'LM Studio preset must contain a name and a bounded operation.fields array.'}
    $mapping=@{'llm.prediction.temperature'='temperature';'llm.prediction.topPSampling'='top_p';'llm.prediction.topKSampling'='top_k';'llm.prediction.maxPredictedTokens'='max_tokens';'llm.prediction.seed'='seed';'llm.prediction.llama.frequencyPenalty'='frequency_penalty';'llm.prediction.llama.presencePenalty'='presence_penalty';'llm.prediction.llama.repeatPenalty'='repetition_penalty';'llm.prediction.repeatPenalty'='repetition_penalty'}
    $values=[ordered]@{};$fieldKeys=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal);$ignored=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($field in $preset.operation.fields){
        if($field -isnot [pscustomobject] -or $field.key -isnot [string] -or [string]::IsNullOrWhiteSpace([string]$field.key) -or $null -eq $field.PSObject.Properties['value']){throw 'LM Studio operation fields require a unique key and value.'}
        $key=[string]$field.key;if(-not $fieldKeys.Add($key)){throw "LM Studio preset contains duplicate field '$key'."}
        $target=[string]$mapping[$key];if([string]::IsNullOrWhiteSpace($target)){$null=$ignored.Add($key);continue}
        $value=$field.value
        if($value -is [pscustomobject] -and $null -ne $value.PSObject.Properties['checked']){if($value.checked -isnot [bool] -or $null -eq $value.PSObject.Properties['value']){throw "LM Studio optional field '$key' has an invalid checked/value envelope."};if(-not [bool]$value.checked){$null=$ignored.Add($key);continue};$value=$value.value}
        try{$values[$target]=Assert-AtaraxiaModelParameterValue $target $value}catch{$null=$ignored.Add($key)}
    }
    foreach($field in @('identifier','load','systemPrompt','meta','revision','manifest')){if($null -ne $preset.PSObject.Properties[$field]){$null=$ignored.Add($field)}}
    if($values.Count -eq 0){return [pscustomobject][ordered]@{presets=@();ignored_fields=@($ignored|Sort-Object -Culture 'en-US')}}
    $stableIdentity=if($preset.PSObject.Properties['identifier'] -and -not [string]::IsNullOrWhiteSpace([string]$preset.identifier)){[string]$preset.identifier}else{[string]$preset.name}
    $hash=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($stableIdentity.Trim().ToLowerInvariant()))).Replace('-','').ToLowerInvariant()
    $name=[string]$preset.name;if($name.Length -gt 64){$name=$name.Substring(0,64).TrimEnd()}
    return [pscustomobject][ordered]@{presets=@([pscustomobject][ordered]@{id=('lmstudio-'+$hash.Substring(0,24));name=$name;request_parameters=[pscustomobject]$values});ignored_fields=@($ignored|Sort-Object -Culture 'en-US')}
}

function ConvertFrom-AtaraxiaExternalModelParameterPresetsJson([string]$Json) {
    if($null -eq $Json -or [Text.Encoding]::UTF8.GetByteCount($Json) -gt 4194304){throw 'External model preset JSON is empty or exceeds the 4 MiB limit.'}
    if($Json.Length -gt 0 -and $Json[0] -eq [char]0xFEFF){$Json=$Json.Substring(1)}
    try{$document=ConvertFrom-AgentJsonText $Json 'External model preset JSON' 4194304}catch{throw "External model preset JSON is invalid: $($_.Exception.Message)"}
    if($document -is [pscustomobject] -and $document.PSObject.Properties['operation']){return ConvertFrom-LMStudioModelParameterPresetJson $Json}
    return ConvertFrom-OpenWebUIModelParameterPresetsJson $Json
}

function Invoke-AtaraxiaExternalModelParameterPresetImport([string]$SourcePath,[object]$Dependencies) {
    foreach($name in @('read_source','read_settings','review','save')){if($null -eq $Dependencies -or $null -eq $Dependencies.PSObject.Properties[$name] -or $Dependencies.$name -isnot [scriptblock]){throw "External model preset import requires the '$name' adapter."}}
    if([string]::IsNullOrWhiteSpace($SourcePath)){throw 'External model preset import requires a source path.'}
    $json=& $Dependencies.read_source $SourcePath;if($json -isnot [string]){throw 'External model preset reader must return UTF-8 JSON text.'}
    $converted=ConvertFrom-AtaraxiaExternalModelParameterPresetsJson $json;$stored=& $Dependencies.read_settings
    if($stored -isnot [System.Management.Automation.PSCustomObject]){throw 'Open WebUI model import settings reader must return an object.'}
    $settings=ConvertFrom-AgentJsonText (ConvertTo-Json -InputObject $stored -Depth 60 -Compress) 'Model parameter settings' 4194304
    if($null -eq $settings.parameter_presets -or $settings.parameter_presets -isnot [array] -or $null -eq $settings.user_preset_data -or $settings.user_preset_data.presets -isnot [array]){throw 'Model parameter preset settings are malformed.'}
    $existingIds=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($item in $settings.parameter_presets){$null=$existingIds.Add([string]$item.id)}
    $new=[Collections.Generic.List[object]]::new();$skipped=0
    foreach($item in $converted.presets){if(-not $existingIds.Add([string]$item.id)){$skipped++;continue};$name=[string]$item.name;$candidate=$name;$suffix=2;while(@($settings.parameter_presets|Where-Object{[string]$_.name -ieq $candidate}).Count -gt 0 -or @($new|Where-Object{[string]$_.name -ieq $candidate}).Count -gt 0){$tail=" ($suffix)";$candidate=$name.Substring(0,[Math]::Min($name.Length,64-$tail.Length)).TrimEnd()+$tail;$suffix++};$copy=[pscustomobject][ordered]@{id=[string]$item.id;name=$candidate;request_parameters=$item.request_parameters};$new.Add($copy)}
    if($new.Count -eq 0){return [pscustomobject]@{status='empty';imported_count=0;skipped_count=$skipped;ignored_fields=@($converted.ignored_fields)}}
    $edited=& $Dependencies.review @($new.ToArray()) @($converted.ignored_fields)
    if($null -eq $edited){return [pscustomobject]@{status='cancelled';imported_count=0;skipped_count=$skipped;ignored_fields=@($converted.ignored_fields)}}
    if($edited -isnot [string]){throw 'Open WebUI model review must return JSON text or null.'}
    $reviewDocument=ConvertFrom-AgentJsonText ('{"items":'+$edited+'}') 'Open WebUI model preset review' 1048576;$reviewed=$reviewDocument.items;if($reviewed -isnot [array] -or $reviewed.Count -gt $new.Count){throw 'Open WebUI model preset review must return an array containing only reviewed imports.'}
    $expected=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($item in $new){$null=$expected.Add([string]$item.id)};$seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$accepted=[Collections.Generic.List[object]]::new()
    foreach($item in $reviewed){if($item -isnot [pscustomobject] -or $item.id -isnot [string] -or -not $expected.Contains([string]$item.id) -or -not $seen.Add([string]$item.id)){throw 'Open WebUI model review changed or duplicated an import ID.'};$name=Assert-AtaraxiaModelParameterPresetName ([string]$item.name);if(@($settings.parameter_presets|Where-Object{[string]$_.name -ieq $name}).Count -gt 0 -or @($accepted|Where-Object{[string]$_.name -ieq $name}).Count -gt 0){throw 'Reviewed model preset names must be unique.'};if($item.request_parameters -isnot [System.Management.Automation.PSCustomObject]){throw 'Reviewed model preset request_parameters must be an object.'};$values=[ordered]@{};foreach($property in $item.request_parameters.PSObject.Properties){$values[$property.Name]=Assert-AtaraxiaModelParameterValue $property.Name $property.Value};if($values.Count -eq 0){throw 'Reviewed model preset must keep at least one portable parameter.'};$accepted.Add([pscustomobject][ordered]@{id=[string]$item.id;name=$name;request_parameters=[pscustomobject]$values})}
    if($accepted.Count -eq 0){return [pscustomobject]@{status='empty';imported_count=0;skipped_count=($skipped+$new.Count);ignored_fields=@($converted.ignored_fields)}}
    foreach($item in $accepted){$settings.parameter_presets=@($settings.parameter_presets)+@([pscustomobject][ordered]@{id=$item.id;name=$item.name;origin='user';request_parameters=$item.request_parameters});$settings.user_preset_data.presets=@($settings.user_preset_data.presets)+@([pscustomobject][ordered]@{id=$item.id;name=$item.name;request_parameters=$item.request_parameters})}
    $saved=& $Dependencies.save $settings;if($null -eq $saved){throw 'Open WebUI model preset save adapter returned no settings.'}
    return [pscustomobject]@{status='saved';imported_count=$accepted.Count;skipped_count=$skipped;ignored_fields=@($converted.ignored_fields);settings=$settings}
}

function Invoke-AtaraxiaOpenWebUIModelParameterPresetImport([string]$SourcePath,[object]$Dependencies) {
    return Invoke-AtaraxiaExternalModelParameterPresetImport $SourcePath $Dependencies
}
