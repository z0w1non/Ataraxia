Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot 'StructuredData.ps1')

function Format-AtaraxiaConversationTimestamp([string]$Timestamp,[TimeZoneInfo]$TimeZone=[TimeZoneInfo]::Local) {
    if([string]::IsNullOrWhiteSpace($Timestamp) -or $null -eq $TimeZone){return ''}
    $parsed=[DateTimeOffset]::MinValue;$styles=[Globalization.DateTimeStyles]::AssumeUniversal -bor [Globalization.DateTimeStyles]::AdjustToUniversal
    if(-not [DateTimeOffset]::TryParse($Timestamp,[Globalization.CultureInfo]::InvariantCulture,$styles,[ref]$parsed)){return ''}
    return [TimeZoneInfo]::ConvertTime($parsed,$TimeZone).ToString('yyyy-MM-dd HH:mm zzz',[Globalization.CultureInfo]::InvariantCulture)
}

function ConvertFrom-AtaraxiaSvgGeometry([string]$SvgText) {
    if([string]::IsNullOrWhiteSpace($SvgText)){return ''}
    $document=[xml]$SvgText
    $geometry=[System.Collections.Generic.List[string]]::new()
    foreach($node in $document.SelectNodes("//*[local-name()='path']")){$data=[string]$node.GetAttribute('d');if(-not[string]::IsNullOrWhiteSpace($data)){$geometry.Add($data)}}
    foreach($node in $document.SelectNodes("//*[local-name()='circle']")){$cx=[double]$node.GetAttribute('cx');$cy=[double]$node.GetAttribute('cy');$radius=[double]$node.GetAttribute('r');if($radius -gt 0){$geometry.Add(('M{0},{1} A{2},{2} 0 1 0 {3},{1} A{2},{2} 0 1 0 {0},{1} Z' -f ($cx+$radius),$cy,$radius,($cx-$radius)))}}
    foreach($node in $document.SelectNodes("//*[local-name()='rect']")){$x=[double]$node.GetAttribute('x');$y=[double]$node.GetAttribute('y');$width=[double]$node.GetAttribute('width');$height=[double]$node.GetAttribute('height');if($width -gt 0 -and $height -gt 0){$geometry.Add(('M{0},{1} H{2} V{3} H{0} Z' -f $x,$y,($x+$width),($y+$height)))}}
    return ($geometry -join ' ')
}

function Get-AtaraxiaGuiSessionDisplayTitle([object]$SessionMetadata,[object]$Task) {
    foreach($source in @($SessionMetadata,$Task)){
        if($null -eq $source){continue}
        $titleProperty=Get-StructuredProperty $source 'title'
        if(-not $titleProperty.exists){$titleProperty=Get-StructuredProperty $source 'name'}
        if($titleProperty.exists -and -not [string]::IsNullOrWhiteSpace([string]$titleProperty.value)){return ([string]$titleProperty.value).Trim()}
    }
    return ''
}

function Invoke-AtaraxiaGuiConversationRegeneration([object]$Conversation,[int]$EntryIndex,[string]$Body,[scriptblock]$SendRequest,[scriptblock]$RestoreBase=$null,[scriptblock]$RestorePrevious=$null) {
    if($null -eq $Conversation -or $Conversation.artifact_type -cne 'conversation' -or $Conversation.entries -isnot [array]){throw 'Conversation data is incomplete.'}
    if($SendRequest -isnot [scriptblock]){throw 'Conversation regeneration requires a request sender.'}
    if($null -ne $RestoreBase -and $RestoreBase -isnot [scriptblock]){throw 'Conversation regeneration base restore must be a script block.'}
    if($null -ne $RestorePrevious -and $RestorePrevious -isnot [scriptblock]){throw 'Conversation regeneration previous-result restore must be a script block.'}
    $entries=@($Conversation.entries);$latestQueryIndex=-1
    for($index=$entries.Count-1;$index -ge 0;$index--){if([string]$entries[$index].kind -ceq 'user_query'){$latestQueryIndex=$index;break}}
    if($latestQueryIndex -lt 0 -or $EntryIndex -ne $latestQueryIndex){throw 'Only the latest user query can be regenerated.'}
    if([string]$entries[$EntryIndex].body -cne $Body){throw 'The selected user query changed before regeneration.'}
    if($null -ne $RestoreBase){& $RestoreBase $EntryIndex $Body}
    try{& $SendRequest $Body}catch{$sendError=$_;if($null -ne $RestorePrevious){try{& $RestorePrevious $EntryIndex $Body}catch{$restoreError=$_.Exception;throw [InvalidOperationException]::new("Conversation regeneration request failed: $($sendError.Exception.Message). Previous response restoration also failed: $($restoreError.Message)",$sendError.Exception)}};throw $sendError}
    return [pscustomobject]@{entry_index=$EntryIndex;body=$Body}
}

function Invoke-AtaraxiaGuiConversationBranch([object]$Conversation,[int]$EntryIndex,[string]$Body,[scriptblock]$CreateBranch) {
    if($null -eq $Conversation -or $Conversation.artifact_type -cne 'conversation' -or $Conversation.entries -isnot [array]){throw 'Conversation data is incomplete.'}
    if($CreateBranch -isnot [scriptblock]){throw 'Conversation branching requires a branch creator.'}
    $entries=@($Conversation.entries)
    if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count -or [string]$entries[$EntryIndex].kind -cne 'user_query'){throw 'Only a user query entry can be branched.'}
    if([string]$entries[$EntryIndex].body -cne $Body){throw 'The selected user query changed before branching.'}
    return & $CreateBranch $EntryIndex
}

function Get-AtaraxiaConversationDisplayPage([object[]]$Items,[int]$VisibleCount,[int]$PageSize) {
    $all=@($Items)
    if($PageSize -lt 1){throw 'Conversation page size must be positive.'}
    if($VisibleCount -lt 0){throw 'Conversation visible count cannot be negative.'}
    $count=[Math]::Min($all.Count,$VisibleCount)
    $start=$all.Count-$count
    $page=@();if($count -gt 0){$page=@($all[$start..($all.Count-1)])}
    return [pscustomobject]@{items=$page;visible_count=$count;start_index=$start;hidden_count=$start;has_earlier=($start -gt 0);next_visible_count=[Math]::Min($all.Count,$count+$PageSize)}
}

function ConvertTo-AtaraxiaRoleHistoryViewItems([object]$State,[System.Collections.IDictionary]$RoleIconGeometry,[object]$Task,[string]$FinalAnswerHeading) {
    $items=[System.Collections.Generic.List[object]]::new()
    $lastReport=$null
    $roles=@{}
    $stages=@{}
    if($null -ne $Task){foreach($role in @($Task.roles)){$roles[[string]$role.id]=$role};foreach($stage in @($Task.workflow.stages)){$stages[[string]$stage.id]=$stage}}
    foreach($entry in @($State.history)){
        $roleId=([string]$entry.role).ToLowerInvariant()
        $geometry=if($RoleIconGeometry.Contains($roleId)){$RoleIconGeometry[$roleId]}else{''}
        $definition=$roles[$roleId]
        $phaseProperty=Get-StructuredProperty $entry 'phase'
        $stageId=if($phaseProperty.exists){[string]$phaseProperty.value}else{''}
        $stage=$stages[$stageId]
        $definitionName=if($null -ne $definition){Get-StructuredProperty $definition 'display_name'}else{[pscustomobject]@{exists=$false;value=''}}
        $stageName=if($null -ne $stage){Get-StructuredProperty $stage 'display_name'}else{[pscustomobject]@{exists=$false;value=''}}
        $heading=if($roleId -eq 'core' -and $definitionName.exists){[string]$definitionName.value}elseif($stageName.exists -and -not [string]::IsNullOrWhiteSpace([string]$stageName.value)){[string]$stageName.value}elseif($definitionName.exists -and -not [string]::IsNullOrWhiteSpace([string]$definitionName.value)){[string]$definitionName.value}else{$roleId}
        $result=Get-StructuredProperty $entry 'result'
        $roleText=if($result.exists -and $null -ne $result.value){Get-StructuredProperty $result.value 'role_text'}else{[pscustomobject]@{exists=$false;value=''}}
        $legacyReport=Get-StructuredProperty $entry 'report'
        $body=if($roleText.exists){[string]$roleText.value}elseif($legacyReport.exists -and $null -ne $legacyReport.value){[string]$legacyReport.value.body}else{''}
        if($legacyReport.exists -and $null -ne $legacyReport.value -and -not $stageName.exists){$heading=[string]$legacyReport.value.heading}
        if($roleId -eq 'reporter' -and $result.exists -and $null -ne $result.value){$response=Get-StructuredProperty $result.value 'response_text';if($response.exists){$responseText=[string]$response.value;if(-not[string]::IsNullOrEmpty($responseText)){$body=if([string]::IsNullOrEmpty($body)){$responseText}else{$body+[Environment]::NewLine+[Environment]::NewLine+$responseText}}}}
        $reportItem=[pscustomobject]@{heading=$heading;body=$body;kind='role_result';role=$roleId;icon_geometry=$geometry;timestamp=[string]$entry.timestamp;is_expanded=$false}
        $items.Add($reportItem)
        $lastReport=$reportItem
        if($roleId -eq 'reporter' -and $result.exists -and $null -ne $result.value){$response=Get-StructuredProperty $result.value 'response_text';if($response.exists -and -not [string]::IsNullOrWhiteSpace([string]$response.value)){$items.Add([pscustomobject]@{heading=$FinalAnswerHeading;body=[string]$response.value;kind='final_answer';role='';timestamp=[string]$entry.timestamp})}}
    }
    if($null -ne $lastReport){$lastReport.is_expanded=$true}
    return @($items)
}

function ConvertTo-AtaraxiaConversationView([object]$Conversation,[object]$State,[System.Collections.IDictionary]$RoleIconGeometry=@{},[object]$Task=$null,[string]$FinalAnswerHeading='Final answer',[string]$ImportedAssistantLabel='Assistant',[string]$ImportedSystemHeading='Imported system message (not applied as agent instructions): {0}',[string]$AttachmentsLabel='Attachments',[string]$ResponseTimeFormat='Response time: {0}') {
    $items=[System.Collections.Generic.List[object]]::new()
    $conversationEntries=@($Conversation.entries)
    for($entryIndex=0;$entryIndex -lt $conversationEntries.Count;$entryIndex++){
        $entry=$conversationEntries[$entryIndex];$idProperty=Get-StructuredProperty $entry 'entry_id';$entryId=if($idProperty.exists){[string]$idProperty.value}else{''};$kindProperty=Get-StructuredProperty $entry 'kind';$entryKind=if($kindProperty.exists){[string]$kindProperty.value}else{''};$bodyProperty=Get-StructuredProperty $entry 'body';$body=if($bodyProperty.exists){[string]$bodyProperty.value}else{''};$timestampProperty=Get-StructuredProperty $entry 'timestamp';$timestamp=if($timestampProperty.exists){[string]$timestampProperty.value}else{''}
        $visibilityProperty=Get-StructuredProperty $entry 'included_in_context';$includedInContext=if($visibilityProperty.exists){[bool]$visibilityProperty.value}else{$true}
        if($entryKind -eq 'user_query'){$candidateProperty=Get-StructuredProperty $entry 'response_candidates';$candidates=@();if($candidateProperty.exists){$candidates=@($candidateProperty.value)};$activeProperty=Get-StructuredProperty $entry 'active_candidate_id';$activeId=if($activeProperty.exists){[string]$activeProperty.value}else{''};$candidateIds=@($candidates|ForEach-Object{[string]$_.id});$favoriteCandidateIds=@($candidates|Where-Object{$null -ne $_.PSObject.Properties['is_favorite'] -and [bool]$_.is_favorite}|ForEach-Object{[string]$_.id});$activeCandidateIndex=-1;for($candidateIndex=0;$candidateIndex -lt $candidateIds.Count;$candidateIndex++){if($candidateIds[$candidateIndex] -ceq $activeId){$activeCandidateIndex=$candidateIndex;break}};if($candidateIds.Count -gt 0 -and $activeCandidateIndex -lt 0){$activeCandidateIndex=$candidateIds.Count-1};$timingDisplay='';if($activeCandidateIndex -ge 0){$metadataProperty=Get-StructuredProperty $candidates[$activeCandidateIndex] 'generation_metadata';$durationProperty=if($metadataProperty.exists -and $null -ne $metadataProperty.value){Get-StructuredProperty $metadataProperty.value 'elapsed_ms'}else{[pscustomobject]@{exists=$false;value=$null}};if($durationProperty.exists -and $durationProperty.value -is [ValueType] -and [long]$durationProperty.value -ge 0 -and [long]$durationProperty.value -le 604800000){$seconds=[Math]::Round(([long]$durationProperty.value)/1000.0,1,[MidpointRounding]::AwayFromZero);try{$timingDisplay=$ResponseTimeFormat -f ([string]::Format([Globalization.CultureInfo]::InvariantCulture,'{0:0.0} s',$seconds))}catch{$timingDisplay=''}}};$attachmentProperty=Get-StructuredProperty $entry 'attachments';$attachmentPaths=if($attachmentProperty.exists){@($attachmentProperty.value|ForEach-Object{[string]$_})}else{@()};$referenceProperty=Get-StructuredProperty $entry 'reference_attachments';$referencePaths=if($referenceProperty.exists){@($referenceProperty.value|ForEach-Object{[string]$_})}else{@()};$allAttachmentPaths=@($attachmentPaths)+@($referencePaths);$attachmentDisplay=if($allAttachmentPaths.Count -gt 0){$AttachmentsLabel+': '+($allAttachmentPaths -join ', ')}else{''};$statusProperty=Get-StructuredProperty $entry 'turn_status';$turnStatus=if($statusProperty.exists){[string]$statusProperty.value}else{''};$items.Add([pscustomobject]@{entry_id=$entryId;body=$body;attachment_display=$attachmentDisplay;timing_display=$timingDisplay;attachments=$attachmentPaths;reference_attachments=$referencePaths;kind='user';role='';icon_geometry='';timestamp=$timestamp;entry_index=$entryIndex;turn_status=$turnStatus;response_candidate_ids=$candidateIds;favorite_candidate_ids=$favoriteCandidateIds;active_candidate_index=$activeCandidateIndex;response_candidate_count=$candidates.Count;is_context_included=$includedInContext;is_imported=[bool](Get-StructuredProperty $entry 'imported').value})}
        elseif($entryKind -eq 'assistant_report'){$speakerProperty=Get-StructuredProperty $entry 'speaker';$speaker=if($speakerProperty.exists -and -not [string]::IsNullOrWhiteSpace([string]$speakerProperty.value)){[string]$speakerProperty.value}else{$ImportedAssistantLabel};$candidateProperty=Get-StructuredProperty $entry 'response_candidates';$candidates=@();if($candidateProperty.exists){$candidates=@($candidateProperty.value|Where-Object{$null -ne $_})};$candidateIds=@($candidates|ForEach-Object{[string]$_.id});$favoriteCandidateIds=@($candidates|Where-Object{$null -ne $_.PSObject.Properties['is_favorite'] -and [bool]$_.is_favorite}|ForEach-Object{[string]$_.id});$activeProperty=Get-StructuredProperty $entry 'active_candidate_id';$activeId=if($activeProperty.exists){[string]$activeProperty.value}else{''};$activeCandidateIndex=-1;for($candidateIndex=0;$candidateIndex -lt $candidateIds.Count;$candidateIndex++){if($candidateIds[$candidateIndex] -ceq $activeId){$activeCandidateIndex=$candidateIndex;break}};$items.Add([pscustomobject]@{entry_id=$entryId;body=$body;heading=$speaker;kind='assistant_report';role='';icon_geometry='';timestamp=$timestamp;entry_index=$entryIndex;response_candidate_ids=$candidateIds;favorite_candidate_ids=$favoriteCandidateIds;active_candidate_index=$activeCandidateIndex;response_candidate_count=$candidates.Count;is_context_included=$includedInContext;is_expanded=$false;is_imported=[bool](Get-StructuredProperty $entry 'imported').value})}
        elseif($entryKind -eq 'imported_context'){$speakerProperty=Get-StructuredProperty $entry 'speaker';$speaker=if($speakerProperty.exists -and -not [string]::IsNullOrWhiteSpace([string]$speakerProperty.value)){[string]$speakerProperty.value}else{'System'};$items.Add([pscustomobject]@{entry_id=$entryId;body=$body;heading=($ImportedSystemHeading -f $speaker);kind='imported_context';role='';icon_geometry='';timestamp=$timestamp;entry_index=$entryIndex;is_expanded=$false;is_imported=$true})}
    }
    $items.AddRange([object[]]@(ConvertTo-AtaraxiaRoleHistoryViewItems $State $RoleIconGeometry $Task $FinalAnswerHeading))
    foreach($item in $items){$item|Add-Member -NotePropertyName timestamp_display -NotePropertyValue (Format-AtaraxiaConversationTimestamp ([string]$item.timestamp)) -Force}
    return @($items|Sort-Object {if([string]::IsNullOrWhiteSpace($_.timestamp)){''}else{$_.timestamp}})
}
