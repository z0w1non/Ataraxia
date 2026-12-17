$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'OwnedTestDirectory.ps1')

$owned = New-AtaraxiaOwnedTestDirectory
$marker = Join-Path $owned.Path '.ataraxia-test-owner'
try {
    [IO.File]::WriteAllText($marker, 'different-owner')
    $rejected = $false
    try { Remove-AtaraxiaOwnedTestDirectory $owned } catch { $rejected = $true }
    if (-not $rejected -or -not [IO.Directory]::Exists($owned.Path)) { throw 'Mismatched ownership was accepted.' }
    [IO.File]::WriteAllText($marker, $owned.OwnerId)
    $rejected = $false
    try { Remove-AtaraxiaOwnedTestDirectory $owned -Processes @([Diagnostics.Process]::GetCurrentProcess()) } catch { $rejected = $true }
    if (-not $rejected -or -not [IO.Directory]::Exists($owned.Path)) { throw 'An active process was accepted.' }
} finally {
    if ([IO.Directory]::Exists($owned.Path)) {
        [IO.File]::WriteAllText($marker, $owned.OwnerId)
        Remove-AtaraxiaOwnedTestDirectory $owned
    }
}
if ([IO.Directory]::Exists($owned.Path)) { throw 'Owned test directory was not removed.' }
