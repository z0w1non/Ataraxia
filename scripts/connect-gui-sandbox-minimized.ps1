param([Parameter(Mandatory = $true)][string]$SandboxId)

$ErrorActionPreference = 'Stop'
if ($SandboxId -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') {
  throw 'Sandboxの識別子が不正です。'
}
Add-Type -Path (Join-Path $PSScriptRoot 'gui-sandbox-window.cs')
$executable = (Get-Command wsb.exe -ErrorAction Stop).Source
[AtaraxiaSandboxWindow]::ConnectMinimized($executable, $SandboxId)
