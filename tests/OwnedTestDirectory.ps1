function Assert-AtaraxiaRealTestTempRoot {
    $current = [IO.DirectoryInfo]::new([IO.Path]::GetFullPath([IO.Path]::GetTempPath()))
    while ($null -ne $current) {
        if (-not $current.Exists -or ($current.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Test temporary root passes through a reparse point or missing directory.'
        }
        $current = $current.Parent
    }
}

function New-AtaraxiaOwnedTestDirectory {
    Assert-AtaraxiaRealTestTempRoot
    $ownerId = [guid]::NewGuid().ToString('N')
    $directory = Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-test-user-data-' + $ownerId)
    New-Item -ItemType Directory -Path $directory -ErrorAction Stop | Out-Null
    [IO.File]::WriteAllText((Join-Path $directory '.ataraxia-test-owner'), $ownerId)
    [pscustomobject]@{ Path = $directory; OwnerId = $ownerId }
}

function Remove-AtaraxiaOwnedTestDirectory {
    param([Parameter(Mandatory=$true)]$OwnedDirectory, [System.Diagnostics.Process[]]$Processes = @())
    $ownerId = [string]$OwnedDirectory.OwnerId
    Assert-AtaraxiaRealTestTempRoot
    $directory = [IO.Path]::GetFullPath([string]$OwnedDirectory.Path)
    $tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)
    if ($ownerId -cnotmatch '^[0-9a-f]{32}$' -or
        [IO.Path]::GetDirectoryName($directory) -ine $tempRoot -or
        [IO.Path]::GetFileName($directory) -cne ('ataraxia-test-user-data-' + $ownerId)) {
        throw 'Test directory ownership path does not match.'
    }
    foreach ($process in $Processes) {
        if (-not $process.HasExited) { throw 'Test process has not exited.' }
    }
    $rootItem = Get-Item -LiteralPath $directory -Force -ErrorAction Stop
    if (-not $rootItem.PSIsContainer -or ($rootItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Test directory is not a real directory.'
    }
    $marker = Join-Path $directory '.ataraxia-test-owner'
    $markerItem = Get-Item -LiteralPath $marker -Force -ErrorAction Stop
    if ($markerItem.PSIsContainer -or ($markerItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
        [IO.File]::ReadAllText($marker) -cne $ownerId) { throw 'Test directory owner marker does not match.' }
    $pending = New-Object 'System.Collections.Generic.Stack[string]'
    $pending.Push($directory)
    while ($pending.Count -gt 0) {
        $current = $pending.Pop()
        foreach ($item in @(Get-ChildItem -LiteralPath $current -Force -ErrorAction Stop)) {
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Test directory contains a reparse point.' }
            if ($item.PSIsContainer) { $pending.Push($item.FullName) }
        }
    }
    if ([IO.File]::ReadAllText($marker) -cne $ownerId) { throw 'Test directory owner marker changed.' }
    Remove-Item -LiteralPath $directory -Recurse -Force -ErrorAction Stop
}
