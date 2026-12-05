Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')

function Test-AtaraxiaLocalConnectionHost([string]$HostName) {
    if([string]::IsNullOrWhiteSpace($HostName)){return $false}
    if($HostName -ieq 'localhost'){return $true}
    $address=$null
    if(-not [Net.IPAddress]::TryParse($HostName,[ref]$address)){return $false}
    return [Net.IPAddress]::IsLoopback($address)
}

function Initialize-KoboldCppConnectionProfiles([object]$Settings,[object[]]$Profiles,[string]$ActiveProfileId) {
    if($null -eq $Settings -or $Settings.server -isnot [Management.Automation.PSCustomObject]){throw 'KoboldCpp settings require a server object before profiles can be initialized.'}
    if(@($Profiles).Count -eq 0){throw 'At least one local KoboldCpp connection profile is required.'}
    $ids=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$names=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$normalized=@()
    foreach($profile in $Profiles){
        if($null -eq $profile){throw 'Connection profiles cannot contain null entries.'}
        $id=[string]$profile.id;$name=([string]$profile.name).Trim();$hostName=[string]$profile.host;$port=0
        if([string]::IsNullOrWhiteSpace($id) -or $id.Length -gt 80 -or $id -notmatch '^[A-Za-z0-9][A-Za-z0-9._:-]*$'){throw 'Connection profile IDs must be unique stable identifiers.'}
        if(-not $ids.Add($id)){throw "Duplicate connection profile ID '$id'."}
        if([string]::IsNullOrWhiteSpace($name) -or $name.Length -gt 80 -or -not $names.Add($name)){throw 'Connection profile names must be non-empty, at most 80 characters, and unique.'}
        if(-not (Test-AtaraxiaLocalConnectionHost $hostName)){throw "Connection profile '$id' must target a loopback host."}
        if(-not [int]::TryParse([string]$profile.port,[ref]$port) -or $port -lt 1 -or $port -gt 65535){throw "Connection profile '$id' has an invalid port."}
        $path=[string]$profile.generate_path
        if([string]::IsNullOrWhiteSpace($path) -or -not $path.StartsWith('/')){throw "Connection profile '$id' requires an absolute API path."}
        $null=New-AgentHttpUri "http://${hostName}:$port" $path
        $protocol=if($null -ne $profile.PSObject.Properties['protocol']){[string]$profile.protocol}else{'koboldcpp'};if($protocol -notin @('koboldcpp','openai-chat-completions')){throw "Connection profile '$id' has an unsupported local API protocol."}
        $modelId=if($null -ne $profile.PSObject.Properties['model_id']){[string]$profile.model_id}else{''};if($modelId.Length -gt 128 -or ($modelId.Length -gt 0 -and $modelId -notmatch '^[A-Za-z0-9][A-Za-z0-9._:/-]*$')){throw "Connection profile '$id' has an invalid local model ID."}
        $tokenCountPath=if($null -ne $profile.PSObject.Properties['token_count_path']){[string]$profile.token_count_path}else{'/api/extra/tokencount'};if([string]::IsNullOrWhiteSpace($tokenCountPath) -or -not $tokenCountPath.StartsWith('/') -or $tokenCountPath.Contains('?') -or $tokenCountPath.Contains('#')){throw "Connection profile '$id' requires an absolute token-count API path without a query or fragment."};$null=New-AgentHttpUri "http://${hostName}:$port" $tokenCountPath
        $tokenCountRequestFormat=if($null -ne $profile.PSObject.Properties['token_count_request_format']){[string]$profile.token_count_request_format}else{'messages'};if($tokenCountRequestFormat -notin @('messages','lmstudio-sdk')){throw "Connection profile '$id' has an unsupported token-count provider."};if($tokenCountRequestFormat -ceq 'lmstudio-sdk' -and ($protocol -cne 'openai-chat-completions' -or [string]::IsNullOrWhiteSpace($modelId))){throw "Connection profile '$id' can use LM Studio SDK tokenization only with OpenAI Chat Completions and an explicit model ID."}
        $tokenCountResponseField=if($null -ne $profile.PSObject.Properties['token_count_response_field']){[string]$profile.token_count_response_field}else{'value'};if($tokenCountResponseField -notin @('value','count','tokens')){throw "Connection profile '$id' has an unsupported token-count response field."}
        $embeddingModelId=if($null -ne $profile.PSObject.Properties['embedding_model_id']){[string]$profile.embedding_model_id}else{''};if($embeddingModelId.Length -gt 128 -or ($embeddingModelId.Length -gt 0 -and $embeddingModelId -notmatch '^[A-Za-z0-9][A-Za-z0-9._:/-]*$')){throw "Connection profile '$id' has an invalid embedding model ID."}
        $inputMediaTypes=@();if($null -ne $profile.PSObject.Properties['input_media_types']){if($profile.input_media_types -isnot [System.Array]){throw "Connection profile '$id' input_media_types must be an array."};$mediaSet=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal);foreach($mediaType in $profile.input_media_types){if($mediaType -isnot [string] -or [string]$mediaType -notin @('image','audio') -or -not $mediaSet.Add([string]$mediaType)){throw "Connection profile '$id' has an invalid or duplicate input media capability."};$inputMediaTypes+=@([string]$mediaType)}}
        $embeddingPath=if($null -ne $profile.PSObject.Properties['embedding_path']){[string]$profile.embedding_path}else{'/v1/embeddings'};if([string]::IsNullOrWhiteSpace($embeddingPath) -or -not $embeddingPath.StartsWith('/') -or $embeddingPath.Contains('?') -or $embeddingPath.Contains('#')){throw "Connection profile '$id' requires an absolute embedding API path without a query or fragment."};$null=New-AgentHttpUri "http://${hostName}:$port" $embeddingPath
        $normalized+=@([pscustomobject][ordered]@{id=$id;name=$name;host=$hostName;port=$port;generate_path=$path;protocol=$protocol;model_id=$modelId;token_count_path=$tokenCountPath;token_count_request_format=$tokenCountRequestFormat;token_count_response_field=$tokenCountResponseField;embedding_model_id=$embeddingModelId;embedding_path=$embeddingPath;input_media_types=[string[]]$inputMediaTypes})
    }
    if(-not $ids.Contains($ActiveProfileId)){throw "Active connection profile '$ActiveProfileId' does not exist."}
    return [pscustomobject][ordered]@{profiles=[object[]]$normalized;active_profile_id=$ActiveProfileId}
}

function Select-KoboldCppConnectionProfile([object]$Settings,[object]$Catalog,[string]$ProfileId) {
    $matches=@($Catalog.profiles|Where-Object{[string]$_.id -ceq $ProfileId})
    if($matches.Count -ne 1){throw "Connection profile '$ProfileId' does not exist."}
    $profile=$matches[0]
    $Settings.server.host=[string]$profile.host;$Settings.server.port=[int]$profile.port;$Settings.server.generate_path=[string]$profile.generate_path
    foreach($field in @('protocol','model_id','token_count_path','token_count_request_format','token_count_response_field','embedding_model_id','embedding_path','input_media_types')){$Settings.server|Add-Member -NotePropertyName $field -NotePropertyValue $profile.$field -Force}
    $Settings|Add-Member -NotePropertyName active_connection_profile_id -NotePropertyValue ([string]$profile.id) -Force
    return $profile
}

function Set-KoboldCppActiveConnectionProfile([object]$Settings,[object]$Catalog,[string]$ProfileId,[scriptblock]$SaveSettings) {
    if($SaveSettings -isnot [scriptblock]){throw 'A KoboldCpp settings persistence adapter is required.'}
    $profile=Select-KoboldCppConnectionProfile $Settings $Catalog $ProfileId
    & $SaveSettings $Settings
    return $profile
}

function Test-AtaraxiaLocalConnectionProfile([object]$Profile,[scriptblock]$InvokeRequest=$null,[int]$TimeoutSeconds=5,[scriptblock]$InvokeSdkTokenizer=$null) {
    if($TimeoutSeconds -lt 1 -or $TimeoutSeconds -gt 10){throw 'Local connection diagnostics require a timeout from 1 to 10 seconds.'}
    $settings=[pscustomobject]@{server=[pscustomobject]@{host='127.0.0.1';port=1;generate_path='/v1/chat/completions'}}
    $validated=Initialize-KoboldCppConnectionProfiles $settings @($Profile) ([string]$Profile.id);$profile=$validated.profiles[0]
    $uri=New-AgentHttpUri "http://$([string]$profile.host):$([int]$profile.port)" '/v1/models'
    if($null -eq $InvokeRequest){$InvokeRequest={param($Uri,$Method,$Body,$TimeoutSeconds)if($Method -eq 'GET'){return Invoke-RestMethod -Uri $Uri -Method Get -TimeoutSec $TimeoutSeconds -DisableKeepAlive -MaximumRedirection 0};return Invoke-RestMethod -Uri $Uri -Method Post -ContentType 'application/json; charset=utf-8' -Body $Body -TimeoutSec $TimeoutSeconds -DisableKeepAlive -MaximumRedirection 0}.GetNewClosure()}
    $response=& $InvokeRequest $uri 'GET' $null $TimeoutSeconds
    if($null -eq $response -or $null -eq $response.PSObject.Properties['data'] -or $response.data -isnot [array] -or $response.data.Count -lt 1){throw 'Local connection returned an invalid OpenAI models response.'}
    $modelIds=[Collections.Generic.List[string]]::new()
    foreach($model in $response.data){if($null -eq $model -or $null -eq $model.PSObject.Properties['id'] -or $model.id -isnot [string] -or [string]::IsNullOrWhiteSpace([string]$model.id)){throw 'Local connection returned an invalid OpenAI models response.'};$modelIds.Add([string]$model.id)}
    $selectedId=[string]$profile.model_id;$matched=([string]::IsNullOrWhiteSpace($selectedId) -or $modelIds.Contains($selectedId))
    if(-not $matched){throw "Configured model ID '$selectedId' was not returned by the local models endpoint."}
    $diagnosticMessages=@([pscustomobject][ordered]@{role='user';content='Ataraxia connection diagnostic'})
    if($profile.token_count_request_format -ceq 'lmstudio-sdk'){if($null -ne $InvokeSdkTokenizer){$tokenCount=& $InvokeSdkTokenizer $profile $diagnosticMessages}else{if($null -eq (Get-Command Invoke-AtaraxiaLmStudioTokenCountOnce -ErrorAction SilentlyContinue)){throw 'LM Studio SDK tokenizer adapter is unavailable.'};$tokenCount=Invoke-AtaraxiaLmStudioTokenCountOnce $profile $diagnosticMessages}}
    else{$tokenUri=New-AgentHttpUri "http://$([string]$profile.host):$([int]$profile.port)" ([string]$profile.token_count_path);$tokenBody=@{messages=$diagnosticMessages}|ConvertTo-Json -Depth 4 -Compress;$tokenResponse=& $InvokeRequest $tokenUri 'POST' $tokenBody $TimeoutSeconds;$countField=[string]$profile.token_count_response_field;$countProperty=if($null -ne $tokenResponse -and $null -ne $tokenResponse.PSObject.Properties[$countField]){$tokenResponse.PSObject.Properties[$countField]}else{$null};if($null -eq $countProperty){throw 'Local token-count response did not contain the configured count field.'}
        if($countField -eq 'tokens' -and $countProperty.Value -is [array]){$tokenCount=$countProperty.Value.Count}else{$tokenValue=$countProperty.Value;if($tokenValue -isnot [ValueType] -or $tokenValue -is [bool]){throw 'Local token-count response did not contain a valid non-negative count.'};try{$tokenCount=[long]$tokenValue}catch{throw 'Local token-count response did not contain a valid non-negative count.'};if([decimal]$tokenValue -ne [decimal]$tokenCount){throw 'Local token-count response did not contain a valid non-negative count.'}}}
    if($tokenCount -isnot [ValueType] -or $tokenCount -is [bool] -or [long]$tokenCount -lt 0 -or [long]$tokenCount -gt [int]::MaxValue){throw 'Local token-count response did not contain a valid non-negative count.'}
    $embeddingModelId=[string]$profile.embedding_model_id;if(-not [string]::IsNullOrWhiteSpace($embeddingModelId)){if($null -eq (Get-Command Invoke-AtaraxiaLocalWorkspaceEmbeddingBatch -ErrorAction SilentlyContinue)){. (Join-Path $PSScriptRoot 'WorkspaceReferenceRetrieval.ps1')};$embeddingRequest=@('Ataraxia local embedding connection diagnostic');$null=Invoke-AtaraxiaLocalWorkspaceEmbeddingBatch "http://$([string]$profile.host):$([int]$profile.port)" $embeddingModelId $embeddingRequest ([string]$profile.embedding_path) $InvokeRequest $TimeoutSeconds}
    return [pscustomobject][ordered]@{success=$true;protocol=[string]$profile.protocol;model_count=$modelIds.Count;model_available=$matched;model_id=$selectedId;token_count=[int]$tokenCount;embedding_model_id=$embeddingModelId;endpoint=$uri.AbsoluteUri}
}

function Invoke-KoboldCppConnectionProfileMutation([object]$Settings,[ValidateSet('add','update','delete')][string]$Action,[object]$Profile,[string]$ProfileId,[scriptblock]$SaveSettings) {
    if($null -eq $Settings -or $Settings.server -isnot [Management.Automation.PSCustomObject]){throw 'KoboldCpp settings require a server object before profiles can be changed.'}
    if($SaveSettings -isnot [scriptblock]){throw 'A KoboldCpp settings persistence adapter is required.'}
    $activeId=[string]$Settings.active_connection_profile_id
    $catalog=Initialize-KoboldCppConnectionProfiles $Settings @($Settings.connection_profiles) $activeId
    $profiles=[Collections.Generic.List[object]]::new();foreach($entry in $catalog.profiles){$profiles.Add($entry)};$changedProfile=$null
    switch($Action){
        'add' {
            if($null -eq $Profile){throw 'A new connection profile is required.'}
            if(@($profiles|Where-Object{[string]$_.id -ceq [string]$Profile.id}).Count -gt 0){throw "Connection profile '$($Profile.id)' already exists."}
            $profiles.Add($Profile);$activeId=[string]$Profile.id;$changedProfile=$Profile
        }
        'update' {
            if($null -eq $Profile -or [string]$Profile.id -cne $ProfileId){throw 'The updated profile must retain the selected profile ID.'}
            $matches=@(for($index=0;$index -lt $profiles.Count;$index++){if([string]$profiles[$index].id -ceq $ProfileId){$index}})
            if($matches.Count -ne 1){throw "Connection profile '$ProfileId' does not exist."}
            $profiles[$matches[0]]=$Profile;$changedProfile=$Profile
        }
        'delete' {
            if($profiles.Count -le 1){throw 'The final local connection profile cannot be deleted.'}
            $matches=@(for($index=0;$index -lt $profiles.Count;$index++){if([string]$profiles[$index].id -ceq $ProfileId){$index}})
            if($matches.Count -ne 1){throw "Connection profile '$ProfileId' does not exist."}
            $changedProfile=$profiles[$matches[0]]
            $profiles.RemoveAt([int]$matches[0])
            if($activeId -ceq $ProfileId){$activeId=[string]$profiles[0].id}
        }
    }
    $validated=Initialize-KoboldCppConnectionProfiles $Settings $profiles.ToArray() $activeId
    $candidate=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $Settings -Depth 100)
    $candidate.connection_profiles=[object[]]$validated.profiles
    $candidate.active_connection_profile_id=[string]$validated.active_profile_id
    $selected=Select-KoboldCppConnectionProfile $candidate $validated $activeId
    & $SaveSettings $candidate
    return [pscustomobject][ordered]@{settings=$candidate;catalog=$validated;profile=$changedProfile;active_profile=$selected}
}
