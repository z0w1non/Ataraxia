[CmdletBinding()]
param([string]$ProjectRoot=(Split-Path -Parent $PSScriptRoot))

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($ProjectRoot)
$executable=Join-Path $root 'Ataraxia.exe'
$source=Join-Path $root 'launcher/AtaraxiaLauncher.cs'
$manifestPath=Join-Path $root 'launcher/AtaraxiaLauncher.build.json'
if(-not (Test-Path -LiteralPath $executable -PathType Leaf)){throw 'Ataraxia.exe is missing; run tools/Build-Ataraxia.ps1 first.'}
if(-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)){throw 'Launcher build manifest is missing; rebuild Ataraxia.exe.'}
$manifest=Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8|ConvertFrom-Json -ErrorAction Stop
$sourceHash=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
$executableHash=(Get-FileHash -LiteralPath $executable -Algorithm SHA256).Hash.ToLowerInvariant()
if($manifest.launcher_source_sha256 -cne $sourceHash -or $manifest.executable_sha256 -cne $executableHash){throw 'Ataraxia.exe does not match its launcher source. Run tools/Build-Ataraxia.ps1.'}
$process=Start-Process -FilePath $executable -ArgumentList @('--startup-check-full') -WorkingDirectory $root -WindowStyle Hidden -PassThru -Wait
if($process.ExitCode -ne 0){throw ('Headless Ataraxia.exe full startup check failed with exit code {0}.' -f $process.ExitCode)}
Write-Output 'PASS: Ataraxia.exe launched PowerShell, initialized GUI configuration and session state, constructed required controls, and exited without showing a window or launching KoboldCpp.'
