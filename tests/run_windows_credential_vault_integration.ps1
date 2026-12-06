[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $projectRoot 'scripts/GuiMcp.ps1')
. (Join-Path $projectRoot 'scripts/GuiMcpCredentials.ps1')
. (Join-Path $projectRoot 'scripts/adapters/WindowsCredentialManagerAdapter.ps1')

$vault=New-AtaraxiaWindowsMcpCredentialVault
$server=[pscustomobject]@{id=('vault-test-'+[guid]::NewGuid().ToString('N'));name='Temporary Windows vault integration test';endpoint='https://credential-vault-test.invalid/mcp';enabled=$true}
$target=Get-AtaraxiaMcpCredentialTarget $server
$existing=Get-AtaraxiaMcpCredential $server $vault.read
if($null -ne $existing){throw 'The generated temporary credential target was unexpectedly occupied.'}
$existing=$null
$temporaryToken='Ataraxia-integration-'+[guid]::NewGuid().ToString('N')
$cleanupRequired=$true
try {
    $null=Set-AtaraxiaMcpCredential $server $temporaryToken $vault.write
    $readBack=Get-AtaraxiaMcpCredential $server $vault.read
    if($readBack -cne $temporaryToken){throw 'Windows Credential Manager returned a different temporary credential.'}
    $readBack=$null
    $null=Remove-AtaraxiaMcpCredential $server $vault.delete
    $cleanupRequired=$false
    if($null -ne (Get-AtaraxiaMcpCredential $server $vault.read)){throw 'Windows Credential Manager retained the temporary credential after removal.'}
    Write-Output 'PASS: Windows Credential Manager temporary write/read/delete round trip completed.'
} finally {
    if($cleanupRequired){
        try {
            & $vault.delete $target
            if($null -ne (& $vault.read $target)){throw 'The temporary credential still exists after cleanup.'}
        } catch {
            throw "Temporary credential cleanup could not be verified. Remove this exact Ataraxia test target manually if it exists: $target. $($_.Exception.Message)"
        }
    }
    $temporaryToken=$null;$readBack=$null
}
