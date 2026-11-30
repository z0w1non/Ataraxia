 [CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$RepositoryRoot,[switch]$ThinkingEnabled,[switch]$FileTask,[switch]$IntentMatrix,[string]$IntentCase='')
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($RepositoryRoot)
. (Join-Path $root 'scripts/KoboldCppSettings.ps1')
. (Join-Path $root 'scripts/AgentCore.ps1')
$settings=Get-Content (Join-Path $root 'configs/koboldcpp-settings.json') -Raw -Encoding UTF8|ConvertFrom-Json
$exe=Join-Path $root $settings.paths.executable
$model=Join-Path (Join-Path $root $settings.paths.model_directory) $settings.paths.model_file
$endpoint="http://$($settings.server.host):$($settings.server.port)"
if(-not(Test-Path $exe) -or -not(Test-Path $model)){throw 'Configured KoboldCpp executable/model is missing.'}
if(Get-NetTCPConnection -LocalPort ([int]$settings.server.port) -State Listen -ErrorAction SilentlyContinue){throw 'Configured port is occupied; refusing to control an unknown process.'}
$session=Join-Path (Join-Path $root 'runtime/koboldcpp') ('e2e-'+[guid]::NewGuid().ToString('N'))
$taskDirectory=Join-Path (Join-Path $root 'projects') ('Ataraxia-e2e-'+[guid]::NewGuid().ToString('N'))
$taskPath=Join-Path $taskDirectory 'task.json'
$stdout=Join-Path $session 'stdout.log';$stderr=Join-Path $session 'stderr.log'
$process=$null;$originalTemp=$env:TEMP;$originalTmp=$env:TMP;$completed=$false
try {
    $workspace=Join-Path $session 'workspace'
    New-Item -ItemType Directory -Path $session,$taskDirectory,$workspace -Force|Out-Null
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'core-live-validation' $contracts
    if($FileTask){
        $task.goal='Create answer.txt in the working directory with exactly the text 4, independently verify its contents, and report exactly what the file contains.'
        $task.context='Isolated live-model workflow check in an empty, disposable workspace.'
        $task.constraints=@('The final user-facing answer must be in Japanese.','Create only answer.txt with exactly the single character 4 and no newline.','Use the validated file_changes interface; do not use command IDs or external commands to create files.','Use the minimum sufficient workflow and independently verify the file content before reporting completion.','State in the final answer that the verified content is 4.')
    }else{
        $task.goal='What is 2 + 2? Give a brief direct answer.'
        $task.context='Isolated live-model check. No file changes or external commands are requested.'
        $task.constraints=@('Answer in Japanese.','Use the minimum sufficient workflow.','Do not modify files or run commands.')
    }
    $task.working_directory=$workspace
    [IO.File]::WriteAllText($taskPath,(ConvertTo-Json -InputObject $task -Depth 100),[Text.UTF8Encoding]::new($false))
    $settings.thinking_enabled=$ThinkingEnabled.IsPresent
    $settingsPath=Join-Path $session 'settings.json'
    [IO.File]::WriteAllText($settingsPath,(ConvertTo-Json -InputObject $settings -Depth 60),[Text.UTF8Encoding]::new($false))
    $config=Get-Content (Join-Path $root 'configs/config.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $harnessPath=Join-Path $session 'agent-harness.json'
    $harness=Get-Content (Join-Path $root 'configs/agent-harness.json') -Raw -Encoding UTF8|ConvertFrom-Json
    if($FileTask){$harness.allowed_commands=@()}
    [IO.File]::WriteAllText($harnessPath,(ConvertTo-Json -InputObject $harness -Depth 40),[Text.UTF8Encoding]::new($false))
    foreach($item in @(@('koboldcpp_settings_path',$settingsPath),@('role_contracts_path',(Join-Path $root 'configs/role-contracts.json')),@('workflow_settings_path',(Join-Path $root 'configs/workflow-settings.json')),@('agent_harness_path',$harnessPath),@('resources_root',$root),@('resources_user','default-user'))){$config|Add-Member -NotePropertyName $item[0] -NotePropertyValue $item[1] -Force}
    $configPath=Join-Path $session 'config.json'
    [IO.File]::WriteAllText($configPath,(ConvertTo-Json -InputObject $config -Depth 60),[Text.UTF8Encoding]::new($false))
    $args=@(Get-KoboldCppLaunchArguments $settings $model)
    $env:TEMP=$session;$env:TMP=$session
    $process=Start-Process -FilePath $exe -ArgumentList ($args -join ' ') -WorkingDirectory (Split-Path $exe) -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    Write-Output "KoboldCpp PID: $($process.Id)"
    $ready=$false;$deadline=[DateTime]::UtcNow.AddMinutes(3)
    while([DateTime]::UtcNow -lt $deadline -and -not $ready){if($process.HasExited){throw "KoboldCpp exited with code $($process.ExitCode). Logs: $stdout ; $stderr"};try{$version=Invoke-RestMethod "$endpoint/api/extra/version" -TimeoutSec 2;$loaded=Invoke-RestMethod "$endpoint/api/v1/model" -TimeoutSec 2;$ready=$true}catch{Start-Sleep -Seconds 2}}
    if(-not $ready){throw "KoboldCpp readiness timeout. Logs: $stdout ; $stderr"}
    Write-Output ("KoboldCpp ready: {0}; model={1}" -f $version.version,$loaded.result)
    Start-Sleep -Seconds 2
    $runner=Join-Path $root 'scripts/Invoke-Agent.ps1'
    if($IntentMatrix){
        $cases=@(
            [pscustomobject]@{goal='What is the capital of France?';expected=@('researcher')},
            [pscustomobject]@{goal='How do I create a text file?';expected=@('researcher')},
            [pscustomobject]@{goal='どうやってテキストファイルを作成しますか？';expected=@('researcher')},
            [pscustomobject]@{goal='Create a three-day travel plan for Kyoto.';expected=@('planner')},
            [pscustomobject]@{goal='Summarize the attached report.';expected=@('researcher')},
            [pscustomobject]@{goal='Review this patch for correctness without changing it.';expected=@('reviewer')},
            [pscustomobject]@{goal='Audit this code for security vulnerabilities.';expected=@('security_reviewer')},
            [pscustomobject]@{goal='Verify that answer.txt contains exactly 4.';expected=@('verifier')},
            [pscustomobject]@{goal='Implement a bug fix in the current application.';expected=@('executor')},
            [pscustomobject]@{goal='Fix this code and audit it for security vulnerabilities.';expected=@('executor','security_reviewer')},
            [pscustomobject]@{goal='Plan, implement, then verify this code change.';expected=@('planner','executor','verifier')}
        )
        if(-not [string]::IsNullOrWhiteSpace($IntentCase)){$cases=@($cases|Where-Object{$_.goal -ceq $IntentCase});if($cases.Count -ne 1){throw "Unknown intent-matrix case: $IntentCase"}}
        foreach($case in $cases){
            $caseDirectory=Join-Path $taskDirectory ('case-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $caseDirectory|Out-Null
            $caseTask=Agent-NewTaskTemplate 'core-live-intent' $contracts;$caseTask.goal=$case.goal;$caseTask.context='Isolated live-model workflow selection check.';$caseTask.constraints=@('Choose the minimum sufficient workflow.','Do not perform the task.');$caseTask.working_directory=$workspace
            $caseTaskPath=Join-Path $caseDirectory 'task.json';[IO.File]::WriteAllText($caseTaskPath,(ConvertTo-Json -InputObject $caseTask -Depth 100),[Text.UTF8Encoding]::new($false))
            & pwsh -NoProfile -File $runner -Run $caseTaskPath -ConfigPath $configPath -Step 1
            if($LASTEXITCODE -ne 0){throw "Core intent check failed for '$($case.goal)' (exit $LASTEXITCODE). Logs: $stdout ; $stderr"}
            $caseState=Get-Content (Join-Path $caseDirectory 'state.json') -Raw -Encoding UTF8|ConvertFrom-Json
            $coreEntry=@($caseState.history|Where-Object role -eq 'core'|Select-Object -Last 1)[0]
            $selected=@($coreEntry.result.workflow.roles|ForEach-Object{[string]$_.role})
            $selectedText=$selected -join ', ';$expectedText=$case.expected -join ', '
            if(($selected -join ',') -cne ($case.expected -join ',')){throw "Core selected '$selectedText' for '$($case.goal)'; expected '$expectedText'."}
            Write-Output ("Intent passed: {0} => {1}" -f $case.goal,($selected -join ' -> '))
        }
        $completed=$true
    }else{
    & pwsh -NoProfile -File $runner -Run $taskPath -ConfigPath $configPath -Step -1
    if($LASTEXITCODE -ne 0){throw "Invoke-Agent exited with code $LASTEXITCODE. Logs: $stdout ; $stderr"}
    $savedTask=Get-Content $taskPath -Raw -Encoding UTF8|ConvertFrom-Json
    $state=Get-Content (Join-Path $taskDirectory 'state.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $entries=@($state.history|Where-Object{$_.status -eq 'complete'});$roles=@($entries|ForEach-Object{[string]$_.role})
    if($roles.Count -lt 3 -or $roles[0] -ne 'core' -or $roles[-1] -ne 'reporter'){throw "Expected Core, work role(s), Reporter; saw $($roles -join ' -> ')."}
    $core=@($entries|Where-Object role -eq 'core'|Select-Object -Last 1)[0]
    $chosen=@($core.result.workflow.roles|ForEach-Object{[string]$_.role})
    Write-Output ("Executed roles: {0}" -f ($roles -join ' -> '))
    Write-Output ("Core selected: {0}" -f ($chosen -join ', '))
    if(-not $FileTask -and ($chosen.Count -ne 1 -or $chosen[0] -ne 'researcher')){throw "Core must select only the researcher for this direct factual question; selected $($chosen.Count): $($chosen -join ', ')."}
    if($chosen.Count -lt 1 -or @($savedTask.workflow.stages|Where-Object role -eq 'reporter').Count -ne 1){throw 'Core did not install work roles and exactly one final Reporter.'}
    if($FileTask){
        $executorIndex=[array]::IndexOf($roles,'executor');$verifierIndex=[array]::IndexOf($roles,'verifier')
        if($executorIndex -lt 0 -or $verifierIndex -lt 0 -or $executorIndex -ge $verifierIndex){throw "Core must execute the requested file change before verifying it; executed roles: $($roles -join ' -> ')."}
        if([array]::IndexOf($roles,'reviewer') -ge 0){throw 'Core added an unrequested reviewer when independent verification already covers the requested check.'}
    }
    foreach($entry in $entries){if([string]::IsNullOrWhiteSpace([string]$entry.result.result) -or [string]::IsNullOrWhiteSpace([string]$entry.result.role_text)){throw "Role $($entry.role) returned an empty summary."}}
    $reporter=@($entries|Where-Object role -eq 'reporter'|Select-Object -Last 1)[0]
    $answer=[string]$reporter.result.response_text
    Write-Output ("Final answer: {0}" -f $answer)
    if($FileTask){
        $answerFile=Join-Path $task.working_directory 'answer.txt'
        if(-not(Test-Path -LiteralPath $answerFile -PathType Leaf)){throw 'Executor did not create the requested answer.txt.'}
        $answerContents=[IO.File]::ReadAllText($answerFile)
        if($answerContents -cne '4'){throw "answer.txt did not contain exactly 4: $answerContents"}
        if($answer -notmatch 'answer\.txt' -or $answer -notmatch '(?<!\d)4(?!\d)|四'){throw "Reporter did not report the verified file result: $answer"}
    }elseif([string]::IsNullOrWhiteSpace($answer) -or $answer -notmatch '(?<!\d)4(?!\d)|四'){throw "Reporter did not answer 2 + 2 correctly: $answer"}
    $completed=$true
    }
}
finally {
    if($null -ne $originalTemp){$env:TEMP=$originalTemp};if($null -ne $originalTmp){$env:TMP=$originalTmp}
    if($null -ne $process){
        if(-not $completed){$serverState=if($process.HasExited){"exited:$($process.ExitCode)"}else{'running'};$health=try{[string](Invoke-RestMethod "$endpoint/api/extra/version" -TimeoutSec 2).version}catch{'unavailable'};Write-Output "KoboldCpp before cleanup: $serverState; API=$health"}
        $records=@(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue);$ids=[System.Collections.Generic.HashSet[int]]::new();$null=$ids.Add([int]$process.Id)
        do{$added=$false;foreach($r in $records){if($ids.Contains([int]$r.ParentProcessId) -and $ids.Add([int]$r.ProcessId)){$added=$true}}}while($added)
        foreach($r in $records|Where-Object{$ids.Contains([int]$_.ProcessId) -and [string]$_.ExecutablePath -ieq $exe}){Stop-Process -Id $r.ProcessId -Force -ErrorAction SilentlyContinue}
        if(-not $process.HasExited){Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue}
        try{$null=$process.WaitForExit(15000)}catch{}
    }
    if($completed){
        if(Test-Path $taskDirectory){Remove-Item -LiteralPath $taskDirectory -Recurse -Force}
        for($cleanupAttempt=0;$cleanupAttempt -lt 10 -and (Test-Path $session);$cleanupAttempt++){
            try{Remove-Item -LiteralPath $session -Recurse -Force -ErrorAction Stop}catch{if($cleanupAttempt -eq 9){throw};Start-Sleep -Seconds 1}
        }
        if(Test-Path $session){throw "E2E temporary files could not be removed: $session"}
    }
    else{Write-Output "Preserved E2E diagnostics at $session and $taskDirectory"}
}
