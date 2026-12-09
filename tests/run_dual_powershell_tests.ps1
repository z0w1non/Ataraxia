[CmdletBinding()]
param([switch]$GuiIntegration)

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
if($PSVersionTable.PSEdition -ne 'Core' -or $PSVersionTable.PSVersion.Major -lt 7){throw 'Start this test entry point with PowerShell 7 (pwsh.exe).'}

$projectRoot=Split-Path -Parent $PSScriptRoot
$testRunner=Join-Path $PSScriptRoot 'run_tests.ps1'
$windowsCompatibilityRunner=Join-Path $PSScriptRoot 'run_windows_powershell_51_compatibility.ps1'
$powerShell7=(Get-Process -Id $PID).Path
$powerShell7Arguments=@('-NoLogo','-NoProfile','-File',$testRunner)
if($GuiIntegration){$powerShell7Arguments+=('-GuiIntegration')}

Write-Output ("Running the complete suite with PowerShell {0}." -f $PSVersionTable.PSVersion.ToString())
& $powerShell7 @powerShell7Arguments
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}

$windowsPowerShell51=Join-Path $env:WINDIR 'System32/WindowsPowerShell/v1.0/powershell.exe'
if(-not(Test-Path -LiteralPath $windowsPowerShell51 -PathType Leaf)){throw "Windows PowerShell 5.1 was not found: $windowsPowerShell51"}
Write-Output 'Running the focused compatibility and full-startup checks with Windows PowerShell 5.1.'
& $windowsPowerShell51 -NoLogo -NoProfile -ExecutionPolicy Bypass -File $windowsCompatibilityRunner -ProjectRoot $projectRoot
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
Write-Output 'PASS: PowerShell 7 full suite and Windows PowerShell 5.1 compatibility lane both passed.'
