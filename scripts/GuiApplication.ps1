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

function Get-AtaraxiaGuiSessionBranchTree([object[]]$Sessions) {
    $items=@($Sessions|Where-Object{$null -ne $_});$byId=@{};$indexById=@{};$cycleIds=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    for($index=0;$index -lt $items.Count;$index++){$idProperty=$items[$index].PSObject.Properties['id'];$id=if($null -ne $idProperty){[string]$idProperty.Value}else{''};if(-not [string]::IsNullOrWhiteSpace($id) -and -not $byId.ContainsKey($id)){$byId[$id]=$items[$index]}}
    foreach($item in $items){$path=[System.Collections.Generic.List[string]]::new();$positions=@{};$idProperty=$item.PSObject.Properties['id'];$cursor=if($null -ne $idProperty){[string]$idProperty.Value}else{''};while($byId.ContainsKey($cursor)){$key=$cursor.ToLowerInvariant();if($positions.ContainsKey($key)){for($cycleIndex=[int]$positions[$key];$cycleIndex -lt $path.Count;$cycleIndex++){$cycleIds.Add($path[$cycleIndex])|Out-Null};break};$positions[$key]=$path.Count;$path.Add($cursor);$parentProperty=$byId[$cursor].PSObject.Properties['parent_session_id'];$cursor=if($null -ne $parentProperty){[string]$parentProperty.Value}else{''};if([string]::IsNullOrWhiteSpace($cursor)){break}}}
    $children=@{};$roots=[System.Collections.Generic.List[object]]::new()
    foreach($item in $items){$idProperty=$item.PSObject.Properties['id'];$id=if($null -ne $idProperty){[string]$idProperty.Value}else{''};$parentProperty=$item.PSObject.Properties['parent_session_id'];$parent=if($null -ne $parentProperty){[string]$parentProperty.Value}else{''};if(-not [string]::IsNullOrWhiteSpace($parent) -and $byId.ContainsKey($parent) -and -not $cycleIds.Contains($id) -and -not $cycleIds.Contains($parent)){$key=$parent.ToLowerInvariant();if(-not $children.ContainsKey($key)){$children[$key]=[System.Collections.Generic.List[object]]::new()};$children[$key].Add($item)|Out-Null}else{$roots.Add($item)|Out-Null}}
    $ordered=[System.Collections.Generic.List[object]]::new();$visited=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$visitedItems=[System.Collections.Generic.List[object]]::new();$walker=[pscustomobject]@{script=$null}
    $walker.script={param($item,$depth)$idProperty=$item.PSObject.Properties['id'];$id=if($null -ne $idProperty){[string]$idProperty.Value}else{''};if(-not [string]::IsNullOrWhiteSpace($id)){if(-not $visited.Add($id)){return}}elseif($visitedItems.Contains($item)){return};$visitedItems.Add($item)|Out-Null;$copy=$item.PSObject.Copy();$key=$id.ToLowerInvariant();$childCount=if($children.ContainsKey($key)){$children[$key].Count}else{0};$copy|Add-Member -NotePropertyName branch_depth -NotePropertyValue $depth -Force;$copy|Add-Member -NotePropertyName branch_child_count -NotePropertyValue $childCount -Force;$ordered.Add($copy)|Out-Null;if($children.ContainsKey($key)){foreach($child in $children[$key]){& $walker.script $child ($depth+1)}}}.GetNewClosure()
    foreach($root in $roots){& $walker.script $root 0}
    foreach($item in $items){$idProperty=$item.PSObject.Properties['id'];$id=if($null -ne $idProperty){[string]$idProperty.Value}else{''};if([string]::IsNullOrWhiteSpace($id) -or -not $visited.Contains($id)){& $walker.script $item 0}}
    return $ordered.ToArray()
}

function Get-AtaraxiaGuiSessionBranchNavigation([object[]]$Sessions,[string]$CurrentSessionId) {
    $items=@($Sessions|Where-Object{$null -ne $_});$byId=@{}
    foreach($item in $items){$idProperty=$item.PSObject.Properties['id'];$id=if($null -ne $idProperty){[string]$idProperty.Value}else{''};if([string]::IsNullOrWhiteSpace($id)){continue};if($byId.ContainsKey($id)){throw "Session branch navigation found a duplicate session ID: $id"};$byId[$id]=$item}
    $empty=[pscustomobject][ordered]@{root_id='';current_id=$CurrentSessionId;can_navigate=$false;reason='session_not_found';sessions=@()}
    if([string]::IsNullOrWhiteSpace($CurrentSessionId) -or -not $byId.ContainsKey($CurrentSessionId)){return $empty}
    $current=$byId[$CurrentSessionId];$rootId=$CurrentSessionId;$ancestry=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$null=$ancestry.Add($CurrentSessionId)
    while($true){$parentProperty=$byId[$rootId].PSObject.Properties['parent_session_id'];$parentId=if($null -ne $parentProperty){[string]$parentProperty.Value}else{''};if([string]::IsNullOrWhiteSpace($parentId) -or -not $byId.ContainsKey($parentId)){break};if(-not $ancestry.Add($parentId)){$currentTitleProperty=$current.PSObject.Properties['title'];$currentTitle=if($null -ne $currentTitleProperty){[string]$currentTitleProperty.Value}else{$CurrentSessionId};$currentPathProperty=$current.PSObject.Properties['path'];$currentPath=if($null -ne $currentPathProperty){[string]$currentPathProperty.Value}else{''};return [pscustomobject][ordered]@{root_id='';current_id=$CurrentSessionId;can_navigate=$false;reason='cyclic_relationship';sessions=@([pscustomobject]@{id=$CurrentSessionId;title=$currentTitle;path=$currentPath;navigation_depth=0;navigation_label=$currentTitle;is_current=$true})}};$rootId=$parentId}
    $children=@{};foreach($item in $items){$idProperty=$item.PSObject.Properties['id'];$id=if($null -ne $idProperty){[string]$idProperty.Value}else{''};$parentProperty=$item.PSObject.Properties['parent_session_id'];$parentId=if($null -ne $parentProperty){[string]$parentProperty.Value}else{''};if([string]::IsNullOrWhiteSpace($id) -or [string]::IsNullOrWhiteSpace($parentId) -or -not $byId.ContainsKey($parentId)){continue};$key=$parentId.ToLowerInvariant();if(-not $children.ContainsKey($key)){$children[$key]=[System.Collections.Generic.List[object]]::new()};$children[$key].Add($item)|Out-Null}
    $family=[System.Collections.Generic.List[object]]::new();$visited=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$queue=[System.Collections.Generic.Queue[object]]::new();$queue.Enqueue([pscustomobject]@{id=$rootId;depth=0})
    while($queue.Count -gt 0){$node=$queue.Dequeue();if(-not $visited.Add([string]$node.id)){continue};$session=$byId[[string]$node.id];$titleProperty=$session.PSObject.Properties['title'];$title=if($null -ne $titleProperty -and -not [string]::IsNullOrWhiteSpace([string]$titleProperty.Value)){[string]$titleProperty.Value}else{[string]$node.id};$copy=$session.PSObject.Copy();$copy|Add-Member -NotePropertyName navigation_depth -NotePropertyValue ([int]$node.depth) -Force;$copy|Add-Member -NotePropertyName navigation_label -NotePropertyValue (('  '*[int]$node.depth)+$title) -Force;$copy|Add-Member -NotePropertyName is_current -NotePropertyValue ([string]::Equals([string]$node.id,$CurrentSessionId,[StringComparison]::OrdinalIgnoreCase)) -Force;$family.Add($copy)|Out-Null;$key=([string]$node.id).ToLowerInvariant();if($children.ContainsKey($key)){foreach($child in $children[$key]){$childId=[string]$child.id;if(-not $visited.Contains($childId)){$queue.Enqueue([pscustomobject]@{id=$childId;depth=([int]$node.depth+1)})}}}}
    if(-not $visited.Contains($CurrentSessionId)){return $empty}
    return [pscustomobject][ordered]@{root_id=$rootId;current_id=$CurrentSessionId;can_navigate=($family.Count -gt 1);reason=$(if($family.Count -gt 1){'available'}else{'single_session'});sessions=$family.ToArray()}
}

function ConvertTo-AtaraxiaGuiSessionBranchMap([object[]]$Sessions) {
    $roots=[Collections.Generic.List[object]]::new();$seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$nodes=@{};$parents=@{}
    foreach($session in @($Sessions)){
        if($null -eq $session){continue};$idProperty=$session.PSObject.Properties['id'];$id=if($null -ne $idProperty){[string]$idProperty.Value}else{''};$titleProperty=$session.PSObject.Properties['navigation_label'];$title=if($null -ne $titleProperty){[string]$titleProperty.Value}else{[string]$session.title};$currentProperty=$session.PSObject.Properties['is_current'];$isCurrent=$null -ne $currentProperty -and [bool]$currentProperty.Value;$parentProperty=$session.PSObject.Properties['parent_session_id'];$parentId=if($null -ne $parentProperty){[string]$parentProperty.Value}else{''}
        if([string]::IsNullOrWhiteSpace($id) -or -not $seen.Add($id)){throw 'Session branch map contains a duplicate or empty ID.'}
        $node=[pscustomobject][ordered]@{id=$id;title=$title;is_current=$isCurrent;children=[Collections.Generic.List[object]]::new()}
        $nodes[$id.ToLowerInvariant()]=$node;$parents[$id.ToLowerInvariant()]=$parentId
    }
    foreach($session in @($Sessions)){if($null -eq $session){continue};$id=[string]$session.id;$key=$id.ToLowerInvariant();$parentId=[string]$parents[$key];$parentKey=$parentId.ToLowerInvariant();if(-not [string]::IsNullOrWhiteSpace($parentId) -and $nodes.ContainsKey($parentKey)){$nodes[$parentKey].children.Add($nodes[$key])|Out-Null}else{$roots.Add($nodes[$key])|Out-Null}}
    return ,$roots.ToArray()
}

function Get-AtaraxiaGuiSessionPreview([object]$Conversation,[int]$MaximumTurns=2,[int]$MaximumCharacters=960) {
    if($null -eq $Conversation -or [string]$Conversation.artifact_type -cne 'conversation' -or $Conversation.entries -isnot [array] -or $MaximumTurns -lt 1 -or $MaximumTurns -gt 5 -or $MaximumCharacters -lt 1 -or $MaximumCharacters -gt 4096 -or $Conversation.entries.Count -gt 10000){throw 'Session preview input or limits are invalid.'}
    $entries=@($Conversation.entries);$queryIndexes=[Collections.Generic.List[int]]::new();for($index=0;$index -lt $entries.Count;$index++){if([string]$entries[$index].kind -ceq 'user_query'){$queryIndexes.Add($index)|Out-Null}}
    $items=[Collections.Generic.List[object]]::new();$remaining=$MaximumCharacters;$selected=@($queryIndexes.ToArray()|Select-Object -Last $MaximumTurns)
    foreach($queryIndex in $selected){$query=$entries[$queryIndex];$texts=[Collections.Generic.List[object]]::new();$texts.Add([pscustomobject]@{kind='user';text=[string]$query.body})|Out-Null;$candidatesProperty=$query.PSObject.Properties['response_candidates'];$candidateIdProperty=$query.PSObject.Properties['active_candidate_id'];$response=''
        if($null -ne $candidatesProperty -and $candidatesProperty.Value -is [array] -and $null -ne $candidateIdProperty){$candidate=@($candidatesProperty.Value|Where-Object{[string]$_.id -ceq [string]$candidateIdProperty.Value});if($candidate.Count -eq 1){$response=[string]$candidate[0].response_text}}
        if([string]::IsNullOrWhiteSpace($response)){for($next=$queryIndex+1;$next -lt $entries.Count -and [string]$entries[$next].kind -cne 'user_query';$next++){if([string]$entries[$next].kind -ceq 'assistant_report'){$response=[string]$entries[$next].body}}}
        if(-not [string]::IsNullOrWhiteSpace($response)){$texts.Add([pscustomobject]@{kind='assistant';text=$response})|Out-Null}
        foreach($item in $texts){$clean=[regex]::Replace(([string]$item.text -replace '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]',' '),'\s+',' ').Trim();if([string]::IsNullOrWhiteSpace($clean) -or $remaining -le 0){continue};$count=[Math]::Min($remaining,$clean.Length);$shown=$clean.Substring(0,$count);if($shown.Length -lt $clean.Length -and $count -gt 1){$shown=$shown.Substring(0,$count-1)+'…'};$items.Add([pscustomobject]@{kind=[string]$item.kind;text=$shown})|Out-Null;$remaining-=$shown.Length}
    }
    $resultItems=@($items.ToArray());$shownCharacters=($resultItems|ForEach-Object{([string]$_.text).Length}|Measure-Object -Sum).Sum;if($null -eq $shownCharacters){$shownCharacters=0};$turnCount=@($resultItems|Where-Object kind -eq 'user').Count
    return [pscustomobject][ordered]@{items=$resultItems;turn_count=$turnCount;character_count=[int]$shownCharacters}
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
    $archivedSessions=[System.Collections.Generic.List[object]]::new()
    foreach($name in @(& $ListProjects $ProjectsRoot)){
        $path=[string](& $ResolveProjectPath $ProjectsRoot ([string]$name))
        $sessionItems=[System.Collections.Generic.List[object]]::new()
        if($null -ne $JsonReader){foreach($session in & $ListSessions $path $JsonReader){$sessionItems.Add($session)|Out-Null}}else{foreach($session in & $ListSessions $path){$sessionItems.Add($session)|Out-Null}}
        $activeSessions=[System.Collections.Generic.List[object]]::new();foreach($session in $sessionItems){$archivedProperty=$session.PSObject.Properties['archived'];if($null -ne $archivedProperty -and [bool]$archivedProperty.Value){$archivedCopy=$session.PSObject.Copy();$archivedCopy|Add-Member -NotePropertyName project_name -NotePropertyValue ([string]$name) -Force;$archivedSessions.Add($archivedCopy)|Out-Null}else{$activeSessions.Add($session)|Out-Null}}
        $sessionTree=@(Get-AtaraxiaGuiSessionBranchTree $activeSessions.ToArray())
        $projects.Add([pscustomobject][ordered]@{name=[string]$name;path=$path;is_active=([string]$name -ieq $ActiveProjectName);sessions=$sessionTree})
    }
    $recentItems=[System.Collections.Generic.List[object]]::new()
    if($null -ne $JsonReader){foreach($session in & $ListRecentSessions $ProjectsRoot ([Math]::Max(0,$RecentLimit)) $JsonReader){$recentItems.Add($session)|Out-Null}}else{foreach($session in & $ListRecentSessions $ProjectsRoot ([Math]::Max(0,$RecentLimit))){$recentItems.Add($session)|Out-Null}}
    return [pscustomobject][ordered]@{projects=$projects.ToArray();recent_sessions=$recentItems.ToArray();archived_sessions=$archivedSessions.ToArray()}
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

function Get-AtaraxiaGuiSearchSnippet([string]$Text,[string]$Query,[switch]$MatchCase) {
    if([string]::IsNullOrEmpty($Text) -or [string]::IsNullOrEmpty($Query)){return ''}
    $comparison=if($MatchCase){[StringComparison]::Ordinal}else{[StringComparison]::OrdinalIgnoreCase};$matchIndex=$Text.IndexOf($Query,$comparison);if($matchIndex -lt 0){return ''}
    $start=[Math]::Max(0,$matchIndex-72);$hasPrefix=$start -gt 0;$contentLimit=180-[int]$hasPrefix;$hasSuffix=($Text.Length-$start) -gt $contentLimit;if($hasSuffix){$contentLimit--};$length=[Math]::Min($contentLimit,$Text.Length-$start);$snippet=$Text.Substring($start,$length)
    if($hasPrefix){$snippet='…'+$snippet};if(($start+$length) -lt $Text.Length){$snippet+='…'}
    return $snippet
}

function ConvertFrom-AtaraxiaGuiSessionSearchQuery([string]$Query) {
    $text=([string]$Query).Trim();if([string]::IsNullOrWhiteSpace($text) -or $text.Length -gt 256){return $null}
    $tokens=[System.Collections.Generic.List[object]]::new();$token=[Text.StringBuilder]::new();$quoted=$false;$tokenWasQuoted=$false
    for($index=0;$index -lt $text.Length;$index++){$character=$text[$index];if($character -eq '"'){if($quoted){$quoted=$false;if($token.Length -eq 0){return $null};$tokens.Add([pscustomobject]@{text=$token.ToString();quoted=$true});$null=$token.Clear();$tokenWasQuoted=$false}else{if($token.Length -gt 0){return $null};$quoted=$true;$tokenWasQuoted=$true};continue};if([char]::IsWhiteSpace($character) -and -not $quoted){if($token.Length -gt 0){$tokens.Add([pscustomobject]@{text=$token.ToString();quoted=$tokenWasQuoted});$null=$token.Clear();$tokenWasQuoted=$false};continue};$null=$token.Append($character)}
    if($quoted){return $null};if($token.Length -gt 0){$tokens.Add([pscustomobject]@{text=$token.ToString();quoted=$tokenWasQuoted})};if($tokens.Count -eq 0 -or $tokens.Count -gt 24){return $null}
    $groups=[System.Collections.Generic.List[object]]::new();$terms=[System.Collections.Generic.List[object]]::new();$termCount=0;$expectTerm=$false
    foreach($raw in $tokens){$value=[string]$raw.text;if(-not [bool]$raw.quoted -and [string]::Equals($value,'OR',[StringComparison]::OrdinalIgnoreCase)){if($terms.Count -eq 0 -or $groups.Count -ge 7){return $null};$groups.Add(@($terms.ToArray()));$terms.Clear();$expectTerm=$true;continue};$wildcard=$value.Contains('*');if($wildcard -and ([bool]$raw.quoted -or $value.IndexOf('*') -ne $value.Length-1 -or $value.Length -lt 2)){return $null};$pattern=if($wildcard){$value.Substring(0,$value.Length-1)}else{$value};$terms.Add([pscustomobject]@{text=$pattern;wildcard=$wildcard});$termCount++;$expectTerm=$false;if($termCount -gt 16){return $null}}
    if($terms.Count -eq 0 -or $expectTerm){return $null};$groups.Add(@($terms.ToArray()));return [pscustomobject]@{groups=@($groups.ToArray())}
}

function Test-AtaraxiaGuiSessionSearchText([string]$Text,[object]$ParsedQuery,[switch]$MatchCase) {
    if($null -eq $ParsedQuery -or $ParsedQuery.groups -isnot [array]){return $null}
    $comparison=if($MatchCase){[StringComparison]::Ordinal}else{[StringComparison]::OrdinalIgnoreCase};foreach($group in $ParsedQuery.groups){$allTermsMatch=$true;foreach($term in $group){$needle=[string]$term.text;$found=$false;if([bool]$term.wildcard){$offset=0;while($offset -le $Text.Length-$needle.Length){$at=$Text.IndexOf($needle,$offset,$comparison);if($at -lt 0){break};$hasBoundary=$at -eq 0 -or -not ([char]::IsLetterOrDigit($Text[$at-1]) -or $Text[$at-1] -eq '_');if($hasBoundary){$found=$true;break};$offset=$at+1}}else{$found=$Text.IndexOf($needle,$comparison) -ge 0};if(-not $found){$allTermsMatch=$false;break}};if($allTermsMatch){return [string]$group[0].text}}
    return $null
}

function ConvertFrom-AtaraxiaGuiSessionSearchFilters([string]$Query) {
    $filters=[ordered]@{};$remaining=[Text.StringBuilder]::new();$tokenMatches=[regex]::Matches([string]$Query,'"[^"\r\n]*"|[^\s]+')
    foreach($tokenMatch in $tokenMatches){
        $raw=[string]$tokenMatch.Value
        if($raw.StartsWith('"')){$null=$remaining.Append($raw).Append(' ');continue}
        if($raw -match '^(?i)(tag|project|pinned|archived):(.*)$'){
            $key=$Matches[1].ToLowerInvariant();$value=[string]$Matches[2]
            if($filters.Contains($key) -or [string]::IsNullOrWhiteSpace($value)){return [pscustomobject]@{valid=$false;query='';filters=@{}}}
            switch($key){
                'tag' {$filters[$key]=$value}
                'project' {$filters[$key]=($value -replace '_',' ')}
                {$_ -in @('pinned','archived')} {if($value -notmatch '^(?i:true|false)$'){return [pscustomobject]@{valid=$false;query='';filters=@{}}};$filters[$key]=[bool]::Parse($value)}
            }
        } else {$null=$remaining.Append($raw).Append(' ')}
    }
    $textQuery=$remaining.ToString().Trim();$parsed=if(-not [string]::IsNullOrWhiteSpace($textQuery)){ConvertFrom-AtaraxiaGuiSessionSearchQuery $textQuery}else{$null}
    if(-not [string]::IsNullOrWhiteSpace($textQuery) -and $null -eq $parsed){return [pscustomobject]@{valid=$false;query='';filters=@{}}}
    if([string]::IsNullOrWhiteSpace($textQuery) -and $filters.Count -eq 0){return [pscustomobject]@{valid=$false;query='';filters=@{}}}
    return [pscustomobject]@{valid=$true;query=$textQuery;filters=$filters;parsed_query=$parsed}
}

function Search-AtaraxiaGuiSessions([object[]]$Sessions,[string]$Query,[scriptblock]$ReadConversation) {
    $needle=([string]$Query).Trim();if([string]::IsNullOrWhiteSpace($needle) -or $needle.Length -gt 256){return @()};$caseSensitive=$false;if($needle -match '(?i)^case:(.+)$'){$caseSensitive=$true;$needle=$matches[1].Trim();if([string]::IsNullOrWhiteSpace($needle)){return @()}}
    if($ReadConversation -isnot [scriptblock]){throw 'Session search requires a conversation reader.'}
    $search=ConvertFrom-AtaraxiaGuiSessionSearchFilters $needle;if(-not $search.valid){return @()};$needle=[string]$search.query;$filters=$search.filters;$parsedQuery=$search.parsed_query
    $results=[System.Collections.Generic.List[object]]::new()
    foreach($session in @($Sessions)){
        if($null -eq $session){continue}
        $titleProperty=$session.PSObject.Properties['title'];$title=if($null -ne $titleProperty){[string]$titleProperty.Value}else{''}
        $matchedIn=[System.Collections.Generic.List[string]]::new();$snippet='';$tagProperty=$session.PSObject.Properties['tags'];$tags=@();if($null -ne $tagProperty -and $tagProperty.Value -is [array]){$tags=@($tagProperty.Value|ForEach-Object{[string]$_})}
        $matchesFilters=$true
        if($filters.Contains('tag')){$tagValue=[string]$filters.tag;$tagMatch=$false;if($tagValue -ieq 'none'){$tagMatch=$tags.Count -eq 0}else{foreach($tag in $tags){if([string]::Equals($tag,$tagValue,[StringComparison]::OrdinalIgnoreCase)){$tagMatch=$true;$snippet=$tag;break}}};if($tagMatch){$matchedIn.Add('tag')}else{$matchesFilters=$false}}
        if($filters.Contains('project')){$projectProperty=$session.PSObject.Properties['project_name'];$projectName=if($null -ne $projectProperty){[string]$projectProperty.Value}else{''};if([string]::Equals($projectName,[string]$filters.project,[StringComparison]::OrdinalIgnoreCase)){$matchedIn.Add('project')}else{$matchesFilters=$false}}
        foreach($flag in @('pinned','archived')){if($filters.Contains($flag)){$property=$session.PSObject.Properties[$flag];$value=$false;if($null -ne $property -and $property.Value -is [bool]){$value=[bool]$property.Value};if($value -eq [bool]$filters[$flag]){$matchedIn.Add($flag)}else{$matchesFilters=$false}}}
        if(-not $matchesFilters){continue}
        if($null -eq $parsedQuery){$projectProperty=$session.PSObject.Properties['project_name'];$results.Add([pscustomobject][ordered]@{session=$session;project_name=if($null -ne $projectProperty){[string]$projectProperty.Value}else{''};matched_in=@($matchedIn.ToArray());snippet=$snippet});continue}
        $snippet=''
        $textMatched=$false
        if(-not $caseSensitive){foreach($tag in $tags){$tagText=[string]$tag;$matchedTerm=Test-AtaraxiaGuiSessionSearchText $tagText $parsedQuery;if($null -ne $matchedTerm){$textMatched=$true;if(-not $matchedIn.Contains('tag')){$matchedIn.Add('tag')};if([string]::IsNullOrEmpty($snippet)){$snippet=Get-AtaraxiaGuiSearchSnippet $tagText $matchedTerm}}};$titleMatch=Test-AtaraxiaGuiSessionSearchText $title $parsedQuery;if($null -ne $titleMatch){$textMatched=$true;if(-not $matchedIn.Contains('title')){$matchedIn.Add('title')};$snippet=Get-AtaraxiaGuiSearchSnippet $title $titleMatch}}
        if(-not $textMatched){
            $data=& $ReadConversation $session
            if($null -eq $data){continue}
            $conversationProperty=$data.PSObject.Properties['conversation'];$conversation=if($null -ne $conversationProperty){$conversationProperty.Value}else{$null}
            if($null -ne $conversation -and $null -ne $conversation.PSObject.Properties['entries']){
                foreach($entry in @($conversation.entries)){if($null -eq $entry){continue}
                    $bodyProperty=$entry.PSObject.Properties['body'];$body=if($null -ne $bodyProperty){[string]$bodyProperty.Value}else{''}
                    $bodyMatch=Test-AtaraxiaGuiSessionSearchText $body $parsedQuery -MatchCase:$caseSensitive;if($null -ne $bodyMatch){$textMatched=$true;if(-not $matchedIn.Contains('conversation')){$matchedIn.Add('conversation')};if([string]::IsNullOrEmpty($snippet)){$snippet=Get-AtaraxiaGuiSearchSnippet $body $bodyMatch -MatchCase:$caseSensitive}}
                    $candidateProperty=$entry.PSObject.Properties['response_candidates'];if($null -ne $candidateProperty){foreach($candidate in @($candidateProperty.Value)){if($null -eq $candidate){continue};$responseProperty=$candidate.PSObject.Properties['response_text'];$response=if($null -ne $responseProperty){[string]$responseProperty.Value}else{''};$responseMatch=Test-AtaraxiaGuiSessionSearchText $response $parsedQuery -MatchCase:$caseSensitive;if($null -ne $responseMatch){$textMatched=$true;if(-not $matchedIn.Contains('conversation')){$matchedIn.Add('conversation')};if([string]::IsNullOrEmpty($snippet)){$snippet=Get-AtaraxiaGuiSearchSnippet $response $responseMatch -MatchCase:$caseSensitive}}}}
                }
            }
            $stateProperty=$data.PSObject.Properties['state'];$state=if($null -ne $stateProperty){$stateProperty.Value}else{$null}
            if($null -ne $state -and $null -ne $state.PSObject.Properties['history']){foreach($item in @($state.history)){if($null -eq $item){continue};$resultProperty=$item.PSObject.Properties['result'];$roleResult=if($null -ne $resultProperty){$resultProperty.Value}else{$null};if($null -eq $roleResult){continue};foreach($field in @('role_text','response_text')){$fieldProperty=$roleResult.PSObject.Properties[$field];$value=if($null -ne $fieldProperty){[string]$fieldProperty.Value}else{''};$roleMatch=Test-AtaraxiaGuiSessionSearchText $value $parsedQuery -MatchCase:$caseSensitive;if($null -ne $roleMatch){$textMatched=$true;if(-not $matchedIn.Contains('role_result')){$matchedIn.Add('role_result')};if([string]::IsNullOrEmpty($snippet)){$snippet=Get-AtaraxiaGuiSearchSnippet $value $roleMatch -MatchCase:$caseSensitive}}}}}
        }
        if($textMatched){$projectProperty=$session.PSObject.Properties['project_name'];$results.Add([pscustomobject][ordered]@{session=$session;project_name=if($null -ne $projectProperty){[string]$projectProperty.Value}else{''};matched_in=@($matchedIn.ToArray());snippet=$snippet})}
    }
    return @($results.ToArray())
}

function Get-AtaraxiaGuiRelatedConversationSearchEntries([object[]]$Entries) {
    $candidates=[Collections.Generic.List[object]]::new();$totalCharacters=0;$entryIndex=0
    foreach($entry in @($Entries)){
        if($null -ne $entry){$kindProperty=$entry.PSObject.Properties['kind'];$kind=if($null -ne $kindProperty){[string]$kindProperty.Value}else{''};if($kind -in @('user_query','assistant_report')){$bodyProperty=$entry.PSObject.Properties['body'];$body=if($null -ne $bodyProperty){[string]$bodyProperty.Value}else{''};if(-not [string]::IsNullOrWhiteSpace($body)){$boundedBody=$body;if($boundedBody.Length -gt 4096){$boundedBody=$boundedBody.Substring(0,4096)};$totalCharacters+=$boundedBody.Length;if($candidates.Count -ge 128 -or $totalCharacters -gt 131072){throw 'Related conversation search exceeds its bounded history limit.'};$timestampProperty=$entry.PSObject.Properties['timestamp'];$timestamp=if($null -ne $timestampProperty){[string]$timestampProperty.Value}else{''};$sourceIndexProperty=$entry.PSObject.Properties['entry_index'];$sourceIndex=if($null -ne $sourceIndexProperty){[int]$sourceIndexProperty.Value}else{$entryIndex};$candidates.Add([pscustomobject]@{entry_index=$sourceIndex;kind=$kind;body=$boundedBody;timestamp=$timestamp})}}
        }
        $entryIndex++
    }
    return @($candidates.ToArray())
}

function Find-AtaraxiaGuiRelatedConversationEntries([object[]]$Entries,[string]$Query,[scriptblock]$EmbeddingProvider,[int]$MaximumResults=5) {
    $queryText=([string]$Query).Trim();if([string]::IsNullOrWhiteSpace($queryText)){return @()}
    if($queryText.Length -gt 4096){throw 'Related conversation search query exceeds its size limit.'}
    if($MaximumResults -lt 1 -or $MaximumResults -gt 10){throw 'Related conversation result count is outside its supported range.'}
    if($EmbeddingProvider -isnot [scriptblock]){throw 'Related conversation search requires an explicit local embedding adapter.'}
    $candidates=@(Get-AtaraxiaGuiRelatedConversationSearchEntries $Entries)
    if($candidates.Count -eq 0){return @()}
    $texts=[Collections.Generic.List[string]]::new();$texts.Add($queryText);foreach($candidate in $candidates){$texts.Add([string]$candidate.body)}
    $response=& $EmbeddingProvider @($texts.ToArray());if($null -eq $response -or $null -eq $response.PSObject.Properties['vectors']){throw 'Related conversation embedding adapter returned no vectors.'}
    $vectors=@($response.vectors);if($vectors.Count -ne $texts.Count){throw 'Related conversation embedding count does not match its input.'}
    $dimension=@($vectors[0]).Count;if($dimension -lt 1 -or $dimension -gt 8192){throw 'Related conversation embedding dimensions are outside the supported range.'}
    foreach($vector in $vectors){if(@($vector).Count -ne $dimension){throw 'Related conversation embedding dimensions are inconsistent.'};foreach($value in @($vector)){if($value -isnot [ValueType] -or [double]::IsNaN([double]$value) -or [double]::IsInfinity([double]$value)){throw 'Related conversation embedding contains a non-finite value.'}}}
    $queryVector=@($vectors[0]);$queryNorm=[double]0;foreach($value in $queryVector){$queryNorm+=[double]$value*[double]$value};if($queryNorm -le 0){return @()}
    $ranked=[Collections.Generic.List[object]]::new();for($index=0;$index -lt $candidates.Count;$index++){$vector=@($vectors[$index+1]);$dot=[double]0;$norm=[double]0;for($dimensionIndex=0;$dimensionIndex -lt $dimension;$dimensionIndex++){$dot+=[double]$queryVector[$dimensionIndex]*[double]$vector[$dimensionIndex];$norm+=[double]$vector[$dimensionIndex]*[double]$vector[$dimensionIndex]};if($norm -le 0){continue};$similarity=$dot/[math]::Sqrt($queryNorm*$norm);if($similarity -lt 0.15){continue};$candidate=$candidates[$index];$ranked.Add([pscustomobject][ordered]@{entry_index=[int]$candidate.entry_index;kind=[string]$candidate.kind;body=[string]$candidate.body;timestamp=[string]$candidate.timestamp;similarity=[math]::Round($similarity,6)})}
    return @($ranked.ToArray()|Sort-Object -Property @{Expression='similarity';Descending=$true},@{Expression='entry_index';Descending=$false}|Select-Object -First $MaximumResults)
}

function Invoke-AtaraxiaGuiConversationFileExport([object]$Session,[string]$Format,[scriptblock]$PickDirectory,[scriptblock]$PromptFileName,[scriptblock]$ConfirmOverwrite,[scriptblock]$ReadSession,[scriptblock]$WriteFile) {
    if($null -eq $Session -or [string]::IsNullOrWhiteSpace([string]$Session.id)){throw 'Conversation file export requires a session.'}
    foreach($port in @($PickDirectory,$PromptFileName,$ConfirmOverwrite,$ReadSession,$WriteFile)){if($port -isnot [scriptblock]){throw 'Conversation file export requires directory, filename, confirmation, read, and write ports.'}}
    $directory=[string](& $PickDirectory $Session);if([string]::IsNullOrWhiteSpace($directory)){return [pscustomobject]@{status='cancelled';path='';format=$Format}}
    $fileName=& $PromptFileName $Session $Format;if($null -eq $fileName -or [string]::IsNullOrWhiteSpace([string]$fileName)){return [pscustomobject]@{status='cancelled';path='';format=$Format}}
    $destination=Resolve-AtaraxiaConversationExportPath $directory ([string]$fileName) $Format
    if(Test-Path -LiteralPath $destination){if(-not [bool](& $ConfirmOverwrite $destination)){return [pscustomobject]@{status='cancelled';path=$destination;format=$Format}}}
    $data=& $ReadSession $Session;if($null -eq $data -or $null -eq $data.PSObject.Properties['conversation']){throw 'Conversation file export reader returned no conversation.'}
    $stateProperty=$data.PSObject.Properties['state'];$state=if($null -ne $stateProperty){$stateProperty.Value}else{$null};$content=ConvertTo-AtaraxiaConversationExport $Session $data.conversation $state $Format
    $written=& $WriteFile $destination $content;if([IO.Path]::GetFullPath([string]$written) -ine [IO.Path]::GetFullPath($destination)){throw 'Conversation file export adapter wrote to a different destination.'}
    return [pscustomobject]@{status='saved';path=$destination;format=$Format}
}

function Invoke-AtaraxiaGuiConversationImport([string]$Content,[ValidateSet('json','jsonl')][string]$Format,[scriptblock]$CreateSession,[scriptblock]$SaveConversation,[scriptblock]$RemoveSession,[string]$ConversationId='',[scriptblock]$UpdateSessionMetadata=$null) {
    foreach($port in @($CreateSession,$SaveConversation,$RemoveSession)){if($port -isnot [scriptblock]){throw 'Conversation import requires create, save, and cleanup ports.'}}
    $imported=ConvertFrom-AtaraxiaConversationImport $Content $Format 16777216 20000 $ConversationId
    $created=$null
    $metadataProperty=Get-StructuredProperty $imported 'session_metadata';$sessionMetadata=if($metadataProperty.exists){$metadataProperty.value}else{$null};$hasImportedSessionMetadata=$null -ne $sessionMetadata -and (@($sessionMetadata.tags).Count -gt 0 -or [bool]$sessionMetadata.pinned -or [bool]$sessionMetadata.archived)
    if($hasImportedSessionMetadata -and $UpdateSessionMetadata -isnot [scriptblock]){throw 'Conversation import requires a session-metadata adapter for imported tags, pin, or archive state.'}
    try{$created=& $CreateSession ([string]$imported.session_title);if($null -eq $created -or $null -eq $created.PSObject.Properties['session'] -or $null -eq $created.session -or [string]::IsNullOrWhiteSpace([string]$created.session.id)){throw 'Conversation import session creator returned invalid metadata.'};if($hasImportedSessionMetadata){& $UpdateSessionMetadata $created.session $sessionMetadata|Out-Null};& $SaveConversation $created.session $imported.conversation}
    catch{$importError=$_;if($null -ne $created -and $null -ne $created.PSObject.Properties['session'] -and $null -ne $created.session){try{& $RemoveSession $created.session}catch{throw [InvalidOperationException]::new("Conversation import failed: $($importError.Exception.Message). The newly created empty session could not be removed: $($_.Exception.Message)",$importError.Exception)}};throw $importError}
    return [pscustomobject][ordered]@{session=$created.session;task_path=[string]$created.task_path;conversation=$imported.conversation;session_metadata=$sessionMetadata;source_format=$imported.source_format;message_count=[int]$imported.message_count;skipped_empty_messages=[int]$imported.skipped_empty_messages}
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
    $promptInspectionEvents=[System.Collections.Generic.List[object]]::new()
    for($index=0;$index -lt $Lines.Count;$index++){
        $line=[string]$Lines[$index]
        if($line.StartsWith('[ATARAXIA_PROMPT_INSPECTION_V1]',[StringComparison]::Ordinal)){try{$inspection=ConvertFrom-AtaraxiaPromptInspectionEventLine $line;if($null -ne $inspection){$promptInspectionEvents.Add($inspection)}}catch{}}
        $event=ConvertFrom-AtaraxiaGuiRunOutput $line
        if($null -ne $event){$events.Add($event)}
        if($line -match '^\s*Result:\s*'){$resultEvents.Add($line.Trim())}
    }
    $responseMarker='[ATARAXIA_MODEL_RESPONSE_JSON]';$markerIndex=$ErrorText.IndexOf($responseMarker,[StringComparison]::Ordinal)
    if($markerIndex -ge 0){$errorPrefix=$ErrorText.Substring(0,$markerIndex);$rawResponseSuffix=$ErrorText.Substring($markerIndex+$responseMarker.Length);$cleanPrefix=[regex]::Replace($errorPrefix,'\x1B(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1B\\))','') -replace '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]','';$cleanError=$cleanPrefix.TrimEnd()+$rawResponseSuffix}
    else{$cleanError=[regex]::Replace($ErrorText,'\x1B(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1B\\))','') -replace '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]','';$cleanError=$cleanError.Trim()}
    return [pscustomobject][ordered]@{role_events=@($events);result_events=@($resultEvents);prompt_inspection_events=@($promptInspectionEvents.ToArray());error_text=$cleanError}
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

function Invoke-AtaraxiaGuiWindowShortcut([string]$Key,[string]$Modifiers,[string]$ActiveProject,[string]$PendingProject,[bool]$HasDraft,[scriptblock]$ConfirmDraft,[scriptblock]$NavigateToConversation,[scriptblock]$BeginSession,[scriptblock]$FocusSessionSearch,[scriptblock]$FocusRequest,[scriptblock]$ToggleSettings) {
    $action=Resolve-AtaraxiaGuiWindowShortcut $Key $Modifiers
    if($action -eq 'none'){return [pscustomobject][ordered]@{status='ignored';action=$action;project_name=''}}
    if($action -eq 'toggle_settings'){if($ToggleSettings -isnot [scriptblock]){throw 'A settings toggle adapter is required.'};& $ToggleSettings;return [pscustomobject][ordered]@{status='executed';action=$action;project_name=''}}
    if($action -eq 'focus_request'){foreach($dependency in @($NavigateToConversation,$FocusRequest)){if($dependency -isnot [scriptblock]){throw 'Request focus shortcut action dependencies must be explicit adapters.'};& $dependency};return [pscustomobject][ordered]@{status='executed';action=$action;project_name=''}}
    foreach($dependency in @($NavigateToConversation, $(if($action -eq 'new_session'){$BeginSession}else{$FocusSessionSearch}))){if($dependency -isnot [scriptblock]){throw 'GUI window shortcut action dependencies must be explicit adapters.'}}
    if($action -eq 'new_session'){
        $projectName=if(-not [string]::IsNullOrWhiteSpace($PendingProject)){$PendingProject.Trim()}else{$ActiveProject.Trim()}
        if([string]::IsNullOrWhiteSpace($projectName)){return [pscustomobject][ordered]@{status='unavailable';action=$action;project_name=''}}
        if($HasDraft){if($ConfirmDraft -isnot [scriptblock]){throw 'A draft discard confirmation adapter is required.'};if(-not [bool](& $ConfirmDraft $projectName)){return [pscustomobject][ordered]@{status='cancelled';action=$action;project_name=$projectName}}}
        & $NavigateToConversation
        & $BeginSession $projectName
        return [pscustomobject][ordered]@{status='executed';action=$action;project_name=$projectName}
    }
    & $NavigateToConversation
    & $FocusSessionSearch
    return [pscustomobject][ordered]@{status='executed';action=$action;project_name=''}
}
