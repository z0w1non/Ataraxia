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
. (Join-Path $root 'scripts/AgentCoreWorkflowBenchmark.ps1')
$benchmark=Read-AgentJsonFile (Join-Path $root 'tests/data/core-workflow-benchmark.json')
$report=Measure-AtaraxiaCoreWorkflowBenchmark $benchmark
if($AsJson){$report|ConvertTo-Json -Depth 20;exit $(if($report.mechanical_hint_coverage.accuracy_percent -lt $MinimumAccuracyPercent){1}else{0})}
Write-Output ("機械ヒント契約の一致率: {0}/{1} ({2}%)" -f $report.mechanical_hint_coverage.matched,$report.mechanical_hint_coverage.total,$report.mechanical_hint_coverage.accuracy_percent)
Write-Output ("Core判断へ委譲する無ヒントケース: {0}" -f $report.delegated_to_core.count)
foreach($group in $report.by_split){Write-Output ("分割 {0}: {1}/{2} ({3}%)" -f $group.name,$group.passed,$group.total,$group.accuracy_percent)}
foreach($group in $report.by_language){Write-Output ("言語 {0}: {1}/{2} ({3}%)" -f $group.name,$group.passed,$group.total,$group.accuracy_percent)}
foreach($group in $report.by_intent){Write-Output ("意図 {0}: {1}/{2} ({3}%)" -f $group.name,$group.passed,$group.total,$group.accuracy_percent)}
foreach($case in $report.mismatches){Write-Output ("不一致 {0}: 期待ヒント=[{1}] 実際=[{2}]" -f $case.id,($case.expected_hint_roles -join ' -> '),($case.actual_hint_roles -join ' -> '))}
if($report.mechanical_hint_coverage.accuracy_percent -lt $MinimumAccuracyPercent){Write-Error ("機械ヒント契約の一致率 {0}% は必須の {1}% を下回っています。" -f $report.mechanical_hint_coverage.accuracy_percent,$MinimumAccuracyPercent);exit 1}