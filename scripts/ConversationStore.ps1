Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'JsonFileStore.ps1')

function New-AtaraxiaStoreDependencies([scriptblock]$ReadJson=$null,[scriptblock]$WriteJson=$null,[scriptblock]$UtcNow=$null) {
    return [pscustomobject]@{ read_json=$ReadJson; write_json=$WriteJson; utc_now=$UtcNow }
}

function Get-AtaraxiaStoreUtcNow([object]$Dependencies) {
    if ($null -ne $Dependencies -and $Dependencies.utc_now -is [scriptblock]) { return (& $Dependencies.utc_now) }
    return [DateTime]::UtcNow
}

function Ensure-AtaraxiaConversationEntryIds([object[]]$Entries) {
    $seen=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$normalized=[System.Collections.Generic.List[object]]::new()
    foreach($entry in @($Entries)){if($null -eq $entry){throw 'Conversation cannot contain a null entry.'};$idProperty=$entry.PSObject.Properties['entry_id'];$entryId=if($null -ne $idProperty){[string]$idProperty.Value}else{''};if([string]::IsNullOrWhiteSpace($entryId)){$entryId=[guid]::NewGuid().ToString('D')}else{$parsedId=[guid]::Empty;if(-not [guid]::TryParseExact($entryId,'D',[ref]$parsedId)){throw 'Conversation entry id must be a UUID in D format.'};$entryId=$parsedId.ToString('D')};if(-not $seen.Add($entryId)){throw 'Conversation contains duplicate entry ids.'};$entry|Add-Member -NotePropertyName entry_id -NotePropertyValue $entryId -Force;$normalized.Add($entry)}
    return @($normalized.ToArray())
}

function Assert-AtaraxiaConversationGenerationMetadata([object]$Metadata,[string]$Path) {
    if($Metadata -isnot [System.Management.Automation.PSCustomObject]){throw "Conversation generation metadata must be an object: $Path"}
    foreach($field in @('protocol','model_id','connection_profile_id','parameter_preset_id','request_parameters','thinking_enabled','captured_at')){if($null -eq $Metadata.PSObject.Properties[$field]){throw "Conversation generation metadata is missing '$field': $Path"}}
    $capturedAtValid=$Metadata.captured_at -is [string] -or $Metadata.captured_at -is [DateTime] -or $Metadata.captured_at -is [DateTimeOffset];if($Metadata.protocol -isnot [string] -or $Metadata.protocol -notmatch '^[a-z][a-z0-9-]{0,63}$' -or $Metadata.model_id -isnot [string] -or $Metadata.model_id.Length -gt 256 -or $Metadata.model_id -match '[\x00-\x1F\x7F]' -or $Metadata.connection_profile_id -isnot [string] -or $Metadata.connection_profile_id.Length -gt 128 -or $Metadata.connection_profile_id -match '[\x00-\x1F\x7F]' -or $Metadata.parameter_preset_id -isnot [string] -or $Metadata.parameter_preset_id.Length -gt 128 -or $Metadata.parameter_preset_id -match '[\x00-\x1F\x7F]' -or $Metadata.thinking_enabled -isnot [bool] -or -not $capturedAtValid -or $Metadata.request_parameters -isnot [System.Management.Automation.PSCustomObject]){throw "Conversation generation metadata contains an invalid field: $Path"}
    try{$null=[DateTimeOffset]::Parse([string]$Metadata.captured_at)}catch{throw "Conversation generation metadata timestamp is invalid: $Path"}
    $elapsedProperty=$Metadata.PSObject.Properties['elapsed_ms'];if($null -ne $elapsedProperty -and ($elapsedProperty.Value -isnot [byte] -and $elapsedProperty.Value -isnot [sbyte] -and $elapsedProperty.Value -isnot [int16] -and $elapsedProperty.Value -isnot [uint16] -and $elapsedProperty.Value -isnot [int] -and $elapsedProperty.Value -isnot [uint32] -and $elapsedProperty.Value -isnot [long] -and $elapsedProperty.Value -isnot [uint64] -or [long]$elapsedProperty.Value -lt 0 -or [long]$elapsedProperty.Value -gt 604800000)){throw "Conversation generation metadata elapsed_ms is invalid: $Path"}
    $allowed=[System.Collections.Generic.HashSet[string]]::new([string[]]@('context_size','max_tokens','max_completion_tokens','temperature','top_p','top_k','presence_penalty','frequency_penalty','repetition_penalty','seed','stop'),[StringComparer]::Ordinal);if(@($Metadata.request_parameters.PSObject.Properties).Count -gt 32){throw "Conversation generation metadata has too many request parameters: $Path"}
    foreach($property in $Metadata.request_parameters.PSObject.Properties){if(-not $allowed.Contains([string]$property.Name)){throw "Conversation generation metadata contains unsupported request parameter '$($property.Name)': $Path"};$value=$property.Value;if($property.Name -ceq 'stop'){if($value -isnot [array] -or $value.Count -gt 32 -or @($value|Where-Object{$_ -isnot [string] -or $_.Length -gt 256 -or $_ -match '[\x00-\x1F\x7F]'}).Count -gt 0){throw "Conversation generation metadata stop values are invalid: $Path"}}elseif($value -isnot [byte] -and $value -isnot [sbyte] -and $value -isnot [int16] -and $value -isnot [uint16] -and $value -isnot [int] -and $value -isnot [uint32] -and $value -isnot [long] -and $value -isnot [uint64] -and $value -isnot [single] -and $value -isnot [double] -and $value -isnot [decimal]){throw "Conversation generation metadata parameter '$($property.Name)' is not numeric: $Path"}elseif(($value -is [single] -or $value -is [double]) -and ([double]::IsNaN([double]$value) -or [double]::IsInfinity([double]$value))){throw "Conversation generation metadata parameter '$($property.Name)' is not finite: $Path"}}
    if([Text.Encoding]::UTF8.GetByteCount((ConvertTo-Json -InputObject $Metadata -Depth 8 -Compress)) -gt 65536){throw "Conversation generation metadata exceeds 64 KiB: $Path"}
}

function ConvertFrom-AtaraxiaConversationContract([object]$Conversation,[string]$Path) {
    if($null -eq $Conversation -or $Conversation.artifact_type -cne 'conversation' -or $null -eq $Conversation.PSObject.Properties['entries']){throw "Invalid conversation file: $Path"}
    if($Conversation.entries -isnot [array]){throw "Conversation entries must be an array: $Path"}
    $entryIds=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($entry in @($Conversation.entries)){
        if($null -eq $entry){throw "Conversation contains a null entry: $Path"}
        $kindProperty=Get-StructuredProperty $entry 'kind';$bodyProperty=Get-StructuredProperty $entry 'body';$timestampProperty=Get-StructuredProperty $entry 'timestamp';$timestampTypeValid=$timestampProperty.value -is [string] -or $timestampProperty.value -is [DateTime] -or $timestampProperty.value -is [DateTimeOffset];if(-not $kindProperty.exists -or $kindProperty.value -isnot [string] -or [string]$kindProperty.value -notmatch '^[A-Za-z][A-Za-z0-9_.-]{0,63}$' -or -not $bodyProperty.exists -or $bodyProperty.value -isnot [string] -or -not $timestampProperty.exists -or -not $timestampTypeValid){throw "Conversation entry is missing required string fields or has an invalid kind: $Path"}
        $includedProperty=Get-StructuredProperty $entry 'included_in_context';if($includedProperty.exists -and $includedProperty.value -isnot [bool]){throw "Conversation entry context visibility must be boolean: $Path"}
        $parentProperty=$entry.PSObject.Properties['parent_entry_id'];if($null -ne $parentProperty){$parentId=[string]$parentProperty.Value;$parsedParentId=[guid]::Empty;if($parentProperty.Value -isnot [string] -or -not [guid]::TryParseExact($parentId,'D',[ref]$parsedParentId) -or $parentId -cne $parsedParentId.ToString('D') -or -not $entryIds.Contains($parentId)){throw "Conversation entry parent reference is invalid or does not point to an earlier entry: $Path"}}
        $entryIdProperty=$entry.PSObject.Properties['entry_id'];if($null -ne $entryIdProperty){$entryId=[string]$entryIdProperty.Value;$parsedEntryId=[guid]::Empty;if($entryIdProperty.Value -isnot [string] -or -not [guid]::TryParseExact($entryId,'D',[ref]$parsedEntryId) -or $entryId -cne $parsedEntryId.ToString('D') -or -not $entryIds.Add($entryId)){throw "Conversation entry ID is invalid or duplicated: $Path"}}
        $candidateProperty=$entry.PSObject.Properties['response_candidates'];$candidateIds=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
        if($null -ne $candidateProperty){if($candidateProperty.Value -isnot [array]){throw "Conversation response candidates must be an array: $Path"};foreach($candidate in @($candidateProperty.Value)){if($null -eq $candidate){throw "Conversation response candidate cannot be null: $Path"};$idProperty=$candidate.PSObject.Properties['id'];if($null -eq $idProperty -or $idProperty.Value -isnot [string] -or [string]::IsNullOrWhiteSpace([string]$idProperty.Value) -or [string]$idProperty.Value -match '[\x00-\x1F\x7F]' -or -not $candidateIds.Add([string]$idProperty.Value)){throw "Conversation response candidate ID is missing, invalid, or duplicated: $Path"}}}
        $activeProperty=$entry.PSObject.Properties['active_candidate_id']
        if($null -ne $activeProperty -and $null -ne $activeProperty.Value -and -not [string]::IsNullOrWhiteSpace([string]$activeProperty.Value)){if($activeProperty.Value -isnot [string] -or -not $candidateIds.Contains([string]$activeProperty.Value)){throw "Conversation active candidate reference is invalid: $Path"}}
        if($null -ne $candidateProperty){
            foreach($candidate in @($candidateProperty.Value)){
                if($null -ne $candidate.PSObject.Properties['generation_metadata']){Assert-AtaraxiaConversationGenerationMetadata $candidate.generation_metadata $Path}
                $favoriteProperty=$candidate.PSObject.Properties['is_favorite'];if($null -ne $favoriteProperty -and $favoriteProperty.Value -isnot [bool]){throw "Conversation response favorite flag must be boolean: $Path"}
                $feedbackProperty=$candidate.PSObject.Properties['user_feedback']
                if($null -ne $feedbackProperty){
                    $feedback=$feedbackProperty.Value
                    if($feedback -isnot [pscustomobject] -or $null -eq $feedback.PSObject.Properties['rating'] -or [string]$feedback.rating -notin @('positive','negative') -or $null -eq $feedback.PSObject.Properties['rated_at']){throw "Conversation response feedback is malformed: $Path"}
                    try{$null=[DateTimeOffset]::Parse([string]$feedback.rated_at)}catch{throw "Conversation response feedback timestamp is invalid: $Path"}
                }
            }
        }
    }
    $forkEntryProperty=$Conversation.PSObject.Properties['fork_entry_id'];if($null -ne $forkEntryProperty){$forkEntryId=[string]$forkEntryProperty.Value;$parsedForkEntryId=[guid]::Empty;if($forkEntryProperty.Value -isnot [string] -or -not [guid]::TryParseExact($forkEntryId,'D',[ref]$parsedForkEntryId) -or $forkEntryId -cne $parsedForkEntryId.ToString('D') -or -not $entryIds.Contains($forkEntryId)){throw "Conversation fork entry reference is invalid: $Path"};$forkIndexProperty=$Conversation.PSObject.Properties['fork_entry_index'];if($null -ne $forkIndexProperty -and (($forkIndexProperty.Value -isnot [int] -and $forkIndexProperty.Value -isnot [long]) -or [long]$forkIndexProperty.Value -lt 0 -or [long]$forkIndexProperty.Value -ge $Conversation.entries.Count -or [string]$Conversation.entries[[int]$forkIndexProperty.Value].entry_id -cne $forkEntryId)){throw "Conversation fork entry index does not match its stable reference: $Path"}}
    $versionProperty=$Conversation.PSObject.Properties['schema_version']
    if($null -eq $versionProperty){$normalized=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $Conversation -Depth 60);$normalized|Add-Member -NotePropertyName schema_version -NotePropertyValue 1 -Force;return $normalized}
    $version=$versionProperty.Value
    if(($version -isnot [int16] -and $version -isnot [int] -and $version -isnot [int64] -and $version -isnot [byte] -and $version -isnot [uint16] -and $version -isnot [uint32] -and $version -isnot [uint64]) -or $version -ne 1){throw "Conversation schema version is unsupported or invalid: $Path"}
    return $Conversation
}

function Get-AtaraxiaConversation([string]$Path,[object]$Dependencies=$null) {
    if ($null -ne $Dependencies -and $Dependencies.read_json -is [scriptblock]) {
        $conversation=& $Dependencies.read_json $Path
        if ($null -eq $conversation) { return [pscustomobject][ordered]@{ schema_version=1; artifact_type='conversation'; entries=@() } }
    } else {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return [pscustomobject][ordered]@{ schema_version=1; artifact_type='conversation'; entries=@() } }
    $conversation=Read-AgentJsonFile $Path
    }
    return ConvertFrom-AtaraxiaConversationContract $conversation $Path
}

function Save-AtaraxiaConversation([string]$Path,[object]$Conversation,[object]$Dependencies=$null) {
    if ($null -ne $Dependencies -and $Dependencies.write_json -is [scriptblock]) { & $Dependencies.write_json $Path $Conversation | Out-Null; return }
    Write-AtaraxiaJsonStoreFile $Path $Conversation $null 40
}

function New-AtaraxiaRequestConversation([object]$Conversation,[string]$Body,[string]$Timestamp,[switch]$ReplaceLatest,[string[]]$MediaPaths=$null,[string[]]$ReferencePaths=$null,[object]$ReferenceHashes=$null) {
    if([string]::IsNullOrWhiteSpace($Body)){throw 'Request must not be empty.'}
    if($Body -match '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]'){throw 'Request contains unsupported control characters.'}
    try{[Text.UTF8Encoding]::new($false,$true).GetByteCount($Body)|Out-Null}catch{throw 'Request contains invalid Unicode text.'}
    if($null -eq $Conversation){$Conversation=[pscustomobject][ordered]@{schema_version=1;artifact_type='conversation';entries=@()}}
    if($Conversation.artifact_type -ne 'conversation' -or $null -eq $Conversation.entries){throw 'Conversation data is incomplete.'}
    $updated=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $Conversation -Depth 60)
    $entries=@(Ensure-AtaraxiaConversationEntryIds @($updated.entries));$latest=-1
    for($index=$entries.Count-1;$index -ge 0;$index--){if($entries[$index].kind -eq 'user_query'){$latest=$index;break}}
    if($ReplaceLatest -and $latest -ge 0){$entries=@($entries[0..$latest]);$entries[$latest].body=$Body;$entries[$latest].timestamp=$Timestamp;$entries[$latest]|Add-Member -NotePropertyName turn_status -NotePropertyValue 'running' -Force}
    else{$entry=[pscustomobject][ordered]@{entry_id=[guid]::NewGuid().ToString('D');kind='user_query';body=$Body;timestamp=$Timestamp;turn_status='running'};if($entries.Count -gt 0){$entry|Add-Member -NotePropertyName parent_entry_id -NotePropertyValue ([string]$entries[-1].entry_id)};$entries+=@($entry)}
    if($PSBoundParameters.ContainsKey('MediaPaths')){$entries[-1]|Add-Member -NotePropertyName attachments -NotePropertyValue ([string[]]@($MediaPaths)) -Force}
    if($PSBoundParameters.ContainsKey('ReferencePaths')){$entries[-1]|Add-Member -NotePropertyName reference_attachments -NotePropertyValue ([string[]]@($ReferencePaths)) -Force}
    if($PSBoundParameters.ContainsKey('ReferenceHashes')){$entries[-1]|Add-Member -NotePropertyName reference_attachment_hashes -NotePropertyValue $ReferenceHashes -Force}
    $updated.entries=$entries
    return $updated
}

function Set-AtaraxiaConversationTurnStatus([object]$Conversation,[int]$EntryIndex,[ValidateSet('running','completed','failed','stopped','interrupted')][string]$Status,[string]$ExpectedStatus='') {
    if($null -eq $Conversation -or $Conversation.artifact_type -cne 'conversation' -or $Conversation.entries -isnot [array]){throw 'Conversation data is incomplete.'}
    $entries=@($Conversation.entries);if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count -or [string]$entries[$EntryIndex].kind -cne 'user_query'){throw 'Selected conversation entry is not a user query.'}
    $currentProperty=$entries[$EntryIndex].PSObject.Properties['turn_status'];$current=if($null -eq $currentProperty){''}else{[string]$currentProperty.Value}
    if(-not [string]::IsNullOrWhiteSpace($ExpectedStatus) -and $current -cne $ExpectedStatus){throw "Conversation turn status changed from the expected '$ExpectedStatus'."}
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $Conversation -Depth 60);$copy.entries[$EntryIndex]|Add-Member -NotePropertyName turn_status -NotePropertyValue $Status -Force;return $copy
}

function Add-AtaraxiaRequest([string]$Path,[string]$Body,[switch]$ReplaceLatest,[object]$Dependencies=$null) {
    $conversation=Get-AtaraxiaConversation $Path $Dependencies
    $timestamp=(Get-AtaraxiaStoreUtcNow $Dependencies).ToString('o')
    $updated=New-AtaraxiaRequestConversation $conversation $Body $timestamp -ReplaceLatest:$ReplaceLatest
    Save-AtaraxiaConversation $Path $updated $Dependencies
    return $updated
}

function Update-AtaraxiaConversationUserQuery([string]$Path,[int]$EntryIndex,[string]$Body,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($Path)){throw 'Conversation path is required.'}
    $validationConversation=[pscustomobject][ordered]@{schema_version=1;artifact_type='conversation';entries=@()}
    $null=New-AtaraxiaRequestConversation $validationConversation $Body ''
    $conversation=Get-AtaraxiaConversation $Path $Dependencies
    $entries=@($conversation.entries)
    if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count){throw 'Conversation query index is outside the conversation.'}
    if([string]$entries[$EntryIndex].kind -cne 'user_query'){throw 'Selected conversation entry is not a user query.'}
    $updated=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $conversation -Depth 60);$updated.entries=@(Ensure-AtaraxiaConversationEntryIds @($updated.entries))
    $updated.entries[$EntryIndex].body=$Body
    Save-AtaraxiaConversation $Path $updated $Dependencies
    return $updated
}

function Update-AtaraxiaConversationCandidateFeedback([string]$Path,[int]$EntryIndex,[string]$ExpectedEntryBody,[string]$CandidateId,[ValidateSet('positive','negative','clear')][string]$Feedback,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($Path) -or [string]::IsNullOrWhiteSpace($CandidateId)){throw 'Response feedback requires a conversation path and candidate ID'}
    $conversation=Get-AtaraxiaConversation $Path $Dependencies;$entries=@($conversation.entries)
    if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count){throw 'Response feedback entry index is outside the conversation'}
    $entry=$entries[$EntryIndex];if([string]$entry.kind -notin @('user_query','assistant_report') -or [string]$entry.body -cne $ExpectedEntryBody){throw 'Response feedback target no longer matches its conversation entry'}
    $candidateProperty=$entry.PSObject.Properties['response_candidates'];if($null -eq $candidateProperty -or $candidateProperty.Value -isnot [array]){throw 'Response feedback entry has no candidate list'}
    $candidates=@($candidateProperty.Value);$matches=@($candidates|Where-Object{$null -ne $_ -and [string]$_.id -ceq $CandidateId});if($matches.Count -ne 1){throw 'Response feedback candidate is missing or ambiguous'}
    if([string]::IsNullOrWhiteSpace([string]$matches[0].response_text)){throw 'Response feedback candidate has no answer text'}
    if($Feedback -eq 'clear' -and $null -eq $matches[0].PSObject.Properties['user_feedback']){return $conversation}
    $updated=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $conversation -Depth 60);$updated.entries=@(Ensure-AtaraxiaConversationEntryIds @($updated.entries));$updatedCandidates=@($updated.entries[$EntryIndex].response_candidates);$candidate=@($updatedCandidates|Where-Object{[string]$_.id -ceq $CandidateId})[0]
    if($Feedback -eq 'clear'){$candidate.PSObject.Properties.Remove('user_feedback')}else{$now=Get-AtaraxiaStoreUtcNow $Dependencies;$timestamp=([DateTimeOffset]$now).ToUniversalTime().ToString('o');$candidate|Add-Member -NotePropertyName user_feedback -NotePropertyValue ([pscustomobject][ordered]@{rating=$Feedback;rated_at=$timestamp}) -Force}
    Save-AtaraxiaConversation $Path $updated $Dependencies;return $updated
}

function Update-AtaraxiaConversationCandidateFavorite([string]$Path,[int]$EntryIndex,[string]$ExpectedEntryBody,[string]$CandidateId,[object]$IsFavorite,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($Path) -or [string]::IsNullOrWhiteSpace($CandidateId)){throw 'Response favorite requires a conversation path and candidate ID'}
    if($IsFavorite -isnot [bool]){throw 'Response favorite state must be boolean'}
    $conversation=Get-AtaraxiaConversation $Path $Dependencies;$entries=@($conversation.entries)
    if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count){throw 'Response favorite entry index is outside the conversation'}
    $entry=$entries[$EntryIndex];if([string]$entry.kind -notin @('user_query','assistant_report') -or [string]$entry.body -cne $ExpectedEntryBody){throw 'Response favorite target no longer matches its conversation entry'}
    $candidateProperty=$entry.PSObject.Properties['response_candidates'];if($null -eq $candidateProperty -or $candidateProperty.Value -isnot [array]){throw 'Response favorite entry has no candidate list'}
    $matches=@($candidateProperty.Value|Where-Object{$null -ne $_ -and [string]$_.id -ceq $CandidateId});if($matches.Count -ne 1){throw 'Response favorite candidate is missing or ambiguous'}
    if([string]::IsNullOrWhiteSpace([string]$matches[0].response_text)){throw 'Response favorite candidate has no answer text'}
    $currentProperty=$matches[0].PSObject.Properties['is_favorite'];$currentlyFavorite=$null -ne $currentProperty -and [bool]$currentProperty.Value
    if($currentlyFavorite -eq $IsFavorite){return $conversation}
    $updated=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $conversation -Depth 60);$updated.entries=@(Ensure-AtaraxiaConversationEntryIds @($updated.entries));$updatedCandidates=@($updated.entries[$EntryIndex].response_candidates);$candidate=@($updatedCandidates|Where-Object{[string]$_.id -ceq $CandidateId})[0]
    if($IsFavorite){$candidate|Add-Member -NotePropertyName is_favorite -NotePropertyValue $true -Force}else{$candidate.PSObject.Properties.Remove('is_favorite')}
    Save-AtaraxiaConversation $Path $updated $Dependencies;return $updated
}

function New-AtaraxiaConversationBranch([object]$Conversation,[int]$EntryIndex,[string]$BranchId,[string]$Timestamp) {
    if($null -eq $Conversation -or $Conversation.artifact_type -cne 'conversation' -or $Conversation.entries -isnot [array]){throw 'Conversation data is incomplete.'}
    $Conversation=ConvertFrom-AtaraxiaConversationContract $Conversation 'conversation branch'
    if([string]::IsNullOrWhiteSpace($BranchId) -or $BranchId.Length -gt 64 -or $BranchId -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]*$'){throw 'Conversation branch identifier is invalid.'}
    try{$parsedTimestamp=[DateTimeOffset]::Parse($Timestamp)}catch{throw 'Conversation branch timestamp is invalid.'}
    $entries=@($Conversation.entries)
    if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count){throw 'Conversation branch index is outside the conversation.'}
    if([string]$entries[$EntryIndex].kind -cne 'user_query'){throw 'Conversation branches must fork from a user query.'}
    $branch=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $Conversation -Depth 60);$branch.entries=@(Ensure-AtaraxiaConversationEntryIds @($branch.entries))
    $branch.entries=@($branch.entries[0..$EntryIndex])
    $parentBranchId='main'
    if($null -ne $branch.PSObject.Properties['branch_id'] -and -not [string]::IsNullOrWhiteSpace([string]$branch.branch_id)){$parentBranchId=[string]$branch.branch_id}
    $branch|Add-Member -NotePropertyName branch_id -NotePropertyValue $BranchId -Force
    $branch|Add-Member -NotePropertyName parent_branch_id -NotePropertyValue $parentBranchId -Force
    $branch|Add-Member -NotePropertyName fork_entry_index -NotePropertyValue $EntryIndex -Force
    $branch|Add-Member -NotePropertyName fork_entry_id -NotePropertyValue ([string]$branch.entries[$EntryIndex].entry_id) -Force
    $branch|Add-Member -NotePropertyName created_at -NotePropertyValue $parsedTimestamp.UtcDateTime.ToString('o') -Force
    return $branch
}

function Save-AtaraxiaConversationBranch([string]$Path,[object]$Conversation,[int]$EntryIndex,[string]$BranchId,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($Path)){throw 'Conversation branch path is required.'}
    $timestamp=(Get-AtaraxiaStoreUtcNow $Dependencies).ToString('o')
    $branch=New-AtaraxiaConversationBranch $Conversation $EntryIndex $BranchId $timestamp
    Save-AtaraxiaConversation $Path $branch $Dependencies
    return $branch
}
