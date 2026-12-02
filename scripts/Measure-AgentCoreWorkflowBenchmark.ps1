[CmdletBinding()]
param(
    [string]$RepositoryRoot = (Split-Path -Parent $PSScriptRoot),
    [ValidateRange(0,100)][int]$MinimumAccuracyPercent = 100,
    [switch]$AsJson
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root=[IO.Path]::GetFullPath($RepositoryRoot)
. (Join-Path $root 'scripts/AgentCore.ps1')
$benchmarkPath=Join-Path $root 'tests/data/core-workflow-benchmark.json'
$benchmark=Read-AgentJsonFile $benchmarkPath
if([int]$benchmark.schema_version -ne 1 -or @($benchmark.cases).Count -lt 1){throw 'Core workflow benchmark has an unsupported schema or no cases.'}
$contracts=Import-RoleContracts ([pscustomobject]@{})
$task=Agent-NewTaskTemplate 'core-workflow-benchmark' $contracts
$results=[System.Collections.Generic.List[object]]::new()
foreach($case in @($benchmark.cases)){
    $task.goal=[string]$case.goal
    $actual=@(Get-AgentCoreExpectedWorkflowRoles $task)
    $hintProperty=$case.PSObject.Properties['hint_roles']
    $expectedHint=@(if($null -ne $hintProperty){$hintProperty.Value|ForEach-Object{[string]$_}}else{$case.expected_roles|ForEach-Object{[string]$_}})
    $taskRoles=@($case.expected_roles|ForEach-Object{[string]$_})
    $hintMode=if($expectedHint.Count -gt 0){'mechanically_hinted'}else{'delegated_to_core'}
    $matches=($actual.Count -eq $expectedHint.Count -and (($actual -join ',') -ceq ($expectedHint -join ',')))
    $results.Add([pscustomobject][ordered]@{id=[string]$case.id;split=[string]$case.split;language=[string]$case.language;intent=[string]$case.intent;hint_mode=$hintMode;expected_task_roles=$taskRoles;expected_hint_roles=$expectedHint;actual_hint_roles=$actual;matches=$matches})
}
function Get-BenchmarkRate([object[]]$Items,[string]$Group,[string]$Value){
    $groups=@($Items|Group-Object -Property $Group|Sort-Object Name)
    foreach($itemGroup in $groups){$count=@($itemGroup.Group).Count;$passed=@($itemGroup.Group|Where-Object matches).Count;[pscustomobject][ordered]@{group=$Value;name=[string]$itemGroup.Name;passed=$passed;total=$count;accuracy_percent=[Math]::Round(($passed*100.0)/$count,1)}}
}
$all=@($results.ToArray());$passed=@($all|Where-Object matches).Count;$total=$all.Count;$accuracy=[Math]::Round(($passed*100.0)/$total,1)
$delegated=@($all|Where-Object hint_mode -eq 'delegated_to_core')
$report=[pscustomobject][ordered]@{benchmark='core-workflow-v1';metric_scope='deterministic hint generation only; delegated cases require live Core evaluation';mechanical_hint_coverage=[pscustomobject]@{matched=$passed;total=$total;accuracy_percent=$accuracy};delegated_to_core=[pscustomobject]@{count=$delegated.Count;cases=@($delegated|ForEach-Object{[pscustomobject][ordered]@{id=$_.id;expected_task_roles=$_.expected_task_roles}})};by_split=@(Get-BenchmarkRate $all 'split' 'split');by_language=@(Get-BenchmarkRate $all 'language' 'language');by_intent=@(Get-BenchmarkRate $all 'intent' 'intent');mismatches=@($all|Where-Object{-not $_.matches})}
if($AsJson){$report|ConvertTo-Json -Depth 20;exit $(if($accuracy -lt $MinimumAccuracyPercent){1}else{0})}
Write-Output ("機械ヒント契約の一致率: {0}/{1} ({2}%)" -f $passed,$total,$accuracy)
Write-Output ("Core判断へ委譲する無ヒントケース: {0}" -f $delegated.Count)
foreach($group in $report.by_split){Write-Output ("分割 {0}: {1}/{2} ({3}%)" -f $group.name,$group.passed,$group.total,$group.accuracy_percent)}
foreach($group in $report.by_language){Write-Output ("言語 {0}: {1}/{2} ({3}%)" -f $group.name,$group.passed,$group.total,$group.accuracy_percent)}
foreach($group in $report.by_intent){Write-Output ("意図 {0}: {1}/{2} ({3}%)" -f $group.name,$group.passed,$group.total,$group.accuracy_percent)}
foreach($case in $report.mismatches){Write-Output ("不一致 {0}: 期待ヒント=[{1}] 実際=[{2}]" -f $case.id,($case.expected_hint_roles -join ' -> '),($case.actual_hint_roles -join ' -> '))}
if($accuracy -lt $MinimumAccuracyPercent){Write-Error ("機械ヒント契約の一致率 {0}% は必須の {1}% を下回っています。" -f $accuracy,$MinimumAccuracyPercent);exit 1}
