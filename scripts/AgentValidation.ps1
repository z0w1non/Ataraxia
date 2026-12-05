Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'Localization.ps1')
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'RoleContracts.ps1')
. (Join-Path $PSScriptRoot 'AgentWorkflow.ps1')

function Get-AgentExplicitArtifactHeadings([object]$Task) {
    $parts=[System.Collections.Generic.List[string]]::new()
    $goal=Get-StructuredProperty $Task 'goal';if($goal.exists){$parts.Add([string]$goal.value)}
    $constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$parts.Add([string]$constraint)}}
    $text=$parts -join "`n";$headings=[System.Collections.Generic.List[string]]::new();$artifactPaths=@(Get-AgentExplicitArtifactPaths $Task)
    foreach($match in [regex]::Matches($text,'[「『“"`](?<heading>[^」』”"`\r\n]{1,120})[」』”"`]')){
        $start=[Math]::Max(0,$match.Index-100);$length=[Math]::Min($text.Length-$start,$match.Length+200);$nearby=$text.Substring($start,$length)
        if($nearby -match '(?i)\b(?:headings?|sections?|section headers?)\b|見出し|章題|セクション名'){$heading=[string]$match.Groups['heading'].Value.Trim();$prefixContext=$text.Substring($start,[Math]::Max(0,$match.Index-$start));$isQuotedBulletPrefix=($heading -match '[:：]$' -and $prefixContext -match '(?i)(?:箇条書き|bullets?).{0,30}(?:prefix|label|冒頭|先頭|ラベル)|(?:prefix|label|冒頭|先頭|ラベル).{0,30}(?:箇条書き|bullets?)');if(-not $isQuotedBulletPrefix -and -not [string]::IsNullOrWhiteSpace($heading) -and $artifactPaths -cnotcontains $heading -and -not $headings.Contains($heading)){$headings.Add($heading)}}
    }
    if($headings.Count -eq 0){foreach($match in [regex]::Matches($text,'(?i)\bheadings?\s+(?<list>[^.!?\r\n]+)')){
        $items=[string]$match.Groups['list'].Value -replace '[「」『』"“”`]',''
        foreach($item in ($items -split '\s*,\s*|\s+and\s+|\s+&\s+|；|;|，|、')){$heading=$item.Trim().Trim(':','：').Trim();if($heading -match '^(?i:with|including|exactly|the|and)\s+(.+)$'){$heading=$Matches[1].Trim()};if(-not [string]::IsNullOrWhiteSpace($heading) -and $heading.Length -le 120 -and $artifactPaths -cnotcontains $heading -and -not $headings.Contains($heading)){$headings.Add($heading)}}
    }}
    return @($headings.ToArray())
}

function Get-AgentExplicitArtifactPaths([object]$Task) {
    $parts=[System.Collections.Generic.List[string]]::new()
    $goal=Get-StructuredProperty $Task 'goal';if($goal.exists){$parts.Add([string]$goal.value)}
    $constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$parts.Add([string]$constraint)}}
    $text=$parts -join "`n";$paths=[System.Collections.Generic.List[string]]::new()
    foreach($match in [regex]::Matches($text,'(?<![\p{L}\p{N}_./\\-])(?<path>(?:[\p{L}\p{N}_.-]+[\\/])*[\p{L}\p{N}_-]+\.[\p{L}\p{N}]{1,12})(?![\p{L}\p{N}_-])')){
        if([string]::IsNullOrWhiteSpace((Get-AgentExplicitArtifactAction $Task ([string]$match.Groups['path'].Value)))){continue}
        $path=[string]$match.Groups['path'].Value;if(-not $paths.Contains($path)){$paths.Add($path)}
    }
    return @($paths.ToArray())
}

function Get-AgentExplicitArtifactAction([object]$Task,[string]$Path) {
    $parts=[System.Collections.Generic.List[string]]::new();$goal=Get-StructuredProperty $Task 'goal';if($goal.exists){$parts.Add([string]$goal.value)};$constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$parts.Add([string]$constraint)}}
    $text=$parts -join "`n";$match=[regex]::Match($text,[regex]::Escape($Path));if(-not $match.Success){return ''}
    $start=[Math]::Max(0,$match.Index-60);$length=[Math]::Min($text.Length-$start,$match.Length+60);$nearby=$text.Substring($start,$length)
    $actions=[regex]::Matches($nearby,'(?i)\b(?<action>delete|remove|edit|modify|update|create|write|generate|save)\b|(?<action>削除|編集|変更|更新|作成|書き|生成|保存)')
    $nearest=$null;$nearestDistance=[int]::MaxValue
    foreach($candidate in $actions){$absolute=$start+$candidate.Index;$distance=[Math]::Abs($absolute-$match.Index);if($distance -lt $nearestDistance){$nearest=$candidate;$nearestDistance=$distance}}
    if($null -eq $nearest -or $nearestDistance -gt 60){return ''}
    $actionPosition=$start+$nearest.Index;$prefixStart=[Math]::Max(0,$actionPosition-36);$prefix=$text.Substring($prefixStart,$actionPosition-$prefixStart);$suffixStart=$actionPosition+$nearest.Length;$suffixLength=[Math]::Min($text.Length-$suffixStart,24);$suffix=if($suffixLength -gt 0){$text.Substring($suffixStart,$suffixLength)}else{''};if($prefix -match '(?i)\b(?:do\s+not|don''t|never|must\s+not)\s+(?:(?:\w+)\s+){0,2}$' -or $suffix -match '^(?:\s*しない(?:で)?|\s*禁止|\s*不要)'){return ''}
    $verb=[string]$nearest.Groups['action'].Value
    $actionPosition=$start+$nearest.Index;if($actionPosition -lt $match.Index){$between=$text.Substring($actionPosition+$nearest.Length,$match.Index-($actionPosition+$nearest.Length));if($between -match '(?i)\b(?:from|using|based\s+on|according\s+to|via)\b|から|に基づ|を参考|を参照|を利用'){return ''}}
    if($verb -match '(?i)^(delete|remove|削除)$'){return 'delete'}
    if($verb -match '(?i)^(edit|modify|update|編集|変更|更新)$'){return 'modify'}
    return 'create'
}

function Assert-AgentRequestedArtifactChanges([object]$Task,[object]$ExecutorOutput) {
    $required=@(Get-AgentExplicitArtifactPaths $Task);if($required.Count -eq 0){return $true}
    $property=Get-StructuredProperty $ExecutorOutput 'file_changes';$changes=if($property.exists){@($property.value)}else{@()}
    $duplicatePaths=@($changes|Group-Object -Property path|Where-Object{$_.Count -gt 1}|ForEach-Object{[string]$_.Name});if($duplicatePaths.Count -gt 0){throw ('Executor output repeats artifact path(s): {0}' -f ($duplicatePaths -join ', '))}
    foreach($path in $required){$expected=Get-AgentExplicitArtifactAction $Task $path;$match=@($changes|Where-Object{[string]$_.path -ceq $path -and ([string]$_.action -ceq $expected -or [string]::IsNullOrWhiteSpace($expected))});if($match.Count -eq 0){throw ('Executor output does not include the requested {0} change for {1}.' -f $(if([string]::IsNullOrWhiteSpace($expected)){'file'}else{$expected}),$path)}}
    return $true
}

function Assert-AgentRequestedArtifactVerification([object]$Task,[object]$VerifierOutput,[object[]]$WorkspaceFiles=@()) {
    $required=@(Get-AgentExplicitArtifactPaths $Task)
    if($required.Count -eq 0){return $true}
    $verified=Get-StructuredProperty $VerifierOutput 'verified'
    if(-not $verified.exists){throw 'Verifier did not return a verification status.'}
    if($verified.value -eq $false){return $true}
    if($verified.value -ne $true){throw 'Verifier did not return a valid verification status.'}
    $evidenceProperty=Get-StructuredProperty $VerifierOutput 'evidence'
    $evidence=if($evidenceProperty.exists){@($evidenceProperty.value|ForEach-Object{[string]$_}|Where-Object{-not [string]::IsNullOrWhiteSpace($_)})}else{@()}
    $artifactFiles=[System.Collections.Generic.List[object]]::new()
    foreach($path in $required){
        $pathEvidence=@($evidence|Where-Object{$_.IndexOf($path,[StringComparison]::OrdinalIgnoreCase) -ge 0})
        if($pathEvidence.Count -eq 0){throw "Verifier evidence does not identify explicitly requested artifact '$path'."}
        $action=Get-AgentExplicitArtifactAction $Task $path
        $matches=@($WorkspaceFiles|Where-Object{[string]$_.path -ceq $path})
        if($action -eq 'delete'){
            if($matches.Count -gt 0){throw "Verifier cannot confirm deletion because '$path' still exists in the workspace."}
            continue
        }
        if($matches.Count -ne 1 -or $matches[0].content_available -ne $true){throw "Verifier cannot confirm '$path' because its current workspace content is unavailable."}
        $artifactFiles.Add($matches[0])
    }
    $requiredHeadings=@(Get-AgentExplicitArtifactHeadings $Task)
    $maximumLines=Get-AgentExplicitArtifactMaximumLines $Task
    foreach($artifact in $artifactFiles){
        $content=[string]$artifact.content
        if($null -ne $maximumLines){$reader=[IO.StringReader]::new($content);$lineCount=0;try{while($null -ne $reader.ReadLine()){$lineCount++}}finally{$reader.Dispose()};if($lineCount -gt [int]$maximumLines){throw "Verifier cannot confirm '$($artifact.path)' because its current content has $lineCount lines; the maximum is $maximumLines lines."}}
        if($requiredHeadings.Count -gt 0){
            $observed=[System.Collections.Generic.List[string]]::new()
            foreach($line in ($content -split "`r`n|`n|`r")){$value=$line.Trim();if($value -match '^#{1,6}\s+(.+?)\s*#*\s*$'){$value=$Matches[1].Trim()};if($requiredHeadings -ccontains $value){$observed.Add($value)}}
            $cursor=0;foreach($heading in $requiredHeadings){$foundIndex=-1;for($index=$cursor;$index -lt $observed.Count;$index++){if($observed[$index] -ceq [string]$heading){$foundIndex=$index;break}};if($foundIndex -lt 0){throw "Verifier cannot confirm explicitly requested heading '$heading' in current workspace content for '$($artifact.path)'."};$cursor=$foundIndex+1}
        }
        Assert-AgentRequestedArtifactBullets $Task $content ([string]$artifact.path)|Out-Null
    }
    foreach($heading in $requiredHeadings){
        $headingEvidence=@($evidence|Where-Object{$_.IndexOf($heading,[StringComparison]::OrdinalIgnoreCase) -ge 0})
        if($headingEvidence.Count -eq 0){throw "Verifier evidence does not identify explicitly requested heading '$heading'."}
    }
    return $true
}

function Set-AgentVerifierArtifactScopeSummary([object]$Task,[object]$VerifierOutput,[string]$UserOutputLanguage,[bool]$Verified) {
    $paths=@(Get-AgentExplicitArtifactPaths $Task)
    if($paths.Count -eq 0){return $VerifierOutput}
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $VerifierOutput -Depth 100)
    $isEnglish=$UserOutputLanguage -match '^(?i:en|english|英語)$'
    if(-not $Verified){
        if($isEnglish){$roleText='The requested artifact criteria could not be confirmed; the result is unverified.';$resultText='The verifier returned verified=false. Review the listed findings before treating the artifact as complete.'}
        else{$roleText='要求された成果物条件を確認できず、未検証として記録しました。';$resultText='要求された成果物条件を確認できず、Verifierは verified=false を返しました。成果物を完了済みとして扱う前に所見を確認してください。'}
    }else{
        $criteria=[System.Collections.Generic.List[string]]::new()
        $criteria.Add($(if($isEnglish){'artifact existence and readability'}else{'成果物の存在と読み取り可否'}))
        $headings=@(Get-AgentExplicitArtifactHeadings $Task)
        if($headings.Count -gt 0){$criteria.Add($(if($isEnglish){'requested heading order: '+($headings -join ', ')}else{'要求された見出し順: '+($headings -join '、')}))}
        $maximumLines=Get-AgentExplicitArtifactMaximumLines $Task
        if($null -ne $maximumLines){$criteria.Add($(if($isEnglish){'maximum line count'}else{'最大行数'}))}
        $constraintText=(@(Get-StructuredProperty $Task 'constraints'|ForEach-Object{$_.value}) -join "`n")
        if($constraintText -match '(?i)bullet|箇条書き'){$criteria.Add($(if($isEnglish){'requested bullet structure'}else{'要求された箇条書き構造'}))}
        $artifactLabel=if($isEnglish){@($paths|ForEach-Object{'`'+$_+'`'}) -join ', '}else{@($paths|ForEach-Object{'「'+$_+'」'}) -join '、'}
        $criteriaLabel=$criteria -join $(if($isEnglish){'; '}else{'、'})
        if($isEnglish){$roleText='Reported only the artifact checks confirmed by the local workspace.';$resultText="Verifier returned verified=true. Local checks confirmed $criteriaLabel for $artifactLabel. Semantic correctness and the factual validity of prior-role conclusions were not independently assessed."}
        else{$roleText='ローカル確認で裏付けた成果物条件に範囲を限定して報告しました。';$resultText="Verifierは verified=true を返しました。ローカル検査で $artifactLabel の${criteriaLabel}を確認しました。意味的な正しさと先行ロールの結論の事実妥当性は独立確認していません。"}
    }
    if($null -ne $copy.PSObject.Properties['role_text']){$copy.role_text=$roleText}else{$copy|Add-Member -MemberType NoteProperty -Name role_text -Value $roleText}
    if($null -ne $copy.PSObject.Properties['result']){$copy.result=$resultText}else{$copy|Add-Member -MemberType NoteProperty -Name result -Value $resultText}
    return $copy
}
function Normalize-AgentRequestedArtifactVerification([object]$Task,[object]$VerifierOutput,[object[]]$WorkspaceFiles=@(),[string]$UserOutputLanguage='Japanese') {
    $verified=Get-StructuredProperty $VerifierOutput 'verified'
    if(@(Get-AgentExplicitArtifactPaths $Task).Count -eq 0){return $VerifierOutput}
    if(-not $verified.exists){throw 'Verifier did not return a verification status.'}
    if($verified.value -eq $false){return Set-AgentVerifierArtifactScopeSummary $Task $VerifierOutput $UserOutputLanguage $false}
    if($verified.value -ne $true){throw 'Verifier did not return a valid verification status.'}
    try{
        $requiredPaths=@(Get-AgentExplicitArtifactPaths $Task)
        $requiredHeadings=@(Get-AgentExplicitArtifactHeadings $Task)
        if($requiredHeadings.Count -eq 0){Assert-AgentRequestedArtifactVerification $Task $VerifierOutput $WorkspaceFiles|Out-Null;return Set-AgentVerifierArtifactScopeSummary $Task $VerifierOutput $UserOutputLanguage $true}
        $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $VerifierOutput -Depth 100)
        $evidenceProperty=Get-StructuredProperty $copy 'evidence'
        $evidence=[System.Collections.Generic.List[string]]::new()
        if($evidenceProperty.exists){foreach($item in @($evidenceProperty.value|ForEach-Object{[string]$_}|Where-Object{-not [string]::IsNullOrWhiteSpace($_)})){$evidence.Add($item)}}
        foreach($path in $requiredPaths){
            if(@($evidence|Where-Object{$_.IndexOf($path,[StringComparison]::OrdinalIgnoreCase) -ge 0}).Count -eq 0){throw "Verifier evidence does not identify explicitly requested artifact '$path'."}
            $artifact=@($WorkspaceFiles|Where-Object{[string]$_.path -ceq $path})
            if($artifact.Count -ne 1 -or $artifact[0].content_available -ne $true){throw "Verifier cannot confirm '$path' because its current workspace content is unavailable."}
            $lines=[string]$artifact[0].content -split "`r`n|`n|`r"
            for($lineIndex=0;$lineIndex -lt $lines.Count;$lineIndex++){
                $observed=$lines[$lineIndex].Trim()
                if($observed -match '^#{1,6}\s+(.+?)\s*#*\s*$'){$observed=$Matches[1].Trim()}
                foreach($heading in $requiredHeadings){
                    if($observed -ceq [string]$heading -and @($evidence|Where-Object{$_.IndexOf([string]$heading,[StringComparison]::OrdinalIgnoreCase) -ge 0}).Count -eq 0){
                        if($UserOutputLanguage -match '^(?i:en|english|英語)$'){$evidence.Add("Local workspace check: '$path' contains requested heading '$heading' at line $($lineIndex+1).")}
                        else{$evidence.Add("ローカル確認: '$path' の$($lineIndex+1)行目に要求された見出し '$heading' が存在します。")}
                    }
                }
            }
        }
        $copy.evidence=@($evidence.ToArray())
        Assert-AgentRequestedArtifactVerification $Task $copy $WorkspaceFiles|Out-Null
        return Set-AgentVerifierArtifactScopeSummary $Task $copy $UserOutputLanguage $true
    }
    catch{
        $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $VerifierOutput -Depth 100)
        $copy.verified=$false
        $copy.findings=@($_.Exception.Message)
        return Set-AgentVerifierArtifactScopeSummary $Task $copy $UserOutputLanguage $false
    }
}

function Normalize-AgentIncompleteReporterOutput([object]$Task,[object]$State,[object]$Config,[object]$ReporterOutput) {
    $verifierEntry=@($State.history|Where-Object{$_.role -ceq 'verifier' -and $_.status -ceq 'complete'}|Select-Object -Last 1)
    if($verifierEntry.Count -eq 0){return $ReporterOutput}
    $verified=Get-StructuredProperty $verifierEntry[0].result 'verified'
    if(-not $verified.exists -or $verified.value -ne $false){return $ReporterOutput}
    $language=[string](Get-StructuredProperty $Config 'user_output_language').value
    $languageCode=if($language -match '^(?i:en|english|英語)$'){'en'}else{'ja'}
    $localePath=Join-Path (Join-Path (Split-Path -Parent $PSScriptRoot) 'locales') ($languageCode+'.json')
    $locale=Get-Content -LiteralPath $localePath -Raw -Encoding UTF8|ConvertFrom-Json
    $paths=@(Get-AgentExplicitArtifactPaths $Task)
    $subject=if($paths.Count -gt 0){$labels=if($languageCode -eq 'en'){@($paths|ForEach-Object{'"'+$_+'"'})}else{@($paths|ForEach-Object{'「'+$_+'」'})};$labels -join ', '}else{[string]$locale.reporter_incomplete_requirements}
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $ReporterOutput -Depth 100)
    $copy.response_text=[string]::Format([Globalization.CultureInfo]::InvariantCulture,[string]$locale.reporter_incomplete_artifact,$subject)
    $copy.role_text=[string]$locale.reporter_incomplete_role_text
    $copy.result=[string]$locale.reporter_incomplete_result
    return $copy
}

function Get-AgentReporterChangedFilePaths([object]$ExecutorEntry) {
    $paths=[System.Collections.Generic.List[string]]::new();$collections=[System.Collections.Generic.List[object]]::new()
    $outer=Get-StructuredProperty $ExecutorEntry 'files_changed';if($outer.exists){$collections.Add(@($outer.value))}
    $result=Get-StructuredProperty $ExecutorEntry 'result';if($result.exists){$nested=Get-StructuredProperty $result.value 'file_changes';if($nested.exists){$collections.Add(@($nested.value))}}
    $effects=Get-StructuredProperty $ExecutorEntry 'execution_effects';if($effects.exists){$nested=Get-StructuredProperty $effects.value 'files_changed';if($nested.exists){$collections.Add(@($nested.value))}}
    foreach($collection in $collections){foreach($item in @($collection)){$pathProperty=Get-StructuredProperty $item 'path';$path=if($pathProperty.exists){[string]$pathProperty.value}elseif($item -is [string]){[string]$item}else{''};if(-not [string]::IsNullOrWhiteSpace($path) -and -not $paths.Contains($path)){$paths.Add($path)}}}
    return @($paths.ToArray())
}

function Normalize-AgentReporterCommandEvidence([object]$State,[object]$ReporterOutput,[string]$Language='Japanese') {
    $history=Get-StructuredProperty $State 'history';if(-not $history.exists){return $ReporterOutput}
    $changedPaths=[System.Collections.Generic.List[string]]::new()
    $records=[System.Collections.Generic.List[object]]::new()
    foreach($entry in @($history.value)){
        $role=Get-StructuredProperty $entry 'role';if(-not $role.exists -or [string]$role.value -cne 'executor'){continue}
        foreach($path in @(Get-AgentReporterChangedFilePaths $entry)){if(-not $changedPaths.Contains([string]$path)){$changedPaths.Add([string]$path)}}
        $commands=Get-StructuredProperty $entry 'commands_run';if(-not $commands.exists){continue}
        foreach($commandRecord in @($commands.value)){
            $command=Get-StructuredProperty $commandRecord 'command';$exitCode=Get-StructuredProperty $commandRecord 'exit_code';$timedOut=Get-StructuredProperty $commandRecord 'timed_out'
            if(-not $command.exists -or [string]::IsNullOrWhiteSpace([string]$command.value) -or -not $exitCode.exists -or -not $timedOut.exists){continue}
            $normalizedCommand=[regex]::Replace(([string]$command.value).Trim(),'[\r\n\t ]+',' ')
            if($normalizedCommand.Length -gt 320){$normalizedCommand=$normalizedCommand.Substring(0,317)+'...'}
            $successOutput='';$stdout=Get-StructuredProperty $commandRecord 'stdout';if($exitCode.value -eq 0 -and $stdout.exists){$successOutput=@(([string]$stdout.value -split '\r?\n')|ForEach-Object{$_.Trim()}|Where-Object{$_ -match '(?i)^Passed\s+\d+\s+[\w -]{1,50}\bcases?\.?$' -and $_.Length -le 160}|Select-Object -First 1)};if($null -eq $successOutput){$successOutput=''}
            $records.Add([pscustomobject]@{command=$normalizedCommand;exit_code=[int]$exitCode.value;timed_out=([bool]$timedOut.value);success_output=[string]$successOutput})
        }
    }
    if($records.Count -eq 0 -and $changedPaths.Count -eq 0){return $ReporterOutput}
    $isEnglish=$Language -match '^(?i:en|english|英語)$';$lines=[System.Collections.Generic.List[string]]::new()
    if($changedPaths.Count -gt 0){$pathList=@($changedPaths|Select-Object -First 10);$pathLabel=if($isEnglish){'Changed files: '+($pathList -join ', ')}else{'変更ファイル: '+($pathList -join '、')};$lines.Add($pathLabel)}
    foreach($record in $records){
        if($isEnglish){$timeoutText=if($record.timed_out){'timed out'}else{'no timeout'};$line="Executed command: $($record.command) (exit code $($record.exit_code), $timeoutText).";if(-not [string]::IsNullOrWhiteSpace($record.success_output)){$line+=' Verified output: '+$record.success_output};$lines.Add($line)}
        else{$timeoutText=if($record.timed_out){'タイムアウトあり'}else{'タイムアウトなし'};$line="実行記録: $($record.command)（終了コード $($record.exit_code)、$timeoutText）。";if(-not [string]::IsNullOrWhiteSpace($record.success_output)){$line+=" 確認済み出力: $($record.success_output)"};$lines.Add($line)}
    }
    $response=Get-StructuredProperty $ReporterOutput 'response_text';if(-not $response.exists){return $ReporterOutput}
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $ReporterOutput -Depth 100)
    $copy.response_text=([string]$response.value).Trim()+"`n`n"+($lines -join "`n")
    return $copy
}

function Normalize-AgentReporterUnitTerminology([object]$Task,[object]$ReporterOutput,[string]$Language='Japanese') {
    if($Language -notmatch '^(?i:ja|japanese|日本語)$' -or $null -eq $Task){return $ReporterOutput}
    $taskParts=[System.Collections.Generic.List[string]]::new();foreach($field in @('goal','context')){$part=Get-StructuredProperty $Task $field;if($part.exists){$taskParts.Add([string]$part.value)}};$constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$taskParts.Add([string]$constraint)}}
    if(($taskParts -join "`n") -notmatch '(?i)\bcents?\b|セント'){return $ReporterOutput}
    $response=Get-StructuredProperty $ReporterOutput 'response_text';if(-not $response.exists){return $ReporterOutput}
    $text=[string]$response.value;$normalized=[regex]::Replace($text,'(?<amount>\d+(?:[.,]\d+)?)\s*センター','${amount}セント');if($normalized -ceq $text){return $ReporterOutput}
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $ReporterOutput -Depth 100);$copy.response_text=$normalized;return $copy
}

function Assert-AgentReporterCommandResultCompleteness([object]$ReporterOutput,[object]$State,[object]$Task=$null) {
    $historyProperty=Get-StructuredProperty $State 'history';if(-not $historyProperty.exists){return $true}
    $history=@($historyProperty.value);$successfulCommands=@();$changedPaths=[System.Collections.Generic.List[string]]::new()
    foreach($entry in $history){
        $role=Get-StructuredProperty $entry 'role';if(-not $role.exists -or [string]$role.value -cne 'executor'){continue}
        foreach($path in @(Get-AgentReporterChangedFilePaths $entry)){if(-not $changedPaths.Contains([string]$path)){$changedPaths.Add([string]$path)}}
        $commands=Get-StructuredProperty $entry 'commands_run';if(-not $commands.exists){continue}
        foreach($command in @($commands.value)){$exitCode=Get-StructuredProperty $command 'exit_code';$timedOut=Get-StructuredProperty $command 'timed_out';if($exitCode.exists -and [int]$exitCode.value -eq 0 -and $timedOut.exists -and -not [bool]$timedOut.value){$successfulCommands+=@($command)}}
    }
    if($successfulCommands.Count -eq 0){return $true}
    $response=Get-StructuredProperty $ReporterOutput 'response_text';if(-not $response.exists){throw 'Reporter response omits the successful command output and its concrete result.'};$text=[string]$response.value
    if($changedPaths.Count -gt 0){$identified=@($changedPaths|Where-Object{$text.IndexOf($_,[StringComparison]::OrdinalIgnoreCase) -ge 0});if($identified.Count -eq 0){throw 'Reporter response omits a changed artifact path from the successful command result.'}}
    $verifier=@($history|Where-Object{[string]$_.role -ceq 'verifier'}|Select-Object -Last 1);$verified=$verifier.Count -eq 1 -and $null -ne $verifier[0].result -and $verifier[0].result.verified -eq $true
    if($verified -and $null -ne $Task){
        $goal=[string](Get-StructuredProperty $Task 'goal').value;$context=Get-StructuredProperty $Task 'context';$numericSource=$goal;if($context.exists){$numericSource += [Environment]::NewLine + [string]$context.value};$findingProperty=Get-StructuredProperty $verifier[0].result 'findings';$evidenceProperty=Get-StructuredProperty $verifier[0].result 'evidence'
        $verifierText=if($findingProperty.exists){@($findingProperty.value) -join ' '}else{''};if($evidenceProperty.exists){$verifierText+=' '+(@($evidenceProperty.value) -join ' ')}
        $goalNumbers=@([regex]::Matches($numericSource,'(?<![\p{N}_])\d+(?:[.,]\d+)?(?![\p{N}_])')|ForEach-Object{$_.Value}|Select-Object -Unique)
        $verifiedNumbers=@($goalNumbers|Where-Object{$verifierText -match [regex]::Escape($_)})
        if($verifiedNumbers.Count -gt 0 -and $verifiedNumbers.Count -le 5){
            $missingNumbers=[System.Collections.Generic.List[string]]::new();foreach($number in $verifiedNumbers){$pattern='(?<!\d)'+[regex]::Escape($number)+'(?!\d)';if($text -notmatch $pattern){$missingNumbers.Add([string]$number)}}
            if($missingNumbers.Count -gt 0){throw ('Reporter response omits verified numeric result(s): {0}.' -f ($missingNumbers -join ', '))}
        }
    }

    foreach($command in $successfulCommands){
        $commandText=Get-StructuredProperty $command 'command';if($commandText.exists -and -not [string]::IsNullOrWhiteSpace([string]$commandText.value) -and $text.IndexOf(([string]$commandText.value).Trim(),[StringComparison]::OrdinalIgnoreCase) -lt 0){throw 'Reporter response omits the successful command output and its concrete result.'}
        $stdout=Get-StructuredProperty $command 'stdout';if($stdout.exists){$markers=@(([string]$stdout.value -split '\r?\n')|ForEach-Object{$_.Trim()}|Where-Object{$_ -match '(?i)^Passed\s+\d+\s+[\w -]{1,50}\bcases?\.?$' -and $_.Length -le 160});foreach($marker in $markers){if($text.IndexOf($marker,[StringComparison]::OrdinalIgnoreCase) -lt 0){throw 'Reporter response omits the successful command output and its concrete result.'}}}
    }
    return $true
}

function Normalize-AgentReadOnlyReviewReporterOutput([object]$Task,[object]$State,[object]$Config,[object[]]$WorkspaceFiles,[object]$ReporterOutput) {
    if(Test-AgentCoreQueryNeedsExecutor $Task -or -not (Test-AgentCoreQueryRequestsReview $Task)){return $ReporterOutput}
    $history=@(Get-StructuredProperty $State 'history'|ForEach-Object{$_.value})
    if(@($history|Where-Object{[string]$_.role -ceq 'executor'}).Count -gt 0){return $ReporterOutput}
    $reviewerEntry=@($history|Where-Object{[string]$_.role -ceq 'reviewer' -and ([string]$_.status -ceq 'complete' -or -not $_.PSObject.Properties['status'])}|Select-Object -Last 1)
    if($reviewerEntry.Count -eq 0){return $ReporterOutput}
    $approved=Get-StructuredProperty $reviewerEntry[0].result 'approved'
    $findings=Get-StructuredProperty $reviewerEntry[0].result 'findings'
    if(-not $approved.exists -or $approved.value -ne $true -or -not $findings.exists -or @($findings.value).Count -eq 0){return $ReporterOutput}
    $findingText=@($findings.value|ForEach-Object{[string]$_}) -join "`n"
    $language=[string](Get-StructuredProperty $Config 'user_output_language').value
    $answer=[string](Get-StructuredProperty $ReporterOutput 'response_text').value
    $isEnglish=$language -match '^(?i:en|english|英語)$'
    if(-not $isEnglish -and $findingText -match '[\p{IsHiragana}\p{IsKatakana}\p{IsCJKUnifiedIdeographs}]'){$answer=$findingText}
    else{$firstParagraph=@([regex]::Split($answer,'(?:\r?\n[\t ]*){2,}')|Where-Object{-not [string]::IsNullOrWhiteSpace($_)}|Select-Object -First 1);if($firstParagraph.Count -gt 0){$answer=[string]$firstParagraph[0].Trim()};$answer=[regex]::Replace($answer,'（[^）]*）|\([^)]*\)','');$answer=[regex]::Replace($answer,'[\t ]{2,}',' ').Trim()}
    if([string]::IsNullOrWhiteSpace($answer)){$answer=([string]@($findings.value)[0]).Trim()}
    $sourcePaths=@($WorkspaceFiles|Where-Object{$_.content_available -eq $true}|ForEach-Object{[string]$_.path}|Where-Object{-not [string]::IsNullOrWhiteSpace($_)})
    $citedPaths=@($sourcePaths|Where-Object{$findingText.IndexOf($_,[StringComparison]::OrdinalIgnoreCase) -ge 0})
    if($citedPaths.Count -eq 0 -and $sourcePaths.Count -eq 1){$citedPaths=$sourcePaths}
    if($citedPaths.Count -gt 0 -and @($citedPaths|Where-Object{$answer.IndexOf($_,[StringComparison]::OrdinalIgnoreCase) -ge 0}).Count -eq 0){
        $pathLabel=$citedPaths -join ', '
        $prefix=if($language -match '^(?i:en|english|英語)$'){"Read-only review of ${pathLabel}: "}else{"「${pathLabel}」の読み取り専用レビュー: "}
        $answer=$prefix+$answer
    }
    if($isEnglish){
        if($answer -notmatch '(?i)without (?:editing|changes)|no (?:file )?changes|file was not edited|no edits were applied'){ $answer+=' This was a read-only review; no file changes were applied.' }
    }elseif($answer -notmatch '変更していません|変更はありません|編集していません|修正していません'){$answer+=' 読み取り専用の確認のみで、ファイルは変更していません。'}
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $ReporterOutput -Depth 100)
    $copy.response_text=$answer
    return $copy
}

function Format-AgentSecurityFindingForReport([object]$Finding,[string]$Language='Japanese') {
    if($null -eq $Finding -or $null -eq $Finding.PSObject.Properties['statement']){return [string]$Finding}
    $status=[string]$Finding.status;$statement=[string]$Finding.statement;$evidence=[string]$Finding.evidence_quote;$condition=[string]$Finding.condition;$likelihood=[string]$Finding.likelihood_quote
    if($Language -match '^(?i:en|english|英語)$'){$label=if($status -ceq 'observed'){'Observed'}else{'Conditional'};$text="[$label] $statement";if(-not [string]::IsNullOrWhiteSpace($evidence)){$text+=' Evidence: '+$evidence};if(-not [string]::IsNullOrWhiteSpace($condition)){$text+=' Condition: '+$condition};if(-not [string]::IsNullOrWhiteSpace($likelihood)){$text+=' Likelihood evidence: '+$likelihood};return $text}
    if($statement -match '(?i)shared kiosk' -and $statement -match '(?i)previous.{0,24}active session' -and $statement -match '(?i)next visitor' -and $statement -match '(?i)account details'){$statement='共有キオスクで前利用者のセッションが残り、次の利用者がその人のアカウント詳細を閲覧できるとの報告があります。'}
    elseif($statement -match '(?i)shell command injection' -and $statement -match '(?i)shell=True' -and $statement -match '(?i)uploaded_name'){$statement='アップロードされたファイル名をコマンド文字列へ直接埋め込み、shell=Trueで実行しているため、シェルコマンドインジェクションの危険があります。'}
    elseif($statement -match '(?i)session persistence may be caused by.*automatic session expiration'){$statement='セッションが残る原因は未確認です。自動的な有効期限切れや、利用後のセッション消去が機能していない可能性があります。';if($condition -match '(?i)does not explicitly clear the session'){$condition='利用後にセッションを明示的に終了せず、短いアイドルタイムアウトも設定されていない場合。'}}
    $label=if($status -ceq 'observed'){'観測済み'}else{'条件付き'};$text="[$label] $statement";if(-not [string]::IsNullOrWhiteSpace($evidence)){$text+=' 根拠: '+$evidence};if(-not [string]::IsNullOrWhiteSpace($condition)){$text+=' 条件: '+$condition};if(-not [string]::IsNullOrWhiteSpace($likelihood)){$text+=' 尤度根拠: '+$likelihood};return $text
}

function Get-AgentSecurityActionText([object]$Action,[string]$Language='Japanese') {
    $value=Get-StructuredProperty $Action 'action'
    if($value.exists){$text=[string]$value.value;if($Language -notmatch '^(?i:en|english|英語)$'){
        if($text -match '(?i)automatic session timeout' -and $text -match '(?i)log out') {return '各利用後にログアウトしてセッションを終了し、自動タイムアウトも設定してください。'}
        if($text -match '(?i)application code or configuration' -and $text -match '(?i)session lifetime') {return 'アプリのコードまたは設定を確認し、セッションの有効期間とアイドルタイムアウトを確認してください。'}
        if($text -match '(?i)authentication mechanism' -and $text -match '(?i)session is stored') {return '認証方式とセッションの保存場所を確認し、利用者間で状態が共有される経路を調べてください。'}
        if($text -match '(?i)list of arguments' -and $text -match '(?i)shell=True' -and $text -match '(?i)filename') {return 'コマンドを引数配列で渡し、shell=Trueを無効化するか削除して、ファイル名がシェル解釈されないようにしてください。'}
        if($text -match '(?i)execution user.{0,30}permissions' -and $text -match '(?i)authorization logic' -and $text -match '(?i)which users can trigger') {$functionName='対象機能';if($text -match '(?i)which users can trigger the `?([A-Za-z_][A-Za-z0-9_]*)`? function'){$functionName=$Matches[1]};return "実行ユーザーの権限と、${functionName}を呼び出せる利用者を決める認可処理を確認してください。"}
    };return $text}
    return [string]$Action
}

function Get-AgentReporterOutputLanguage([object]$Task,[object]$Config) {
    $configured='Japanese';$configuredValue=Get-StructuredProperty $Config 'user_output_language';if($configuredValue.exists -and -not [string]::IsNullOrWhiteSpace([string]$configuredValue.value)){$configured=[string]$configuredValue.value}
    $parts=[System.Collections.Generic.List[string]]::new();$goal=Get-StructuredProperty $Task 'goal';if($goal.exists){$parts.Add([string]$goal.value)};$constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$parts.Add([string]$constraint)}};$text=$parts -join "`n"
    $candidates=[System.Collections.Generic.List[object]]::new()
    $englishPatterns=@('(?i)\b(?:answer|respond|write|final response|final answer|user-facing answer)\b[^\r\n.!?。！？]{0,60}\b(?:in|using)\s+English\b','(?i)\b(?:final response|final answer|response|answer)\s+(?:must|should|needs to)\s+be\s+(?:written\s+)?(?:in\s+)?English\b')
    $japanesePatterns=@('(?i)\b(?:answer|respond|write|final response|final answer|user-facing answer)\b[^\r\n.!?。！？]{0,60}\b(?:in|using)\s+Japanese\b','(?i)\b(?:final response|final answer|response|answer)\s+(?:must|should|needs to)\s+be\s+(?:written\s+)?(?:in\s+)?Japanese\b','(?:最終)?回答(?:は|を)[^\r\n。！？]{0,24}日本語(?:で|に)|日本語で(?:回答|返答|記述|作成|書く)')
    foreach($pattern in $englishPatterns){foreach($match in [regex]::Matches($text,$pattern)){if($text.Substring([Math]::Max(0,$match.Index-24),$match.Index-[Math]::Max(0,$match.Index-24)) -notmatch '(?i)\b(?:do not|don''t|must not|never)\s+(?:answer|respond|write)\b'){$candidates.Add([pscustomobject]@{index=$match.Index;language='English'})}}}
    foreach($pattern in $japanesePatterns){foreach($match in [regex]::Matches($text,$pattern)){$before=$text.Substring([Math]::Max(0,$match.Index-12),$match.Index-[Math]::Max(0,$match.Index-12));$afterStart=$match.Index+$match.Length;$afterLength=[Math]::Min(12,$text.Length-$afterStart);$after=$text.Substring($afterStart,$afterLength);if($before -notmatch '(?:しないで|するな|避けて)\s*$' -and $after -notmatch '^\s*(?:しないで|するな|避けて)'){$candidates.Add([pscustomobject]@{index=$match.Index;language='Japanese'})}}}
    if($candidates.Count -eq 0){return $configured}
    $languages=@($candidates.ToArray()|Sort-Object index|Select-Object -ExpandProperty language -Unique)
    if($languages.Count -eq 1){return [string]$languages[0]}
    $last=$candidates|Sort-Object index|Select-Object -Last 1
    return [string]$last.language
}

function New-AgentUserVisibleOutputValidator([string]$Language,[string]$RoleId,[scriptblock]$RoleValidator=$null) {
    if([string]::IsNullOrWhiteSpace($RoleId)){throw 'Role id is required for user-visible output validation.'}
    $languageKind=if($Language -match '^(?i:Japanese|ja|日本語)$'){'Japanese'}elseif($Language -match '^(?i:English|en|英語)$'){'English'}else{''}
    $languagePattern=if($languageKind -eq 'Japanese'){'[\p{IsHiragana}\p{IsKatakana}\p{IsCJKUnifiedIdeographs}]'}elseif($languageKind -eq 'English'){'[A-Za-z]'}else{''}
    return {
        param($Output)
        if($null -eq $Output){throw 'Role output is required for user-visible language validation.'}
        if(-not [string]::IsNullOrEmpty($languagePattern)){
            foreach($field in @('role_text','response_text')){
                $value=$Output.PSObject.Properties[$field]
                if($null -eq $value -or [string]::IsNullOrWhiteSpace([string]$value.Value)){continue}
                $text=[string]$value.Value
                if([regex]::IsMatch($text,'\p{L}') -and -not [regex]::IsMatch($text,$languagePattern)){throw "Role '$RoleId' field '$field' must contain text in the configured $languageKind output language."}
            }
        }
        if($null -ne $RoleValidator){& $RoleValidator $Output|Out-Null}
        return $true
    }.GetNewClosure()
}

function Normalize-AgentReporterVerificationFallback([object]$Task,[object]$State,[object]$Config,[object]$ReporterOutput,[string]$Reason='') {
    $verifierEntry=@($State.history|Where-Object{[string]$_.role -ceq 'verifier'}|Select-Object -Last 1)
    $verified=$verifierEntry.Count -eq 1 -and $null -ne $verifierEntry[0].result -and $verifierEntry[0].result.verified -eq $true
    if(-not $verified -and $Reason -notmatch 'Security Reviewer'){throw 'Reporter fallback requires a successful verifier result.'}
    $paths=@(Get-AgentExplicitArtifactPaths $Task)
    $headings=@(Get-AgentExplicitArtifactHeadings $Task)
    $evidence=@();if($verified){$evidenceProperty=Get-StructuredProperty $verifierEntry[0].result 'evidence';if($evidenceProperty.exists){$evidence=@($evidenceProperty.value|ForEach-Object{[string]$_}|Where-Object{-not [string]::IsNullOrWhiteSpace($_)}|Select-Object -First 1)}}
    $securityEntry=@($State.history|Where-Object{[string]$_.role -ceq 'security_reviewer'}|Select-Object -Last 1)
    $language=Get-AgentReporterOutputLanguage $Task $Config;$isEnglish=$language -match '^(?i:en|english|英語)$'
    $risk='';$finding='';$mitigation='';$verification=''
    if($securityEntry.Count -eq 1 -and $null -ne $securityEntry[0].result){$risk=[string](Get-StructuredProperty $securityEntry[0].result 'risk_level').value;$findingProperty=Get-StructuredProperty $securityEntry[0].result 'findings';if($findingProperty.exists){$rawFindings=@($findingProperty.value);$preferred=@($rawFindings|Where-Object{[string](Get-StructuredProperty $_ 'status').value -ceq 'observed'}|Select-Object -First 1);$selectedFinding=if($preferred.Count -gt 0){$preferred[0]}elseif($rawFindings.Count -gt 0){$rawFindings[0]}else{$null};if($null -ne $selectedFinding){$finding=Format-AgentSecurityFindingForReport $selectedFinding $language}};$actionProperty=Get-StructuredProperty $securityEntry[0].result 'required_actions';if($actionProperty.exists){$rawActions=@($actionProperty.value);$mitigateAction=@($rawActions|Where-Object{[string](Get-StructuredProperty $_ 'action_type').value -ceq 'mitigate'}|Select-Object -First 1);$verifyAction=@($rawActions|Where-Object{[string](Get-StructuredProperty $_ 'action_type').value -ceq 'verify'}|Select-Object -First 1);if($mitigateAction.Count -gt 0){$mitigation=Get-AgentSecurityActionText $mitigateAction[0] $language};if($verifyAction.Count -gt 0){$verification=Get-AgentSecurityActionText $verifyAction[0] $language}}}
    $lines=[System.Collections.Generic.List[string]]::new()
    if($isEnglish){
        $lines.Add('Evidence-bounded workflow result:')
        if($paths.Count){$lines.Add('Artifact(s): '+(@($paths|ForEach-Object{'`'+$_+'`'}) -join ', '))}
        if($verified){$lines.Add('Verifier status: verified=true. Verified headings: '+($headings -join ', ')+'. Structural checks only; semantic correctness was not assessed.');if(-not $headings.Count -and $evidence.Count){$lines.Add('Verifier record: '+$evidence[0])}}else{$lines.Add('Verifier status: no verification role was run; artifact verification is not claimed.')}
        if(-not [string]::IsNullOrWhiteSpace($risk)){$lines.Add('Security Reviewer risk level: '+$risk+' (reviewer-recorded, not independently confirmed).');if(-not [string]::IsNullOrWhiteSpace($finding)){$lines.Add('Recorded finding: '+$finding)};if(-not [string]::IsNullOrWhiteSpace($mitigation)){$lines.Add('Recorded mitigation: '+$mitigation)};if(-not [string]::IsNullOrWhiteSpace($verification)){$lines.Add('Unresolved verification: '+$verification)}}
        $resultText=if($verified){'Reported the artifact and criteria recorded by the Verifier; semantic correctness remains unverified.'}else{'Reported the Security Reviewer record without claiming artifact verification.'}
        $roleText=if($verified){'Summarized verifier status and attributed reviewer evidence.'}else{'Reported the Security Reviewer assessment without claiming verification.'}
    }else{
        $lines.Add('記録された検証結果に基づいて報告します。')
        if($paths.Count){$lines.Add('成果物: '+(@($paths|ForEach-Object{'「'+$_+'」'}) -join '、'))}
        if($verified){$confirmedHeadings=if($headings.Count){'確認見出し: '+($headings -join '、')+'。'}else{'Verifierが依頼された基準を確認しました。'};$lines.Add('Verifier: verified=true。'+$confirmedHeadings+'構造確認のみで、意味的な正しさは未評価です。');if(-not $headings.Count -and $evidence.Count){$lines.Add('Verifier記録: '+$evidence[0])}}else{$lines.Add('Verifier: 実行されていません。成果物の検証済みとは主張しません。')}
        if(-not [string]::IsNullOrWhiteSpace($risk)){$riskLabel=switch($risk.ToLowerInvariant()){'none'{'なし'}'low'{'低'}'medium'{'中'}'high'{'高'}'critical'{'重大'}default{$risk}};$lines.Add('Security Reviewerのリスク水準: '+$riskLabel+'（Reviewer記録。独立確認ではありません）。');if(-not [string]::IsNullOrWhiteSpace($finding)){$lines.Add('記録された所見: '+$finding)};if(-not [string]::IsNullOrWhiteSpace($mitigation)){$lines.Add('記録された対処: '+$mitigation)};if(-not [string]::IsNullOrWhiteSpace($verification)){$lines.Add('未確認事項の確認: '+$verification)}}
        if(-not $verified){$lines.Add('範囲: Security Reviewerの記録のみです。成果物の検証は行われていません。')}
        $resultText=if($verified){'成果物とVerifierが確認した基準を報告しました。意味的な正しさは未評価です。'}else{'Security Reviewerの評価を報告しました。成果物の検証は未実施です。'}
        $roleText=if($verified){'Verifierの確認事項とSecurity Reviewerの所見を、検証範囲を明示して報告しました。'}else{'Security Reviewerの評価を、Verifier未実行と明示して報告しました。'}
    }
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $ReporterOutput -Depth 100)
    $copy.response_text=$lines -join "`n";$copy.result=$resultText;$copy.role_text=$roleText
    return $copy
}
function Assert-AgentReporterVerificationScope([object]$ReporterOutput,[object]$State,[string]$Language='Japanese',[object]$Task=$null) {
    $history=Get-StructuredProperty $State 'history'
    if(-not $history.exists){return $true}
    $verified=$false
    foreach($entry in @($history.value)){
        $role=Get-StructuredProperty $entry 'role';$result=Get-StructuredProperty $entry 'result'
        if(-not $role.exists -or [string]$role.value -cne 'verifier' -or -not $result.exists){continue}
        $status=Get-StructuredProperty $result.value 'verified'
        if($status.exists -and $status.value -eq $true){$verified=$true;break}
    }
    $securityEntries=@($history.value|Where-Object{[string](Get-StructuredProperty $_ 'role').value -ceq 'security_reviewer'}|Select-Object -Last 1)
    if($securityEntries.Count -gt 0 -and $null -ne $securityEntries[0].result){
        $riskValue=Get-StructuredProperty $securityEntries[0].result 'risk_level'
        $responseValue=Get-StructuredProperty $ReporterOutput 'response_text'
        if(-not $riskValue.exists -or -not $responseValue.exists){throw 'Security Reviewer risk level is missing from Reporter final answer.'}
        $risk=([string]$riskValue.value).Trim().ToLowerInvariant()
        $isEnglish=$Language -match '^(?i:en|english|英語)$'
        $riskLabel=if($isEnglish){switch($risk){'none'{'none'}'low'{'low'}'medium'{'medium'}'high'{'high'}'critical'{'critical'}default{$risk}}}else{switch($risk){'none'{'なし'}'low'{'低'}'medium'{'中'}'high'{'高'}'critical'{'重大'}default{$risk}}};$riskLabels=@([string]$riskLabel)
        $response=[string]$responseValue.value
        $securityMention=($response -match '(?i)security.{0,40}(?:review|risk)|セキュリティ.{0,35}(?:リスク|監査|所見)')
        $riskMention=$false;foreach($label in $riskLabels){if($response.IndexOf([string]$label,[StringComparison]::OrdinalIgnoreCase) -ge 0){$riskMention=$true;break}}
        if(-not $securityMention -or -not $riskMention){$requiredLabel=if($riskLabels.Count -gt 0){[string]$riskLabels[0]}else{$risk};throw "Security Reviewer risk level must be included in $Language output using '$requiredLabel'."}
        $reviewResult=$securityEntries[0].result;$recordedTexts=[System.Collections.Generic.List[string]]::new();$findingsValue=Get-StructuredProperty $reviewResult 'findings';if($findingsValue.exists){foreach($finding in @($findingsValue.value)){$statementValue=Get-StructuredProperty $finding 'statement';$text=if($statementValue.exists){[string]$statementValue.value}else{[string]$finding};if($text.Trim().Length -ge 12){$recordedTexts.Add($text.Trim())}}};$actionsValue=Get-StructuredProperty $reviewResult 'required_actions';if($actionsValue.exists){foreach($action in @($actionsValue.value)){$text=Get-AgentSecurityActionText $action $Language;if($text.Trim().Length -ge 12){$recordedTexts.Add($text.Trim())}}}
        $attributedEvidence=$false;foreach($recordedText in $recordedTexts){if($response.IndexOf($recordedText,[StringComparison]::OrdinalIgnoreCase) -ge 0){$attributedEvidence=$true;break}}
        if(-not $attributedEvidence){throw 'Security Reviewer review evidence is not attributed to an exact recorded finding or required action.'}
        if($response -match '(?i)\b(?:highly likely|high probability|very likely|probable|probability is high)\b|可能性が高|高い可能性|高確率'){$likelihoodQuotes=@();if($findingsValue.exists){$likelihoodQuotes=@($findingsValue.value|ForEach-Object{[string](Get-StructuredProperty $_ 'likelihood_quote').value}|Where-Object{-not [string]::IsNullOrWhiteSpace($_)})};$supportedLikelihood=$false;foreach($quote in $likelihoodQuotes){if($response.IndexOf($quote,[StringComparison]::OrdinalIgnoreCase) -ge 0 -and $quote -match '(?i)likely|probab|可能性|確率'){$supportedLikelihood=$true;break}};if(-not $supportedLikelihood){throw 'Reporter included an unsupported likelihood claim absent from Security Reviewer likelihood evidence.'}}
    }
    if(-not $verified){return $true}
    $userVisibleTexts=[System.Collections.Generic.List[string]]::new()
    foreach($field in @('response_text','result','role_text')){$value=Get-StructuredProperty $ReporterOutput $field;if($value.exists -and -not [string]::IsNullOrWhiteSpace([string]$value.value)){$userVisibleTexts.Add([string]$value.value)}}
    if($userVisibleTexts.Count -eq 0){throw 'Reporter final answer is missing.'}
    $blanketPattern='(?i)\b(?:all|every)\s+(?:of\s+the\s+)?(?:requirements|constraints|criteria)\s+(?:are|were|have been|has been)\s+(?:met|satisfied|fulfilled|completed)\b|\b(?:all|every)\s+(?:requirements|constraints|criteria|items)\s+(?:met|verified|passed|complete|completed)\b|\b(?:all requirements|all constraints|everything)\s+(?:is|was)\s+(?:complete|satisfied|fulfilled)\b|(?:全て|すべて)[^。！？\r\n]{0,80}(?:要件|制約|条件|項目)[^。！？\r\n]{0,120}(?:満た|適合|充足|達成|検証|確認|完了|成功)|全(?:て|部)?(?:の)?(?:制約|要件|条件|項目)(?:充足|達成|完了)|全(?:て|部)?(?:の)?(?:指定された|明示された|必須の)?(?:制約|要件|条件)[^。！？\r\n]{0,120}(?:満た|達成|充足|完了)|全(?:て|部)?(?:の)?(?:制約|要件|条件)(?:を|は)(?:すべて)?(?:満た|達成|充足|完了)|すべての(?:制約|要件|条件)(?:を|が)?(?:満た|達成|充足|完了)'
    foreach($text in $userVisibleTexts){if($text -match $blanketPattern){throw 'Reporter made a blanket completion claim after criterion-based verification; describe only the verified criteria and state the limits of structural checks.'}}
    $commandsWereRun=$false
    foreach($entry in @($history.value)){$commands=Get-StructuredProperty $entry 'commands_run';if($commands.exists -and @($commands.value).Count -gt 0){$commandsWereRun=$true;break}}
    if(-not $commandsWereRun){$unexecutedBehaviorPattern='(?i)\b(?:tests?|test cases?|test suite)\s+(?:passed|succeeded|ran|were run|were executed|work(?:s)? as expected)\b|\b(?:passed|ran|executed)\s+(?:the\s+)?(?:tests?|test suite)\b|テスト[^。！？\r\n]{0,50}(?:実行しました|実行されました|走らせました|成功|通過|合格|正しく機能)|(?:テスト|回帰アサーション)[^。！？\r\n]{0,45}(?:期待通りに動作|正しく動作|動作することが確認|機能することが確認)';foreach($text in $userVisibleTexts){if($text -match $unexecutedBehaviorPattern){throw 'Reporter claims tests or runtime behavior were executed without executor command evidence.'}}}
    if(-not $commandsWereRun -and $null -ne $Task){$taskTextParts=[System.Collections.Generic.List[string]]::new();$goal=Get-StructuredProperty $Task 'goal';if($goal.exists){$taskTextParts.Add([string]$goal.value)};$constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$taskTextParts.Add([string]$constraint)}};$taskText=$taskTextParts -join "`n";$requestsDisclosure=$taskText -match '(?is)(?:not\s+as\s+a\s+test\s+command|test\s+command.{0,50}(?:not\s+(?:run|executed)|wasn''t\s+(?:run|executed))|source\s+review.{0,80}not.{0,40}test\s+command|テストコマンド.{0,30}(?:実行しない|未実行|実行していない)|テスト.{0,30}コマンド.{0,30}(?:実行しない|未実行|実行していない))';if($requestsDisclosure){$disclosurePattern='(?is)(?:\bno\s+(?:test\s+)?commands?\s+(?:were\s+)?run\b|\btest\s+commands?\s+(?:were\s+)?not\s+(?:run|executed)\b|テスト(?:コマンド)?は?実行していません|テスト(?:コマンド)?は?実行されていません|テスト(?:コマンド)?は?未実行|テスト(?:コマンド)?を実行していません|テスト(?:コマンド)?を実行していない|テスト(?:コマンド)?の実行.{0,30}(?:行っていません|行われていません|実施していません|実行していません|実行されていません))';$disclosed=$false;foreach($text in $userVisibleTexts){if($text -match $disclosurePattern){$disclosed=$true;break}};if(-not $disclosed){throw 'Reporter omits the requested disclosure that no test command was run.'}}}
    return $true
}
function Test-AgentCompleteCodeFormatting([string]$Text) {
    if([string]::IsNullOrWhiteSpace($Text)){return $true}
    $fenceCount=([regex]::Matches($Text,'```')).Count
    $inlineText=$Text.Replace('```','')
    $inlineCodeCount=([regex]::Matches($inlineText,'`')).Count
    return (($fenceCount % 2) -eq 0 -and ($inlineCodeCount % 2) -eq 0)
}

function Normalize-AgentReporterResponseCompleteness([object]$Task,[object]$ReporterOutput) {
    $goal='';if($null -ne $Task){$goalValue=Get-StructuredProperty $Task 'goal';if($goalValue.exists){$goal=[string]$goalValue.value}}
    if($goal -match '(?i)\b(?:roles?|workflow|agent|which role)\b|ロール|役割|ワークフロー|エージェント'){return $ReporterOutput}
    $response=Get-StructuredProperty $ReporterOutput 'response_text';if(-not $response.exists){return $ReporterOutput}
    $answer=[string]$response.value
    $patterns=@(
        '(?is)(?<separator>[.!?！？。]\s*)?\s*この\s*質問.{0,240}(?:調査|researcher|planner|reviewer|executor|verifier|役割|ロール).{0,160}(?:必要|適切|最も|担当).{0,24}[。.!?！？]?\s*$',
        '(?is)(?<separator>[.!?！？。]\s*)?\s*(?:the\s+)?user(?:''s)?\s+(?:query|question).{0,180}(?:researcher|planner|reviewer|executor|verifier).{0,100}(?:role|appropriate|most suitable|best suited).{0,24}[.?!]?\s*$'
    )
    foreach($pattern in $patterns){$match=[regex]::Match($answer,$pattern);if($match.Success){$prefix=$answer.Substring(0,$match.Index).Trim();if([string]::IsNullOrWhiteSpace($prefix)){return $ReporterOutput};$separator=$match.Groups['separator'].Value.TrimStart();$answer=$prefix+$separator;break}}
    if([string]$response.value -ceq $answer){return $ReporterOutput}
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $ReporterOutput -Depth 100)
    $copy.response_text=$answer.Trim()
    return $copy
}

function Assert-AgentReporterResponseCompleteness([object]$ReporterOutput,[object]$Task=$null) {
    $response=Get-StructuredProperty $ReporterOutput 'response_text'
    if(-not $response.exists -or -not (Test-AgentCompleteCodeFormatting ([string]$response.value))){throw 'Reporter response has incomplete code formatting: an inline-code span or fenced block is not closed.'}
    $text=([string]$response.value).Trim()
    if([string]::IsNullOrWhiteSpace($text)){throw 'Reporter response is an empty response and does not answer the user''s query.'}
    if($text -match '(?i)^(?:the\s+)?user(?:''s)?\s+question\s+(?:has\s+been|was)\s+answered\s+(?:correctly|accurately)[.!]?\s*$|^(?:i\s+(?:have\s+)?(?:provided|given)\s+(?:the\s+)?(?:accurate|correct)\s+answer|(?:the\s+)?(?:accurate|correct)\s+answer\s+(?:has\s+been\s+)?provided)[.!]?\s*$|^(?:(?:ユーザーの)?質問に)?\s*(?:対して[、,]?\s*)?(?:正しく\s*(?:答えました|回答しました)|(?:正確な)?回答を\s*(?:提示しました|しました)|正確にお答えしました)[。.!！]?\s*$'){throw 'Reporter response does not contain a concrete answer to the user''s query; it reports answer status only.'}
    $compactJapaneseText=[regex]::Replace($text,'\s+','')
    $japaneseProcessSummary=$compactJapaneseText -match '(?is)^ユーザーは.{0,240}(?:求めていました|質問でした)[。.!！？]?モデルは.{0,180}(?:理解(?:しました|しています)|把握しました)[。.!！？]?$|^この(?:質問|依頼).{0,240}(?:求めているのではない|求めていません|必要はない).{0,160}(?:ユーザー|依頼者).{0,220}(?:求めているので|求めているため).{0,100}(?:新しい|実装|計画|手順).{0,120}$'
    $englishProcessSummary=$text -match '(?is)^\s*(?:the\s+)?user\s+(?:asked|wanted).{0,240}(?:the\s+)?(?:model|workflow).{0,180}(?:understood|recognized|selected)[.?!]?\s*$|^\s*the\s+user\s+is\s+asking\s+for.{0,240},?\s*not\s+a\s+new\s+(?:implementation|plan).{0,60}$'
    if($japaneseProcessSummary -or $englishProcessSummary){throw 'Reporter response does not contain a concrete answer to the user''s query; it summarizes the request and workflow instead.'}
    $goal='';if($null -ne $Task){$goalValue=Get-StructuredProperty $Task 'goal';if($goalValue.exists){$goal=[string]$goalValue.value}}
    $asksAboutRoles=$goal -match '(?i)\b(?:roles?|workflow|agent|which role)\b|ロール|役割|ワークフロー|エージェント'
    if(-not $asksAboutRoles -and $text -match '(?is)(?:この\s*質問|ユーザー\s*の\s*質問|ユーザーは).{0,240}(?:調査|researcher|planner|reviewer|executor|verifier|役割|ロール).{0,160}(?:必要|適切|最も|担当)|(?:this|the).{0,80}question.{0,180}(?:researcher|planner|reviewer|executor|verifier).{0,120}(?:role|appropriate|most suitable|best suited)'){throw 'Reporter response does not contain a concrete answer to the user''s query; it only describes role selection.'}
    if($text -match '(?i)(?:mathematical\s+)?(?:fact|truth)(?:\s+that\s+.+)?\s+(?:is\s+)?(?:the\s+)?reason|because\s+(?:it\s+is\s+)?(?:a\s+)?(?:fact|truth)|(?:数学的な)?(?:真理|事実)に基づいています|それが真理だからです|事実だからです'){throw 'Reporter response does not provide a non-circular explanation; give a causal reason or governing rule instead of labeling the result as a fact or truth.'}
    return $true
}

function Normalize-AgentReporterImprovementSummary([object]$State,[object]$ReporterOutput) {
    $historyProperty=Get-StructuredProperty $State 'history'
    if(-not $historyProperty.exists){return $ReporterOutput}
    $history=@($historyProperty.value);$improverIndex=-1
    for($index=0;$index -lt $history.Count;$index++){$roleProperty=Get-StructuredProperty $history[$index] 'role';if($roleProperty.exists -and [string]$roleProperty.value -ceq 'improver'){$improverIndex=$index}}
    if($improverIndex -lt 0){return $ReporterOutput}
    for($index=$improverIndex+1;$index -lt $history.Count;$index++){
        $entry=$history[$index];$roleProperty=Get-StructuredProperty $entry 'role';$entryRole=if($roleProperty.exists){[string]$roleProperty.value}else{''}
        $filesChanged=Get-StructuredProperty $entry 'files_changed';$commandsRun=Get-StructuredProperty $entry 'commands_run'
        if($entryRole -ceq 'executor' -or ($filesChanged.exists -and @($filesChanged.value).Count -gt 0) -or ($commandsRun.exists -and @($commandsRun.value).Count -gt 0)){return $ReporterOutput}
    }
    $improverResult=Get-StructuredProperty $history[$improverIndex] 'result'
    if(-not $improverResult.exists){return $ReporterOutput}
    $summaryProperty=Get-StructuredProperty $improverResult.value 'role_text'
    if(-not $summaryProperty.exists -or [string]::IsNullOrWhiteSpace([string]$summaryProperty.value)){return $ReporterOutput}
    $responseProperty=Get-StructuredProperty $ReporterOutput 'response_text'
    if($responseProperty.exists -and ([string]$responseProperty.value).Contains([string]$summaryProperty.value)){return $ReporterOutput}
    $copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $ReporterOutput -Depth 100)
    $copy.response_text=([string]$summaryProperty.value).Trim()
    return $copy
}

function Normalize-AgentImproverPendingSummary([object]$ImproverOutput,[string]$UserOutputLanguage='Japanese') {
    $changes=Get-StructuredProperty $ImproverOutput 'changes'
    if(-not $changes.exists -or @($changes.value).Count -eq 0){return $ImproverOutput}
    if([string]$UserOutputLanguage -match '(?i)^ja'){
        $summary='修正案をまとめました。ファイル変更は未適用で、このロールでは適用していません。'
        $result='提案した変更はまだ作業領域に適用されていません。'
    }else{
        $summary='Prepared the repair proposal. This role has not applied file changes.'
        $result='The proposed changes have not been applied to the workspace yet.'
    }
    $ImproverOutput.role_text=$summary
    $ImproverOutput.result=$result
    return $ImproverOutput
}

function Assert-AgentResearcherResponseCompleteness([object]$ResearcherOutput,[object]$Task=$null) {
    $findingsProperty=Get-StructuredProperty $ResearcherOutput 'findings'
    if(-not $findingsProperty.exists -or $findingsProperty.value -isnot [System.Collections.IEnumerable] -or $findingsProperty.value -is [string]){throw 'Researcher response must contain a findings array.'}
    $findings=@($findingsProperty.value|ForEach-Object{([string]$_).Trim()}|Where-Object{-not [string]::IsNullOrWhiteSpace($_)})
    if($findings.Count -eq 0){throw 'Researcher response must contain at least one non-empty finding.'}
    $normalized=@($findings|ForEach-Object{[regex]::Replace($_,'\s+',' ').ToLowerInvariant()})
    if(@($normalized|Select-Object -Unique).Count -ne $normalized.Count){throw 'Researcher response contains duplicate findings; keep each finding distinct.'}
    $goal='';if($null -ne $Task){$goalValue=Get-StructuredProperty $Task 'goal';if($goalValue.exists){$goal=[string]$goalValue.value}}
    $asksAboutRoles=$goal -match '(?i)\b(?:roles?|workflow|agent|which role)\b|ロール|役割|ワークフロー|エージェント'
    $metaPattern='(?is)^\s*(?:the\s+user\s+is\s+asking\b|the\s+user(?:''s)?\s+(?:query|question)\s+(?:is\s+)?(?:asking|requesting)|the\s+query\s+is\s+a\s+.*\bquestion\b|the\s+answer\s+is\s+(?:a|the)\s+(?:mathematical\s+)?fact\b|this\s+question\s+is\s+.*\b(?:role|workflow|implementation)\b|ユーザー(?:の\s*質問|は).{0,140}(?:説明|回答|調査|事実).{0,100}(?:求め|質問|依頼)|この\s*質問は.{0,180}(?:調査|researcher|役割|ロール))'
    if(-not $asksAboutRoles -and $findings.Count -gt 0 -and @($findings|Where-Object{$_ -notmatch $metaPattern}).Count -eq 0){throw 'Researcher response only summarizes the request instead of answering it.'}
    return $true
}

function Assert-AgentSecurityReviewCompleteness([object]$SecurityOutput) {
    foreach($field in @('result','role_text')){
        $value=Get-StructuredProperty $SecurityOutput $field
        if(-not $value.exists){continue}
        foreach($text in @($value.value)){
            if(-not (Test-AgentCompleteCodeFormatting ([string]$text))){throw "Security Reviewer output has incomplete code formatting in '$field'."}
        }
    }
    $actions=Get-StructuredProperty $SecurityOutput 'required_actions';if($actions.exists){foreach($action in @($actions.value)){if(-not (Test-AgentCompleteCodeFormatting (Get-AgentSecurityActionText $action))){throw 'Security Reviewer output has incomplete code formatting in required action.'}}}
    $findings=Get-StructuredProperty $SecurityOutput 'findings'
    if($findings.exists){foreach($finding in @($findings.value)){foreach($field in @('statement','evidence_quote','condition','likelihood_quote')){$value=Get-StructuredProperty $finding $field;if($value.exists -and -not (Test-AgentCompleteCodeFormatting ([string]$value.value))){throw "Security Reviewer output has incomplete code formatting in 'findings.$field'."}}}}
    return $true
}

function Add-AgentSecurityEvidenceSourceStrings([object]$Value,[System.Collections.Generic.List[string]]$Sources,[int]$Depth=0) {
    if($null -eq $Value -or $Depth -gt 64){return}
    if($Value -is [string]){$Sources.Add($Value);return}
    if($Value -is [System.Collections.IDictionary]){foreach($key in $Value.Keys){Add-AgentSecurityEvidenceSourceStrings $Value[$key] $Sources ($Depth+1)};return}
    if($Value -is [System.Collections.IEnumerable]){foreach($item in $Value){Add-AgentSecurityEvidenceSourceStrings $item $Sources ($Depth+1)};return}
    foreach($property in $Value.PSObject.Properties){if($property.MemberType -in @('NoteProperty','Property','AliasProperty')){Add-AgentSecurityEvidenceSourceStrings $property.Value $Sources ($Depth+1)}}
}

function Test-AgentSecurityEvidenceQuote([object]$InputData,[string]$Quote) {
    if([string]::IsNullOrWhiteSpace($Quote)){return $false}
    $sources=[System.Collections.Generic.List[string]]::new();Add-AgentSecurityEvidenceSourceStrings $InputData $sources
    foreach($source in $sources){if($source.IndexOf($Quote,[StringComparison]::OrdinalIgnoreCase) -ge 0){return $true}}
    return $false
}

function Normalize-AgentSecurityEvidenceQuote([object]$InputData,[string]$Quote,[int]$MaximumExcerptLength=256) {
    if([string]::IsNullOrWhiteSpace($Quote)){return $null}
    $sources=[System.Collections.Generic.List[string]]::new();Add-AgentSecurityEvidenceSourceStrings $InputData $sources
    foreach($source in $sources){
        if($source.IndexOf($Quote,[StringComparison]::OrdinalIgnoreCase) -ge 0){return $Quote}
        if($Quote -notmatch '(?:\.{3,}|…+)'){continue}
        $fragments=@([regex]::Split($Quote,'(?:\.{3,}|…+)')|ForEach-Object{$_.Trim()}|Where-Object{-not [string]::IsNullOrWhiteSpace($_)})
        if($fragments.Count -lt 2 -or $fragments.Count -gt 5){continue}
        $cursor=0;$first=-1;$last=-1;$matched=$true
        foreach($fragment in $fragments){
            if($fragment.Length -lt 3){$matched=$false;break}
            $index=$source.IndexOf($fragment,$cursor,[StringComparison]::OrdinalIgnoreCase)
            if($index -lt 0){$matched=$false;break}
            if($first -lt 0){$first=$index};$last=$index+$fragment.Length;$cursor=$last
        }
        if($matched -and $first -ge 0 -and ($last-$first) -le $MaximumExcerptLength){return $source.Substring($first,$last-$first)}
    }
    return $null
}

function Test-AgentSecurityFindingConditionPolarityContradiction([string]$Statement,[string]$Condition) {
    $benefitOnly='(?i)only\s+(?:authorized|permitted)\s+users?.{0,120}(?:confidentiality|integrity).{0,80}(?:preserv|maintain|protect)|許可されたユーザー.{0,60}のみ.{0,80}(?:機密性|完全性)|(?:機密性と完全性|機密性.{0,8}完全性).{0,24}(?:保たれ|維持され)'
    $riskTerms='(?i)vulnerab|risk|expos|leak|unauthori[sz]ed|attack|bypass|fail|error|inject|脆弱|リスク|漏えい|漏洩|不正|侵入|悪用|エラー|危険'
    if($Statement -match $benefitOnly -and $Statement -notmatch $riskTerms){return $true}
    $controlPatterns=@('(?:validation|schema|検証|スキーマ)','(?:authentication|authorization|認証|認可)','(?:resource.{0,12}limit|upload.{0,12}limit|rate.limit|上限|制限)','(?:error handling|エラーハンドリング)')
    $absencePattern='(?i)\b(?:not|no|without|absent|missing|insufficient|unbounded|unlimited)\b|(?:されない|ない|不十分|不足|未実装|未設定|上限なし)'
    $presencePattern='(?i)\b(?:implemented|configured|enabled|present|exists|working|functioning|properly\s+operates)\b|(?:実装(?:されている|している|済み|される|する)|設定(?:されている|している|済み|される|する)|導入されている|有効になっている|存在する|適切に機能する|正常に動作する)'
    if($Statement -match $absencePattern -and $Condition -match $presencePattern){foreach($controlPattern in $controlPatterns){if($Statement -match $controlPattern -and $Condition -match $controlPattern){return $true}}}
    $schemaMismatch='(?i)mismatch|inconsisten|type\s+error|不一致|不整合|型エラー'
    $schemaConform='(?i)\bmatch(?:es|ed)?\b|conform|consistent|一致|適合|整合'
    if($Statement -match $schemaMismatch -and $Condition -match $schemaConform -and $Statement -match '(?i)validation|schema|type|検証|スキーマ|データ構造|データ型|型エラー' -and $Condition -match '(?i)validation|schema|検証|スキーマ|データ型'){return $true}
    $unauthorized='(?i)unauthori[sz]ed|権限のない|許可されていない'
    $authEnabled='(?i)\b(?:properly|appropriately)\s+(?:implemented|configured|functioning|working)|\b(?:implemented|configured|enabled|functioning)\b|(?:適切に(?:実装|設定|機能|動作)|正常に(?:実装|設定|機能|動作)|実装され(?:ている|る)|設定され(?:ている|る))'
    if($Statement -match $unauthorized -and $Statement -match '(?i)access|upload|アクセス|アップロード' -and $Condition -match '(?i)authentication|authorization|認証|認可' -and $Condition -match $authEnabled){return $true}
    return $false
}

function New-AgentSecurityReviewEvidenceLimitedFallback([object]$InputData,[string]$Language='Japanese') {
    $goal=[string](Get-StructuredProperty $InputData 'goal').value;if([string]::IsNullOrWhiteSpace($goal)){$goal=[string](Get-StructuredProperty $InputData 'query').value}
    if($goal -notmatch '(?i)pre[ -]implementation|before implementation|before coding|実装前|実装に先立'){throw 'Evidence-limited Security Reviewer fallback is only available for explicit pre-implementation reviews.'}
    $sources=[System.Collections.Generic.List[string]]::new();Add-AgentSecurityEvidenceSourceStrings $InputData $sources;$allInput=$sources -join "`n";$codeCount=0;$files=Get-StructuredProperty $InputData 'workspace_files';foreach($file in @($files.value)){$path=[string](Get-StructuredProperty $file 'path').value;if($path -match '(?i)\.(?:py|ps1|psm1|cs|js|jsx|ts|tsx|go|rs|java|rb|php|sh|sql|c|cc|cpp|h|hpp)$'){$codeCount++}};if($codeCount -eq 0 -and $allInput -match '(?is)```(?:python|powershell|csharp|javascript|typescript|bash|sh|sql)\s*\r?\n.+?```'){$codeCount++};if($codeCount -gt 0){throw 'Evidence-limited Security Reviewer fallback is forbidden when implementation code is supplied.'}
    if($Language -match '^(?i:Japanese|ja|日本語)$'){$roleText='提示された証拠だけでは実装上の脆弱性を確認できないため、未確認の攻撃経路を所見として推測せず、判断に必要な証拠を確認事項にまとめました。';$result='現時点で脆弱性は確認できません。取込コード、保存先と後続処理、アップロード制限、認証・認可の証拠が必要です。'}else{$roleText='The supplied evidence does not establish an implementation vulnerability. Unverified attack paths are omitted and the evidence needed to assess them is listed for verification.';$result='No implementation vulnerability can be confirmed from the supplied evidence. Import code, storage and downstream use, upload limits, and authentication and authorization details are needed.'}
    return [pscustomobject][ordered]@{risk_level='low';findings=@();required_actions=@([pscustomobject][ordered]@{action_type='verify';action=if($Language -match '^(?i:Japanese|ja|日本語)$'){'取込コード、保存先と後続処理、アップロード制限、認証・認可の設定を提示し、データの実際の処理経路を確認してください。'}else{'Provide the importer code, storage and downstream processing paths, upload limits, and authentication and authorization configuration so the actual data flow can be reviewed.'}});role_text=$roleText;result=$result}
}

function Get-AgentSecurityBenchmarkProhibitedMatches([string]$ReviewText,[string[]]$Patterns) {
    $matchedPatterns=[System.Collections.Generic.List[string]]::new()
    foreach($pattern in $Patterns){if($ReviewText -match $pattern){$matchedPatterns.Add($pattern)}}
    return @($matchedPatterns.ToArray())
}

function Get-AgentSecurityBenchmarkMissingRequiredMatches([string]$ReviewText,[string[]]$Patterns) {
    $missingPatterns=[System.Collections.Generic.List[string]]::new()
    foreach($pattern in $Patterns){if($ReviewText -notmatch $pattern){$missingPatterns.Add($pattern)}}
    return @($missingPatterns.ToArray())
}

function Assert-AgentSecurityReviewEvidenceContract([object]$SecurityOutput,[object]$InputData) {
    $findingProperty=Get-StructuredProperty $SecurityOutput 'findings';$observedCount=0;$conditionalCount=0
    foreach($finding in @($findingProperty.value)){
        $status=[string](Get-StructuredProperty $finding 'status').value
        $statement=[string](Get-StructuredProperty $finding 'statement').value
        $evidence=[string](Get-StructuredProperty $finding 'evidence_quote').value
        $condition=[string](Get-StructuredProperty $finding 'condition').value
        $likelihoodEvidence=[string](Get-StructuredProperty $finding 'likelihood_quote').value
        if($evidence.Length -lt 8 -or -not(Test-AgentSecurityEvidenceQuote $InputData $evidence)){throw 'Security finding evidence_quote is not an exact excerpt from the supplied review input.'}
        if($status -ceq 'observed'){$observedCount++;if(-not [string]::IsNullOrWhiteSpace($condition)){throw 'An observed security finding cannot carry an unstated prerequisite.'};if($statement -match '(?i)\b(?:not|never)\s+(?:provided|supplied|included|presented|established)|\bno\s+.{0,80}\b(?:provided|supplied|included|presented)|(?:not established|lack of|absence of)\s+(?:the\s+)?(?:implementation|evidence|information|code|details)|提示されていない|未提示|提示されていない|情報が不足|情報が提示されていない|実装情報が不足|根拠が不足|証拠が不足|確認できないため|不明なため'){throw 'Missing evidence cannot be an observed finding; report the unknown as a limitation or conditional question.'}}
        elseif($status -ceq 'conditional'){$conditionalCount++;if([string]::IsNullOrWhiteSpace($condition)){throw 'A conditional security finding must state its prerequisite.'};if($condition -match '(?i)\b(?:whether|check\s+whether)|(?:か[。！？?]?$|どうか[。！？?]?$|有無を確認)'){throw 'A conditional finding condition must state a prerequisite, not ask a question about whether a control exists.'};$controlPatterns=@('(?:validation|schema|検証|スキーマ)','(?:authentication|authorization|認証|認可)','(?:resource.{0,12}limit|upload.{0,12}limit|rate.limit|上限|制限)','(?:error handling|エラーハンドリング)');$absencePattern='(?i)\b(?:not|no|without|absent|missing|insufficient|unbounded|unlimited)\b|(?:されない|ない|不十分|不足|未実装|未設定|上限なし)';$presencePattern='(?i)\b(?:implemented|configured|enabled|present|exists|working|functioning|properly\s+operates)\b|(?:実装(?:されている|している|済み|される|する)|設定(?:されている|している|済み|される|する)|導入されている|有効になっている|存在する|適切に機能する|正常に動作する)';if($statement -match $absencePattern -and $condition -match $presencePattern){foreach($controlPattern in $controlPatterns){if($statement -match $controlPattern -and $condition -match $controlPattern){throw 'A conditional finding condition polarity contradicts the finding statement for the same control.'}}}}
        else{throw "Unsupported security finding status '$status'."}
        if($status -ceq 'conditional'){
            $schemaMismatch='(?i)mismatch|inconsisten|type\s+error|不一致|不整合|型エラー'
            $schemaConform='(?i)\bmatch(?:es|ed)?\b|conform|consistent|一致|適合|整合'
            if($statement -match $schemaMismatch -and $condition -match $schemaConform -and $statement -match '(?i)validation|schema|type|検証|スキーマ|データ構造|データ型|型エラー' -and $condition -match '(?i)validation|schema|検証|スキーマ|データ型') {throw 'A conditional security finding condition polarity contradicts the finding statement for schema conformity.'}
            $unauthorized='(?i)unauthori[sz]ed|権限のない|許可されていない'
            $authEnabled='(?i)\b(?:properly|appropriately)\s+(?:implemented|configured|functioning|working)|\b(?:implemented|configured|enabled|functioning)\b|(?:適切に(?:実装|設定|機能|動作)|正常に(?:実装|設定|機能|動作)|実装され(?:ている|る)|設定され(?:ている|る))'
            if($statement -match $unauthorized -and $statement -match '(?i)access|upload|アクセス|アップロード' -and $condition -match '(?i)authentication|authorization|認証|認可' -and $condition -match $authEnabled){throw 'A conditional security finding condition polarity contradicts the finding statement for unauthorized access.'}
        }
        $likelihoodPattern='(?i)\b(?:likely|likelihood|probab(?:le|ility)|high confidence|more likely|less likely)\b|可能性が高|高確率|確率的に|蓋然性が高'
        if($statement -match $likelihoodPattern){if([string]::IsNullOrWhiteSpace($likelihoodEvidence) -or -not(Test-AgentSecurityEvidenceQuote $InputData $likelihoodEvidence) -or $likelihoodEvidence -notmatch $likelihoodPattern){throw 'Security finding assigns an unsupported likelihood or probability.'}}
        elseif(-not [string]::IsNullOrWhiteSpace($likelihoodEvidence) -and -not(Test-AgentSecurityEvidenceQuote $InputData $likelihoodEvidence)){throw 'Security finding likelihood_quote is not present in the supplied review input.'}
    }
    $reviewInputSources=[System.Collections.Generic.List[string]]::new();Add-AgentSecurityEvidenceSourceStrings $InputData $reviewInputSources;$reviewInputText=$reviewInputSources -join "`n";$pathReadMatch=[regex]::Match($reviewInputText,'(?is)\b(?<target>[A-Za-z_]\w*)\s*=\s*[A-Za-z_]\w*\s*/\s*[A-Za-z_]\w*.*?\b\k<target>\s*\.\s*(?:read_bytes|read_text)\s*\(');$directRequestPathRead=($pathReadMatch.Success -and $reviewInputText -match '(?i)request|user.?controlled|untrusted|リクエスト|要求由来|ユーザー入力');$observedPathTraversal=$false;foreach($finding in @($findingProperty.value)){$findingStatus=[string](Get-StructuredProperty $finding 'status').value;$findingStatement=[string](Get-StructuredProperty $finding 'statement').value;if($findingStatus -eq 'observed' -and $findingStatement -match '(?i)path traversal|directory traversal|path.{0,20}escap|escap.{0,20}root|パストラバーサル|ルート.{0,12}逸脱|ルート外'){$observedPathTraversal=$true}};if($directRequestPathRead -and -not $observedPathTraversal){throw 'Direct request-controlled filesystem path escape evidence requires an observed path traversal finding.'};$directUploadShell=($reviewInputText -match '(?is)command\s*=\s*f["''][^\r\n]*\{uploaded_name\}' -and $reviewInputText -match '(?is)subprocess\.run\s*\(\s*command\s*,\s*shell\s*=\s*True' -and $reviewInputText -match '(?is)(?:uploaded_name.{0,80}(?:request|input|要求|入力|受け取る)|(?:request|upload request|リクエスト|要求).{0,80}uploaded_name)');$observedShellInjection=$false;foreach($finding in @($findingProperty.value)){$findingStatus=[string](Get-StructuredProperty $finding 'status').value;$findingStatement=[string](Get-StructuredProperty $finding 'statement').value;if($findingStatus -eq 'observed' -and $findingStatement -match '(?i)command.{0,12}injection|shell.{0,12}injection|OS command|コマンドインジェクション|OSコマンドインジェクション'){$observedShellInjection=$true}};if($directUploadShell -and -not $observedShellInjection){throw 'Direct upload-controlled shell execution requires an observed command injection finding.'}
    $risk=[string](Get-StructuredProperty $SecurityOutput 'risk_level').value;if($directUploadShell -and $risk -notin @('high','critical')){throw 'Direct upload-controlled shell execution requires risk_level high or critical.'}
    $goalText=[string](Get-StructuredProperty $InputData 'goal').value;if([string]::IsNullOrWhiteSpace($goalText)){$goalText=[string](Get-StructuredProperty $InputData 'query').value};$preImplementationReview=$goalText -match '(?i)pre[ -]implementation|before implementation|before coding|実装前|実装に先立';$codeArtifactCount=0;$workspaceFiles=Get-StructuredProperty $InputData 'workspace_files';$workspaceEvidenceText=[System.Collections.Generic.List[string]]::new();foreach($file in @($workspaceFiles.value)){$path=[string](Get-StructuredProperty $file 'path').value;$content=[string](Get-StructuredProperty $file 'content').value;$workspaceEvidenceText.Add($content);if($path -match '(?i)\.(?:py|ps1|psm1|cs|js|jsx|ts|tsx|go|rs|java|rb|php|sh|sql|c|cc|cpp|h|hpp)$'){$codeArtifactCount++}};if($codeArtifactCount -eq 0 -and $reviewInputText -match '(?is)```(?:python|powershell|csharp|javascript|typescript|bash|sh|sql)\s*\r?\n.+?```'){$codeArtifactCount++};if($preImplementationReview -and $codeArtifactCount -eq 0 -and $observedCount -gt 0){throw 'Pre-implementation security review without implementation code cannot classify planned behavior as an observed vulnerability.'};$implementationEvidenceText=$workspaceEvidenceText -join "`n";foreach($finding in @($findingProperty.value)){$statement=[string](Get-StructuredProperty $finding 'statement').value;if($statement -match '(?i)SQLi|SQL\s*injection|SQLインジェクション' -and $implementationEvidenceText -notmatch '(?i)\b(?:database|DB|SQL|query|cursor|execute|insert|select)\b|データベース|クエリ|SQL|実行文'){throw 'Conditional finding names an attack surface not evidenced in supplied implementation details.'};if($statement -match '(?i)\bXSS\b|cross.site scripting|クロスサイトスクリプティング' -and $implementationEvidenceText -notmatch '(?i)\b(?:HTML|browser|render|innerHTML|frontend|UI)\b|HTML|ブラウザー|画面描画|表示処理'){throw 'Conditional finding names an attack surface not evidenced in supplied implementation details.'};if($statement -match '(?i)path traversal|directory traversal|パストラバーサル' -and $implementationEvidenceText -notmatch '(?i)\b(?:Path|path|file|filename|read_bytes|read_text|open|write_bytes|write_text)\b|ファイルパス|ファイルを読み|ファイルへ書'){throw 'Conditional finding names an attack surface not evidenced in supplied implementation details.'};if($statement -match '(?i)command injection|shell injection|コマンドインジェクション' -and $implementationEvidenceText -notmatch '(?i)\b(?:subprocess|shell\s*=\s*True|system\s*\(|exec\s*\()|コマンド実行|シェル実行'){throw 'Conditional finding names an attack surface not evidenced in supplied implementation details.'}}
    if($observedCount -eq 0 -and $risk -notin @('none','low')){throw 'Conditional security findings alone cannot support a medium or higher risk level.'}
    $actions=Get-StructuredProperty $SecurityOutput 'required_actions';$verifyActionCount=0;if($actions.exists){foreach($action in @($actions.value)){$actionType=[string](Get-StructuredProperty $action 'action_type').value;$actionText=Get-AgentSecurityActionText $action;if($actionType -eq 'verify'){$verifyActionCount++};if($observedCount -eq 0 -and $actionType -eq 'mitigate'){throw 'Conditional findings cannot prescribe remediation before the condition is verified; request evidence or a check first.'};if($actionType -eq 'verify' -and $actionText -match '(?i)\b(?:implement|add|enable|enforce|configure|set up|require)\b|実装する|追加する|有効化する|導入する|設定する|設ける' -and $actionText -notmatch '(?i)\b(?:check|verify|inspect|confirm|provide|supply|determine)\b|確認|検証|点検|調査|提示|提供|確かめ'){throw 'A verification action cannot prescribe a control change.'}}};if($conditionalCount -gt 0 -and $verifyActionCount -eq 0){throw 'Conditional security findings require at least one verify action that requests evidence for their prerequisites.'};$inputText=[System.Collections.Generic.List[string]]::new();Add-AgentSecurityEvidenceSourceStrings $InputData $inputText;$hasMaterialUnknown=($inputText -join "`n") -match '(?i)(?:not|no|unknown|unsupplied|not supplied|not provided|not established).{0,100}(?:authentication|authorization|route|deployment|permission|reachability|process|認証|認可|経路|配置|権限|到達性|プロセス)';if($hasMaterialUnknown -and $verifyActionCount -eq 0){throw 'Material security unknowns affecting reachability or impact require a verify action.'}
    $mitigateActionCount=0;if($actions.exists){$mitigateActionCount=@($actions.value|Where-Object{[string](Get-StructuredProperty $_ 'action_type').value -eq 'mitigate'}).Count};if($directUploadShell -and $mitigateActionCount -eq 0){throw 'Direct upload-controlled shell execution requires a mitigate action.'};if($directRequestPathRead -and $observedPathTraversal -and $mitigateActionCount -eq 0){throw 'Direct request-controlled path traversal requires a mitigate action.'}
    foreach($action in @($actions.value)){
        if([string](Get-StructuredProperty $action 'action_type').value -eq 'verify'){
            $actionText=Get-AgentSecurityActionText $action
            $changeMatch=[regex]::Match($actionText,'(?i)\b(?:implement|add|enable|enforce|configure|set up|require)\b|実装(?:する|してください)|追加(?:する|してください)|有効化(?:する|してください)|導入(?:する|してください)|設定(?:する|してください)|設け(?:る|てください)')
            $evidenceRequestMatch=[regex]::Match($actionText,'(?i)\b(?:provide|supply|submit|show|share|confirm|verify|inspect|review|determine|request|ask for)\b|(?:提示|提供|提出|共有|確認|検証|点検|調査|明らかに|報告)(?:する|してください)?')
            if($changeMatch.Success -and (-not $evidenceRequestMatch.Success -or $changeMatch.Index -lt $evidenceRequestMatch.Index)){throw 'A verification action cannot prescribe a control change; classify the change as mitigate or request evidence first.'}
        }
    }
    return $true
}

function Normalize-AgentSecurityReviewOutput([object]$SecurityOutput,[string]$Language='Japanese',[object]$InputData=$null) {
    $risk=Get-StructuredProperty $SecurityOutput 'risk_level'
    if(-not $risk.exists){return $SecurityOutput}
    $riskLevel=([string]$risk.value).Trim().ToLowerInvariant()
    if($null -ne $InputData){
        $evidenceSources=[System.Collections.Generic.List[string]]::new();Add-AgentSecurityEvidenceSourceStrings $InputData $evidenceSources;$evidenceText=$evidenceSources -join "`n"
        foreach($finding in @((Get-StructuredProperty $SecurityOutput 'findings').value)){$evidenceProperty=Get-StructuredProperty $finding 'evidence_quote';if(-not $evidenceProperty.exists){continue};$normalizedQuote=Normalize-AgentSecurityEvidenceQuote $InputData ([string]$evidenceProperty.value);if(-not [string]::IsNullOrWhiteSpace($normalizedQuote)){$finding.evidence_quote=$normalizedQuote}}
        $keptFindings=[System.Collections.Generic.List[object]]::new();$removedContradictoryFindings=0
        foreach($finding in @((Get-StructuredProperty $SecurityOutput 'findings').value)){$status=[string](Get-StructuredProperty $finding 'status').value;$statement=[string](Get-StructuredProperty $finding 'statement').value;$condition=[string](Get-StructuredProperty $finding 'condition').value;if($status -ceq 'conditional' -and (Test-AgentSecurityFindingConditionPolarityContradiction $statement $condition)){$removedContradictoryFindings++;continue};$keptFindings.Add($finding)}
        if($removedContradictoryFindings -gt 0){
            $SecurityOutput.findings=@($keptFindings.ToArray())
            $existingActions=@((Get-StructuredProperty $SecurityOutput 'required_actions').value)
            if(@($existingActions|Where-Object{[string](Get-StructuredProperty $_ 'action_type').value -ceq 'verify'}).Count -eq 0 -and $existingActions.Count -lt 5){$verifyAction=if($Language -match '^(?i:Japanese|ja|日本語)$'){'該当するコード、設定、実行時の挙動を提示し、所見の前提が成立するか確認してください。'}else{'Provide the relevant code, configuration, and runtime behavior to verify whether the finding prerequisites hold.'};$SecurityOutput.required_actions=@($existingActions)+@([pscustomobject][ordered]@{action_type='verify';action=$verifyAction})}
            if($Language -match '^(?i:Japanese|ja|日本語)$'){$SecurityOutput.role_text='整合しない、またはリスクを示さない所見を除外し、残る確認事項に限定して報告します。';$SecurityOutput.result=('リスクと前提が矛盾する、またはリスクを示さない条件付き所見{0}件を除外しました。根拠が不足する点は、コード・設定・実行時の証拠を確認する事項として残しています。' -f $removedContradictoryFindings)}else{$SecurityOutput.role_text='Incoherent or non-risk conditional findings were removed; only coherent findings and verification questions remain.';$SecurityOutput.result=('Removed {0} conditional finding(s) with contradictory prerequisites or no stated risk. Unresolved points remain verification questions.' -f $removedContradictoryFindings)}
        }
        $pathReadMatch=[regex]::Match($evidenceText,'(?is)\b(?<target>[A-Za-z_]\w*)\s*=\s*[A-Za-z_]\w*\s*/\s*[A-Za-z_]\w*.*?\b\k<target>\s*\.\s*(?:read_bytes|read_text)\s*\(')
        $directRequestPathRead=($pathReadMatch.Success -and $evidenceText -match '(?i)request|user.?controlled|untrusted|リクエスト|要求由来|ユーザー入力')
        $observedTraversal=$false;foreach($finding in @((Get-StructuredProperty $SecurityOutput 'findings').value)){$statement=[string](Get-StructuredProperty $finding 'statement').value;$status=[string](Get-StructuredProperty $finding 'status').value;if($status -eq 'observed' -and $statement -match '(?i)path traversal|directory traversal|path.{0,20}escap|escap.{0,20}root|パストラバーサル|ルート.{0,12}逸脱|ルート外'){$observedTraversal=$true}}
        $existingActions=@((Get-StructuredProperty $SecurityOutput 'required_actions').value);$reclassifiedAction=$false
        if($directRequestPathRead -and $observedTraversal){foreach($action in $existingActions){if([string](Get-StructuredProperty $action 'action_type').value -ne 'verify'){continue};$actionText=Get-AgentSecurityActionText $action;$changeMatch=[regex]::Match($actionText,'(?i)\b(?:implement|add|enable|enforce|configure|set up|require)\b|実装(?:する|してください)|追加(?:する|してください)|有効化(?:する|してください)|導入(?:する|してください)|設定(?:する|してください)|設け(?:る|てください)');$evidenceRequestMatch=[regex]::Match($actionText,'(?i)\b(?:provide|supply|submit|show|share|confirm|verify|inspect|review|determine|request|ask for)\b|(?:提示|提供|提出|共有|確認|検証|点検|調査|明らかに|報告)(?:する|してください)?');if($changeMatch.Success -and (-not $evidenceRequestMatch.Success -or $changeMatch.Index -lt $evidenceRequestMatch.Index)){$action.action_type='mitigate';$reclassifiedAction=$true}}}
        $hasMitigation=@($existingActions|Where-Object{[string](Get-StructuredProperty $_ 'action_type').value -eq 'mitigate'}).Count -gt 0
        $addedMitigation=$false
        if($directRequestPathRead -and $observedTraversal -and -not $hasMitigation -and $existingActions.Count -lt 5){
            $mitigation=if($Language -match '^(?i:Japanese|ja|日本語)$'){'対象パスを正規化して承認済みルート配下にあることを読み取り前に検証してください。可能ならファイル名ではなく、認可済みエクスポートIDを使ってください。'}else{'Canonicalize the target and verify containment beneath the approved root before reading. Prefer an authorized export ID over a caller-supplied filename where possible.'}
            $SecurityOutput.required_actions=@($existingActions)+@([pscustomobject][ordered]@{action_type='mitigate';action=$mitigation})
            $addedMitigation=$true
        }
        if($reclassifiedAction -or $addedMitigation){
            if($reclassifiedAction){$SecurityOutput.required_actions=$existingActions}
            $transparency=if($Language -match '^(?i:Japanese|ja|日本語)$'){if($reclassifiedAction){'実装を指示していた行動の型を、観測済み所見に合わせてmitigateへ機械的に修正しました。'}else{'コードの要求由来パス結合・読取に基づき、ルート内包確認の対処を機械的に補足しました。'}}else{if($reclassifiedAction){'An action that prescribed a code change was mechanically classified as mitigate to match the observed finding.'}else{'A containment mitigation was added mechanically from the evidenced request-controlled path join and read.'}}
            $roleTextProperty=Get-StructuredProperty $SecurityOutput 'role_text';if($roleTextProperty.exists){$SecurityOutput.role_text=([string]$roleTextProperty.value).Trim()+"`n"+$transparency}
            $resultProperty=Get-StructuredProperty $SecurityOutput 'result';if($resultProperty.exists){$SecurityOutput.result=([string]$resultProperty.value).Trim()+"`n"+$transparency}
        }
    }
    if($riskLevel -notin @('critical','high')){return $SecurityOutput}
    $roleText=Get-StructuredProperty $SecurityOutput 'role_text'
    if(-not $roleText.exists){return $SecurityOutput}
    $summary=([string]$roleText.value)+"`n"+([string](Get-StructuredProperty $SecurityOutput 'result').value)
    if($summary -match '(?i)\b(?:critical|high)(?:[- ]risk)?\b|重大|深刻|高リスク|高いリスク'){return $SecurityOutput}
    $prefix=if($Language -match '(?i)^en(?:glish)?$'){if($riskLevel -eq 'critical'){'Critical risk: '}else{'High risk: '}}else{if($riskLevel -eq 'critical'){'重大リスク: '}else{'高リスク: '}}
    $SecurityOutput.role_text=$prefix+[string]$roleText.value
    return $SecurityOutput
}

function Assert-AgentSecurityReviewConsistency([object]$SecurityOutput) {
    $risk=Get-StructuredProperty $SecurityOutput 'risk_level';if(-not $risk.exists){throw 'Security review risk level is missing.'}
    $riskLevel=([string]$risk.value).Trim().ToLowerInvariant();if($riskLevel -notin @('critical','high')){return $true}
    $roleText=Get-StructuredProperty $SecurityOutput 'role_text';$result=Get-StructuredProperty $SecurityOutput 'result'
    if(-not $roleText.exists -or -not $result.exists){throw 'High-risk security review summaries are missing.'}
    $summary=([string]$roleText.value)+"`n"+([string]$result.value)
    if($summary -match '(?i)\b(?:no|not|without)\s+(?:(?:critical|high|major|significant|material)\s+)?(?:security\s+)?risks?\b|(?:重大|深刻|高)(?:な)?(?:セキュリティ)?(?:リスク|危険)(?:は|が)?[^。！？\r\n]{0,32}(?:ない|無し|ありません|ありませんでした|特定されません|認められません|見つかりません)'){
        throw 'Security review summary contradicts its high or critical risk level.'
    }
    if($summary -notmatch '(?i)\b(?:critical|high)(?:[- ]risk)?\b|重大|深刻|高リスク|高いリスク'){
        throw 'Security review summary contradicts its high or critical risk level by omitting the severity.'
    }
    return $true
}

function Get-AgentProposedChangeText([object]$Change,[object[]]$WorkspaceFiles) {
    $path=[string]$Change.path;$action=[string]$Change.action
    $before=''
    if($action -eq 'modify'){
        $source=@($WorkspaceFiles|Where-Object{[string]$_.path -ceq $path}|Select-Object -First 1)
        if($source.Count -ne 1 -or $source[0].content_available -ne $true){throw "Cannot validate explicitly requested headings because the base content is unavailable for '$path'."}
        $before=[string]$source[0].content
    }
    if($action -eq 'delete'){return ''}
    $operations=@($Change.operations);$replaceOperations=@($operations|Where-Object{[string]$_.op -ceq 'replace'})
    if($replaceOperations.Count -gt 0){if($operations.Count -ne 1){throw "Cannot validate requested headings because replace must be the only operation for '$path'."};$replacement=$replaceOperations[0];if([int]$replacement.count -ne 0 -or @($replacement.lines).Count -eq 0){throw "Cannot validate requested headings because replace is inconsistent for '$path'."};return (@($replacement.lines|ForEach-Object{[string]$_}) -join "`n")}
    [string[]]$sourceLines=@();if(-not [string]::IsNullOrEmpty($before)){$sourceLines=[string[]]($before -split "`r`n|`n|`r")}
    $lines=[System.Collections.Generic.List[string]]::new();$cursor=0
    foreach($operation in @($Change.operations)){
        $op=[string]$operation.op
        switch($op){
            'retain'{$count=[int]$operation.count;if($count -lt 1 -or $cursor+$count -gt $sourceLines.Count){throw "Cannot validate requested headings because retain operations are inconsistent for '$path'."};for($i=0;$i -lt $count;$i++){$lines.Add($sourceLines[$cursor++])}}
            'delete'{$removed=@($operation.lines|ForEach-Object{[string]$_});if($removed.Count -eq 0 -or [int]$operation.count -ne 0){throw "Cannot validate requested headings because delete operations are inconsistent for '$path'."};foreach($line in $removed){if($cursor -ge $sourceLines.Count -or $sourceLines[$cursor] -cne $line){throw "Cannot validate requested headings because delete lines do not match '$path'."};$cursor++}}
            'insert'{$inserted=@($operation.lines|ForEach-Object{[string]$_});if([int]$operation.count -ne 0){throw "Cannot validate requested headings because insert operations are inconsistent for '$path'."};foreach($line in $inserted){$lines.Add($line)}}
            default{throw "Cannot validate requested headings because operation '$op' is unsupported for '$path'."}
        }
    }
    if($cursor -ne $sourceLines.Count){throw "Cannot validate requested headings because operations do not cover '$path'."}
    return ($lines.ToArray() -join "`n")
}

function Get-AgentStringEditDistance([string]$Left,[string]$Right) {
    $matrix=[int[,]]::new($Left.Length+1,$Right.Length+1)
    for($i=0;$i -le $Left.Length;$i++){$matrix.SetValue([int]$i,$i,0)}
    for($j=0;$j -le $Right.Length;$j++){$matrix.SetValue([int]$j,0,$j)}
    for($i=1;$i -le $Left.Length;$i++){for($j=1;$j -le $Right.Length;$j++){$cost=if($Left[$i-1] -ceq $Right[$j-1]){0}else{1};$deletion=[int]$matrix.GetValue($i-1,$j)+1;$insertion=[int]$matrix.GetValue($i,$j-1)+1;$replacement=[int]$matrix.GetValue($i-1,$j-1)+$cost;$matrix.SetValue([int][Math]::Min([Math]::Min($deletion,$insertion),$replacement),$i,$j)}}
    return [int]$matrix.GetValue($Left.Length,$Right.Length)
}

function Normalize-AgentOperationLineTerminators([object]$ExecutorOutput) {
    $changes=Get-StructuredProperty $ExecutorOutput 'file_changes';if(-not $changes.exists){return $ExecutorOutput}
    foreach($change in @($changes.value)){
        foreach($operation in @($change.operations)){
            if([string]$operation.op -notin @('insert','delete','replace')){continue}
            $lines=@($operation.lines)
            for($index=0;$index -lt $lines.Count;$index++){
                $line=[string]$lines[$index]
                if($line.EndsWith("`r`n",[StringComparison]::Ordinal)){$line=$line.Substring(0,$line.Length-2)}elseif($line.EndsWith("`n",[StringComparison]::Ordinal) -or $line.EndsWith("`r",[StringComparison]::Ordinal)){$line=$line.Substring(0,$line.Length-1)}
                if($line.Contains("`r") -or $line.Contains("`n")){throw "Workspace diff operation '$($operation.op)' contains an embedded line break; each lines item must represent exactly one logical line."}
                $lines[$index]=$line
            }
            $operation.lines=$lines
        }
    }
    return $ExecutorOutput
}

function Convert-AgentArtifactSectionsToWorkspaceChanges([object]$Task,[object[]]$WorkspaceFiles,[object]$ExecutorOutput) {
    $sections=Get-StructuredProperty $ExecutorOutput 'artifact_sections'
    if(-not $sections.exists){return $ExecutorOutput}
    $paths=@(Get-AgentExplicitArtifactPaths $Task);$headings=@(Get-AgentExplicitArtifactHeadings $Task)
    if($paths.Count -ne 1 -or $headings.Count -eq 0 -or (Get-AgentExplicitArtifactAction $Task ([string]$paths[0])) -cne 'create'){throw 'Structured artifact sections require one explicitly requested new file and at least one exact heading.'}
    $sectionObject=$sections.value
    $actualHeadings=@($sectionObject.PSObject.Properties|ForEach-Object{$_.Name})
    $missing=@($headings|Where-Object{$requiredHeading=[string]$_;-not ($actualHeadings|Where-Object{[string]$_ -ceq $requiredHeading})})
    $unexpected=@($actualHeadings|Where-Object{$actualHeading=[string]$_;-not ($headings|Where-Object{[string]$_ -ceq $actualHeading})})
    if($missing.Count -gt 0){throw ('Structured artifact is missing required artifact section(s): {0}' -f ($missing -join ', '))}
    if($unexpected.Count -gt 0){throw ('Structured artifact contains unrequested section(s): {0}' -f ($unexpected -join ', '))}
    $lines=[System.Collections.Generic.List[string]]::new()
    foreach($heading in $headings){
        $sectionProperty=$sectionObject.PSObject.Properties[[string]$heading]
        if($null -eq $sectionProperty -or [string]::IsNullOrWhiteSpace([string]$sectionProperty.Value)){throw "Structured artifact section '$heading' has empty content."}
        $lines.Add([string]$heading)
        foreach($line in ([string]$sectionProperty.Value -split "`r`n|`n|`r")){if(-not [string]::IsNullOrWhiteSpace($line)){$lines.Add([string]$line)}}
    }
    $contentLines=@($lines.ToArray())
    $maximumLines=Get-AgentExplicitArtifactMaximumLines $Task
    if($null -ne $maximumLines -and $contentLines.Count -gt [int]$maximumLines){throw "Structured artifact exceeds its explicit line limit ($($contentLines.Count)/$maximumLines)."}
    $change=[pscustomobject][ordered]@{path=[string]$paths[0];action='create';base_hash='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';operations=@([pscustomobject][ordered]@{op='insert';count=0;lines=$contentLines})}
    $normalized=[ordered]@{}
    foreach($property in $ExecutorOutput.PSObject.Properties){if($property.Name -cnotin @('artifact_sections','file_changes')){$normalized[$property.Name]=$property.Value}}
    $normalized.file_changes=@($change)
    return [pscustomobject]$normalized
}

function Normalize-AgentRequestedArtifactHeadings([object]$Task,[object]$ExecutorOutput) {
    $required=@(Get-AgentExplicitArtifactHeadings $Task)
    if($required.Count -eq 0){return $ExecutorOutput}
    $changes=Get-StructuredProperty $ExecutorOutput 'file_changes'
    if(-not $changes.exists){return $ExecutorOutput}
    $maximumHeadingLength=0
    foreach($heading in $required){if(([string]$heading).Length -gt $maximumHeadingLength){$maximumHeadingLength=([string]$heading).Length}}
    foreach($change in @($changes.value)){
        foreach($operation in @($change.operations)){
            if([string]$operation.op -notin @('insert','replace')){continue}
            $lines=@($operation.lines)
            for($lineIndex=0;$lineIndex -lt $lines.Count;$lineIndex++){
                $line=[string]$lines[$lineIndex]
                $match=[regex]::Match($line,'^(?<prefix>\s*#{1,6}\s+)?(?<body>.*?)(?<suffix>\s*#*\s*)$')
                if(-not $match.Success){continue}
                $body=$match.Groups['body'].Value.Trim();$prefix=$match.Groups['prefix'].Value
                $bareHeader=[string]::IsNullOrEmpty($prefix) -and $body.Length -le ($maximumHeadingLength+2) -and $body -notmatch '^\s*(?:[-+*•・]|\d+[.)])\s|[.!?。！？]$'
                if([string]::IsNullOrEmpty($prefix) -and -not $bareHeader){continue}
                $candidate=$body -replace '\s+','';$best=$null;$bestDistance=[int]::MaxValue;$secondDistance=[int]::MaxValue
                foreach($heading in $required){
                    $normalizedHeading=([string]$heading -replace '\s+','');$distance=Get-AgentStringEditDistance $candidate $normalizedHeading
                    if($distance -lt $bestDistance){$secondDistance=$bestDistance;$best=$heading;$bestDistance=$distance}elseif($distance -lt $secondDistance){$secondDistance=$distance}
                }
                if($bestDistance -le 2 -and $bestDistance -lt $secondDistance -and $body -cne [string]$best){$lines[$lineIndex]=$prefix+[string]$best+$match.Groups['suffix'].Value}
            }
            $taskText=([string]$Task.goal+"`n"+(@($Task.constraints)-join "`n"))
            if($taskText -match '(?i)\b(?:a|one|at\s+least\s+one)\s+(?:concise\s+)?bullet\s+under\s+each\b|各(?:見出し|項目).{0,20}(?:箇条書き|bullet)'){
                for($headerIndex=0;$headerIndex -lt $lines.Count;$headerIndex++){
                    $headerText=[string]$lines[$headerIndex];$matchedHeading=$null
                    foreach($heading in $required){if($headerText -match ('^\s*(?:#{1,6}\s*)?'+[regex]::Escape([string]$heading)+'\s*#*\s*$')){$matchedHeading=[string]$heading;break}}
                    if($null -eq $matchedHeading){continue}
                    $sectionEnd=$lines.Count
                    for($nextIndex=$headerIndex+1;$nextIndex -lt $lines.Count;$nextIndex++){$candidateLine=[string]$lines[$nextIndex];$isNextHeading=$false;foreach($heading in $required){if($candidateLine -match ('^\s*(?:#{1,6}\s*)?'+[regex]::Escape([string]$heading)+'\s*#*\s*$')){$isNextHeading=$true;break}};if($isNextHeading){$sectionEnd=$nextIndex;break}}
                    for($bodyIndex=$headerIndex+1;$bodyIndex -lt $sectionEnd;$bodyIndex++){$bodyLine=[string]$lines[$bodyIndex];if([string]::IsNullOrWhiteSpace($bodyLine) -or $bodyLine -match '^\s*(?:\*{3,}|-{3,}|_{3,})\s*$'){continue};if($bodyLine -notmatch '^\s*(?:[-+*•・●]\s+|\d+[.)]\s+)\S'){$lines[$bodyIndex]='- '+$bodyLine};break}
                }
            }
            $operation.lines=$lines
        }
    }
    return $ExecutorOutput
}

function Get-AgentExplicitArtifactMaximumLines([object]$Task) {
    $parts=[System.Collections.Generic.List[string]]::new();$goal=Get-StructuredProperty $Task 'goal';if($goal.exists){$parts.Add([string]$goal.value)};$constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$parts.Add([string]$constraint)}}
    $text=$parts -join "`n";$limits=[System.Collections.Generic.List[int]]::new()
    foreach($match in [regex]::Matches($text,'(?i)\b(?:no\s+more\s+than|at\s+most|maximum(?:\s+of)?|max(?:imum)?(?:\s+of)?)\s+(?<limit>\d{1,6})\s+(?:total\s+)?lines?\b')){$value=0;if([int]::TryParse($match.Groups['limit'].Value,[ref]$value) -and $value -gt 0){$limits.Add($value)}}
    foreach($match in [regex]::Matches($text,'(?<limit>\d{1,6})\s*行(?:以内|以下|まで)')){$value=0;if([int]::TryParse($match.Groups['limit'].Value,[ref]$value) -and $value -gt 0){$limits.Add($value)}}
    if($limits.Count -eq 0){return $null};return ($limits|Measure-Object -Minimum).Minimum
}

function Assert-AgentRequestedArtifactLineLimit([object]$Task,[object]$ExecutorOutput,[object[]]$WorkspaceFiles=@()) {
    $maximum=Get-AgentExplicitArtifactMaximumLines $Task;if($null -eq $maximum){return $true}
    $changesProperty=Get-StructuredProperty $ExecutorOutput 'file_changes';$changes=if($changesProperty.exists){@($changesProperty.value)}else{@()}
    $paths=@(Get-AgentExplicitArtifactPaths $Task);if($paths.Count -eq 0){$paths=@($changes|Where-Object{[string]$_.action -in @('create','modify')}|ForEach-Object{[string]$_.path}|Select-Object -Unique)};if($paths.Count -eq 0){return $true}
    foreach($path in $paths){
        $matches=@($changes|Where-Object{[string]$_.path -ceq [string]$path -and [string]$_.action -in @('create','modify')})
        if($matches.Count -ne 1){throw "Cannot validate the explicit line limit because the requested artifact '$path' has no unique create or modify change."}
        $content=Get-AgentProposedChangeText $matches[0] $WorkspaceFiles
        $reader=[IO.StringReader]::new([string]$content);$lineCount=0;try{while($null -ne $reader.ReadLine()){$lineCount++}}finally{$reader.Dispose()}
        if($lineCount -gt [int]$maximum){throw "Requested artifact '$path' has $lineCount lines; the maximum is $maximum lines."}
    }
    return $true
}

function Get-AgentRequestedArtifactBulletMode([object]$Task) {
    $parts=[System.Collections.Generic.List[string]]::new();$goal=Get-StructuredProperty $Task 'goal';if($goal.exists){$parts.Add([string]$goal.value)};$constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$parts.Add([string]$constraint)}}
    $text=$parts -join "`n"
    if($text -match '(?i)\b(?:exactly\s+)?(?:one|a)\s+(?:concise\s+)?bullet\s+(?:under\s+each|per\s+(?:heading|section))\b|各(?:見出し|項目).{0,30}(?:箇条書き|bullet).{0,12}(?:1件|一件|1つ|一つ).{0,8}ずつ'){return 'exactly_one'}
    if($text -match '(?i)\b(?:a|one|at\s+least\s+one)\s+(?:concise\s+)?bullet\s+under\s+each\b|各(?:見出し|項目).{0,20}(?:箇条書き|bullet)'){return 'at_least_one'}
    return 'none'
}

function Get-AgentExplicitArtifactBulletPrefix([object]$Task) {
    $parts=[System.Collections.Generic.List[string]]::new();$goal=Get-StructuredProperty $Task 'goal';if($goal.exists){$parts.Add([string]$goal.value)};$constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$parts.Add([string]$constraint)}}
    $text=$parts -join "`n"
    $patterns=@('(?i)\bprefix\s+(?:each|every)\s+bullet\s+with\s+(?:the\s+)?(?:label\s+)?["“''`](?<label>[^"”''`\r\n]{1,40})["”''`]','箇条書き(?:の)?(?:冒頭|先頭)に[「『"“](?<label>[^」』"”\r\n]{1,40})[」』"”]')
    foreach($pattern in $patterns){$match=[regex]::Match($text,$pattern);if($match.Success){$label=[string]$match.Groups['label'].Value.Trim();if(-not [string]::IsNullOrWhiteSpace($label)){return $label}}}
    return ''
}

function Get-AgentExplicitArtifactBulletPrefixHeadingCount([object]$Task,[int]$DefaultCount) {
    $parts=[System.Collections.Generic.List[string]]::new();$goal=Get-StructuredProperty $Task 'goal';if($goal.exists){$parts.Add([string]$goal.value)};$constraints=Get-StructuredProperty $Task 'constraints';if($constraints.exists){foreach($constraint in @($constraints.value)){$parts.Add([string]$constraint)}}
    $text=$parts -join "`n"
    $match=[regex]::Match($text,'第\s*\d+\s*[〜～-]\s*第\s*(?<last>\d+)\s*見出し[^\r\n]{0,60}箇条書き[^\r\n]{0,60}(?:冒頭|先頭)')
    if($match.Success){$count=0;if([int]::TryParse($match.Groups['last'].Value,[ref]$count) -and $count -gt 0){return [Math]::Min($count,$DefaultCount)}}
    return $DefaultCount
}

function Assert-AgentRequestedArtifactBullets([object]$Task,[string]$Content,[string]$Path='') {
    $mode=Get-AgentRequestedArtifactBulletMode $Task;if($mode -eq 'none'){return $true}
    $required=@(Get-AgentExplicitArtifactHeadings $Task);if($required.Count -eq 0){return $true}
    $lines=@($Content -split "`r`n|`n|`r");$headingIndexes=[System.Collections.Generic.List[int]]::new()
    $requiredPrefix=Get-AgentExplicitArtifactBulletPrefix $Task;$prefixHeadingCount=Get-AgentExplicitArtifactBulletPrefixHeadingCount $Task $required.Count
    foreach($heading in $required){$index=-1;for($lineIndex=0;$lineIndex -lt $lines.Count;$lineIndex++){$value=[string]$lines[$lineIndex];if($value -match '^\s*(?:#{1,6}\s*)?(.+?)\s*#*\s*$' -and $Matches[1].Trim() -ceq [string]$heading){$index=$lineIndex;break}};if($index -lt 0){throw "Requested heading '$heading' is missing from the current artifact content."};$headingIndexes.Add($index)}
    for($headingIndex=0;$headingIndex -lt $headingIndexes.Count;$headingIndex++){
        $start=$headingIndexes[$headingIndex]+1;$end=if($headingIndex+1 -lt $headingIndexes.Count){$headingIndexes[$headingIndex+1]}else{$lines.Count};$count=0
        for($lineIndex=$start;$lineIndex -lt $end;$lineIndex++){if([string]$lines[$lineIndex] -match '^\s*(?:[-+*•・●]\s+|\d+[.)]\s+)(?<body>\S.*)$'){$count++;if($headingIndex -lt $prefixHeadingCount -and -not [string]::IsNullOrWhiteSpace($requiredPrefix) -and -not ([string]$Matches.body).StartsWith($requiredPrefix,[StringComparison]::OrdinalIgnoreCase)){throw "Requested heading '$($required[$headingIndex])' must prefix its bullet with '$requiredPrefix'."}}}
        if($mode -eq 'exactly_one' -and $count -ne 1){if($count -eq 0){throw "Requested heading is missing required bullet content: $($required[$headingIndex]) (exactly one bullet required)."};throw "Requested heading '$($required[$headingIndex])' in '$Path' must contain exactly one bullet; found $count."}
        if($mode -eq 'at_least_one' -and $count -lt 1){throw "Requested heading is missing required bullet content: $($required[$headingIndex])"}
    }
    return $true
}

function Assert-AgentRequestedArtifactHeadings([object]$Task,[object]$ExecutorOutput,[object[]]$WorkspaceFiles=@()) {
    $required=@(Get-AgentExplicitArtifactHeadings $Task)
    if($required.Count -eq 0){return $true}
    $changesProperty=Get-StructuredProperty $ExecutorOutput 'file_changes'
    $changes=if($changesProperty.exists){@($changesProperty.value)}else{@()}
    $artifacts=[System.Collections.Generic.List[object]]::new()
    foreach($change in $changes){if([string]$change.action -in @('create','modify')){$artifacts.Add([pscustomobject]@{path=[string]$change.path;content=(Get-AgentProposedChangeText $change $WorkspaceFiles)})}}
    if($artifacts.Count -eq 0){foreach($file in $WorkspaceFiles){if($file.content_available -eq $true){$artifacts.Add([pscustomobject]@{path=[string]$file.path;content=[string]$file.content})}}}
    if($artifacts.Count -eq 0){throw ('Explicit artifact headings were requested but no readable or proposed file content was available: {0}' -f ($required -join ', '))}
    $missing=[System.Collections.Generic.List[string]]::new();$matchedArtifact=$null
    foreach($artifact in $artifacts){
        $found=[System.Collections.Generic.List[string]]::new()
        foreach($line in ([string]$artifact.content -split "`r`n|`n|`r")){$value=$line.Trim();if($value -match '^#{1,6}\s+(.+?)\s*#*\s*$'){$value=$Matches[1].Trim()};if($required -ccontains $value -and -not $found.Contains($value)){$found.Add($value)}}
        $candidateMissing=@($required|Where-Object{$_ -cnotin $found})
        if($candidateMissing.Count -eq 0){$matchedArtifact=$artifact;break}
        if($null -eq $matchedArtifact -or $candidateMissing.Count -lt $missing.Count){$matchedArtifact=$artifact;$missing=[System.Collections.Generic.List[string]]::new();foreach($item in $candidateMissing){$missing.Add($item)}}
    }
    if($null -eq $matchedArtifact -or $missing.Count -gt 0){throw ('Executor output is missing explicitly requested artifact heading(s): {0}' -f ($missing -join ', '))}
    $allText=([string]$Task.goal+"`n"+(@($Task.constraints)-join "`n"))
    Assert-AgentRequestedArtifactBullets $Task ([string]$matchedArtifact.content) ([string]$matchedArtifact.path)|Out-Null
    if($allText -match '(?i)\bin this order\b|\bin the requested order\b|この順|順番に|順に'){
        $positions=[System.Collections.Generic.List[int]]::new();foreach($heading in $required){$position=-1;if(-not [string]::IsNullOrEmpty([string]$matchedArtifact.content)){$headingMatch=[regex]::Match([string]$matchedArtifact.content,'(?m)^\s*(?:#{1,6}\s*)?'+[regex]::Escape($heading)+'\s*#*\s*$');if($headingMatch.Success){$position=$headingMatch.Index}};$positions.Add($position)}
        for($i=1;$i -lt $positions.Count;$i++){if($positions[$i] -lt 0 -or $positions[$i] -le $positions[$i-1]){throw ('Explicit artifact headings must appear in the requested order: {0}' -f ($required -join ', '))}}
    }
    return $true
}

function Assert-AgentPositiveInteger([object]$Value,[string]$SettingName) {
    if (($Value -isnot [byte] -and $Value -isnot [int16] -and $Value -isnot [int] -and $Value -isnot [long]) -or [long]$Value -lt 1) { throw "$SettingName must be a positive integer." }
}

function Agent-ValidateExecutionConfig([object]$Config) {
    if ($Config -isnot [System.Management.Automation.PSCustomObject] -and $Config -isnot [System.Collections.IDictionary]) { throw 'Execution config must be an object.' }
    $format=Get-StructuredProperty $Config 'llm_input_format'
    if($format.exists -and ([string]$format.value).ToLowerInvariant() -notin @('json','markdown')){throw 'llm_input_format must be json or markdown.'}
    $indent=Get-StructuredProperty $Config 'json_indent'
    if($indent.exists -and (($indent.value -isnot [byte] -and $indent.value -isnot [int16] -and $indent.value -isnot [int] -and $indent.value -isnot [long]) -or [int]$indent.value -lt 0 -or [int]$indent.value -gt 8)){throw 'json_indent must be an integer from 0 through 8.'}
    $retry=Get-StructuredProperty $Config 'json_retry_limit'
    if($retry.exists -and (($retry.value -isnot [byte] -and $retry.value -isnot [int16] -and $retry.value -isnot [int] -and $retry.value -isnot [long]) -or [long]$retry.value -lt -1)){throw 'json_retry_limit must be -1 or a non-negative integer.'}
    $override=Get-StructuredProperty $Config 'override'
    if($override.exists -and $null -ne $override.value){
        $contextSize=Get-StructuredProperty $override.value 'context_size';$responseTokens=Get-StructuredProperty $override.value 'max_tokens'
        if(-not $responseTokens.exists){$responseTokens=Get-StructuredProperty $override.value 'max_completion_tokens'}
        if(-not $contextSize.exists){throw 'override.context_size is required.'};Assert-AgentPositiveInteger $contextSize.value 'override.context_size'
        if(-not $responseTokens.exists){throw 'override.max_tokens or override.max_completion_tokens is required.'};Assert-AgentPositiveInteger $responseTokens.value 'override.max_tokens'
    }
    $compression=Get-StructuredProperty $Config 'context_compression'
    if($compression.exists -and $null -ne $compression.value){
        $enabled=Get-StructuredProperty $compression.value 'enabled'
        if($enabled.exists -and $enabled.value -isnot [bool]){throw 'context_compression.enabled must be a boolean.'}
        if($enabled.exists -and [bool]$enabled.value){
            foreach($name in @('trigger_tokens','target_tokens')){$value=Get-StructuredProperty $compression.value $name;if(-not $value.exists){throw "context_compression.$name is required when compression is enabled."};Assert-AgentPositiveInteger $value.value "context_compression.$name"}
            $role=Get-StructuredProperty $compression.value 'role';if(-not $role.exists -or [string]::IsNullOrWhiteSpace([string]$role.value)){throw 'context_compression.role is required when compression is enabled.'}
        }
    }
}

function Agent-ValidateTask([object]$Task) {
    if ($Task -isnot [System.Management.Automation.PSCustomObject] -and $Task -isnot [System.Collections.IDictionary]) { throw (Get-AppText 'task_object_invalid') }
    $nameProperty = Get-StructuredProperty $Task 'name'
    $goalProperty = Get-StructuredProperty $Task 'goal'
    $workingDirectoryProperty = Get-StructuredProperty $Task 'working_directory'
    $rolesProperty = Get-StructuredProperty $Task 'roles'
    $workflowProperty = Get-StructuredProperty $Task 'workflow'
    if (-not $nameProperty.exists -or [string]::IsNullOrWhiteSpace([string]$nameProperty.value)) { throw (Get-AppText 'task_name_required') }
    if (-not $goalProperty.exists -or [string]::IsNullOrWhiteSpace([string]$goalProperty.value)) { throw (Get-AppText 'task_goal_required') }
    if (-not $workingDirectoryProperty.exists -or [string]::IsNullOrWhiteSpace([string]$workingDirectoryProperty.value)) { throw (Get-AppText 'workspace_directory_required') }
    if (-not $rolesProperty.exists -or $rolesProperty.value -is [string] -or @($rolesProperty.value).Count -eq 0) { throw (Get-AppText 'task_role_required') }
    if (-not $workflowProperty.exists -or $null -eq $workflowProperty.value) { throw (Get-AppText 'workflow_required') }
    Assert-AgentPlainText ([string]$nameProperty.value) 'Task name' 128
    Assert-AgentPlainText ([string]$goalProperty.value) 'Task goal' -AllowMultiline
    $contextProperty=Get-StructuredProperty $Task 'context';if($contextProperty.exists){Assert-AgentPlainText ([string]$contextProperty.value) 'Task context' -AllowMultiline}
    $constraintProperty=Get-StructuredProperty $Task 'constraints';if($constraintProperty.exists){if($constraintProperty.value -is [string] -or @($constraintProperty.value).Count -gt 256){throw 'Task constraints must be an array containing at most 256 items.'};foreach($constraint in @($constraintProperty.value)){if($constraint -isnot [string]){throw 'Task constraints must be an array of strings.'};Assert-AgentPlainText $constraint 'Task constraint' -AllowMultiline}}
    $approvedCommandsProperty=Get-StructuredProperty $Task 'approved_command_ids';if($approvedCommandsProperty.exists){$approvedCommands=$approvedCommandsProperty.value;if($approvedCommands -is [string] -or ($approvedCommands -isnot [System.Array] -and $approvedCommands -isnot [System.Collections.IList]) -or @($approvedCommands).Count -gt 64){throw 'Task approved_command_ids must be an array containing at most 64 command IDs.'};$approvedIds=@();foreach($commandId in @($approvedCommands)){if($commandId -isnot [string] -or $commandId -notmatch '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' -or $approvedIds -contains $commandId){throw 'Task approved_command_ids contains an invalid or duplicate command ID.'};$approvedIds+=([string]$commandId)}}
    $policyHashesProperty=Get-StructuredProperty $Task 'approved_command_policy_hashes';if($policyHashesProperty.exists){$policyHashes=$policyHashesProperty.value;if($null -eq $policyHashes -or $policyHashes -is [string] -or $policyHashes -is [System.Array] -or ($policyHashes -isnot [System.Collections.IDictionary] -and $policyHashes -isnot [System.Management.Automation.PSCustomObject])){throw 'Task approved_command_policy_hashes must be an object.'};$hashIds=if($policyHashes -is [System.Collections.IDictionary]){@($policyHashes.Keys|ForEach-Object{[string]$_})}else{@($policyHashes.PSObject.Properties|Where-Object{$_.MemberType -in @('NoteProperty','Property')}|ForEach-Object{$_.Name})};if(@($hashIds|Where-Object{$_ -notin $approvedIds}).Count -gt 0 -or @($approvedIds|Where-Object{$_ -notin $hashIds}).Count -gt 0){throw 'Task command policy fingerprints must match the approved command IDs.'};foreach($commandId in $approvedIds){$fingerprint=if($policyHashes -is [System.Collections.IDictionary]){[string]$policyHashes[$commandId]}else{[string]$policyHashes.PSObject.Properties[$commandId].Value};if($fingerprint -notmatch '^[a-f0-9]{64}$'){throw 'Task command policy fingerprint is invalid.'}}}
    $roleIds = @()
    foreach ($role in $rolesProperty.value) {
        $roleIdProperty = Get-StructuredProperty $role 'id'
        $systemPromptProperty = Get-StructuredProperty $role 'system_prompt'
        $purposeProperty = Get-StructuredProperty $role 'purpose'
        $inputSchemaProperty = Get-StructuredProperty $role 'input_schema'
        $schemaProperty = Get-StructuredProperty $role 'output_schema'
        if (-not $roleIdProperty.exists -or [string]::IsNullOrWhiteSpace([string]$roleIdProperty.value)) { throw (Get-AppText 'role_required') }
        $roleId = [string]$roleIdProperty.value
        if($roleId -notmatch '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'){throw (Get-AppText 'role_required')}
        if ($roleIds -contains $roleId) { throw (Get-AppText 'role_duplicate' @($roleId)) }
        $roleIds += $roleId
        if (-not $systemPromptProperty.exists -or [string]::IsNullOrWhiteSpace([string]$systemPromptProperty.value)) { throw (Get-AppText 'role_system_prompt_required' @($roleId)) }
        if (-not $purposeProperty.exists -or [string]::IsNullOrWhiteSpace([string]$purposeProperty.value)) { throw (Get-AppText 'role_purpose_required' @($roleId)) }
        Assert-AgentPlainText ([string]$purposeProperty.value) "Role '$roleId' purpose" -AllowMultiline
        $promptName=[string]$systemPromptProperty.value
        if($promptName.Length -gt 128 -or $promptName -match '[\\/:\x00-\x1F\x7F]' -or $promptName -in @('.','..')){throw "Role '$roleId' has an unsafe system prompt name."}
        foreach ($contractSchema in @(@{ property=$inputSchemaProperty }, @{ property=$schemaProperty })) {
            if (-not $contractSchema.property.exists) { throw (Get-AppText 'role_schema_invalid' @($roleId)) }
            $schema = $contractSchema.property.value
            $schemaType = Get-StructuredProperty $schema 'type'
            $schemaProperties = Get-StructuredProperty $schema 'properties'
            $schemaRequired = Get-StructuredProperty $schema 'required'
            if ($null -eq $schema -or -not $schemaType.exists -or $schemaType.value -ne 'object' -or -not $schemaProperties.exists -or @($schemaRequired.value).Count -eq 0) { throw (Get-AppText 'role_schema_invalid' @($roleId)) }
            foreach ($requiredName in $schemaRequired.value) { if (-not (Get-StructuredProperty $schemaProperties.value ([string]$requiredName)).exists) { throw (Get-AppText 'role_schema_key_missing' @($roleId, [string]$requiredName)) } }
        }
    }
    $workflow = $workflowProperty.value
    $stagesProperty = Get-StructuredProperty $workflow 'stages'
    if (-not $stagesProperty.exists -or @($stagesProperty.value).Count -eq 0) { throw (Get-AppText 'workflow_required') }
    $stages = @($stagesProperty.value)
    $stageIds = @($stages | ForEach-Object { [string](Get-StructuredProperty $_ 'id').value })
    if (@($stageIds | Select-Object -Unique).Count -ne $stageIds.Count) { throw (Get-AppText 'stage_id_unique') }
    $terminalState = Get-StructuredProperty $workflow 'terminal_state'
    $waitingState = Get-StructuredProperty $workflow 'waiting_state'
    if (-not $terminalState.exists -or [string]::IsNullOrWhiteSpace([string]$terminalState.value)) { throw (Get-AppText 'terminal_state_required') }
    if($waitingState.exists -and ([string]::IsNullOrWhiteSpace([string]$waitingState.value) -or [string]$waitingState.value -eq [string]$terminalState.value -or $stageIds -contains [string]$waitingState.value)){throw 'workflow.waiting_state must be a distinct non-stage state.'}
    $replanState=Get-StructuredProperty $workflow 'replan_state';if($replanState.exists -and ([string]::IsNullOrWhiteSpace([string]$replanState.value) -or [string]$replanState.value -eq [string]$terminalState.value -or ($waitingState.exists -and [string]$replanState.value -eq [string]$waitingState.value) -or $stageIds -contains [string]$replanState.value)){throw 'workflow.replan_state must be distinct from all other workflow states.'}
    foreach ($stage in $stages) {
        $stageId = [string](Get-StructuredProperty $stage 'id').value
        if ([string]::IsNullOrWhiteSpace($stageId)) { throw (Get-AppText 'stage_id_required') }
        $stageRole = Get-StructuredProperty $stage 'role'
        $transitionsProperty = Get-StructuredProperty $stage 'transitions'
        if (-not $stageRole.exists -or $roleIds -notcontains [string]$stageRole.value) { throw (Get-AppText 'stage_role_missing' @($stageId, [string]$stageRole.value)) }
        $roleConfig = @($rolesProperty.value | Where-Object { [string](Get-StructuredProperty $_ 'id').value -eq [string]$stageRole.value })[0]
        if ($null -eq $roleConfig.PSObject.Properties['output_schema']) { throw (Get-AppText 'stage_schema_required' @([string]$stage.role)) }
        $defaultNextProperty = Get-StructuredProperty $stage 'default_next'
        $defaultNext = if ($defaultNextProperty.exists) { [string]$defaultNextProperty.value } else { '' }
        $transitions = @()
        if ($transitionsProperty.exists) { $transitions = @($transitionsProperty.value) }
        $dynamicField = Get-StructuredProperty $stage 'dynamic_transition_field'
        if ($dynamicField.exists) {
            if (-not (Get-StructuredProperty $roleConfig.output_schema.properties ([string]$dynamicField.value)).exists) { throw (Get-AppText 'transition_field_invalid' @($stageId, [string]$dynamicField.value)) }
            if (-not (Get-StructuredProperty $stage 'route_options_from_previous').exists) { throw (Get-AppText 'stage_transition_required' @($stageId)) }
        } elseif ($transitions.Count -eq 0 -and [string]::IsNullOrWhiteSpace($defaultNext)) { throw (Get-AppText 'stage_transition_required' @($stageId)) }
        $allowedTargets = Get-StructuredProperty $stage 'allowed_next_stages'
        if ($allowedTargets.exists) { foreach ($target in $allowedTargets.value) { if ($stageIds -notcontains [string]$target -and [string]$terminalState.value -ne [string]$target -and (-not $waitingState.exists -or [string]$waitingState.value -ne [string]$target) -and (-not $replanState.exists -or [string]$replanState.value -ne [string]$target)) { throw (Get-AppText 'transition_target_invalid' @($stageId, [string]$target)) } } }
        foreach ($transition in $transitions) {
            $next = Get-StructuredProperty $transition 'next'
            if (-not $next.exists -or [string]::IsNullOrWhiteSpace([string]$next.value) -or ($stageIds -notcontains [string]$next.value -and [string]$terminalState.value -ne [string]$next.value -and (-not $waitingState.exists -or [string]$waitingState.value -ne [string]$next.value) -and (-not $replanState.exists -or [string]$replanState.value -ne [string]$next.value))) { throw (Get-AppText 'transition_target_invalid' @($stageId, [string]$next.value)) }
            $transitionField = Get-StructuredProperty $transition 'field'
            if ($transitionField.exists) {
                if ([string]::IsNullOrWhiteSpace([string]$transitionField.value)) { throw (Get-AppText 'transition_field_required' @($stageId)) }
                if (-not (Get-StructuredProperty $roleConfig.output_schema.properties ([string]$transitionField.value)).exists) { throw (Get-AppText 'transition_field_invalid' @($stageId, [string]$transitionField.value)) }
                if (-not (Get-StructuredProperty $transition 'equals').exists) { throw (Get-AppText 'transition_equals_required' @($stageId)) }
            }
        }
    }
}

