[CmdletBinding()]
param(
    [string]$LogDirectory='',
    [string]$OutputPath='',
    [ValidateRange(1,3650)][int]$SinceDays=14
)

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'

if([string]::IsNullOrWhiteSpace($LogDirectory)){
    $root=[Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
    if([string]::IsNullOrWhiteSpace($root)){$root=[IO.Path]::GetTempPath()}
    $LogDirectory=Join-Path $root 'Ataraxia/logs'
}
$resolvedLogDirectory=[IO.Path]::GetFullPath($LogDirectory)
if(-not [IO.Directory]::Exists($resolvedLogDirectory)){throw "Ataraxia log directory was not found: $resolvedLogDirectory"}

$cutoff=[DateTime]::UtcNow.AddDays(-$SinceDays)
$allowedNames=@('gui-startup-*.log','gui-error-*.log','gui-workflow-debug.jsonl')
$files=[System.Collections.Generic.List[IO.FileInfo]]::new()
foreach($pattern in $allowedNames){
    foreach($file in Get-ChildItem -LiteralPath $resolvedLogDirectory -Filter $pattern -File -ErrorAction Stop){
        if(($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){continue}
        if($file.LastWriteTimeUtc -lt $cutoff){continue}
        if(-not $files.Exists([Predicate[IO.FileInfo]]{param($item)[string]::Equals($item.FullName,$file.FullName,[StringComparison]::OrdinalIgnoreCase)})){$files.Add($file)}
    }
}
$files.Sort([Comparison[IO.FileInfo]]{param($left,$right)$left.LastWriteTimeUtc.CompareTo($right.LastWriteTimeUtc)})
if($files.Count -eq 0){throw "No Ataraxia diagnostic logs were found within the last $SinceDays days: $resolvedLogDirectory"}

if([string]::IsNullOrWhiteSpace($OutputPath)){
    $name='ataraxia-diagnostics-'+[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ')+'-'+[guid]::NewGuid().ToString('N')+'.zip'
    $OutputPath=Join-Path $resolvedLogDirectory $name
}
$resolvedOutput=[IO.Path]::GetFullPath($OutputPath)
if(Test-Path -LiteralPath $resolvedOutput){throw "Diagnostic bundle output already exists: $resolvedOutput"}
foreach($file in $files){if([string]::Equals($file.FullName,$resolvedOutput,[StringComparison]::OrdinalIgnoreCase)){throw 'Diagnostic bundle output cannot replace an input log.'}}
$outputDirectory=Split-Path -Parent $resolvedOutput
if(-not [string]::IsNullOrWhiteSpace($outputDirectory)){[IO.Directory]::CreateDirectory($outputDirectory)|Out-Null}

Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=$null;$outputStream=$null;$ownsOutput=$false
try{
    $outputStream=[IO.File]::Open($resolvedOutput,[IO.FileMode]::CreateNew,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None);$ownsOutput=$true
    $archive=[IO.Compression.ZipArchive]::new($outputStream,[IO.Compression.ZipArchiveMode]::Create,$false);$outputStream=$null
    $manifest=[ordered]@{
        generated_utc=[DateTime]::UtcNow.ToString('o')
        powershell_version=$PSVersionTable.PSVersion.ToString()
        included_logs=@($files|ForEach-Object{[ordered]@{name=$_.Name;size_bytes=$_.Length;last_write_utc=$_.LastWriteTimeUtc.ToString('o');sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()}})
    }
    $manifestEntry=$archive.CreateEntry('diagnostics-manifest.json',[IO.Compression.CompressionLevel]::Optimal)
    $manifestStream=$manifestEntry.Open();$writer=[IO.StreamWriter]::new($manifestStream,[Text.UTF8Encoding]::new($false))
    try{$writer.Write((ConvertTo-Json -InputObject $manifest -Depth 8))}finally{$writer.Dispose()}
    foreach($file in $files){$null=[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$file.Name,[IO.Compression.CompressionLevel]::Optimal)}
}catch{
    if($null -ne $archive){$archive.Dispose();$archive=$null}
    if($null -ne $outputStream){$outputStream.Dispose();$outputStream=$null}
    if($ownsOutput -and (Test-Path -LiteralPath $resolvedOutput -PathType Leaf)){$partial=Get-Item -LiteralPath $resolvedOutput -Force;if(($partial.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0){Remove-Item -LiteralPath $resolvedOutput -Force -ErrorAction SilentlyContinue}}
    throw
}finally{if($null -ne $archive){$archive.Dispose()}}

Write-Output $resolvedOutput
