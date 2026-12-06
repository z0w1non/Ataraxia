Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'JsonFileStore.ps1')

function Assert-AtaraxiaResponseRefinementTemplates([object[]]$Templates=@()) {
    if($Templates -isnot [array] -or $Templates.Count -gt 64){throw 'Response refinement templates must be an array with at most 64 entries.'}
    $ids=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$items=[Collections.Generic.List[object]]::new()
    foreach($template in $Templates){
        if($template -isnot [pscustomobject]){throw 'Each response refinement template must be an object.'};foreach($field in @('id','name','prompt')){if($null -eq $template.PSObject.Properties[$field]){throw "Response refinement template is missing '$field'."}}
        $id=[string]$template.id;$name=[string]$template.name;$prompt=[string]$template.prompt;if($id -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' -or -not $ids.Add($id)){throw 'Response refinement template IDs must be unique safe identifiers.'};if([string]::IsNullOrWhiteSpace($name) -or $name.Length -gt 64 -or $name -match '[\x00-\x1F\x7F]'){throw 'Response refinement template names must contain 1 to 64 visible characters.'};if([string]::IsNullOrWhiteSpace($prompt)){throw 'Response refinement prompt text must not be empty.'};try{$bytes=[Text.UTF8Encoding]::new($false,$true).GetByteCount($prompt)}catch{throw 'Response refinement prompt contains invalid Unicode.'};if($bytes -gt 16384){throw 'Response refinement prompt exceeds the 16 KiB limit.'};Assert-AgentPlainText $prompt 'Response refinement prompt' -AllowMultiline;$items.Add([pscustomobject][ordered]@{id=$id;name=$name.Trim();prompt=$prompt})|Out-Null
    }
    return ,@($items.ToArray())
}

function Resolve-AtaraxiaResponseRefinementPrompt([object[]]$Templates,[string]$TemplateId,[string]$CustomPrompt='') {
    $valid=Assert-AtaraxiaResponseRefinementTemplates $Templates
    if(-not [string]::IsNullOrWhiteSpace($TemplateId)){$matches=@($valid|Where-Object{[string]$_.id -ceq $TemplateId});if($matches.Count -ne 1){throw 'Selected response refinement template is unavailable.'};$selectedPrompt=if([string]::IsNullOrWhiteSpace($CustomPrompt)){[string]$matches[0].prompt}else{[string]$CustomPrompt};$validated=Assert-AtaraxiaResponseRefinementTemplates @([pscustomobject]@{id=[string]$matches[0].id;name=[string]$matches[0].name;prompt=$selectedPrompt});return [pscustomobject]@{template_id=[string]$matches[0].id;template_name=[string]$matches[0].name;prompt=[string]$validated[0].prompt}}
    if([string]::IsNullOrWhiteSpace($CustomPrompt)){throw 'A custom response refinement prompt is required when no template is selected.'};$custom=Assert-AtaraxiaResponseRefinementTemplates @([pscustomobject]@{id='custom';name='Custom';prompt=$CustomPrompt})
    return [pscustomobject]@{template_id='';template_name='';prompt=[string]$custom[0].prompt}
}

function Get-AtaraxiaProjectResponseRefinementTemplates([string]$ProjectPath,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($ProjectPath) -or -not [IO.Path]::IsPathRooted($ProjectPath) -or -not(Test-AtaraxiaStorePath $ProjectPath 'Container' $Dependencies)){throw 'Response refinement templates require an existing project directory.'};$metadataPath=Join-Path $ProjectPath 'project.json';if(-not(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies)){return ,@()};$metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies 1048576;if($metadata -isnot [pscustomobject] -or [string]$metadata.artifact_type -cne 'project'){throw 'Project metadata is invalid for response refinement templates.'};$property=$metadata.PSObject.Properties['response_refinements'];if($null -eq $property){return ,@()};if($property.Value -isnot [array]){throw 'Project response_refinements must be an array.'};return ,(Assert-AtaraxiaResponseRefinementTemplates @($property.Value))
}

function Set-AtaraxiaProjectResponseRefinementTemplates([string]$ProjectPath,[object[]]$Templates,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($ProjectPath) -or -not [IO.Path]::IsPathRooted($ProjectPath) -or -not(Test-AtaraxiaStorePath $ProjectPath 'Container' $Dependencies)){throw 'Response refinement templates require an existing project directory.'};$valid=Assert-AtaraxiaResponseRefinementTemplates $Templates;$metadataPath=Join-Path $ProjectPath 'project.json'
    if(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies){$metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies 1048576;if($metadata -isnot [pscustomobject] -or [string]$metadata.artifact_type -cne 'project'){throw 'Project metadata is invalid for response refinement template saving.'}}
    else{$metadata=[pscustomobject][ordered]@{schema_version=1;artifact_type='project'}}
    $metadata|Add-Member -NotePropertyName response_refinements -NotePropertyValue @($valid) -Force;Write-AtaraxiaJsonStoreFile $metadataPath $metadata $Dependencies 24;return ,@($valid)
}

function ConvertTo-AtaraxiaResponseRefinementTemplateViewItems([object[]]$Templates=@()) {
    $valid=Assert-AtaraxiaResponseRefinementTemplates $Templates;return ,@($valid|ForEach-Object{[pscustomobject][ordered]@{id=[string]$_.id;name=[string]$_.name}})
}
