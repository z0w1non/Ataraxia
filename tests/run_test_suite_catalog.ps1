[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$catalogPath=Join-Path $PSScriptRoot 'test-suites.json'
if(-not (Test-Path -LiteralPath $catalogPath -PathType Leaf)){throw 'Test suite catalog is required.'}
$catalog=Get-Content -LiteralPath $catalogPath -Raw -Encoding UTF8|ConvertFrom-Json
$definitions=@($catalog.suites|Where-Object{$_.id -ne 'all'})
if($definitions.Count -lt 5){throw 'Expected focused suites for distinct change areas.'}
foreach($suite in $catalog.suites){if(@($suite.source_paths).Count -eq 0){throw "Suite '$($suite.id)' must declare source dependencies."};foreach($path in $suite.source_paths){if(-not (Test-Path -LiteralPath (Join-Path $root ([string]$path)))){throw "Suite '$($suite.id)' references a missing dependency path '$path'."}}}
foreach($suite in $definitions){if(@($suite.patterns).Count -eq 0){throw "Suite '$($suite.id)' must declare test-name patterns."}}
$allCases=Select-String -Path (Join-Path $PSScriptRoot 'run_tests.ps1') -Pattern "Test-Case\s+'([^']+)'"|ForEach-Object{$_.Matches[0].Groups[1].Value}
$unmapped=@($allCases|Where-Object{$case=$_; -not @($definitions|Where-Object{$suite=$_; @($suite.patterns|Where-Object{$case -match $_}).Count -gt 0}).Count})
if($unmapped.Count -gt 0){throw "Unclassified test cases: $($unmapped -join '; ')"}
foreach($expected in @(@('local-model','KoboldCpp connection profiles'),@('workflow','Core schema'),@('conversation','Conversation store'),@('presentation','GUI themes'),@('workspace','Workspace root'))){
    $suite=$definitions|Where-Object id -eq $expected[0]
    if(-not $suite -or -not @($allCases|Where-Object{$case=$_; @($suite.patterns|Where-Object{$case -match $_}).Count -gt 0 -and $case.Contains($expected[1])}).Count){throw "Suite '$($expected[0])' does not select its representative test '$($expected[1])'."}
}
. (Join-Path $PSScriptRoot 'TestSuiteSelection.ps1')
$runnerChange=Resolve-AtaraxiaTestSuiteSelection -Catalog $catalog -RepositoryRoot $root -ChangedPath @('tests/run_tests.ps1')
if(($runnerChange -join ',') -cne 'all'){throw 'A change to the shared test runner must select the full suite.'}
$conversation=Resolve-AtaraxiaTestSuiteSelection -Catalog $catalog -RepositoryRoot $root -ChangedPath @('scripts/ConversationStore.ps1')
if(($conversation -join ',') -cne 'conversation'){throw 'A conversation store change did not select only the conversation suite.'}
$guiAndConversation=Resolve-AtaraxiaTestSuiteSelection -Catalog $catalog -RepositoryRoot $root -ChangedPath @('scripts/ConversationStore.ps1','scripts/presentation/AtaraxiaWindow.xaml')
if('conversation' -notin $guiAndConversation -or 'presentation' -notin $guiAndConversation){throw 'Changes in two dependency areas did not select both affected suites.'}
$focused=Resolve-AtaraxiaTestSuiteSelection -Catalog $catalog -RepositoryRoot $root -Suite @('conversation') -ChangedPath @('scripts/ConversationStore.ps1')
if(($focused -join ',') -cne 'conversation'){throw 'An explicit suite filter did not intersect with the dependency-derived suites.'}
$directory=Resolve-AtaraxiaTestSuiteSelection -Catalog $catalog -RepositoryRoot $root -ChangedPath @('scripts/adapters')
if('presentation' -notin $directory){throw 'A directory change did not resolve dependencies declared beneath that directory.'}
$conflictingFilterRejected=$false;try{$null=Resolve-AtaraxiaTestSuiteSelection -Catalog $catalog -RepositoryRoot $root -Suite @('workflow') -ChangedPath @('scripts/ConversationStore.ps1')}catch{$conflictingFilterRejected=$true}
if(-not $conflictingFilterRejected){throw 'A suite filter disjoint from the dependency graph was silently accepted.'}
$unmappedRejected=$false;try{$null=Resolve-AtaraxiaTestSuiteSelection -Catalog $catalog -RepositoryRoot $root -ChangedPath @('scripts/unmapped-source.ps1')}catch{$unmappedRejected=$true}
if(-not $unmappedRejected){throw 'A code path without declared test dependencies was silently accepted.'}
$outsideRejected=$false;try{$null=Resolve-AtaraxiaTestSuiteSelection -Catalog $catalog -RepositoryRoot $root -ChangedPath @('..\\outside.ps1')}catch{$outsideRejected=$true}
if(-not $outsideRejected){throw 'A changed path outside the repository was accepted.'}
Write-Output "PASS: $($definitions.Count) focused suites classify $($allCases.Count) cases and resolve code dependencies."