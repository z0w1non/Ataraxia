function Resolve-AtaraxiaIntentBenchmarkFilePath([string]$RepositoryRoot,[string]$FileName,[bool]$RequireExistingFile=$false){
    if([string]::IsNullOrWhiteSpace($RepositoryRoot) -or [string]::IsNullOrWhiteSpace($FileName)){throw 'Repository root and intent benchmark file name are required.'}
    if([IO.Path]::GetFileName($FileName) -cne $FileName -or [IO.Path]::GetExtension($FileName) -ine '.json'){throw 'IntentBenchmarkFile must be a JSON file name in tests/data.'}
    $root=[IO.Path]::GetFullPath($RepositoryRoot)
    $dataDirectory=[IO.Path]::GetFullPath((Join-Path $root 'tests/data'))
    $path=[IO.Path]::GetFullPath((Join-Path $dataDirectory $FileName))
    $prefix=$dataDirectory.TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
    if(-not $path.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)){throw 'Intent benchmark path escaped tests/data.'}
    if($RequireExistingFile -and -not(Test-Path -LiteralPath $path -PathType Leaf)){throw "Intent benchmark file was not found in tests/data: $FileName"}
    return $path
}