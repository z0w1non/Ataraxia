[CmdletBinding()]
param([string]$ProjectRoot='')

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$version=$PSVersionTable.PSVersion
if($version.Major -ne 5 -or $version.Minor -ne 1 -or $PSVersionTable.PSEdition -ne 'Desktop'){throw "Windows PowerShell 5.1 is required; current host is $($version.ToString()) ($($PSVersionTable.PSEdition))."}
if([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT){throw 'Windows PowerShell 5.1 compatibility checks require Windows.'}

$rootPath=if([string]::IsNullOrWhiteSpace($ProjectRoot)){Split-Path -Parent $PSScriptRoot}else{$ProjectRoot}
$root=[IO.Path]::GetFullPath($rootPath)
$runner=Join-Path $PSScriptRoot 'run_tests.ps1'
$executable=Join-Path $root 'Ataraxia.exe'
if(-not(Test-Path -LiteralPath $executable -PathType Leaf)){throw 'Ataraxia.exe is missing; build the launcher before running compatibility checks.'}

Write-Output ("Windows PowerShell compatibility host: {0}" -f $version.ToString())
& $runner -NamePattern '^Text comparison aligns revisions and rejects excessive input$'

$temporaryRoot=[IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$ownerId=[guid]::NewGuid()
$testDataDirectory=Join-Path $temporaryRoot ('ataraxia-powershell-51-compat-'+$ownerId.ToString('N'))
$ownerMarker=Join-Path $testDataDirectory '.ataraxia-test-owner'
if(Test-Path -LiteralPath $testDataDirectory){throw "Compatibility test data path already exists: $testDataDirectory"}
$previousUserDataDirectory=$env:ATARAXIA_USER_DATA_DIRECTORY
$previousErrorLogPath=$env:ATARAXIA_ERROR_LOG_PATH
$previousPath=$env:PATH
$windowsPowerShellDirectory=Join-Path $env:WINDIR 'System32/WindowsPowerShell/v1.0'
$systemDirectory=Join-Path $env:WINDIR 'System32'
$process=$null
try{
    [IO.Directory]::CreateDirectory($testDataDirectory)|Out-Null
    [IO.File]::WriteAllText($ownerMarker,$ownerId.ToString('D'),[Text.UTF8Encoding]::new($false))
    $config=Get-Content -LiteralPath (Join-Path $root 'configs/config.defaults.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $settings=Get-Content -LiteralPath (Join-Path $root 'configs/koboldcpp-settings.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $settings.paths.executable=(Get-Process -Id $PID).Path
    $settings.paths.model_directory=$testDataDirectory
    $settings.paths.install_directory=$testDataDirectory
    $settingsPath=Join-Path $testDataDirectory 'koboldcpp-settings.json'
    $configPath=Join-Path $testDataDirectory 'config.json'
    $config.koboldcpp_settings_path=$settingsPath
    $config.role_contracts_path=Join-Path $root 'configs/role-contracts.json'
    $config.workflow_settings_path=Join-Path $root 'configs/workflow-settings.json'
    $config.agent_harness_path=Join-Path $root 'configs/agent-harness.json'
    $config.project_name='WindowsPowerShell51Compatibility'
    $config.resources_root='';$config.resources_user='default-user';$config.mcp_servers=@();$config.openapi_servers=@()
    [IO.File]::WriteAllText($settingsPath,($settings|ConvertTo-Json -Depth 60),[Text.UTF8Encoding]::new($false))
    [IO.File]::WriteAllText($configPath,($config|ConvertTo-Json -Depth 60),[Text.UTF8Encoding]::new($false))
    $env:ATARAXIA_USER_DATA_DIRECTORY=$testDataDirectory
    $env:ATARAXIA_ERROR_LOG_PATH=Join-Path $testDataDirectory 'logs/gui-startup.log'
    $env:PATH=$windowsPowerShellDirectory+[IO.Path]::PathSeparator+$systemDirectory
    $process=Start-Process -FilePath $executable -ArgumentList @('--startup-check-full','-ConfigPath',$configPath) -WorkingDirectory $root -WindowStyle Hidden -PassThru -Wait
}finally{
    $env:PATH=$previousPath
    if([string]::IsNullOrWhiteSpace($previousUserDataDirectory)){Remove-Item Env:ATARAXIA_USER_DATA_DIRECTORY -ErrorAction SilentlyContinue}else{$env:ATARAXIA_USER_DATA_DIRECTORY=$previousUserDataDirectory}
    if([string]::IsNullOrWhiteSpace($previousErrorLogPath)){Remove-Item Env:ATARAXIA_ERROR_LOG_PATH -ErrorAction SilentlyContinue}else{$env:ATARAXIA_ERROR_LOG_PATH=$previousErrorLogPath}
    if($null -ne $process -and -not $process.HasExited){throw "Compatibility test process is still running; retained: $testDataDirectory"}
    $resolvedTestData=[IO.Path]::GetFullPath($testDataDirectory)
    $owned=([IO.File]::Exists($ownerMarker) -and [IO.File]::ReadAllText($ownerMarker) -ceq $ownerId.ToString('D'))
    $isUnderTemporaryRoot=$resolvedTestData.StartsWith($temporaryRoot.TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)
    $isExpectedName=[IO.Path]::GetFileName($resolvedTestData) -ceq ('ataraxia-powershell-51-compat-'+$ownerId.ToString('N'))
    $hasReparsePoint=$false
    if([IO.Directory]::Exists($resolvedTestData)){$hasReparsePoint=@(Get-ChildItem -LiteralPath $resolvedTestData -Force -Recurse -ErrorAction Stop|Where-Object{($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0}).Count -gt 0}
    if(-not[IO.Directory]::Exists($resolvedTestData)){}elseif($owned -and $isUnderTemporaryRoot -and $isExpectedName -and -not $hasReparsePoint){Remove-Item -LiteralPath $resolvedTestData -Recurse -Force -ErrorAction Stop}else{throw "Compatibility test cleanup ownership check failed; retained: $resolvedTestData"}
}
if($null -eq $process -or $process.ExitCode -ne 0){$exitCode=if($null -eq $process){'not started'}else{[string]$process.ExitCode};throw ("Ataraxia.exe failed its Windows PowerShell 5.1 startup check (exit code: {0})." -f $exitCode)}
Write-Output 'PASS: Ataraxia.exe selected Windows PowerShell 5.1 and completed full startup initialization without showing a window.'

