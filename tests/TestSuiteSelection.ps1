function Resolve-AtaraxiaTestSuiteSelection {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory=$true)][object]$Catalog,
        [Parameter(Mandatory=$true)][string]$RepositoryRoot,
        [string[]]$Suite=@(),
        [string[]]$ChangedPath=@()
    )
    $root=[IO.Path]::GetFullPath($RepositoryRoot).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    if(-not [IO.Directory]::Exists($root)){throw "Repository root does not exist: $root"}
    $definitions=@($Catalog.suites)
    $known=@($definitions|ForEach-Object{$_.id})
    if(-not $Suite){$Suite=@()}
    $unknown=@($Suite|Where-Object{$_ -notin $known})
    if($unknown.Count -gt 0){throw "Unknown suite identifier: $($unknown -join ', ')"}
    if(('all' -in $Suite) -and $Suite.Count -gt 1){throw "Suite 'all' cannot be combined with focused suites."}
    if(-not $ChangedPath -or $ChangedPath.Count -eq 0){if(-not $Suite -or $Suite.Count -eq 0){return @('all')};return @($Suite)}
    $rootPrefix=$root+[IO.Path]::DirectorySeparatorChar
    $normalizedPaths=@()
    foreach($candidate in $ChangedPath){
        if([string]::IsNullOrWhiteSpace($candidate)){throw 'Changed paths cannot be empty.'}
        $candidate=$candidate.Trim().Replace([char]'/',[IO.Path]::DirectorySeparatorChar)
        $full=if([IO.Path]::IsPathRooted($candidate)){[IO.Path]::GetFullPath($candidate)}else{[IO.Path]::GetFullPath((Join-Path $root $candidate))}
        if(-not $full.StartsWith($rootPrefix,[StringComparison]::OrdinalIgnoreCase)){throw "Changed path is outside the repository: $candidate"}
        $normalizedPaths+=($full.Substring($rootPrefix.Length).Replace('\','/').TrimEnd('/'))
    }
    $fullSuiteDefinition=@($definitions|Where-Object{$_.id -eq 'all'}|Select-Object -First 1)
    foreach($changed in $normalizedPaths){foreach($dependency in @($fullSuiteDefinition[0].source_paths)){$source=([string]$dependency).Replace('\','/').Trim('/');if($source -eq $changed -or $changed.StartsWith($source+'/',[StringComparison]::OrdinalIgnoreCase) -or $source.StartsWith($changed+'/',[StringComparison]::OrdinalIgnoreCase)){if($Suite.Count -gt 0 -and 'all' -notin $Suite){return @($Suite)};return @('all')}}}
    $derived=[Collections.Generic.List[string]]::new()
    $unmapped=[Collections.Generic.List[string]]::new()
    foreach($changed in $normalizedPaths){
        $matched=$false
        foreach($definition in $definitions){
            if($definition.id -eq 'all'){continue}
            foreach($dependency in @($definition.source_paths)){
                $source=([string]$dependency).Replace('\','/').Trim('/')
                if($source -eq $changed -or $changed.StartsWith($source+'/',[StringComparison]::OrdinalIgnoreCase) -or $source.StartsWith($changed+'/',[StringComparison]::OrdinalIgnoreCase)){$matched=$true;if(-not $derived.Contains([string]$definition.id)){$derived.Add([string]$definition.id)}}
            }
        }
        if(-not $matched){$unmapped.Add($changed)}
    }
    if($unmapped.Count -gt 0){throw "No focused suite declares a dependency on changed path(s): $($unmapped -join ', ')"}
    if($Suite.Count -gt 0 -and 'all' -notin $Suite){$derived=@($derived|Where-Object{$_ -in $Suite})}
    if(@($derived).Count -eq 0){throw 'The explicit suite filter does not intersect with suites affected by the changed paths.'}
    return @($derived|Sort-Object -Unique)
}
