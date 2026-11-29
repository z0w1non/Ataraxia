Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot 'StructuredData.ps1')

function ConvertFrom-AtaraxiaSvgGeometry([string]$SvgText) {
    if([string]::IsNullOrWhiteSpace($SvgText)){return ''}
    $document=[xml]$SvgText
    $geometry=[System.Collections.Generic.List[string]]::new()
    foreach($node in $document.SelectNodes("//*[local-name()='path']")){$data=[string]$node.GetAttribute('d');if(-not[string]::IsNullOrWhiteSpace($data)){$geometry.Add($data)}}
    foreach($node in $document.SelectNodes("//*[local-name()='circle']")){$cx=[double]$node.GetAttribute('cx');$cy=[double]$node.GetAttribute('cy');$radius=[double]$node.GetAttribute('r');if($radius -gt 0){$geometry.Add(('M{0},{1} A{2},{2} 0 1 0 {3},{1} A{2},{2} 0 1 0 {0},{1} Z' -f ($cx+$radius),$cy,$radius,($cx-$radius)))}}
    foreach($node in $document.SelectNodes("//*[local-name()='rect']")){$x=[double]$node.GetAttribute('x');$y=[double]$node.GetAttribute('y');$width=[double]$node.GetAttribute('width');$height=[double]$node.GetAttribute('height');if($width -gt 0 -and $height -gt 0){$geometry.Add(('M{0},{1} H{2} V{3} H{0} Z' -f $x,$y,($x+$width),($y+$height)))}}
    return ($geometry -join ' ')
}

function ConvertTo-AtaraxiaConversationView([object]$Conversation,[object]$State,[System.Collections.IDictionary]$RoleIconGeometry=@{},[object]$Task=$null) {
    $items=[System.Collections.Generic.List[object]]::new()
    $conversationEntries=@($Conversation.entries)
    for($entryIndex=0;$entryIndex -lt $conversationEntries.Count;$entryIndex++){
        $entry=$conversationEntries[$entryIndex]
        $items.Add([pscustomobject]@{body=[string]$entry.body;kind='user';role='';icon_geometry='';timestamp=[string]$entry.timestamp;entry_index=$entryIndex})
    }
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
        if($roleId -eq 'reporter' -and $result.exists -and $null -ne $result.value){$response=Get-StructuredProperty $result.value 'response_text';if($response.exists){$items.Add([pscustomobject]@{body=[string]$response.value;kind='final_answer';role='';timestamp=[string]$entry.timestamp})}}
    }
    if($null -ne $lastReport){$lastReport.is_expanded=$true}
    return @($items|Sort-Object {if([string]::IsNullOrWhiteSpace($_.timestamp)){''}else{$_.timestamp}})
}
