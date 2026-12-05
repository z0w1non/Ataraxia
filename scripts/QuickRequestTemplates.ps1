Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'JsonFileStore.ps1')

function Assert-AtaraxiaQuickRequestTemplates([object[]]$Templates=@()) {
    if($Templates -isnot [array] -or $Templates.Count -gt 64){throw 'Project quick requests must be an array with at most 64 entries.'}
    $ids=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$items=[System.Collections.Generic.List[object]]::new()
    foreach($template in $Templates){
        if($template -isnot [System.Management.Automation.PSCustomObject]){throw 'Each quick request must be an object.'}
        foreach($field in @('id','name','request')){if($null -eq $template.PSObject.Properties[$field]){throw "Quick request is missing '$field'."}}
        $id=[string]$template.id;$name=[string]$template.name;$request=[string]$template.request
        if($id -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' -or -not $ids.Add($id)){throw 'Quick request IDs must be unique safe identifiers.'}
        if([string]::IsNullOrWhiteSpace($name) -or $name.Length -gt 64 -or $name -match '[\x00-\x1F\x7F]'){throw 'Quick request names must contain 1 to 64 visible characters.'}
        if([string]::IsNullOrWhiteSpace($request)){throw 'Quick request text must not be empty.'}
        try{$requestBytes=[Text.UTF8Encoding]::new($false,$true).GetByteCount($request)}catch{throw 'Quick request text contains invalid Unicode.'}
        if($requestBytes -gt 16384){throw 'Quick request text exceeds the 16 KiB limit.'}
        Assert-AgentPlainText $request 'Quick request text' -AllowMultiline
        $items.Add([pscustomobject][ordered]@{id=$id;name=$name.Trim();request=$request})|Out-Null
    }
    return ,@($items.ToArray())
}

function ConvertFrom-AtaraxiaQuickRequestTemplatesJson([string]$Json) {
    if($null -eq $Json -or [Text.Encoding]::UTF8.GetByteCount($Json) -gt 1048576){throw 'Project quick request JSON is empty or exceeds the 1 MiB limit.'}
    try{$document=ConvertFrom-AgentJsonText ('{"quick_requests":'+$Json+'}') 'Project quick request JSON' 1048590}catch{throw "Project quick request JSON is invalid: $($_.Exception.Message)"}
    if($document -isnot [pscustomobject] -or $null -eq $document.PSObject.Properties['quick_requests'] -or $document.quick_requests -isnot [array]){throw 'Project quick request JSON root must be an array.'}
    return ,(Assert-AtaraxiaQuickRequestTemplates @($document.quick_requests))
}

function Get-AtaraxiaProjectQuickRequestTemplates([string]$ProjectPath,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($ProjectPath) -or -not [IO.Path]::IsPathRooted($ProjectPath) -or -not(Test-AtaraxiaStorePath $ProjectPath 'Container' $Dependencies)){throw 'Quick requests require an existing project directory.'}
    $metadataPath=Join-Path $ProjectPath 'project.json';if(-not(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies)){return ,@()}
    $metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies 1048576;if($metadata -isnot [System.Management.Automation.PSCustomObject] -or [string]$metadata.artifact_type -cne 'project'){throw 'Project metadata is invalid for quick request loading.'}
    $property=$metadata.PSObject.Properties['quick_requests'];if($null -eq $property){return ,@()};if($property.Value -isnot [array]){throw 'Project quick_requests must be an array.'}
    return ,(Assert-AtaraxiaQuickRequestTemplates @($property.Value))
}

function Set-AtaraxiaProjectQuickRequestTemplates([string]$ProjectPath,[object[]]$Templates,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($ProjectPath) -or -not [IO.Path]::IsPathRooted($ProjectPath) -or -not(Test-AtaraxiaStorePath $ProjectPath 'Container' $Dependencies)){throw 'Quick requests require an existing project directory.'}
    $valid=Assert-AtaraxiaQuickRequestTemplates $Templates;$metadataPath=Join-Path $ProjectPath 'project.json'
    if(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies){$metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies 1048576;if($metadata -isnot [System.Management.Automation.PSCustomObject] -or [string]$metadata.artifact_type -cne 'project'){throw 'Project metadata is invalid for quick request saving.'}}
    else{$metadata=[pscustomobject][ordered]@{schema_version=1;artifact_type='project'}}
    $metadata|Add-Member -NotePropertyName quick_requests -NotePropertyValue @($valid) -Force;Write-AtaraxiaJsonStoreFile $metadataPath $metadata $Dependencies 20
    return ,@($valid)
}

function ConvertTo-AtaraxiaQuickRequestTemplateViewItems([object[]]$Templates=@()) {
    $valid=Assert-AtaraxiaQuickRequestTemplates $Templates;return ,@($valid|ForEach-Object{[pscustomobject][ordered]@{id=[string]$_.id;name=[string]$_.name}})
}
