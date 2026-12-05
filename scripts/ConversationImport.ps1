Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')

function Get-AtaraxiaConversationImportTimestamp([object]$Value) {
    if($null -eq $Value){return ''}
    if($Value -is [ValueType] -and $Value -isnot [DateTime] -and $Value -isnot [DateTimeOffset]){try{$number=[double]$Value;if($number -ge 100000000000){return [DateTimeOffset]::FromUnixTimeMilliseconds([long]$number).ToString('o')};if($number -ge 1000000000){return [DateTimeOffset]::FromUnixTimeSeconds([long]$number).ToString('o')}}catch{return ''}}
    $text=[string]$Value;if([string]::IsNullOrWhiteSpace($text)){return ''};try{return ([DateTimeOffset]::Parse($text)).ToString('o')}catch{return $text}
}

function Read-AtaraxiaConversationImportFile([string]$Path,[long]$MaximumBytes=16777216) {
    if([string]::IsNullOrWhiteSpace($Path) -or -not [IO.Path]::IsPathRooted($Path) -or $MaximumBytes -lt 1){throw 'Conversation import requires an absolute file path and a positive size limit.'}
    $resolved=[IO.Path]::GetFullPath($Path);$item=Get-Item -LiteralPath $resolved -Force -ErrorAction Stop;if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'Conversation import accepts only a regular file, not a directory or reparse point.'};if($item.Length -gt $MaximumBytes){throw "Conversation import exceeds the $MaximumBytes-byte limit."}
    $stream=$null;$memory=[IO.MemoryStream]::new()
    try{$stream=[IO.File]::Open($resolved,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read);if($stream.Length -gt $MaximumBytes){throw "Conversation import exceeds the $MaximumBytes-byte limit."};$buffer=[byte[]]::new(65536);while(($read=$stream.Read($buffer,0,$buffer.Length)) -gt 0){if($memory.Length+$read -gt $MaximumBytes){throw "Conversation import exceeds the $MaximumBytes-byte limit."};$memory.Write($buffer,0,$read)};$content=[Text.UTF8Encoding]::new($false,$true).GetString($memory.ToArray());if($content.Length -gt 0 -and $content[0] -eq [char]0xFEFF){$content=$content.Substring(1)};return $content}
    finally{if($null -ne $stream){$stream.Dispose()};$memory.Dispose()}
}

function Add-AtaraxiaImportedTextEntry([System.Collections.Generic.List[object]]$Entries,[string]$Kind,[string]$Body,[string]$Timestamp,[string]$Speaker,[object[]]$Candidates=@(),[string]$ActiveCandidateId='',[string]$EntryId='',[string]$ParentEntryId='') {
    $Candidates=@($Candidates|Where-Object{$null -ne $_})
    if([string]::IsNullOrWhiteSpace($Body)){return $false}
    if($Body.Length -gt 1048576 -or $Body -match '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]'){throw 'Imported conversation message contains unsupported text or exceeds 1 MiB.'}
    try{[Text.UTF8Encoding]::new($false,$true).GetByteCount($Body)|Out-Null}catch{throw 'Imported conversation message is not valid Unicode text.'}
    if([string]::IsNullOrWhiteSpace($EntryId)){$EntryId=[guid]::NewGuid().ToString('D')}else{$parsedEntryId=[guid]::Empty;if(-not [guid]::TryParseExact($EntryId,'D',[ref]$parsedEntryId)){throw 'Imported conversation entry id must be a UUID in D format.'};$EntryId=$parsedEntryId.ToString('D')}
    $entry=[ordered]@{entry_id=$EntryId;kind=$Kind;body=$Body;timestamp=$Timestamp;imported=$true};if(-not [string]::IsNullOrWhiteSpace($ParentEntryId)){$entry.parent_entry_id=$ParentEntryId}
    if(-not [string]::IsNullOrWhiteSpace($Speaker)){$entry.speaker=$Speaker}
    if($Candidates.Count -gt 0){$entry.response_candidates=@($Candidates);if([string]::IsNullOrWhiteSpace($ActiveCandidateId)){$ActiveCandidateId=[string]$Candidates[0].id};$entry.active_candidate_id=$ActiveCandidateId}
    $Entries.Add([pscustomobject]$entry);return $true
}

function Assert-AtaraxiaImportedEntryIds([object[]]$Entries) {
    $seen=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($entry in @($Entries)){$id=[string]$entry.entry_id;if([string]::IsNullOrWhiteSpace($id) -or -not $seen.Add($id)){throw 'Imported conversation contains a missing or duplicate entry id.'}};return $true
}

function Assert-AtaraxiaImportedResponseCandidates([object[]]$Candidates,[object]$ActiveCandidateId) {
    $seen=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    if($null -eq $Candidates){$Candidates=@()}
    foreach($candidate in @($Candidates)){
        if($null -eq $candidate){throw 'Imported response candidates cannot contain null.'}
        $id=Get-StructuredProperty $candidate 'id';$response=Get-StructuredProperty $candidate 'response_text'
        if(-not $id.exists -or $id.value -isnot [string] -or [string]::IsNullOrWhiteSpace($id.value) -or $id.value -match '[\x00-\x1F\x7F]' -or -not $seen.Add($id.value)){throw 'Imported response candidate id is invalid or duplicated.'}
        if(-not $response.exists -or $response.value -isnot [string] -or [string]::IsNullOrWhiteSpace($response.value) -or $response.value.Length -gt 1048576 -or $response.value -match '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]'){throw 'Imported response candidate text is invalid or exceeds 1 MiB.'}
    }
    if($null -ne $ActiveCandidateId -and $ActiveCandidateId -isnot [string]){throw 'Imported active response candidate id must be a string.'}
    if(-not [string]::IsNullOrWhiteSpace([string]$ActiveCandidateId) -and -not $seen.Contains([string]$ActiveCandidateId)){throw 'Imported active response candidate reference is invalid.'}
    if($seen.Count -eq 0 -and -not [string]::IsNullOrWhiteSpace([string]$ActiveCandidateId)){throw 'Imported active response candidate reference has no candidate list.'}
    return $true
}

function ConvertFrom-AtaraxiaSillyTavernMessages([object]$Header,[object[]]$Messages,[string]$Format) {
    $entries=[System.Collections.Generic.List[object]]::new();$skipped=0;$metadata=Get-StructuredProperty $Header 'chat_metadata';$name=Get-StructuredProperty $Header 'name';$character=Get-StructuredProperty $Header 'character_name';$user=Get-StructuredProperty $Header 'user_name'
    $title=if($name.exists){[string]$name.value}elseif($character.exists){[string]$character.value}elseif($user.exists){[string]$user.value}else{'Imported conversation'};$title=($title -replace '[\x00-\x1f\x7f]',' ' -replace '\s+',' ').Trim();if($title.Length -gt 64){$title=$title.Substring(0,64).Trim()};if([string]::IsNullOrWhiteSpace($title)){$title='Imported conversation'}
    for($index=0;$index -lt $Messages.Count;$index++){
        $message=$Messages[$index];if($null -eq $message){throw "Imported conversation message $($index+1) is null."}
        $textProperty=Get-StructuredProperty $message 'mes';$body=if($textProperty.exists){[string]$textProperty.value}else{''};$timestampProperty=Get-StructuredProperty $message 'send_date';$timestamp=Get-AtaraxiaConversationImportTimestamp $timestampProperty.value
        if([string]::IsNullOrWhiteSpace($body)){$skipped++;continue}
        $speakerProperty=Get-StructuredProperty $message 'name';$speaker=if($speakerProperty.exists){([string]$speakerProperty.value -replace '[\x00-\x1f\x7f]',' ').Trim()}else{''};$systemProperty=Get-StructuredProperty $message 'is_system';$userProperty=Get-StructuredProperty $message 'is_user';if($systemProperty.exists -and $systemProperty.value -isnot [bool]){throw "Imported conversation message $($index+1) is_system must be a boolean."};if($userProperty.exists -and $userProperty.value -isnot [bool]){throw "Imported conversation message $($index+1) is_user must be a boolean."}
        if($systemProperty.exists -and [bool]$systemProperty.value){$null=Add-AtaraxiaImportedTextEntry $entries 'imported_context' $body $timestamp $speaker;continue}
        if($userProperty.exists -and [bool]$userProperty.value){$null=Add-AtaraxiaImportedTextEntry $entries 'user_query' $body $timestamp $speaker;continue}
        $candidates=[System.Collections.Generic.List[object]]::new();$activeId='';$swipesProperty=Get-StructuredProperty $message 'swipes';$swipeIdProperty=Get-StructuredProperty $message 'swipe_id';$swipes=@();if($swipesProperty.exists -and $swipesProperty.value -is [array]){$swipes=@($swipesProperty.value);if($swipes.Count -gt 32){throw "Imported conversation message $($index+1) has more than 32 response swipes."}}
        if($swipes.Count -gt 0){$activeIndex=0;if($swipeIdProperty.exists){try{$requestedIndex=[int]$swipeIdProperty.value;if($requestedIndex -ge 0 -and $requestedIndex -lt $swipes.Count){$activeIndex=$requestedIndex}}catch{}};for($swipeIndex=0;$swipeIndex -lt $swipes.Count;$swipeIndex++){$swipe=[string]$swipes[$swipeIndex];if([string]::IsNullOrWhiteSpace($swipe)){continue};$candidateId=('import-{0:D5}-{1:D2}' -f $index,$swipeIndex);$candidates.Add([pscustomobject][ordered]@{id=$candidateId;response_text=$swipe;source_swipe_index=$swipeIndex});if($swipeIndex -eq $activeIndex){$activeId=$candidateId;$body=$swipe}}}
        if($candidates.Count -gt 0 -and $activeId -eq ''){$activeId=[string]$candidates[0].id;$body=[string]$candidates[0].response_text}
        $null=Add-AtaraxiaImportedTextEntry $entries 'assistant_report' $body $timestamp $speaker @($candidates.ToArray()) $activeId
    }
    if($entries.Count -eq 0){throw 'SillyTavern chat import requires at least one non-empty message.'}
    $headerSnapshot=[pscustomobject][ordered]@{source_format=$Format;source_header=$Header;skipped_empty_messages=$skipped}
    return [pscustomobject][ordered]@{session_title=$title;source_format=$Format;conversation=[pscustomobject][ordered]@{schema_version=1;artifact_type='conversation';entries=@($entries.ToArray());import_metadata=$headerSnapshot};source_header=$Header;skipped_empty_messages=$skipped;message_count=$entries.Count}
}

function ConvertFrom-AtaraxiaNativeConversationImport([object]$Document,[string]$Format) {
    $session=$null;$conversation=$null;$header=$null
    if($null -ne $Document -and $Document -is [array]){if($Document.Count -eq 0){throw 'Imported SillyTavern JSON array is empty.'};$header=$Document[0];$messages=@($Document|Select-Object -Skip 1);return ConvertFrom-AtaraxiaSillyTavernMessages $header $messages $Format}
    if($null -eq $Document){throw 'Imported conversation JSON is null.'}
    if([string]$Document.artifact_type -ceq 'ataraxia_conversation_export'){$session=$Document.session;$conversation=$Document.conversation;$header=$session}
    elseif([string]$Document.artifact_type -ceq 'conversation'){$conversation=$Document;$header=$null}
    else{throw 'JSON import must be an Ataraxia conversation export or a SillyTavern chat message array.'}
    if($null -eq $conversation -or $conversation.artifact_type -cne 'conversation' -or $conversation.entries -isnot [array]){throw 'Imported Ataraxia conversation has an unsupported structure.'}
    if($conversation.entries.Count -gt 20000){throw 'Imported conversation exceeds the 20,000-entry limit.'}
    $entries=[System.Collections.Generic.List[object]]::new();$skipped=0;$sourceEntries=@($conversation.entries)
    for($entryIndex=0;$entryIndex -lt $sourceEntries.Count;$entryIndex++){$sourceEntry=$sourceEntries[$entryIndex]
        if($null -eq $sourceEntry){throw 'Imported Ataraxia conversation contains a null entry.'};$kind=Get-StructuredProperty $sourceEntry 'kind';$body=Get-StructuredProperty $sourceEntry 'body';$timestamp=Get-StructuredProperty $sourceEntry 'timestamp';$speaker=Get-StructuredProperty $sourceEntry 'speaker';if(-not $kind.exists -or -not $body.exists){throw 'Imported Ataraxia conversation entry is missing kind or body.'};$entryKind=[string]$kind.value
        if($entryKind -notin @('user_query','assistant_report','imported_context')){continue}
        $candidateProperty=Get-StructuredProperty $sourceEntry 'response_candidates';$candidates=[System.Collections.Generic.List[object]]::new();if($candidateProperty.exists){if($candidateProperty.value -isnot [array]){throw 'Imported response candidates must be an array.'};if($candidateProperty.value.Count -gt 32){throw 'Imported conversation message has more than 32 response candidates.'};for($candidateIndex=0;$candidateIndex -lt $candidateProperty.value.Count;$candidateIndex++){$sourceCandidate=$candidateProperty.value[$candidateIndex];if($null -eq $sourceCandidate){throw 'Imported response candidates cannot contain null.'};$id=Get-StructuredProperty $sourceCandidate 'id';$response=Get-StructuredProperty $sourceCandidate 'response_text';if($id.exists -and $id.value -isnot [string]){throw 'Imported response candidate id must be a string.'};if(-not $response.exists -or $response.value -isnot [string]){throw 'Imported response candidate text must be a string.'};$candidateId=if($id.exists -and -not [string]::IsNullOrWhiteSpace([string]$id.value)){[string]$id.value}else{('import-{0:D5}-{1:D2}' -f $entries.Count,$candidateIndex)};$candidates.Add([pscustomobject][ordered]@{id=$candidateId;response_text=[string]$response.value})}}
        $activeProperty=Get-StructuredProperty $sourceEntry 'active_candidate_id';if($activeProperty.exists -and $activeProperty.value -isnot [string]){throw 'Imported active response candidate id must be a string.'};$activeId=if($activeProperty.exists){[string]$activeProperty.value}else{''};$null=Assert-AtaraxiaImportedResponseCandidates @($candidates.ToArray()) $activeId;$speakerName=if($speaker.exists){[string]$speaker.value}else{''};$entryIdProperty=Get-StructuredProperty $sourceEntry 'entry_id';$entryId=if($entryIdProperty.exists){[string]$entryIdProperty.value}else{''}
        if($entryKind -eq 'user_query'){$added=Add-AtaraxiaImportedTextEntry $entries $entryKind ([string]$body.value) ([string]$timestamp.value) $speakerName @() '' $entryId;if(-not $added){$skipped++;continue};$nextAssistant=$false;for($nextIndex=$entryIndex+1;$nextIndex -lt $sourceEntries.Count;$nextIndex++){$nextKind=Get-StructuredProperty $sourceEntries[$nextIndex] 'kind';if($nextKind.exists -and [string]$nextKind.value -eq 'user_query'){break};if($nextKind.exists -and [string]$nextKind.value -eq 'assistant_report'){$nextAssistant=$true;break}};if(-not $nextAssistant -and $candidates.Count -gt 0){$activeCandidate=@($candidates.ToArray()|Where-Object{$_.id -ceq $activeId}|Select-Object -First 1);if($activeCandidate.Count -eq 0){$activeCandidate=@($candidates[0])};$null=Add-AtaraxiaImportedTextEntry $entries 'assistant_report' ([string]$activeCandidate[0].response_text) ([string]$timestamp.value) 'Assistant' @($candidates.ToArray()) ([string]$activeCandidate[0].id)}}
        elseif(-not (Add-AtaraxiaImportedTextEntry $entries $entryKind ([string]$body.value) ([string]$timestamp.value) $speakerName @($candidates.ToArray()) $activeId $entryId)){$skipped++}
    }
    if($entries.Count -eq 0 -and @($conversation.entries).Count -gt 0){throw 'Imported conversation has no usable messages.'}
    $titleProperty=if($null -ne $session){Get-StructuredProperty $session 'title'}else{[pscustomobject]@{exists=$false;value=''}};$title=if($titleProperty.exists){[string]$titleProperty.value}else{'Imported conversation'};$title=($title -replace '[\x00-\x1f\x7f]',' ' -replace '\s+',' ').Trim();if($title.Length -gt 64){$title=$title.Substring(0,64).Trim()};if([string]::IsNullOrWhiteSpace($title)){$title='Imported conversation'}
    $null=Assert-AtaraxiaImportedEntryIds @($entries.ToArray());$sourceHeader=[pscustomobject][ordered]@{source_format='ataraxia_json';source_header=$header;skipped_empty_messages=$skipped}
    return [pscustomobject][ordered]@{session_title=$title;source_format='ataraxia_json';conversation=[pscustomobject][ordered]@{schema_version=1;artifact_type='conversation';entries=@($entries.ToArray());import_metadata=$sourceHeader};source_header=$header;skipped_empty_messages=$skipped;message_count=$entries.Count}
}

function ConvertFrom-AtaraxiaConversationImport([string]$Content,[ValidateSet('json','jsonl')][string]$Format,[long]$MaximumBytes=16777216,[int]$MaximumMessages=20000) {
    if($null -eq $Content -or $MaximumBytes -lt 1 -or $MaximumMessages -lt 1){throw 'Conversation import requires content and positive limits.'}
    try{$contentBytes=[Text.UTF8Encoding]::new($false,$true).GetByteCount($Content)}catch{throw 'Conversation import content is not valid Unicode text.'};if($contentBytes -gt $MaximumBytes){throw "Conversation import exceeds the $MaximumBytes-byte limit."}
    if($Format -eq 'json'){$document=ConvertFrom-Json -InputObject $Content -ErrorAction Stop;if($document -is [array] -and $document.Count -gt ($MaximumMessages+1)){throw "Conversation import exceeds the $MaximumMessages-message limit."};$result=ConvertFrom-AtaraxiaNativeConversationImport $document 'sillytavern_json';if($result.message_count -gt $MaximumMessages){throw "Conversation import exceeds the $MaximumMessages-message limit."};return $result}
    $records=[System.Collections.Generic.List[object]]::new();$lines=$Content -split "`r?`n";foreach($line in $lines){if([string]::IsNullOrWhiteSpace($line)){continue};if($line.Length -gt 2097152){throw 'Conversation import contains a line larger than 2 MiB.'};try{$records.Add((ConvertFrom-Json -InputObject $line -ErrorAction Stop))}catch{throw "Conversation import JSONL contains invalid JSON at record $($records.Count+1)."};if($records.Count -gt ($MaximumMessages+1)){throw "Conversation import exceeds the $MaximumMessages-message limit."}}
    if($records.Count -eq 0){throw 'Conversation JSONL contains no records.'}
    $first=$records[0];$recordType=Get-StructuredProperty $first 'record_type'
    if($recordType.exists -and [string]$recordType.value -ceq 'session'){
        $entries=[System.Collections.Generic.List[object]]::new();$sessionProperty=Get-StructuredProperty $first 'session';$session=if($sessionProperty.exists){$sessionProperty.value}else{$first};$skipped=0
        foreach($record in @($records|Select-Object -Skip 1)){
            $type=Get-StructuredProperty $record 'record_type';$name=if($type.exists){[string]$type.value}else{''}
            if($name -in @('user_query','assistant_report','imported_context')){$body=Get-StructuredProperty $record 'body';$timestamp=Get-StructuredProperty $record 'timestamp';$speaker=Get-StructuredProperty $record 'speaker';$candidates=Get-StructuredProperty $record 'response_candidates';$active=Get-StructuredProperty $record 'active_candidate_id';$entryId=Get-StructuredProperty $record 'entry_id';$parentId=Get-StructuredProperty $record 'parent_entry_id';if(-not $body.exists){throw 'Ataraxia JSONL message record is missing body.'};$candidateRaw=$null;if($candidates.exists){$candidateRaw=$record.PSObject.Properties['response_candidates'].Value};if($candidates.exists -and $null -ne $candidateRaw -and $candidateRaw -isnot [array]){throw 'Imported response candidates must be an array.'};$candidateValues=if($null -eq $candidateRaw){@()}else{@($candidateRaw)};$activeValue=if($active.exists){$active.PSObject.Properties['value'].Value}else{''};$null=Assert-AtaraxiaImportedResponseCandidates $candidateValues $activeValue;$null=Add-AtaraxiaImportedTextEntry $entries $name ([string]$body.value) ([string]$timestamp.value) $(if($speaker.exists){[string]$speaker.value}else{''}) $candidateValues ([string]$activeValue) $(if($entryId.exists){[string]$entryId.value}else{''}) $(if($parentId.exists -and $null -ne $parentId.value){[string]$parentId.value}else{''})}
            elseif($name -eq 'role_result'){$role=Get-StructuredProperty $record 'role';$result=Get-StructuredProperty $record 'result';if($role.exists -and [string]$role.value -ceq 'reporter' -and $result.exists -and $null -ne $result.value){$response=Get-StructuredProperty $result.value 'response_text';if($response.exists){$timestampValue=Get-StructuredProperty $record 'timestamp';$timestampText=[string]$timestampValue.value;$alreadyPresent=@($entries|Where-Object{$_.kind -eq 'assistant_report' -and $_.body -ceq [string]$response.value -and $_.timestamp -ceq $timestampText}).Count -gt 0;if(-not $alreadyPresent){$null=Add-AtaraxiaImportedTextEntry $entries 'assistant_report' ([string]$response.value) $timestampText 'Reporter'}}}}
        }
        $null=Assert-AtaraxiaImportedEntryIds @($entries.ToArray());if($entries.Count -gt $MaximumMessages){throw "Conversation import exceeds the $MaximumMessages-message limit."};$title=Get-StructuredProperty $session 'title';$sessionTitle=if($title.exists){[string]$title.value}else{'Imported conversation'};if($sessionTitle.Length -gt 64){$sessionTitle=$sessionTitle.Substring(0,64).Trim()};if([string]::IsNullOrWhiteSpace($sessionTitle)){$sessionTitle='Imported conversation'};$metadata=[pscustomobject][ordered]@{source_format='ataraxia_jsonl';source_header=$first;skipped_empty_messages=$skipped};return [pscustomobject][ordered]@{session_title=$sessionTitle;source_format='ataraxia_jsonl';conversation=[pscustomobject][ordered]@{schema_version=1;artifact_type='conversation';entries=@($entries.ToArray());import_metadata=$metadata};source_header=$first;skipped_empty_messages=$skipped;message_count=$entries.Count}
    }
    $headerProperties=@('chat_metadata','user_name','character_name','name');$headerValid=$false;foreach($propertyName in $headerProperties){if($null -ne $first.PSObject.Properties[$propertyName]){$headerValid=$true;break}};if(-not $headerValid){throw 'SillyTavern JSONL must begin with a chat metadata header.'}
    return ConvertFrom-AtaraxiaSillyTavernMessages $first @($records|Select-Object -Skip 1) 'sillytavern_jsonl'
}
