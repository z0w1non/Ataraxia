function Get-AtaraxiaBenchmarkRate([object[]]$Items,[string]$Group,[string]$Value){
    $groups=@($Items|Group-Object -Property $Group|Sort-Object Name)
    foreach($itemGroup in $groups){$count=@($itemGroup.Group).Count;$passed=@($itemGroup.Group|Where-Object matches).Count;[pscustomobject][ordered]@{group=$Value;name=[string]$itemGroup.Name;passed=$passed;total=$count;accuracy_percent=[Math]::Round(($passed*100.0)/$count,1)}}
}

function Measure-AtaraxiaCoreWorkflowBenchmark([object]$Benchmark){
    if($null -eq $Benchmark -or [int]$Benchmark.schema_version -ne 1 -or @($Benchmark.cases).Count -lt 1){throw 'Core workflow benchmark has an unsupported schema or no cases.'}
    foreach($required in @('Import-RoleContracts','Agent-NewTaskTemplate','Get-AgentCoreExpectedWorkflowRoles')){if(-not(Get-Command $required -ErrorAction SilentlyContinue)){throw "Required Core benchmark dependency is not loaded: $required"}}
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'core-workflow-benchmark' $contracts
    $results=[System.Collections.Generic.List[object]]::new()
    foreach($case in @($Benchmark.cases)){
        $task.goal=[string]$case.goal
        $actual=@(Get-AgentCoreExpectedWorkflowRoles $task)
        $hintProperty=$case.PSObject.Properties['hint_roles']
        $expectedHint=@(if($null -ne $hintProperty){$hintProperty.Value|ForEach-Object{[string]$_}}else{$case.expected_roles|ForEach-Object{[string]$_}})
        $taskRoles=@($case.expected_roles|ForEach-Object{[string]$_})
        $hintMode=if($expectedHint.Count -gt 0){'mechanically_hinted'}else{'delegated_to_core'}
        $matches=($actual.Count -eq $expectedHint.Count -and (($actual -join ',') -ceq ($expectedHint -join ',')))
        $results.Add([pscustomobject][ordered]@{id=[string]$case.id;split=[string]$case.split;language=[string]$case.language;intent=[string]$case.intent;hint_mode=$hintMode;expected_task_roles=$taskRoles;expected_hint_roles=$expectedHint;actual_hint_roles=$actual;matches=$matches})
    }
    $all=@($results.ToArray());$passed=@($all|Where-Object matches).Count;$total=$all.Count;$accuracy=[Math]::Round(($passed*100.0)/$total,1)
    $delegated=@($all|Where-Object hint_mode -eq 'delegated_to_core')
    return [pscustomobject][ordered]@{benchmark='core-workflow-v1';metric_scope='deterministic hint generation only; delegated cases require live Core evaluation';mechanical_hint_coverage=[pscustomobject]@{matched=$passed;total=$total;accuracy_percent=$accuracy};delegated_to_core=[pscustomobject]@{count=$delegated.Count;cases=@($delegated|ForEach-Object{[pscustomobject][ordered]@{id=$_.id;expected_task_roles=$_.expected_task_roles}})};by_split=@(Get-AtaraxiaBenchmarkRate $all 'split' 'split');by_language=@(Get-AtaraxiaBenchmarkRate $all 'language' 'language');by_intent=@(Get-AtaraxiaBenchmarkRate $all 'intent' 'intent');mismatches=@($all|Where-Object{-not $_.matches})}
}