Set-StrictMode -Version Latest

function New-AtaraxiaGuiStartupPlan([string]$ScriptPath,[string]$ConfigPath='',[switch]$NoSplash) {
    if([string]::IsNullOrWhiteSpace($ScriptPath)){throw 'GUI script path is required.'}
    $quote={param([string]$Value) return '"'+$Value.Replace('"','\"')+'"'}.GetNewClosure()
    $arguments=@('-NoLogo','-NoProfile','-ExecutionPolicy','Bypass','-STA','-File',(& $quote $ScriptPath))
    if(-not [string]::IsNullOrWhiteSpace($ConfigPath)){$arguments+=@('-ConfigPath',(& $quote $ConfigPath))}
    if($NoSplash){$arguments+='-NoSplash'}
    return [pscustomobject][ordered]@{show_splash=(-not [bool]$NoSplash);argument_text=($arguments -join ' ');arguments=$arguments}
}

function Resolve-AtaraxiaGuiSessionTaskPath([string]$ProjectPath,[string]$SessionPath,[scriptblock]$ReadMetadata) {
    if($null -eq $ReadMetadata){throw 'A session metadata reader must be provided.'}
    $project=[IO.Path]::GetFullPath($ProjectPath).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    $sessionsRoot=[IO.Path]::GetFullPath((Join-Path $project 'sessions')).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    $session=[IO.Path]::GetFullPath($SessionPath)
    if(-not $session.StartsWith($sessionsRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'The selected session is outside its project.'}
    $metadataPath=Join-Path $session 'session.json'
    $metadata=& $ReadMetadata $metadataPath
    $taskFile=[string]$metadata.task_file
    if([string]::IsNullOrWhiteSpace($taskFile) -or [IO.Path]::GetFileName($taskFile) -cne $taskFile -or $taskFile.IndexOfAny([IO.Path]::GetInvalidFileNameChars()) -ge 0){throw 'Session task file name is invalid.'}
    return [pscustomobject][ordered]@{project_path=$project;session_path=$session;metadata_path=$metadataPath;task_path=(Join-Path $session $taskFile)}
}

function Open-AtaraxiaGuiProjectSession([string]$ProjectPath,[string]$SessionPath,[string]$ActiveProjectName,[scriptblock]$ReadMetadata,[scriptblock]$ActivateProject) {
    if($ActivateProject -isnot [scriptblock]){throw 'A project activation adapter must be provided.'}
    $resolved=Resolve-AtaraxiaGuiSessionTaskPath $ProjectPath $SessionPath $ReadMetadata
    $projectName=Split-Path -Leaf $resolved.project_path
    $activated=($projectName -ine $ActiveProjectName)
    if($activated){& $ActivateProject $projectName}
    return [pscustomobject][ordered]@{project_name=$projectName;project_path=$resolved.project_path;session_path=$resolved.session_path;task_path=$resolved.task_path;activated_project=$activated}
}

function Build-AtaraxiaGuiProjectSessionOverview([string]$ProjectsRoot,[string]$ActiveProjectName,[int]$RecentLimit,[scriptblock]$ListProjects,[scriptblock]$ResolveProjectPath,[scriptblock]$ListSessions,[scriptblock]$ListRecentSessions,[scriptblock]$JsonReader=$null) {
    foreach($port in @($ListProjects,$ResolveProjectPath,$ListSessions,$ListRecentSessions)){if($port -isnot [scriptblock]){throw 'Project/session overview requires all store adapters.'}}
    if($null -ne $JsonReader -and $JsonReader -isnot [scriptblock]){throw 'Project/session overview JSON reader must be a script block.'}
    $projects=[System.Collections.Generic.List[object]]::new()
    foreach($name in @(& $ListProjects $ProjectsRoot)){
        $path=[string](& $ResolveProjectPath $ProjectsRoot ([string]$name))
        $sessionItems=[System.Collections.Generic.List[object]]::new()
        if($null -ne $JsonReader){foreach($session in & $ListSessions $path $JsonReader){$sessionItems.Add($session)|Out-Null}}else{foreach($session in & $ListSessions $path){$sessionItems.Add($session)|Out-Null}}
        $projects.Add([pscustomobject][ordered]@{name=[string]$name;path=$path;is_active=([string]$name -ieq $ActiveProjectName);sessions=$sessionItems.ToArray()})
    }
    $recentItems=[System.Collections.Generic.List[object]]::new()
    if($null -ne $JsonReader){foreach($session in & $ListRecentSessions $ProjectsRoot ([Math]::Max(0,$RecentLimit)) $JsonReader){$recentItems.Add($session)|Out-Null}}else{foreach($session in & $ListRecentSessions $ProjectsRoot ([Math]::Max(0,$RecentLimit))){$recentItems.Add($session)|Out-Null}}
    return [pscustomobject][ordered]@{projects=$projects.ToArray();recent_sessions=$recentItems.ToArray()}
}

function New-AtaraxiaGuiProjectSessionDependencies([scriptblock]$ListProjects,[scriptblock]$ResolveProjectPath,[scriptblock]$ListSessions,[scriptblock]$ListRecentSessions,[scriptblock]$ProjectExists,[scriptblock]$CreateProject,[scriptblock]$RenameProject,[scriptblock]$CreateSession,[scriptblock]$RenameSession,[scriptblock]$ActivateProject,[scriptblock]$RemoveProject=$null,[scriptblock]$RemoveSession=$null) {
    foreach($port in @($ListProjects,$ResolveProjectPath,$ListSessions,$ListRecentSessions,$ProjectExists,$CreateProject,$RenameProject,$CreateSession,$RenameSession,$ActivateProject)){if($port -isnot [scriptblock]){throw 'Project/session application dependencies must be explicit adapters.'}}
    if($null -ne $RemoveProject -and $RemoveProject -isnot [scriptblock]){throw 'Project cleanup dependency must be a script adapter.'}
    if($null -ne $RemoveSession -and $RemoveSession -isnot [scriptblock]){throw 'Session removal dependency must be a script adapter.'}
    return [pscustomobject]@{list_projects=$ListProjects;resolve_project_path=$ResolveProjectPath;list_sessions=$ListSessions;list_recent_sessions=$ListRecentSessions;project_exists=$ProjectExists;create_project=$CreateProject;rename_project=$RenameProject;create_session=$CreateSession;rename_session=$RenameSession;activate_project=$ActivateProject;remove_project=$RemoveProject;remove_session=$RemoveSession}
}

function Remove-AtaraxiaGuiCreatedProject([object]$Dependencies,[string]$ProjectsRoot,[string]$ProjectName) {
    $port=$Dependencies.PSObject.Properties['remove_project']
    if($null -eq $port -or $port.Value -isnot [scriptblock]){throw "New project '$ProjectName' could not be removed because no cleanup adapter is configured; inspect '$ProjectsRoot\$ProjectName'."}
    & $port.Value $ProjectsRoot $ProjectName|Out-Null
}

function Get-AtaraxiaGuiProjectSessionOverview([object]$Dependencies,[string]$ProjectsRoot,[string]$ActiveProjectName,[int]$RecentLimit) {
    if($null -eq $Dependencies){throw 'Project/session application dependencies are required.'}
    $jsonReaderProperty=$Dependencies.PSObject.Properties['json_reader'];$jsonReader=if($null -ne $jsonReaderProperty){$jsonReaderProperty.Value}else{$null}
    return Build-AtaraxiaGuiProjectSessionOverview $ProjectsRoot $ActiveProjectName $RecentLimit $Dependencies.list_projects $Dependencies.resolve_project_path $Dependencies.list_sessions $Dependencies.list_recent_sessions $jsonReader
}

function Get-AtaraxiaGuiSessions([object]$Dependencies,[string]$ProjectPath) {
    if($null -eq $Dependencies -or $Dependencies.list_sessions -isnot [scriptblock]){throw 'Session listing adapter is not configured.'}
    return @(& $Dependencies.list_sessions $ProjectPath)
}

function New-AtaraxiaGuiSessionForProject([object]$Dependencies,[string]$ProjectsRoot,[string]$ProjectName,[string]$ActiveProjectName,[object]$RoleContracts,[string]$Title='New session') {
    if($null -eq $Dependencies){throw 'Project/session application dependencies are required.'}
    $path=[string](& $Dependencies.resolve_project_path $ProjectsRoot $ProjectName)
    $created=-not [bool](& $Dependencies.project_exists $path)
    if($created){& $Dependencies.create_project $ProjectsRoot $ProjectName|Out-Null}
    try{
        if($ProjectName -ine $ActiveProjectName){& $Dependencies.activate_project $ProjectName|Out-Null}
        $session=& $Dependencies.create_session $path $RoleContracts $Title
    }catch{
        $operationError=$_
        if($created){try{Remove-AtaraxiaGuiCreatedProject $Dependencies $ProjectsRoot $ProjectName}catch{throw [InvalidOperationException]::new("Project/session creation failed: $($operationError.Exception.Message). Project cleanup also failed: $($_.Exception.Message)",$operationError.Exception)}}
        throw $operationError
    }
    return [pscustomobject][ordered]@{project_name=$ProjectName;project_path=$path;session=$session;task_path=(Join-Path ([string]$session.path) ([string]$session.task_file))}
}

function Prepare-AtaraxiaGuiProject([object]$Dependencies,[string]$ProjectsRoot,[string]$ProjectName,[string]$ActiveProjectName) {
    if($null -eq $Dependencies){throw 'Project/session application dependencies are required.'}
    $path=[string](& $Dependencies.resolve_project_path $ProjectsRoot $ProjectName)
    $created= -not [bool](& $Dependencies.project_exists $path)
    if($created){& $Dependencies.create_project $ProjectsRoot $ProjectName|Out-Null}
    $activated=($ProjectName -ine $ActiveProjectName)
    if($activated){try{& $Dependencies.activate_project $ProjectName|Out-Null}catch{$activationError=$_;if($created){try{Remove-AtaraxiaGuiCreatedProject $Dependencies $ProjectsRoot $ProjectName}catch{throw [InvalidOperationException]::new("Project activation failed: $($activationError.Exception.Message). Project cleanup also failed: $($_.Exception.Message)",$activationError.Exception)}};throw $activationError}}
    return [pscustomobject][ordered]@{project_name=$ProjectName;project_path=$path;created_project=$created;activated_project=$activated}
}

function Rename-AtaraxiaGuiProject([object]$Dependencies,[string]$ProjectsRoot,[string]$OldName,[string]$NewName,[string]$ActiveProjectName) {
    if($null -eq $Dependencies){throw 'Project/session application dependencies are required.'}
    $path=[string](& $Dependencies.rename_project $ProjectsRoot $OldName $NewName)
    $active=($OldName -ieq $ActiveProjectName)
    if($active){
        try{& $Dependencies.activate_project $NewName|Out-Null}
        catch{
            $activationError=$_;$compensationErrors=[System.Collections.Generic.List[string]]::new();$nameRestored=$false
            try{$path=[string](& $Dependencies.rename_project $ProjectsRoot $NewName $OldName);$nameRestored=$true}catch{$compensationErrors.Add('restore project name: '+$_.Exception.Message)}
            if($nameRestored){try{& $Dependencies.activate_project $OldName|Out-Null}catch{$compensationErrors.Add('restore active project: '+$_.Exception.Message)}}
            if($compensationErrors.Count -gt 0){throw "Project rename activation failed: $($activationError.Exception.Message). Compensation also failed: $($compensationErrors -join '; ')"}
            throw $activationError.Exception
        }
    }
    return [pscustomobject][ordered]@{project_name=$NewName;project_path=$path;active_project_changed=$active}
}

function Rename-AtaraxiaGuiSession([object]$Dependencies,[string]$SessionPath,[string]$Title,[string]$Source='user') {
    if($null -eq $Dependencies -or $Dependencies.rename_session -isnot [scriptblock]){throw 'Session rename adapter is not configured.'}
    return & $Dependencies.rename_session $SessionPath $Title $Source
}

function Remove-AtaraxiaGuiSession([object]$Dependencies,[string]$ProjectPath,[string]$SessionPath) {
    if($null -eq $Dependencies -or $Dependencies.remove_session -isnot [scriptblock]){throw 'Session removal adapter is not configured.'}
    $project=[IO.Path]::GetFullPath($ProjectPath).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    $sessionsRoot=[IO.Path]::GetFullPath((Join-Path $project 'sessions')).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    $session=[IO.Path]::GetFullPath($SessionPath)
    if(-not $session.StartsWith($sessionsRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetDirectoryName($session) -ine $sessionsRoot){throw 'The session to remove is outside its project sessions directory.'}
    & $Dependencies.remove_session $session|Out-Null
    return $true
}

function Remove-AtaraxiaGuiProject([object]$Dependencies,[string]$ProjectsRoot,[string]$ProjectName) {
    if($null -eq $Dependencies -or $Dependencies.remove_project -isnot [scriptblock]){throw 'Project removal adapter is not configured.'}
    if([string]::IsNullOrWhiteSpace($ProjectName) -or [IO.Path]::GetFileName($ProjectName) -cne $ProjectName -or $ProjectName -in @('.','..')){throw 'The project to remove must be a direct child of the projects root.'}
    $root=[IO.Path]::GetFullPath($ProjectsRoot).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    $project=[IO.Path]::GetFullPath((Join-Path $root $ProjectName))
    if([IO.Path]::GetDirectoryName($project) -ine $root){throw 'The project to remove is outside the projects root.'}
    & $Dependencies.remove_project $root $ProjectName|Out-Null
    return $true
}

function ConvertFrom-AtaraxiaGuiRunOutput([string]$Line) {
    $match=[regex]::Match($Line,'^\s*Run:\s*(?<role>\S.*?)\s*$')
    if(-not $match.Success){return $null}
    return [pscustomobject]@{kind='role';role=$match.Groups['role'].Value.Trim()}
}

function Get-AtaraxiaGuiProcessUpdate([string[]]$Lines,[string]$ErrorText='') {
    $events=[System.Collections.Generic.List[object]]::new()
    $resultEvents=[System.Collections.Generic.List[string]]::new()
    for($index=0;$index -lt $Lines.Count;$index++){
        $line=[string]$Lines[$index]
        $event=ConvertFrom-AtaraxiaGuiRunOutput $line
        if($null -ne $event){$events.Add($event)}
        if($line -match '^\s*Result:\s*'){$resultEvents.Add($line.Trim())}
    }
    $responseMarker='[ATARAXIA_MODEL_RESPONSE_JSON]';$markerIndex=$ErrorText.IndexOf($responseMarker,[StringComparison]::Ordinal)
    if($markerIndex -ge 0){$errorPrefix=$ErrorText.Substring(0,$markerIndex);$rawResponseSuffix=$ErrorText.Substring($markerIndex+$responseMarker.Length);$cleanPrefix=[regex]::Replace($errorPrefix,'\x1B(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1B\\))','') -replace '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]','';$cleanError=$cleanPrefix.TrimEnd()+$rawResponseSuffix}
    else{$cleanError=[regex]::Replace($ErrorText,'\x1B(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1B\\))','') -replace '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]','';$cleanError=$cleanError.Trim()}
    return [pscustomobject][ordered]@{role_events=@($events);result_events=@($resultEvents);error_text=$cleanError}
}

function Resolve-AtaraxiaGuiKoboldStatus([bool]$ApiReachable,[bool]$ManagedProcessRunning,[bool]$SetupProcessRunning,[bool]$StopRequested=$false) {
    if($StopRequested){if($ManagedProcessRunning){return 'stopping'};if($ApiReachable){return 'stop_unconfirmed'};return 'disconnected'}
    if($SetupProcessRunning){return 'starting'}
    if($ApiReachable){return 'connected'}
    if($ManagedProcessRunning){return 'starting'}
    return 'disconnected'
}

function Resolve-AtaraxiaGuiKoboldToggleAction([ValidateSet('connected','starting','stopping','stop_unconfirmed','disconnected')][string]$Status) {
    if($Status -in @('connected','starting','stopping','stop_unconfirmed')){return 'stop'}
    return 'start'
}

function Get-AtaraxiaGuiKoboldCppReadiness([string]$Endpoint,[scriptblock]$GetResponse,[int]$TimeoutMilliseconds=1000) {
    if($GetResponse -isnot [scriptblock]){throw 'A KoboldCpp HTTP response adapter is required.'}
    if($TimeoutMilliseconds -lt 1){throw 'KoboldCpp HTTP timeout must be positive.'}
    $baseUri=$null;$probes=[System.Collections.Generic.List[object]]::new()
    if(-not [uri]::TryCreate($Endpoint,[UriKind]::Absolute,[ref]$baseUri) -or $baseUri.Scheme -notin @('http','https') -or [string]::IsNullOrWhiteSpace($baseUri.Host)){return [pscustomobject][ordered]@{reachable=$false;failure_reason='invalid_endpoint';version='';model='';probes=@()}}
    $prefix=$baseUri.AbsolutePath.TrimEnd('/');if($prefix -match '/(api|v1)$'){$prefix=$prefix.Substring(0,$prefix.LastIndexOf('/'))}
    $makeUri={param([string]$Path)$builder=[UriBuilder]::new($baseUri);$builder.Path=($prefix+$Path);$builder.Query='';$builder.Fragment='';return $builder.Uri}.GetNewClosure()
    $version='';$model=''
    foreach($probeSpec in @(@{route='/api/extra/version';field='version'},@{route='/api/v1/model';field='model'})){
        $timer=[Diagnostics.Stopwatch]::StartNew();$statusCode=0;$failureReason='';$response=$null
        try {
            $response=& $GetResponse (& $makeUri $probeSpec.route) $TimeoutMilliseconds
            if($null -eq $response){$failureReason='empty_response'}else{
                $statusCode=[int]$response.status_code
                $errorKindProperty=$response.PSObject.Properties['error_kind'];if($null -ne $errorKindProperty -and -not [string]::IsNullOrWhiteSpace([string]$errorKindProperty.Value)){$failureReason=[string]$errorKindProperty.Value}
                elseif($statusCode -ne 200){$failureReason='http_status'}
                else {
                    try{$data=[string]$response.body|ConvertFrom-Json -ErrorAction Stop}catch{$failureReason='invalid_json';$data=$null}
                    if($failureReason -eq ''){
                        if($probeSpec.field -eq 'version'){$version=[string]$data.version;if([string]::IsNullOrWhiteSpace($version)){$failureReason='missing_version'}}
                        else{$model=[string]$data.result;if([string]::IsNullOrWhiteSpace($model)){$failureReason='missing_model'}elseif($model -eq 'koboldcpp/protected-model'){$failureReason='model_not_ready'}}
                    }
                }
            }
        }catch{$failureReason='request_failed';if($_.Exception -is [Net.WebException]){$statusName=[string]$_.Exception.Status;$failureReason=switch($statusName){'Timeout'{'timeout'}'NameResolutionFailure'{'name_resolution_failed'}'ConnectFailure'{'connection_failed'}'ConnectionClosed'{'connection_closed'}'ReceiveFailure'{'receive_failed'}'SendFailure'{'send_failed'}default{'request_failed'}}}}finally{$timer.Stop()}
        $probes.Add([pscustomobject][ordered]@{route=[string]$probeSpec.route;status_code=$statusCode;elapsed_ms=[long]$timer.ElapsedMilliseconds;failure_reason=$failureReason})
        if($failureReason -ne ''){return [pscustomobject][ordered]@{reachable=$false;failure_reason=$failureReason;version=$version;model=$model;probes=@($probes.ToArray())}}
    }
    return [pscustomobject][ordered]@{reachable=$true;failure_reason='';version=$version;model=$model;probes=@($probes.ToArray())}
}

function Test-AtaraxiaGuiKoboldCppReadiness([string]$Endpoint,[scriptblock]$GetResponse,[int]$TimeoutMilliseconds=1000) {
    $result=Get-AtaraxiaGuiKoboldCppReadiness $Endpoint $GetResponse $TimeoutMilliseconds
    return [bool]$result.reachable
}

function New-AtaraxiaGuiKoboldLaunchPlan([object]$Settings,[string]$ApplicationRoot,[scriptblock]$PathExists,[scriptblock]$ResolveSettings,[scriptblock]$BuildArguments) {
    foreach($dependency in @($PathExists,$ResolveSettings,$BuildArguments)){if($dependency -isnot [scriptblock]){throw 'KoboldCpp launch plan dependencies must be explicit adapters.'}}
    if($null -eq $Settings -or $null -eq $Settings.paths){throw 'KoboldCpp launch settings are required.'}
    $paths=$Settings.paths
    $installDirectory=if([IO.Path]::IsPathRooted([string]$paths.install_directory)){[IO.Path]::GetFullPath([string]$paths.install_directory)}else{[IO.Path]::GetFullPath((Join-Path $ApplicationRoot ([string]$paths.install_directory)))}
    $executable=if([IO.Path]::IsPathRooted([string]$paths.executable)){[IO.Path]::GetFullPath([string]$paths.executable)}else{[IO.Path]::GetFullPath((Join-Path $ApplicationRoot ([string]$paths.executable)))}
    if(-not [bool](& $PathExists $executable)){return [pscustomobject][ordered]@{ready=$false;reason='missing_executable';executable=$executable;working_directory=$installDirectory;model_path='';arguments=@()}}
    $modelFile=[string]$paths.model_file
    if([string]::IsNullOrWhiteSpace($modelFile)){return [pscustomobject][ordered]@{ready=$false;reason='model_required';executable=$executable;working_directory=$installDirectory;model_path='';arguments=@()}}
    $modelDirectory=if([IO.Path]::IsPathRooted([string]$paths.model_directory)){[IO.Path]::GetFullPath([string]$paths.model_directory)}else{[IO.Path]::GetFullPath((Join-Path $ApplicationRoot ([string]$paths.model_directory)))}
    $modelPath=if([IO.Path]::IsPathRooted($modelFile)){[IO.Path]::GetFullPath($modelFile)}else{[IO.Path]::GetFullPath((Join-Path $modelDirectory $modelFile))}
    if(-not [bool](& $PathExists $modelPath)){return [pscustomobject][ordered]@{ready=$false;reason='missing_model';executable=$executable;working_directory=$installDirectory;model_path=$modelPath;arguments=@()}}
    $effective=& $ResolveSettings $Settings
    $arguments=@(& $BuildArguments $effective $modelPath)
    return [pscustomobject][ordered]@{ready=$true;reason='';executable=$executable;working_directory=$installDirectory;model_path=$modelPath;arguments=$arguments}
}

function Get-AtaraxiaGuiChildProcessFailure([int]$ExitCode,[string]$StandardOutput,[string]$StandardError) {
    if($ExitCode -eq 0){return $null}
    $details=@(foreach($value in @($StandardError,$StandardOutput)){if(-not [string]::IsNullOrWhiteSpace($value)){$trimmed=$value.Trim();if($trimmed.Length -gt 4000){$trimmed=$trimmed.Substring($trimmed.Length-4000)};$trimmed}})
    $message="KoboldCpp exited before startup completed (exit code $ExitCode)."
    if($details.Count -gt 0){$message+=[Environment]::NewLine+($details -join [Environment]::NewLine)}
    return $message
}
