Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'JsonFileStore.ps1')

function Get-AtaraxiaUserPersonalMemoryCatalogPath([string]$DataDirectory='') {
    if([string]::IsNullOrWhiteSpace($DataDirectory)){$DataDirectory=[string]$env:ATARAXIA_USER_DATA_DIRECTORY}
    if([string]::IsNullOrWhiteSpace($DataDirectory)){$DataDirectory=Join-Path ([Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)) 'Ataraxia'}
    return [IO.Path]::GetFullPath((Join-Path $DataDirectory 'personal-memories.json'))
}

function Assert-AtaraxiaPersonalMemory([object]$Entry) {
    if($Entry -isnot [System.Management.Automation.PSCustomObject]){throw 'Personal memory must be a JSON object.'}
    foreach($name in @('id','type','path','text')){if($null -eq $Entry.PSObject.Properties[$name]){throw "Personal memory is missing '$name'."}}
    $id=[string]$Entry.id;$type=[string]$Entry.type;$path=[string]$Entry.path;$memoryText=[string]$Entry.text
    if($id -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'){throw 'Personal memory ID must contain 1 to 64 safe ASCII characters.'}
    if($type -notin @('user','context')){throw "Personal memory type '$type' is not supported."}
    if($path.Length -gt 256 -or $path -match '[\x00-\x1F\x7F]' -or ($path.Length -gt 0 -and ($path.StartsWith('/') -or $path.EndsWith('/') -or @($path.Split('/')|Where-Object{$_ -in @('','.','..')}).Count -gt 0))){throw 'Personal memory path is invalid or exceeds 256 characters.'}
    if(-not [string]::IsNullOrWhiteSpace($path)) { foreach($segment in $path.Split('/')){if($segment.Length -gt 64){throw 'Personal memory path segments cannot exceed 64 characters.'}} }
    $textBytes=0;try{$textBytes=[Text.UTF8Encoding]::new($false,$true).GetByteCount($memoryText)}catch{throw 'Personal memory text contains invalid Unicode.'}
    if([string]::IsNullOrWhiteSpace($memoryText) -or $textBytes -gt 8192 -or $memoryText -match '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]'){throw 'Personal memory text must contain visible UTF-8 text up to 8 KiB.'}
    Assert-AgentPlainText $memoryText 'Personal memory text' -AllowMultiline
    return [pscustomobject][ordered]@{id=$id;type=$type;path=$path.Trim('/');text=$memoryText.Trim()}
}

function New-AtaraxiaPersonalMemoryCatalog([object[]]$Entries=@()) {
    return Assert-AtaraxiaPersonalMemoryCatalog ([pscustomobject][ordered]@{schema_version=1;entries=@($Entries)})
}

function Assert-AtaraxiaPersonalMemoryCatalog([object]$Catalog) {
    if($Catalog -isnot [System.Management.Automation.PSCustomObject] -or $null -eq $Catalog.PSObject.Properties['schema_version'] -or [int]$Catalog.schema_version -ne 1 -or $null -eq $Catalog.PSObject.Properties['entries'] -or $Catalog.entries -isnot [array]){throw 'Personal memory catalog has an unsupported or invalid structure.'}
    if($Catalog.entries.Count -gt 256){throw 'Personal memory catalog cannot contain more than 256 entries.'}
    $seen=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$entries=[System.Collections.Generic.List[object]]::new()
    foreach($source in @($Catalog.entries)){$entry=Assert-AtaraxiaPersonalMemory $source;if(-not $seen.Add($entry.id)){throw "Personal memory ID is duplicated: $($entry.id)"};$entries.Add($entry)}
    return [pscustomobject][ordered]@{schema_version=1;entries=@($entries.ToArray())}
}

function ConvertFrom-AtaraxiaPersonalMemoryCatalogJson([string]$Json) {
    if([string]::IsNullOrWhiteSpace($Json) -or [Text.Encoding]::UTF8.GetByteCount($Json) -gt 2097152){throw 'Personal memory catalog JSON is empty or exceeds the 2 MiB limit.'}
    try{$catalog=ConvertFrom-AgentJsonText $Json 'Personal memory catalog JSON' 2097152}catch{throw "Personal memory catalog JSON is invalid: $($_.Exception.Message)"}
    return Assert-AtaraxiaPersonalMemoryCatalog $catalog
}

function Find-AtaraxiaPersonalMemory([object]$Catalog,[string]$Query='',[string]$Path='',[string]$Type='') {
    $validated=Assert-AtaraxiaPersonalMemoryCatalog $Catalog
    if($Query.Length -gt 256 -or $Path.Length -gt 256){throw 'Personal memory search query or path exceeds 256 characters.'}
    if(-not [string]::IsNullOrWhiteSpace($Type) -and $Type -notin @('user','context')){throw 'Personal memory search type is invalid.'}
    $terms=@([regex]::Split($Query.Trim(),'\s+')|Where-Object{-not [string]::IsNullOrWhiteSpace($_)})
    $results=[System.Collections.Generic.List[object]]::new()
    foreach($entry in $validated.entries){
        if(-not [string]::IsNullOrWhiteSpace($Type) -and $entry.type -cne $Type){continue}
        if(-not [string]::IsNullOrWhiteSpace($Path) -and $entry.path -cne $Path -and -not $entry.path.StartsWith($Path.TrimEnd('/')+'/',[StringComparison]::OrdinalIgnoreCase)){continue}
        $haystack=$entry.path+"`n"+$entry.text;$matchesAll=$true
        foreach($term in $terms){if($haystack.IndexOf($term,[StringComparison]::OrdinalIgnoreCase) -lt 0){$matchesAll=$false;break}}
        if($matchesAll){$results.Add($entry)}
    }
    return @($results.ToArray()|Sort-Object -Property path,id)
}

function Set-AtaraxiaPersonalMemory([object]$Catalog,[object]$Entry) {
    $validated=Assert-AtaraxiaPersonalMemoryCatalog $Catalog;$memory=Assert-AtaraxiaPersonalMemory $Entry;$entries=[System.Collections.Generic.List[object]]::new();$replaced=$false
    foreach($current in $validated.entries){if([string]$current.id -ceq $memory.id){$entries.Add($memory);$replaced=$true}else{$entries.Add($current)}}
    if(-not $replaced){if($entries.Count -ge 256){throw 'Personal memory catalog cannot contain more than 256 entries.'};$entries.Add($memory)}
    return New-AtaraxiaPersonalMemoryCatalog $entries.ToArray()
}

function Remove-AtaraxiaPersonalMemory([object]$Catalog,[string]$Id) {
    $validated=Assert-AtaraxiaPersonalMemoryCatalog $Catalog;if($Id -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'){throw 'Personal memory ID is invalid.'}
    $entries=@($validated.entries|Where-Object{[string]$_.id -cne $Id});if($entries.Count -eq $validated.entries.Count){return [pscustomobject]@{catalog=$validated;removed=$false}}
    return [pscustomobject]@{catalog=(New-AtaraxiaPersonalMemoryCatalog $entries);removed=$true}
}

function Save-AtaraxiaPersonalMemoryCatalog([object]$Catalog,[string]$Path,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($Path)){throw 'Personal memory catalog path is required.'}
    $validated=Assert-AtaraxiaPersonalMemoryCatalog $Catalog;Write-AtaraxiaJsonStoreFile $Path $validated $Dependencies 12;return $validated
}

function Format-AtaraxiaPersonalMemoryForComposer([object]$Entry) {
    $memory=Assert-AtaraxiaPersonalMemory $Entry;$label=if([string]::IsNullOrWhiteSpace($memory.path)){$memory.type}else{$memory.type+' / '+$memory.path}
    return ('[Personal memory: {0}]{1}{2}' -f $label,[Environment]::NewLine,$memory.text)
}

function Invoke-AtaraxiaPersonalMemoryManagement([object]$Ports) {
    foreach($name in @('load','edit','save')){if($null -eq $Ports -or $Ports.PSObject.Properties[$name].Value -isnot [scriptblock]){throw "Personal memory management requires '$name' port."}}
    $catalog=Assert-AtaraxiaPersonalMemoryCatalog (& $Ports.load);$initial=ConvertTo-Json -InputObject $catalog -Depth 12;$reviewed=& $Ports.edit $initial
    if($null -eq $reviewed){return [pscustomobject]@{status='cancelled';catalog=$catalog}}
    $validated=ConvertFrom-AtaraxiaPersonalMemoryCatalogJson ([string]$reviewed);$saved=& $Ports.save $validated
    return [pscustomobject]@{status='saved';catalog=(Assert-AtaraxiaPersonalMemoryCatalog $saved)}
}

function Invoke-AtaraxiaPersonalMemoryInsertion([object]$Ports) {
    foreach($name in @('load','choose','insert')){if($null -eq $Ports -or $Ports.PSObject.Properties[$name].Value -isnot [scriptblock]){throw "Personal memory insertion requires '$name' port."}}
    $catalog=Assert-AtaraxiaPersonalMemoryCatalog (& $Ports.load);if($catalog.entries.Count -eq 0){return [pscustomobject]@{status='empty'}}
    $selectedId=& $Ports.choose @($catalog.entries);if($null -eq $selectedId -or [string]::IsNullOrWhiteSpace([string]$selectedId)){return [pscustomobject]@{status='cancelled'}}
    $matches=@($catalog.entries|Where-Object{[string]$_.id -ceq [string]$selectedId});if($matches.Count -ne 1){throw 'Selected personal memory no longer exists in the catalog.'}
    $content=Format-AtaraxiaPersonalMemoryForComposer $matches[0];& $Ports.insert $content
    return [pscustomobject]@{status='inserted';id=[string]$matches[0].id;type=[string]$matches[0].type;path=[string]$matches[0].path}
}
