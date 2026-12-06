Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'JsonFileStore.ps1')

function New-AtaraxiaPromptMacroContext([string]$Project,[string]$Session,[string]$Request,[DateTimeOffset]$Now=[DateTimeOffset]::Now) {
    foreach($entry in @(@('project',$Project),@('session',$Session),@('request',$Request))){Assert-AgentPlainText ([string]$entry[1]) "Prompt macro '$($entry[0])'" 1048576 -AllowMultiline}
    return [pscustomobject][ordered]@{project=$Project;session=$Session;request=$Request;date=$Now.ToString('yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture);time=$Now.ToString('HH:mm:ss zzz',[Globalization.CultureInfo]::InvariantCulture)}
}

function Get-AtaraxiaUnsupportedPromptMacros([string]$Text) {
    $supported=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($name in @('project','session','request','date','time')){$null=$supported.Add($name)}
    $unsupported=[Collections.Generic.List[string]]::new();foreach($match in [regex]::Matches($Text,'\{\{([^{}]{1,128})\}\}')){$name=$match.Groups[1].Value.Trim();if($name -notmatch '^[A-Za-z][A-Za-z0-9_]*$' -or -not $supported.Contains($name)){$unsupported.Add($name)}}
    foreach($legacy in [regex]::Matches($Text,'<(USER|BOT|CHAR|GROUP|CHARIFNOTGROUP)>',[Text.RegularExpressions.RegexOptions]::IgnoreCase)){$unsupported.Add($legacy.Value)};$recognized=[regex]::Replace($Text,'\{\{\s*(?:project|session|request|date|time)\s*\}\}','',[Text.RegularExpressions.RegexOptions]::IgnoreCase);if($recognized.Contains('{{') -and $unsupported.Count -eq 0){$unsupported.Add('malformed')}
    return @($unsupported.ToArray())
}

function Expand-AtaraxiaPromptMacros([string]$Text,[object]$Context) {
    if($null -eq $Text){throw 'Prompt macro source text is required.'};Assert-AgentPlainText $Text 'Prompt macro source text' 1048576 -AllowMultiline;if($null -eq $Context -or $Context -isnot [System.Management.Automation.PSCustomObject]){throw 'Prompt macro context must be an object.'}
    $unsupported=@(Get-AtaraxiaUnsupportedPromptMacros $Text);if($unsupported.Count -gt 0){throw "Unsupported prompt macro: $($unsupported -join ', ')"}
    $result=[regex]::Replace($Text,'\{\{\s*(project|session|request|date|time)\s*\}\}',[System.Text.RegularExpressions.MatchEvaluator]{param($match)$property=$Context.PSObject.Properties[$match.Groups[1].Value];if($null -eq $property -or $property.Value -isnot [string]){throw "Prompt macro context is missing '$($match.Groups[1].Value)'."};return [string]$property.Value},[Text.RegularExpressions.RegexOptions]::IgnoreCase)
    if([Text.UTF8Encoding]::new($false,$true).GetByteCount($result) -gt 1048576){throw 'Expanded prompt exceeds the 1 MiB limit.'};return $result
}

function ConvertTo-AtaraxiaExpandedPromptComponents([object[]]$Components,[object]$Context) {
    if($Components.Count -gt 64){throw 'Prompt macro component count exceeds the 64 item limit.'};$expanded=[System.Collections.Generic.List[object]]::new()
    foreach($component in $Components){if($component -isnot [System.Management.Automation.PSCustomObject]){throw 'Prompt macro component must be an object.'};$contentProperty=$component.PSObject.Properties['content'];if($null -eq $contentProperty -or $contentProperty.Value -isnot [string]){throw 'Prompt macro component content must be a string.'};$copy=ConvertFrom-AgentJsonText (ConvertTo-Json -InputObject $component -Depth 20 -Compress) 'Prompt component' 131072;$copy.content=Expand-AtaraxiaPromptMacros ([string]$contentProperty.Value) $Context;$expanded.Add($copy)}
    return @($expanded.ToArray())
}

function Save-AtaraxiaPromptMetadata([string]$Path,[string]$Property,[string]$Text,[object]$Dependencies=$null) {
    if(-not(Test-AtaraxiaStorePath $Path 'Container' $Dependencies)){Ensure-AtaraxiaJsonStoreDirectory $Path $Dependencies}
    $metadataPath=Join-Path $Path 'project.json'
    if(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies){$metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies}else{$metadata=[pscustomobject][ordered]@{schema_version=1;artifact_type='project'}}
    Assert-AgentPlainText $Text 'Project common prompt' -AllowMultiline
    $metadata|Add-Member -NotePropertyName $Property -NotePropertyValue $Text -Force
    Write-AtaraxiaJsonStoreFile $metadataPath $metadata $Dependencies 20
}

function Set-AtaraxiaProjectCommonPrompt([string]$ProjectPath,[string]$Text,[object]$Dependencies=$null) {
    Save-AtaraxiaPromptMetadata $ProjectPath 'common_prompt' $Text $Dependencies
}

function Get-AtaraxiaProjectCoreWorkflowEnabled([string]$ProjectPath,[object]$Dependencies=$null) {
    $metadataPath=Join-Path $ProjectPath 'project.json'
    if(-not(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies)){return $true}
    $metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies
    $setting=Get-StructuredProperty $metadata 'core_workflow_enabled'
    if(-not $setting.exists){return $true}
    if($setting.value -isnot [bool]){throw 'Project core_workflow_enabled must be a boolean.'}
    return [bool]$setting.value
}

function Set-AtaraxiaProjectCoreWorkflowEnabled([string]$ProjectPath,[bool]$Enabled,[object]$Dependencies=$null) {
    if(-not(Test-AtaraxiaStorePath $ProjectPath 'Container' $Dependencies)){throw "Project directory was not found: $ProjectPath"}
    $metadataPath=Join-Path $ProjectPath 'project.json'
    if(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies){$metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies}
    else{$metadata=[pscustomobject][ordered]@{schema_version=1;artifact_type='project';common_prompt=''}}
    $metadata|Add-Member -NotePropertyName core_workflow_enabled -NotePropertyValue $Enabled -Force
    Write-AtaraxiaJsonStoreFile $metadataPath $metadata $Dependencies 20
}

function Set-AtaraxiaSessionCommonPrompt([string]$SessionPath,[string]$Text,[object]$Dependencies=$null) {
    $metadataPath=Join-Path $SessionPath 'session.json'
    if(-not(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies)){throw "Session metadata was not found: $metadataPath"}
    $metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies
    Assert-AgentPlainText $Text 'Session common prompt' -AllowMultiline
    $metadata|Add-Member -NotePropertyName common_prompt -NotePropertyValue $Text -Force
    Write-AtaraxiaJsonStoreFile $metadataPath $metadata $Dependencies 20
}

function Get-AtaraxiaCommonPromptForTaskDirectory([string]$TaskDirectory,[object]$Dependencies=$null) {
    $sessionPrompt='';$projectPrompt='';$projectPromptSnapshotted=$false;$sessionMetadata=Join-Path $TaskDirectory 'session.json'
    if(Test-AtaraxiaStorePath $sessionMetadata 'Leaf' $Dependencies){$metadata=Read-AtaraxiaJsonStoreFile $sessionMetadata $Dependencies;if($null -ne $metadata.PSObject.Properties['common_prompt']){$sessionPrompt=[string]$metadata.common_prompt;Assert-AgentPlainText $sessionPrompt 'Session common prompt' -AllowMultiline};$snapshotProperty=$metadata.PSObject.Properties['project_common_prompt_snapshot'];if($null -ne $snapshotProperty){$projectPrompt=[string]$snapshotProperty.Value;$projectPromptSnapshotted=$true;Assert-AgentPlainText $projectPrompt 'Project common prompt snapshot' -AllowMultiline}}
    $sessionsRoot=Split-Path -Parent $TaskDirectory
    if(-not $projectPromptSnapshotted -and (Split-Path -Leaf $sessionsRoot) -ieq 'sessions'){$projectPath=Split-Path -Parent $sessionsRoot;$projectMetadata=Join-Path $projectPath 'project.json';if(Test-AtaraxiaStorePath $projectMetadata 'Leaf' $Dependencies){$metadata=Read-AtaraxiaJsonStoreFile $projectMetadata $Dependencies;if($null -ne $metadata.PSObject.Properties['common_prompt']){$projectPrompt=[string]$metadata.common_prompt;Assert-AgentPlainText $projectPrompt 'Project common prompt' -AllowMultiline}}}
    $sections=@();if(-not[string]::IsNullOrWhiteSpace($projectPrompt)){$sections+=@("## Project common prompt`r`n$projectPrompt")};if(-not[string]::IsNullOrWhiteSpace($sessionPrompt)){$sections+=@("## Session common prompt`r`n$sessionPrompt")};$combined=$sections -join "`r`n`r`n";Assert-AgentPlainText $combined 'Combined common prompt' -AllowMultiline;return $combined
}

function Get-AtaraxiaPromptComponentsForTaskDirectory([string]$TaskDirectory,[object]$Dependencies=$null) {
    $result=[System.Collections.Generic.List[object]]::new();$sessionMetadataPath=Join-Path $TaskDirectory 'session.json';$sessionMetadata=$null;$projectComponents=$null;$projectComponentsFound=$false
    if(Test-AtaraxiaStorePath $sessionMetadataPath 'Leaf' $Dependencies){$sessionMetadata=Read-AtaraxiaJsonStoreFile $sessionMetadataPath $Dependencies}
    $sessionsRoot=Split-Path -Parent $TaskDirectory
    if($null -ne $sessionMetadata -and $null -ne $sessionMetadata.PSObject.Properties['project_prompt_components_snapshot']){$projectComponents=@($sessionMetadata.project_prompt_components_snapshot);$projectComponentsFound=$true}
    if(-not $projectComponentsFound -and (Split-Path -Leaf $sessionsRoot) -ieq 'sessions'){$projectMetadataPath=Join-Path (Split-Path -Parent $sessionsRoot) 'project.json';if(Test-AtaraxiaStorePath $projectMetadataPath 'Leaf' $Dependencies){$projectMetadata=Read-AtaraxiaJsonStoreFile $projectMetadataPath $Dependencies;$property=$projectMetadata.PSObject.Properties['prompt_components'];if($null -ne $property){if($property.Value -isnot [array]){throw 'Project prompt_components must be an array.'};$projectComponents=@($property.Value)}}}
    if($null -ne $projectComponents){foreach($component in $projectComponents){$result.Add($component)}}
    if($null -ne $sessionMetadata){$property=$sessionMetadata.PSObject.Properties['prompt_components'];if($null -ne $property){if($property.Value -isnot [array]){throw 'Session prompt_components must be an array.'};foreach($component in $property.Value){$result.Add($component)}}}
    return @($result.ToArray())
}

function ConvertFrom-AtaraxiaPromptComponentsJson([string]$Json,[string[]]$AvailableRoleIds) {
    if($null -eq $Json -or [Text.Encoding]::UTF8.GetByteCount($Json) -gt 524288){throw 'Prompt component JSON is empty or exceeds the 512 KiB editor limit.'}
    try{$document=ConvertFrom-AgentJsonText ('{"components":'+$Json+'}') 'Prompt component JSON' 524300}catch{throw "Prompt component JSON is invalid: $($_.Exception.Message)"}
    if($document -isnot [pscustomobject] -or $null -eq $document.PSObject.Properties['components'] -or $document.components -isnot [array]){throw 'Prompt component JSON root must be an array.'}
    if($AvailableRoleIds -isnot [array] -or $AvailableRoleIds.Count -eq 0){throw 'At least one available workflow role is required to validate prompt components.'}
    $config=[pscustomobject]@{available_workflow_role_ids=@($AvailableRoleIds);agent_prompt_components=@($document.components)}
    foreach($roleId in $AvailableRoleIds){$null=Resolve-AgentPromptComponents $config ([string]$roleId)}
    return ,@($document.components)
}

function ConvertFrom-SillyTavernPromptPresetJson([string]$Json,[string[]]$AvailableRoleIds) {
    if($null -eq $Json -or [Text.Encoding]::UTF8.GetByteCount($Json) -gt 4194304){throw 'SillyTavern prompt preset JSON is empty or exceeds the 4 MiB import limit.'}
    if($AvailableRoleIds -isnot [array] -or $AvailableRoleIds.Count -eq 0){throw 'At least one available workflow role is required to import a SillyTavern prompt preset.'}
    $preset=ConvertFrom-AgentJsonText $Json 'SillyTavern Chat Completion prompt preset' 4194304
    if($preset -isnot [pscustomobject] -or $null -eq $preset.PSObject.Properties['prompts'] -or $preset.prompts -isnot [array] -or $null -eq $preset.PSObject.Properties['prompt_order'] -or $preset.prompt_order -isnot [array]){throw 'SillyTavern prompt preset must contain prompts and prompt_order arrays.'}
    if($preset.prompts.Count -gt 512 -or $preset.prompt_order.Count -gt 512){throw 'SillyTavern prompt preset exceeds the 512-entry import limit.'}

    $definitions=[Collections.Generic.Dictionary[string,object]]::new([StringComparer]::Ordinal);$ignored=[Collections.Generic.List[string]]::new()
    foreach($prompt in $preset.prompts){
        if($prompt -isnot [pscustomobject]){throw 'SillyTavern prompt definitions must be objects.'}
        $identifierProperty=$prompt.PSObject.Properties['identifier'];$identifier=if($null -ne $identifierProperty){[string]$identifierProperty.Value}else{''}
        if([string]::IsNullOrWhiteSpace($identifier) -or $identifier.Length -gt 128){throw 'SillyTavern prompts require a non-empty identifier of at most 128 characters.'}
        if($definitions.ContainsKey($identifier)){throw "Duplicate SillyTavern prompt identifier '$identifier'."}
        $definitions.Add($identifier,$prompt)
    }

    $defaultOrders=@($preset.prompt_order|Where-Object{$null -ne $_ -and $_ -is [pscustomobject] -and $null -ne $_.PSObject.Properties['character_id'] -and [string]$_.character_id -ceq '100000'})
    if($defaultOrders.Count -gt 1){throw 'SillyTavern prompt preset contains multiple default prompt orders.'}
    if($defaultOrders.Count -eq 1){$selectedOrder=$defaultOrders[0]}elseif($preset.prompt_order.Count -eq 1){$selectedOrder=$preset.prompt_order[0]}else{throw 'SillyTavern prompt preset has ambiguous character-specific prompt orders and no default order.'}
    if($selectedOrder -isnot [pscustomobject] -or $null -eq $selectedOrder.PSObject.Properties['order'] -or $selectedOrder.order -isnot [array] -or $selectedOrder.order.Count -gt 512){throw 'Selected SillyTavern prompt order must be an array with at most 512 entries.'}

    $reserved=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach($identifier in @('main','nsfw','dialogueExamples','jailbreak','chatHistory','worldInfoAfter','worldInfoBefore','enhanceDefinitions','charDescription','charPersonality','scenario','personaDescription')){$null=$reserved.Add($identifier)}
    $seenOrder=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal);$componentIds=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal);$components=[Collections.Generic.List[object]]::new();$available=[string[]]$AvailableRoleIds
    for($index=0;$index -lt $selectedOrder.order.Count;$index++){
        $orderEntry=$selectedOrder.order[$index];if($orderEntry -isnot [pscustomobject]){throw 'SillyTavern prompt order entries must be objects.'}
        $idProperty=$orderEntry.PSObject.Properties['identifier'];$identifier=if($null -ne $idProperty){[string]$idProperty.Value}else{''};$enabledProperty=$orderEntry.PSObject.Properties['enabled']
        if([string]::IsNullOrWhiteSpace($identifier) -or $null -eq $enabledProperty -or $enabledProperty.Value -isnot [bool]){throw 'SillyTavern prompt order entries require an identifier and boolean enabled value.'}
        if(-not $seenOrder.Add($identifier)){throw "Duplicate SillyTavern prompt order identifier '$identifier'."}
        if(-not $definitions.ContainsKey($identifier)){throw "SillyTavern prompt order refers to missing prompt '$identifier'."}
        $prompt=$definitions[$identifier]
        if($reserved.Contains($identifier)){$ignored.Add("$identifier (reserved SillyTavern prompt)");continue}
        $markerProperty=$prompt.PSObject.Properties['marker'];if($null -ne $markerProperty -and $markerProperty.Value -is [bool] -and $markerProperty.Value){$ignored.Add("$identifier (prompt marker)");continue}
        $roleProperty=$prompt.PSObject.Properties['role'];$role=if($null -ne $roleProperty){[string]$roleProperty.Value}elseif($null -ne $prompt.PSObject.Properties['system_prompt'] -and $prompt.system_prompt -is [bool] -and $prompt.system_prompt){'system'}else{''}
        if($role -cne 'system'){$ignored.Add("$identifier (non-system role)");continue}
        $nameProperty=$prompt.PSObject.Properties['name'];$contentProperty=$prompt.PSObject.Properties['content'];$name=if($null -ne $nameProperty){[string]$nameProperty.Value}else{''};$content=if($null -ne $contentProperty){[string]$contentProperty.Value}else{''}
        if([string]::IsNullOrWhiteSpace($name) -or $name.Length -gt 64){$ignored.Add("$identifier (name is empty or exceeds 64 characters)");continue}
        if([string]::IsNullOrWhiteSpace($content)){$ignored.Add("$identifier (empty prompt content)");continue}
        if([Text.Encoding]::UTF8.GetByteCount($content) -gt 16384){$ignored.Add("$identifier (prompt content exceeds 16 KiB)");continue}
        if(@(Get-AtaraxiaUnsupportedPromptMacros $content).Count -gt 0){$ignored.Add("$identifier (unsupported SillyTavern macro)");continue}
        $safe=([regex]::Replace($identifier,'[^A-Za-z0-9_.-]','-')).Trim('.','-','_');if([string]::IsNullOrWhiteSpace($safe)){$safe='prompt'}
        if($safe.Length -gt 46){$hash=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($identifier))).Replace('-','').ToLowerInvariant();$safe=$safe.Substring(0,46)+'-'+$hash.Substring(0,12)}
        $componentId='st-'+$safe;$suffix=2;while(-not $componentIds.Add($componentId)){$tail='-'+$suffix.ToString('D2');$componentId='st-'+$safe.Substring(0,[Math]::Min($safe.Length,61-$tail.Length))+$tail;$suffix++}
        if($components.Count -ge 64){throw 'SillyTavern prompt preset contains more than 64 compatible custom system prompts.'}
        $components.Add([pscustomobject][ordered]@{id=$componentId;name=$name.Trim();content=$content;order=($index*10);enabled=[bool]$enabledProperty.Value;roles=@($available)})
    }
    $validated=ConvertFrom-AtaraxiaPromptComponentsJson (ConvertTo-Json -InputObject @($components.ToArray()) -Depth 20 -Compress) $available
    return [pscustomobject][ordered]@{components=@($validated);ignored_entries=@($ignored.ToArray())}
}

function Invoke-AtaraxiaSillyTavernPromptPresetImport([ValidateSet('project','session')][string]$Scope,[string]$TargetPath,[string]$PresetPath,[object]$Dependencies) {
    foreach($name in @('read_preset','read_components','get_role_ids','review','save')){if($null -eq $Dependencies -or $null -eq $Dependencies.PSObject.Properties[$name] -or $Dependencies.$name -isnot [scriptblock]){throw "Prompt preset import requires the '$name' adapter."}}
    if([string]::IsNullOrWhiteSpace($TargetPath) -or [string]::IsNullOrWhiteSpace($PresetPath)){throw 'Prompt preset import requires target and source paths.'}
    $json=& $Dependencies.read_preset $PresetPath
    if($json -isnot [string]){throw 'Prompt preset reader must return UTF-8 JSON text.'}
    $roleIds=@(& $Dependencies.get_role_ids $Scope $TargetPath)
    if($roleIds.Count -eq 0 -or @($roleIds|Where-Object{$_ -isnot [string] -or [string]::IsNullOrWhiteSpace($_)}).Count -gt 0){throw 'Prompt preset import role adapter must return available workflow role IDs.'}
    $stored=@(& $Dependencies.read_components $Scope $TargetPath)
    $existing=ConvertFrom-AtaraxiaPromptComponentsJson (ConvertTo-Json -InputObject @($stored) -Depth 24 -Compress) $roleIds
    $converted=ConvertFrom-SillyTavernPromptPresetJson $json $roleIds
    if($converted.components.Count -eq 0){return [pscustomobject]@{status='empty';imported_count=0;component_count=$existing.Count;ignored_entries=@($converted.ignored_entries)}}
    $merged=ConvertFrom-AtaraxiaPromptComponentsJson (ConvertTo-Json -InputObject (@($existing)+@($converted.components)) -Depth 24 -Compress) $roleIds
    $edited=& $Dependencies.review @($merged) @($converted.ignored_entries) $Scope
    if($null -eq $edited){return [pscustomobject]@{status='cancelled';imported_count=0;component_count=$existing.Count;ignored_entries=@($converted.ignored_entries)}}
    if($edited -isnot [string]){throw 'Prompt preset import review must return a JSON string or null.'}
    $validated=ConvertFrom-AtaraxiaPromptComponentsJson $edited $roleIds
    $saved=& $Dependencies.save $Scope $TargetPath @($validated) $roleIds
    if($null -eq $saved -or $null -eq $saved.PSObject.Properties['component_count']){throw 'Prompt preset import save adapter returned an invalid result.'}
    return [pscustomobject]@{status='saved';imported_count=[int]$converted.components.Count;component_count=[int]$saved.component_count;ignored_entries=@($converted.ignored_entries)}
}

function Set-AtaraxiaPromptComponents([ValidateSet('project','session')][string]$Scope,[string]$Path,[object[]]$Components,[string[]]$AvailableRoleIds,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($Path)){throw 'Prompt component metadata path is required.'};if($AvailableRoleIds -isnot [array] -or $AvailableRoleIds.Count -eq 0){throw 'At least one available workflow role is required to validate prompt components.'}
    $config=[pscustomobject]@{available_workflow_role_ids=@($AvailableRoleIds);agent_prompt_components=@($Components)};foreach($roleId in $AvailableRoleIds){$null=Resolve-AgentPromptComponents $config ([string]$roleId)}
    if($Scope -eq 'project'){$metadataPath=Join-Path $Path 'project.json';if(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies){$metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies}else{$metadata=[pscustomobject][ordered]@{schema_version=1;artifact_type='project'}}}
    else{$metadataPath=Join-Path $Path 'session.json';if(-not(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies)){throw 'Session metadata was not found.'};$metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies}
    $metadata|Add-Member -NotePropertyName prompt_components -NotePropertyValue @($Components) -Force;Write-AtaraxiaJsonStoreFile $metadataPath $metadata $Dependencies 30
    return [pscustomobject]@{scope=$Scope;path=$metadataPath;component_count=@($Components).Count}
}

function Get-AtaraxiaPromptVersionMetadata([ValidateSet('project','session')][string]$Scope,[string]$Path,[object]$Dependencies) {
    if([string]::IsNullOrWhiteSpace($Path)){throw 'Prompt version target path is required.'};$file=if($Scope -eq 'project'){'project.json'}else{'session.json'};$metadataPath=Join-Path $Path $file
    if(-not(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies)){throw "Prompt version metadata was not found: $metadataPath"};return ,(Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies)
}

function Get-AtaraxiaPromptVersions([ValidateSet('project','session')][string]$Scope,[string]$Path,[object]$Dependencies=$null) {
    $metadata=Get-AtaraxiaPromptVersionMetadata $Scope $Path $Dependencies;$property=$metadata.PSObject.Properties['prompt_versions'];if($null -eq $property){return @()};if($property.Value -isnot [array] -or $property.Value.Count -gt 50){throw 'Prompt versions must be an array with at most 50 entries.'}
    $seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($version in $property.Value){if($version -isnot [pscustomobject] -or $null -eq $version.PSObject.Properties['name'] -or $version.name -isnot [string] -or [string]::IsNullOrWhiteSpace($version.name) -or $version.name.Length -gt 80){throw 'Prompt version has an invalid name.'};if($null -eq $version.PSObject.Properties['scope'] -or [string]$version.scope -cne $Scope){throw 'Prompt version scope does not match its owning project or session.'};if(-not $seen.Add([string]$version.name)){throw 'Prompt version names must be unique within their scope.'};if($null -eq $version.PSObject.Properties['common_prompt'] -or $version.common_prompt -isnot [string] -or $null -eq $version.PSObject.Properties['prompt_components'] -or $version.prompt_components -isnot [array] -or $version.prompt_components.Count -gt 64){throw 'Prompt version snapshot is malformed.'};Assert-AgentPlainText ([string]$version.common_prompt) 'Prompt version common prompt' -AllowMultiline
        foreach($component in $version.prompt_components){if($component -isnot [pscustomobject]){throw 'Prompt version component must be an object.'};foreach($field in @('id','name','content')){$fieldProperty=$component.PSObject.Properties[$field];if($null -eq $fieldProperty -or $fieldProperty.Value -isnot [string]){throw "Prompt version component $field must be a string."}};if($component.id -notmatch '^[A-Za-z][A-Za-z0-9._-]{0,63}$' -or [string]::IsNullOrWhiteSpace($component.name) -or $component.name.Length -gt 64 -or [string]::IsNullOrWhiteSpace($component.content) -or [Text.Encoding]::UTF8.GetByteCount($component.content) -gt 16384){throw 'Prompt version component content is invalid.'};$orderProperty=$component.PSObject.Properties['order'];$validOrder=$null -ne $orderProperty -and ($orderProperty.Value -is [int] -or $orderProperty.Value -is [long]) -and [long]$orderProperty.Value -ge 0 -and [long]$orderProperty.Value -le 1000000;if(-not $validOrder -or $null -eq $component.PSObject.Properties['enabled'] -or $component.enabled -isnot [bool] -or $null -eq $component.PSObject.Properties['roles'] -or $component.roles -isnot [array]){throw 'Prompt version component fields are malformed.'}}
    }
    return @($property.Value)
}

function Save-AtaraxiaPromptVersion([ValidateSet('project','session')][string]$Scope,[string]$Path,[string]$Name,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($Name) -or $Name.Length -gt 80 -or $Name -match '[\\/:*?"<>|]'){throw 'Prompt version name must be 1 to 80 characters and cannot contain path characters.'};$metadata=Get-AtaraxiaPromptVersionMetadata $Scope $Path $Dependencies;$versions=@(Get-AtaraxiaPromptVersions $Scope $Path $Dependencies)
    if(@($versions|Where-Object{[string]::Equals([string]$_.name,$Name.Trim(),[StringComparison]::OrdinalIgnoreCase)}).Count -gt 0){throw 'A prompt version with that name already exists.'};if($versions.Count -ge 50){throw 'Prompt version limit of 50 has been reached.'}
    $common=if($null -ne $metadata.PSObject.Properties['common_prompt']){[string]$metadata.common_prompt}else{''};$components=@();if($null -ne $metadata.PSObject.Properties['prompt_components']){if($metadata.prompt_components -isnot [array] -or $metadata.prompt_components.Count -gt 64){throw 'Current prompt components are malformed.'};$components=@($metadata.prompt_components)}
    $version=[pscustomobject][ordered]@{name=$Name.Trim();scope=$Scope;created_at=[DateTimeOffset]::UtcNow.ToString('o');common_prompt=$common;prompt_components=$components};$metadata|Add-Member -NotePropertyName prompt_versions -NotePropertyValue (@($versions)+@($version)) -Force;$metadataPath=Join-Path $Path $(if($Scope -eq 'project'){'project.json'}else{'session.json'});Write-AtaraxiaJsonStoreFile $metadataPath $metadata $Dependencies 40;return $version
}

function Restore-AtaraxiaPromptVersion([ValidateSet('project','session')][string]$Scope,[string]$Path,[string]$Name,[object]$Dependencies=$null) {
    $versions=@(Get-AtaraxiaPromptVersions $Scope $Path $Dependencies);$version=@($versions|Where-Object{[string]::Equals([string]$_.name,$Name,[StringComparison]::OrdinalIgnoreCase)}|Select-Object -First 1);if($version.Count -ne 1){throw 'Named prompt version was not found.'};$metadata=Get-AtaraxiaPromptVersionMetadata $Scope $Path $Dependencies
    $metadata|Add-Member -NotePropertyName common_prompt -NotePropertyValue ([string]$version[0].common_prompt) -Force;$metadata|Add-Member -NotePropertyName prompt_components -NotePropertyValue @($version[0].prompt_components) -Force;$metadataPath=Join-Path $Path $(if($Scope -eq 'project'){'project.json'}else{'session.json'});Write-AtaraxiaJsonStoreFile $metadataPath $metadata $Dependencies 40;return [pscustomobject]@{scope=$Scope;name=[string]$version[0].name;component_count=@($version[0].prompt_components).Count}
}
