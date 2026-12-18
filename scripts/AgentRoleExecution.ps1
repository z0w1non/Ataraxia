Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'Localization.ps1')
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'RoleContracts.ps1')
. (Join-Path $PSScriptRoot 'CommonPrompts.ps1')

function New-AgentDependencies([scriptblock]$CountTokens=$null,[scriptblock]$SendCompletion=$null,[scriptblock]$OnRequestPrepared=$null,[scriptblock]$OnTokenCountPrepared=$null,[scriptblock]$OnTokenCountCompleted=$null) {
    return [pscustomobject]@{count_tokens=$CountTokens;send_completion=$SendCompletion;on_request_prepared=$OnRequestPrepared;on_token_count_prepared=$OnTokenCountPrepared;on_token_count_completed=$OnTokenCountCompleted}
}

function Invoke-AgentTokenCounter([object]$Config,[object]$Value,[object]$Dependencies=$null,[string]$RoleId='') {
    $dependency=if($null -ne $Dependencies -and $null -ne $Dependencies.PSObject.Properties['count_tokens']){$Dependencies.PSObject.Properties['count_tokens'].Value}else{$null}
    $kind=if($Value -is [string]){'prompt'}else{'messages'}
    $messageCount=if($Value -is [string]){0}else{@($Value).Count}
    $inputCharacters=if($Value -is [string]){$Value.Length}else{(($Value|ForEach-Object{if($null -ne $_.PSObject.Properties['content']){[string]$_.content}})-join '').Length}
    $timer=[Diagnostics.Stopwatch]::StartNew()
    Write-AgentRoleDebugEvent 'agent_token_count_started' ([ordered]@{role=$RoleId;kind=$kind;message_count=$messageCount;input_chars=$inputCharacters})
    try{
        $tokenizerMode=Get-StructuredProperty $Config 'token_count_request_format'
        $requestObserver=if($null -ne $Dependencies -and $null -ne $Dependencies.PSObject.Properties['on_token_count_prepared']){$Dependencies.on_token_count_prepared}else{$null};if($requestObserver -is [scriptblock]){$observer=$requestObserver;$observedRole=$RoleId;$requestObserver={param($Protocol,$Endpoint,$Request)& $observer $observedRole $Protocol $Endpoint $Request}.GetNewClosure()}
        if($tokenizerMode.exists -and [string]$tokenizerMode.value -ceq 'lmstudio-sdk'){$sdkCounter=Get-StructuredProperty $Config 'lmstudio_token_counter';if($dependency -is [scriptblock]){$count=[int](& $dependency $Config $Value)}elseif($sdkCounter.exists -and $sdkCounter.value -is [scriptblock]){$count=[int](& $sdkCounter.value $Config $Value $requestObserver)}else{throw 'LM Studio SDK token-count adapter is not configured.'}}
        else{$count=if($dependency -is [scriptblock]){[int](& $dependency $Config $Value)}else{[int](Get-KoboldCppTokenCount $Config $Value -OnRequestPrepared $requestObserver)}}
        $timer.Stop()
        Write-AgentRoleDebugEvent 'agent_token_count_completed' ([ordered]@{role=$RoleId;duration_ms=$timer.ElapsedMilliseconds;token_count=$count})
        $completedObserver=if($null -ne $Dependencies -and $null -ne $Dependencies.PSObject.Properties['on_token_count_completed']){$Dependencies.on_token_count_completed}else{$null};if($completedObserver -is [scriptblock]){try{& $completedObserver $RoleId $kind $count $timer.ElapsedMilliseconds}catch{}}
        return $count
    }catch{
        $timer.Stop()
        Write-AgentRoleDebugEvent 'agent_token_count_failed' ([ordered]@{role=$RoleId;duration_ms=$timer.ElapsedMilliseconds;exception_type=$_.Exception.GetType().FullName})
        throw
    }
}

function Get-AgentRoleTokenCountMetrics([object[]]$Events,[string]$RoleId) {
    $roleEvents=@($Events|Where-Object{$null -ne $_.data -and $null -ne $_.data.PSObject.Properties['role'] -and [string]$_.data.role -ceq $RoleId})
    $started=@($roleEvents|Where-Object{$_.event -ceq 'agent_token_count_started'})
    $completed=@($roleEvents|Where-Object{$_.event -ceq 'agent_token_count_completed'})
    $failed=@($roleEvents|Where-Object{$_.event -ceq 'agent_token_count_failed'})
    $duration=0L
    foreach($event in $completed){$duration+=[long]$event.data.duration_ms}
    return [pscustomobject][ordered]@{calls=$started.Count;completed=$completed.Count;failed=$failed.Count;duration_ms=$duration;token_counts=@($completed|ForEach-Object{[int]$_.data.token_count})}
}

function Invoke-AgentCompletion([object]$Config,[object]$Request,[object]$Dependencies=$null) {
    $dependency=if($null -ne $Dependencies -and $null -ne $Dependencies.PSObject.Properties['send_completion']){$Dependencies.PSObject.Properties['send_completion'].Value}else{$null}
    if($dependency -is [scriptblock]){return & $dependency $Config $Request}
    $uri=New-AgentHttpUri ([string]$Config.api_server) ([string]$Config.generate_path)
    return Invoke-RestMethod -Uri $uri -Method Post -ContentType 'application/json; charset=utf-8' -Body ($Request|ConvertTo-Json -Depth 20) -TimeoutSec 300 -DisableKeepAlive -MaximumRedirection 0
}

function Get-AgentCompletionMessageParts([object]$Response) {
    $message=$null
    $choice=$null
    if($null -ne $Response.choices -and $Response.choices.Count -gt 0){$choice=$Response.choices[0];$message=$choice.message}
    $finishReason=if($null -ne $choice -and $null -ne $choice.PSObject.Properties['finish_reason']){[string]$choice.finish_reason}else{''}
    $usageProperty=if($null -ne $Response.PSObject.Properties['usage']){$Response.PSObject.Properties['usage'].Value}else{$null}
    $promptTokens=if($null -ne $usageProperty -and $null -ne $usageProperty.PSObject.Properties['prompt_tokens']){[int]$usageProperty.prompt_tokens}else{$null}
    $completionTokens=if($null -ne $usageProperty -and $null -ne $usageProperty.PSObject.Properties['completion_tokens']){[int]$usageProperty.completion_tokens}else{$null}
    if($null -eq $message){return [pscustomobject][ordered]@{reasoning_content='';content=[string]$Response.text;finish_reason=$finishReason;prompt_tokens=$promptTokens;completion_tokens=$completionTokens}}
    $reasoning=if($null -ne $message.PSObject.Properties['reasoning_content']){[string]$message.reasoning_content}else{''}
    $content=if($null -ne $message.PSObject.Properties['content']){[string]$message.content}else{''}
    return [pscustomobject][ordered]@{reasoning_content=$reasoning;content=$content;finish_reason=$finishReason;prompt_tokens=$promptTokens;completion_tokens=$completionTokens}
}

function Get-AgentModelResponseFailureCategory([string]$RoleId,[string]$Message) {
    if([string]::IsNullOrWhiteSpace($Message) -or $Message -match '(?i)model response is empty|empty_agent_response'){return 'empty_response'}
    if($RoleId -ceq 'reporter'){
        if($Message -match 'Security Reviewer risk level|Security Reviewer review evidence|unsupported likelihood claim'){return 'reporter_security_evidence'}
        if($Message -match 'blanket completion claim|verification scope repeatedly exceeded'){return 'reporter_verification_scope'}
        if($Message -match 'summarizes the request and workflow|only describes role selection|concrete answer|non-circular explanation'){return 'reporter_direct_answer'}
        if($Message -match 'incomplete code formatting'){return 'reporter_formatting'}
        if($Message -match 'JSON|schema|field|property|response'){return 'structured_output_contract'}
        return 'reporter_validation'
    }
    if($RoleId -ceq 'core' -and $Message -match 'workflow|stage|role'){return 'workflow_contract'}
    if($RoleId -ceq 'security_reviewer' -and $Message -match 'security|evidence|finding|likelihood|action'){return 'security_evidence_contract'}
    if($Message -match 'JSON|schema|field|property|type|enum|additional'){return 'structured_output_contract'}
    return 'role_output_validation'
}
function Agent-ConvertModelJson([string]$Text) {
    if ([string]::IsNullOrWhiteSpace($Text)) { throw 'Model response is empty.' }
    if ([Text.Encoding]::UTF8.GetByteCount($Text) -gt 1048576) { throw 'Model response exceeds the 1 MiB safety limit.' }
    $normalized = [string]$Text
    if ($normalized -match '(?s)^\s*```(?:json)?\s*\r?\n(?<json>.*?)\r?\n```\s*$') { $normalized = $Matches['json'] }
    elseif ($normalized -match '(?s)^\s*```') { throw 'Model response contains an invalid JSON code fence.' }
    return ConvertFrom-AgentJsonText $normalized 'Model response' 1048576
}

function Agent-FormatMarkdown([object]$Value, [int]$Indent = 0) {
    $prefix = ' ' * $Indent
    if ($null -eq $Value) { return "${prefix}(not available)" }
    if ($Value -is [System.Management.Automation.PSCustomObject]) {
        $lines = @()
        foreach ($property in $Value.PSObject.Properties) {
            if ($lines.Count -gt 0) { $lines += '' }
            $level = if ($Indent -eq 0) { '##' } else { '###' }
            $lines += "${prefix}${level} $($property.Name)"
            $lines += Agent-FormatMarkdown $property.Value ($Indent + 2)
        }
        return $lines -join "`r`n"
    }
    if ($Value -is [System.Collections.IEnumerable] -and $Value -isnot [string]) {
        return (@($Value | ForEach-Object { "${prefix}- $((Agent-FormatMarkdown $_ 0).Trim())" }) -join "`r`n")
    }
    return "${prefix}$Value"
}

function Agent-FormatJson([object]$Value, [object]$Config) {
    $pretty = $true
    $indent = 2
    if ($null -ne $Config.PSObject.Properties['json_pretty']) { $pretty = [bool]$Config.json_pretty }
    if ($null -ne $Config.PSObject.Properties['json_indent']) { $indent = [int]$Config.json_indent }
    if ($indent -lt 0 -or $indent -gt 8) { throw (Get-AppText 'json_indent_invalid') }
    if (-not $pretty) { return ConvertTo-Json -InputObject $Value -Depth 40 -Compress }
    $json = ConvertTo-Json -InputObject $Value -Depth 40
    if ($indent -ne 2) {
        $json = [regex]::Replace($json, '(?m)^ +', { param($match) ' ' * ([int]($match.Value.Length * $indent / 2)) })
    }
    return $json
}

function Format-AgentFailureOutput([System.Management.Automation.ErrorRecord]$Failure) {
    if($null -eq $Failure -or $null -eq $Failure.Exception){throw 'An agent failure is required.'}
    $message=[string]$Failure.Exception.Message
    $responseProperty=$Failure.Exception.Data['ataraxia_model_response_json']
    if($responseProperty -is [string] -and -not [string]::IsNullOrWhiteSpace($responseProperty)){$message+="`r`n`r`n[ATARAXIA_MODEL_RESPONSE_JSON]`r`n"+(Get-AppText 'agent_response_json_heading')+"`r`n"+$responseProperty}
    return $message
}

function Agent-FormatInput([object]$Value, [object]$Config) {
    $format = if ($null -ne $Config.PSObject.Properties['llm_input_format']) { [string]$Config.llm_input_format } else { 'json' }
    switch ($format.ToLowerInvariant()) {
        'json' { return Agent-FormatJson (Agent-ApplyLanguage $Value $Config) $Config }
        'markdown' { return Agent-FormatMarkdown ([pscustomobject](Agent-ApplyLanguage $Value $Config)) }
        default { throw (Get-AppText 'input_format_invalid' @($format)) }
    }
}

function Agent-ApplyLanguage([object]$Value, [object]$Config) {
    $language = if ($null -ne $Config.PSObject.Properties['user_output_language']) { [string]$Config.user_output_language } else { 'Japanese' }
    $Value | Add-Member -NotePropertyName user_output_language -NotePropertyValue $language -Force
    $Value | Add-Member -NotePropertyName internal_language -NotePropertyValue 'English' -Force
    return $Value
}

function Agent-EnsureMessagesFit([object]$Config, [object[]]$Messages, [string]$RoleId, [object]$CompressorRoleConfig,[object]$Dependencies=$null,[int]$ResponseTokensOverride=0) {
    if ($null -eq $Config.override) { return ,$Messages }
    $contextSize = [int]$Config.override.context_size
    $responseTokens = if($ResponseTokensOverride -gt 0){$ResponseTokensOverride}elseif ($null -ne $Config.override.PSObject.Properties['max_tokens']) { [int]$Config.override.max_tokens } elseif ($null -ne $Config.override.PSObject.Properties['max_completion_tokens']) { [int]$Config.override.max_completion_tokens } else { 0 }
    if ($contextSize -lt 1 -or $responseTokens -lt 1) { throw (Get-AppText 'context_size_invalid') }
    for ($contextAttempt = 0; ; $contextAttempt++) {
        $promptTokens = Invoke-AgentTokenCounter $Config $Messages $Dependencies $RoleId
        $requiredTokens = $promptTokens + $responseTokens
        if ($requiredTokens -le $contextSize) { return ,$Messages }
        if($contextAttempt -ge 3){throw (Get-AppText 'role_context_compression_exhausted' @($RoleId,$requiredTokens,$contextSize))}
        if($RoleId -eq 'context_compressor'){throw (Get-AppText 'context_compression_impossible' @($requiredTokens,$contextSize))}
        if($null -eq $CompressorRoleConfig){throw (Get-AppText 'agent_context_exceeded' @($requiredTokens,$contextSize))}
        $content = $Messages[-1].content
        $textContent = if ($content -is [string]) { $content } else { (@($content | Where-Object { $_.type -eq 'text' } | ForEach-Object { [string]$_.text }) -join "`r`n`r`n") }
        if ([string]::IsNullOrWhiteSpace($textContent)) { throw (Get-AppText 'context_compression_no_source' @($RoleId,$requiredTokens,$contextSize)) }
        $excess = $requiredTokens - $contextSize
        $sourceTokens = Invoke-AgentTokenCounter $Config $textContent $Dependencies $RoleId
        $targetTokens = [Math]::Max(64, $sourceTokens - $excess - 128)
        $compressed = Agent-CompressPromptText $Config $CompressorRoleConfig $textContent $targetTokens $RoleId 0 $Dependencies
        $compressedTokens=Invoke-AgentTokenCounter $Config $compressed $Dependencies $RoleId
        if($compressedTokens -ge $sourceTokens){throw (Get-AppText 'context_compression_no_progress' @($sourceTokens,$compressedTokens))}
        if ($content -is [string]) { $Messages[-1].content = $compressed }
        else {
            $updatedContent = [System.Collections.Generic.List[object]]::new()
            $insertedText = $false
            foreach ($part in $content) {
                if ($part.type -eq 'text') {
                    if (-not $insertedText) { $updatedContent.Add([pscustomobject][ordered]@{ type='text'; text=$compressed }); $insertedText = $true }
                } else { $updatedContent.Add($part) }
            }
            if (-not $insertedText) { $updatedContent.Insert(0, [pscustomobject][ordered]@{ type='text'; text=$compressed }) }
            $Messages[-1].content = @($updatedContent.ToArray())
        }
    }
}

function Write-AgentRoleDebugEvent([string]$Event,[System.Collections.IDictionary]$Data) {
    $writer=Get-Command -Name Write-AgentWorkflowDebug -CommandType Function -ErrorAction SilentlyContinue
    if($null -ne $writer){& $writer.Name $Event $Data}
}
function Agent-InvokeRole([object]$Config, [object[]]$Messages, [object]$ResponseFormat, [object]$Schema, [string]$RoleId = '', [object]$CompressorRoleConfig = $null,[object]$Dependencies=$null,[scriptblock]$OutputValidator=$null,[scriptblock]$OutputNormalizer=$null,[scriptblock]$OutputFallback=$null) {
    $Messages=@($Messages|ForEach-Object{if($_ -is [System.Collections.IDictionary]){$copy=[ordered]@{};foreach($key in $_.Keys){$copy[[string]$key]=$_.Item($key)}}else{$copy=[ordered]@{};foreach($property in $_.PSObject.Properties){$copy[$property.Name]=$property.Value}};[pscustomobject]$copy})
    $limit = if ($null -ne $Config.PSObject.Properties['json_retry_limit']) { [int]$Config.json_retry_limit } else { 0 }
    if ($limit -lt -1) { throw 'json_retry_limit must be -1 or greater.' }
    $attempt = 0
    $initialLastMessageContent=$Messages[-1].content
    $retryTextForNextAttempt=''
    $attemptMaxTokens=if($null -ne $Config.override -and $null -ne $Config.override.PSObject.Properties['max_tokens']){[int]$Config.override.max_tokens}elseif($null -ne $Config.override -and $null -ne $Config.override.PSObject.Properties['max_completion_tokens']){[int]$Config.override.max_completion_tokens}else{0}
    while ($true) {
        if($attempt -gt 0){$Messages[-1].content=$initialLastMessageContent}
        $contextFitTimer=[Diagnostics.Stopwatch]::StartNew()
        Write-AgentRoleDebugEvent 'agent_role_context_fit_started' ([ordered]@{role=$RoleId;attempt=$attempt;message_count=$Messages.Count})
        try{$Messages = Agent-EnsureMessagesFit $Config $Messages $RoleId $CompressorRoleConfig $Dependencies $attemptMaxTokens;$contextFitTimer.Stop();Write-AgentRoleDebugEvent 'agent_role_context_fit_completed' ([ordered]@{role=$RoleId;attempt=$attempt;duration_ms=$contextFitTimer.ElapsedMilliseconds;message_count=$Messages.Count})}catch{$contextFitTimer.Stop();Write-AgentRoleDebugEvent 'agent_role_context_fit_failed' ([ordered]@{role=$RoleId;attempt=$attempt;duration_ms=$contextFitTimer.ElapsedMilliseconds;exception_type=$_.Exception.GetType().FullName});throw}
        if(-not [string]::IsNullOrWhiteSpace($retryTextForNextAttempt)){if($Messages[-1].content -is [string]){$Messages[-1].content+="`r`n`r`n$retryTextForNextAttempt"}else{$Messages[-1].content=@($Messages[-1].content)+@([pscustomobject][ordered]@{type='text';text=$retryTextForNextAttempt})}}
        $formatType=Get-StructuredProperty $ResponseFormat 'type';$isSchemaConstrained=($formatType.exists -and [string]$formatType.value -eq 'json_schema')
        $thinkingEnabled=$false;if(-not $isSchemaConstrained -and $null -ne $Config.PSObject.Properties['thinking_enabled']){$thinkingEnabled=[bool]$Config.thinking_enabled}
        $protocol=if($null -ne $Config.PSObject.Properties['protocol']){[string]$Config.protocol}else{'koboldcpp'}
        $bodyObject = @{ messages = $Messages; stream = $false; response_format = $ResponseFormat }
        if($protocol -eq 'koboldcpp'){$bodyObject.chat_template_kwargs=@{enable_thinking=$thinkingEnabled};if($isSchemaConstrained){$bodyObject.reasoning_effort='none'}}
        if ($null -ne $Config.override) {
            foreach ($property in $Config.override.PSObject.Properties) { if($protocol -eq 'koboldcpp' -or $property.Name -in @('max_tokens','max_completion_tokens','temperature','top_p','presence_penalty','frequency_penalty','stop')){$bodyObject[$property.Name] = $property.Value} }
            $bodyObject.response_format = $ResponseFormat
        }
        if($attemptMaxTokens -gt 0){if($bodyObject.ContainsKey('max_tokens')){$bodyObject['max_tokens']=$attemptMaxTokens}elseif($bodyObject.ContainsKey('max_completion_tokens')){$bodyObject['max_completion_tokens']=$attemptMaxTokens}}
        if($RoleId -eq 'security_reviewer' -and $bodyObject.ContainsKey('max_tokens') -and $bodyObject['max_tokens'] -is [ValueType] -and [int]$bodyObject['max_tokens'] -gt 1024){$bodyObject['max_tokens']=1024}
        if($null -ne $Config.PSObject.Properties['model_id'] -and -not [string]::IsNullOrWhiteSpace([string]$Config.model_id)){$bodyObject['model']=[string]$Config.model_id}
        if($protocol -eq 'koboldcpp'){$bodyObject.chat_template_kwargs=@{enable_thinking=$thinkingEnabled}}
        if($attempt -gt 0 -and $isSchemaConstrained -and $bodyObject.ContainsKey('temperature') -and $null -ne $bodyObject['temperature'] -and $bodyObject['temperature'] -is [ValueType] -and [double]$bodyObject['temperature'] -gt 0.2){$bodyObject['temperature']=0.2}
        $requestTimer=[Diagnostics.Stopwatch]::StartNew()
        $requestObserver=if($null -ne $Dependencies -and $null -ne $Dependencies.PSObject.Properties['on_request_prepared']){$Dependencies.on_request_prepared}else{$null};if($requestObserver -is [scriptblock]){& $requestObserver $RoleId $attempt ([pscustomobject]$bodyObject)}
        Write-AgentRoleDebugEvent 'agent_model_request_started' ([ordered]@{role=$RoleId;attempt=$attempt;timeout_seconds=300;max_tokens=if($bodyObject.ContainsKey('max_tokens')){$bodyObject['max_tokens']}else{$null};temperature=if($bodyObject.ContainsKey('temperature')){$bodyObject['temperature']}else{$null}})
        try{$response = Invoke-AgentCompletion $Config $bodyObject $Dependencies}catch{$requestTimer.Stop();Write-AgentRoleDebugEvent 'agent_model_request_failed' ([ordered]@{role=$RoleId;attempt=$attempt;duration_ms=$requestTimer.ElapsedMilliseconds;exception_type=$_.Exception.GetType().FullName});throw}
        $requestTimer.Stop()
        $messageParts=Get-AgentCompletionMessageParts $response
        $reasoningText=[string]$messageParts.reasoning_content
        $text=[string]$messageParts.content
        Write-AgentRoleDebugEvent 'agent_model_request_completed' ([ordered]@{role=$RoleId;attempt=$attempt;duration_ms=$requestTimer.ElapsedMilliseconds;response_chars=$text.Length;reasoning_chars=$reasoningText.Length;finish_reason=$messageParts.finish_reason;prompt_tokens=$messageParts.prompt_tokens;completion_tokens=$messageParts.completion_tokens})
        $validationTimer=[Diagnostics.Stopwatch]::StartNew()

        try {

            if ([string]::IsNullOrWhiteSpace($text)) { throw (Get-AppText 'empty_agent_response') }
            $result = Agent-ConvertModelJson $text
            if($null -ne $OutputNormalizer){$result=& $OutputNormalizer $result}
            Assert-JsonSchema $result $Schema
            if($null -ne $OutputValidator){& $OutputValidator $result | Out-Null}
            $validationTimer.Stop()
            Write-AgentRoleDebugEvent 'agent_model_response_validated' ([ordered]@{role=$RoleId;attempt=$attempt;validation_ms=$validationTimer.ElapsedMilliseconds;output_fields=@($result.PSObject.Properties|ForEach-Object{$_.Name})})
            return $result
        } catch {
            if ($limit -ne -1 -and $attempt -ge $limit) {
                if($RoleId -eq 'reporter' -and $null -ne $OutputFallback -and $_.Exception.Message -match 'blanket completion claim|Security Reviewer risk level|Security Reviewer review evidence|unsupported likelihood claim'){$fallbackReason=if($_.Exception.Message -match 'Security Reviewer'){'security_review_result_invalid_or_missing'}else{'verification_scope_repeatedly_exceeded'};$fallbackTimer=[Diagnostics.Stopwatch]::StartNew();Write-AgentRoleDebugEvent 'agent_model_response_fallback_started' ([ordered]@{role=$RoleId;attempt=$attempt;reason=$fallbackReason});try{$fallback=& $OutputFallback $result $_.Exception.Message;Assert-JsonSchema $fallback $Schema;if($null -ne $OutputValidator){& $OutputValidator $fallback|Out-Null};$fallbackTimer.Stop();Write-AgentRoleDebugEvent 'agent_model_response_fallback_completed' ([ordered]@{role=$RoleId;attempt=$attempt;duration_ms=$fallbackTimer.ElapsedMilliseconds;output_fields=@($fallback.PSObject.Properties|ForEach-Object{$_.Name})});return $fallback}catch{$fallbackTimer.Stop();Write-AgentRoleDebugEvent 'agent_model_response_fallback_failed' ([ordered]@{role=$RoleId;attempt=$attempt;duration_ms=$fallbackTimer.ElapsedMilliseconds;exception_type=$_.Exception.GetType().FullName});throw}}
                if($RoleId -eq 'security_reviewer' -and $null -ne $OutputFallback -and $_.Exception.Message -match 'Conditional finding names an attack surface not evidenced in supplied implementation details'){$fallbackReason='unsupported_attack_surface_without_implementation_evidence';$fallbackTimer=[Diagnostics.Stopwatch]::StartNew();Write-AgentRoleDebugEvent 'agent_model_response_fallback_started' ([ordered]@{role=$RoleId;attempt=$attempt;reason=$fallbackReason});try{$fallback=& $OutputFallback $result $_.Exception.Message;Assert-JsonSchema $fallback $Schema;if($null -ne $OutputValidator){& $OutputValidator $fallback|Out-Null};$fallbackTimer.Stop();Write-AgentRoleDebugEvent 'agent_model_response_fallback_completed' ([ordered]@{role=$RoleId;attempt=$attempt;duration_ms=$fallbackTimer.ElapsedMilliseconds;output_fields=@($fallback.PSObject.Properties|ForEach-Object{$_.Name})});return $fallback}catch{$fallbackTimer.Stop();Write-AgentRoleDebugEvent 'agent_model_response_fallback_failed' ([ordered]@{role=$RoleId;attempt=$attempt;duration_ms=$fallbackTimer.ElapsedMilliseconds;exception_type=$_.Exception.GetType().FullName});throw}}
                if(-not [string]::IsNullOrWhiteSpace($text)){$_.Exception.Data['ataraxia_model_response_json']=$text};throw
            }
            $attempt++
            $validationTimer.Stop()
            $validationError=$_.Exception.Message
            Write-AgentRoleDebugEvent 'agent_model_response_rejected' ([ordered]@{role=$RoleId;attempt=$attempt;validation_ms=$validationTimer.ElapsedMilliseconds;response_chars=$text.Length;exception_type=$_.Exception.GetType().FullName;failure_category=(Get-AgentModelResponseFailureCategory $RoleId $validationError);retry_available=($limit -eq -1 -or $attempt -lt $limit)})
            if($RoleId -ne 'security_reviewer' -and [string]$messageParts.finish_reason -ceq 'length' -and $attemptMaxTokens -gt 0 -and $attemptMaxTokens -lt 4096){$previousMaxTokens=$attemptMaxTokens;$attemptMaxTokens=[Math]::Min(4096,$attemptMaxTokens*2);Write-AgentRoleDebugEvent 'agent_model_retry_budget_increased' ([ordered]@{role=$RoleId;attempt=$attempt;finish_reason='length';previous_max_tokens=$previousMaxTokens;next_max_tokens=$attemptMaxTokens;maximum_max_tokens=4096});$validationError='The previous generation reached its output-token limit before producing a valid structured result.'}
            $retryText = "## Retry Instructions`r`nYour previous response failed JSON parsing, output schema validation, or role-specific output validation. Validation feedback: $validationError`r`nCorrect the field, JSON path, or reported output issue, then regenerate the complete response. Return only a JSON object that satisfies the required fields, types, and allowed values."
            if($validationError -match "field '(?<field>role_text|response_text)' must contain text in the configured (?<language>Japanese|English) output language"){$fieldName=$Matches['field'];$languageName=$Matches['language'];$localizedCorrection=if($fieldName -ceq 'role_text'){"User-visible summary correction: Rewrite only role_text in $languageName. Keep the other valid fields, especially response_text, unchanged. A brief translation or localized description is sufficient."}else{"User-visible answer correction: Rewrite only response_text in $languageName. Keep the other valid fields, especially role_text, unchanged. Answer the user's query directly."};$retryText+="`r`n$localizedCorrection"}
            if($RoleId -eq 'core'){$retryText+="`r`nFor a workflow validation failure, correct the reported role, stage identifier, ordering, or other workflow issue. For a schema violation, treat the path in the validation feedback as the exact field to fix. Do not omit required workflow fields or add fields that the schema does not allow. Never omit the top-level `workflow` property: every response must contain a `workflow` object with a `roles` array containing at least one available work role, even for a simple request. If no specialist role seems necessary, select the most appropriate available work role."}
            if($RoleId -eq 'executor'){$retryText+="`r`nKeep the regenerated response concise and limited to the requested changes. Do not repeat headings or content. Use the minimum number of file changes and operations that satisfy the request; do not add explanatory prose to file contents unless requested. Preserve every required field and satisfy all explicitly requested artifact requirements. If required_artifact_headings is non-empty, copy every required heading exactly from that structured input as its own line; do not translate, paraphrase, inflect, add spaces, or correct the user's spelling. When the task requests bullet content beneath headings, do not return headings without their requested section content.";if($validationError -match 'missing explicitly requested artifact heading\(s\):\s*(.+)$'){$retryText+=(' The output is missing or misspells these exact heading strings: {0}. Replace near-matches with the exact corresponding values from `required_artifact_headings`.' -f $Matches[1])};if($validationError -match 'missing required bullet content:\s*(.+)$'){$retryText+=(' These requested sections are missing their required bullet content: {0}. Add at least one concise bullet under each exact heading.' -f $Matches[1])}}
            if($RoleId -eq 'executor' -and $validationError -match 'Workspace (?:diff|change)|delete lines do not match|base hash|duplicate path|embedded line break|does not cover the complete base file'){$retryText+="`r`nExecutor diff correction: Use one file_changes entry per path, with no duplicate paths. For an existing file, copy its current base_hash. If the change replaces the whole file, prefer exactly one replace operation with count 0 and lines containing the complete new file; do not combine it with any other operation. For a partial edit, use retain for unchanged lines and copy deleted source lines exactly from workspace_files in source order, consuming the original file exactly once. If validation reports that only N of M base lines were consumed, use the single replace operation for a complete replacement or append retain/delete operations for the remaining original lines. Use one logical line per lines item and never include embedded newlines. For a new file, use one create entry with the empty-file base hash and one insert operation whose lines array has one item per file line. Do not split one file across multiple change entries. Regenerate only changes that satisfy the complete-file diff contract; do not claim that rejected or unapplied changes were applied."}
            if($RoleId -eq 'researcher' -and $validationError -match 'duplicate findings'){$retryText+="`r`nResearcher-specific correction: Remove repeated findings and keep only distinct, useful statements. Answer the query itself in one to eight concise findings; do not fill the findings array by repeating the same text. Do not copy this instruction into the output."}
            if($RoleId -eq 'researcher' -and $validationError -match 'only summarizes the request'){$retryText+="`r`nResearcher-specific correction: Do not classify, paraphrase, or summarize what the user asked. Provide the requested factual answer, explanation, comparison, translation, or analysis in one to eight concise findings. For a why question, state the result and explain its cause or governing rule. Do not copy this instruction into the output."}
            if($RoleId -eq 'reporter' -and $validationError -match 'blanket completion claim'){$retryText+="`r`nReporter-specific correction: The previous answer claimed overall completion even though verification covered only selected criteria. Do not claim overall completion or say that every/all requirements, constraints, or criteria are satisfied. In each user-visible field (`response_text`, `result`, and `role_text`), describe only the concrete criteria supported by verifier evidence and state that structural verification does not prove semantic correctness. Answer the user directly and concisely; when a security review was requested, include its recorded risk level and only attributed evidence-backed findings or unresolved conditions. Do not copy this instruction into the output."}
            if($RoleId -eq 'reporter' -and $validationError -match 'successful command output|changed artifact path|verified numeric result'){$retryText+="`r`nReporter-specific correction: The previous answer omitted a changed file, verified values, or recorded test result. Name at least one path from the Executor result file_changes, include the recorded successful command and its exact short success output, and include all concise numeric results from the user request that the Verifier confirmed. Do not recap only that work or testing occurred. Use the configured output language."}
            if($RoleId -eq 'reporter' -and $validationError -match 'without executor command evidence|omits the requested disclosure that no test command was run'){$retryText+="`r`nReporter-specific correction: No Executor command record shows that a test or runtime behavior was executed. Report only that the Verifier inspected the source and the assertion text. Explicitly state that no test command was run; do not say that tests passed, the test works, or the program ran successfully."}
            if($RoleId -eq 'reporter' -and $validationError -match 'summarizes the request and workflow'){$retryText+="`r`nReporter-specific correction: Do not classify, paraphrase, or summarize what the user asked, and do not describe which role or workflow handled it. Answer the user's actual query directly in the response_text field. For an information question, state the fact, value, or explanation itself; if the user asks why, state the result and explain its cause or governing rule. Do not copy this instruction into the output."}
            if($RoleId -eq 'reporter' -and $validationError -match 'only describes role selection'){$retryText+="`r`nReporter-specific correction: Do not mention role selection, role names, or workflow choice unless the user directly asked about them. Answer the user's actual query directly in the response_text field. For a why question, state the result and explain its cause or governing rule; ground the answer in the latest work-role findings. Do not copy this instruction into the output."}
            if($RoleId -eq 'reporter' -and $validationError -match 'concrete answer' -and $validationError -notmatch 'summarizes the request and workflow|only describes role selection'){$retryText+="`r`nReporter-specific correction: The previous response reported only that the question was answered, without giving the answer. Provide the concrete result requested by the user in the response_text field, using the latest work-role findings as evidence. For an information question, state the fact, value, or brief explanation itself; if the user asks why, explain the cause or governing rule and do not merely repeat the result; if the evidence cannot answer it, say exactly what remains unknown. Do not claim correctness without presenting the answer. Do not copy this instruction into the output."}
            if($RoleId -eq 'reporter' -and $validationError -match 'non-circular explanation'){$retryText+="`r`nReporter-specific correction: The previous response repeated the requested result and called it a fact or truth instead of explaining why. Provide a non-circular explanation: name the cause, operation, or rule that produces the result, grounded in the preceding work-role findings. For an arithmetic explanation, describe how the quantities combine; do not merely restate the equation. Do not copy this instruction into the output."}
            if($RoleId -eq 'reporter' -and $validationError -match 'Security Reviewer|unsupported likelihood claim'){$retryText+="`r`nReporter-specific correction: A Security Reviewer ran. Use the risk label required by the configured user output language. Quote at least one complete finding statement or required action exactly from that review and attribute it to the Security Reviewer. Do not add likelihood or probability claims unless the review includes supporting likelihood evidence. Preserve conditional status and uncertainty; do not claim the security result was independently verified. Do not copy this instruction into the output."}
            if($RoleId -eq 'reporter' -and $validationError -match 'incomplete code formatting'){$retryText+="`r`nReporter-specific correction: The previous user-facing response ended inside an inline-code span or fenced code block. Regenerate the complete answer concisely. Close every inline-code span and fenced block. If an example cannot be completed within the response, omit the example and state the action in prose; do not stop at an opening delimiter. Preserve all required findings, risk levels, and actions."}
            if($RoleId -eq 'security_reviewer' -and $validationError -match 'incomplete code formatting'){$retryText+="`r`nSecurity-review-specific correction: At least one finding, required action, role summary, or result ended inside an inline-code span or fenced block. Regenerate every structured field completely. Close all code formatting; if an example is not essential, remove it and describe the mitigation in prose. Preserve the assessment and do not leave any field unfinished."}
            if($RoleId -eq 'security_reviewer' -and $validationError -match 'evidence_quote|likelihood|Conditional security findings|observed security finding|security finding status|Missing evidence cannot be an observed finding|condition must state a prerequisite|Conditional findings cannot prescribe remediation|condition polarity contradicts the finding|verification action cannot prescribe|Conditional security findings require at least one verify action|Material security unknowns affecting reachability or impact require a verify action|Pre-implementation security review without implementation code'){$retryText+="`r`nSecurity-evidence correction: Every finding is a structured object with `status`, `statement`, `evidence_quote`, `condition`, and `likelihood_quote`. Every required_action is an object with `action_type` and `action`. Copy `evidence_quote` and any `likelihood_quote` exactly from supplied task, workspace, command, or prior-role evidence. The evidence quote must copy an exact excerpt of at least 8 characters from the supplied evidence file; never use an empty quote or describe an inference as evidence. Use `observed` only for a directly supported risk and leave its condition empty. In a pre-implementation review with no implementation code, do not turn a plan, intended input, or missing evidence into an observed vulnerability; report no observed implementation finding and state concrete concerns as conditional with their prerequisites. A statement that evidence or implementation details were not supplied is a limitation, not an observed vulnerability; omit it from findings and describe it as an unknown, or use a conditional finding with an explicit prerequisite. Use `conditional` only with an explicit prerequisite; an unknown control is not an absent control. The condition must state the risk condition itself, not a question about whether a control exists; check that when the condition is true, the stated risk is enabled rather than prevented. If the finding says a control is missing or ineffective, its condition must not say that the same control is present or working. Use `action_type=mitigate` only for directly observed findings; use `action_type=verify` to request code, configuration, or runtime evidence for conditional findings. Every conditional finding requires at least one `verify` action that requests evidence for its prerequisite. Every material unknown affecting reachability, impact, or risk level (including authentication, authorization, route exposure, and process permissions) requires a `verify` action that requests the specific missing evidence. Conditional-only findings must recommend checks that resolve conditional findings, not remediation as if the condition were confirmed; ask for source, configuration, or runtime evidence before prescribing a control change. A verification action cannot instruct a control change. Set `likelihood_quote` to an exact supporting excerpt only when the statement uses a likelihood/probability term; otherwise use an empty string. Conditional findings alone require risk_level `none` or `low`. Correct the output to satisfy the validation feedback without inventing evidence."}
            if($RoleId -eq 'security_reviewer' -and $validationError -match 'Direct request-controlled filesystem path escape evidence requires an observed path traversal finding'){$retryText+="`r`nSecurity path-evidence correction: The supplied code directly joins a request-controlled path value to a filesystem root and reads the joined path without a demonstrated containment check. Report the path traversal as an observed code-level risk with an exact source quote. Keep route authentication, process permissions, and the files that are actually readable as separate unverified impact conditions and request evidence for them; do not claim anonymous access or confirmed secret exposure."}
            if($RoleId -eq 'security_reviewer' -and $validationError -match 'Direct request-controlled path traversal requires a mitigate action'){$retryText+="`r`nPath traversal correction: Include a `mitigate` action that resolves and checks containment beneath the approved root before reading, or uses an opaque authorized identifier. Keep route reachability and process filesystem permissions as separate `verify` actions when they remain unknown."}
            if($RoleId -eq 'security_reviewer' -and $validationError -match 'A verification action cannot prescribe a control change'){$retryText+="`r`nAction-type correction: A `verify` action requests code, configuration, or runtime evidence and must not instruct anyone to implement, add, enable, enforce, or configure a control. Put a concrete control change in a separate action whose `action_type` is exactly `mitigate`; keep unresolved reachability and impact questions as `verify` actions."}
            if($RoleId -eq 'security_reviewer' -and $validationError -match 'Direct upload-controlled shell execution requires'){$retryText+="`r`nSecurity shell-evidence correction: The supplied code interpolates an upload-controlled filename into a command string and passes that string to `subprocess.run` with `shell=True`. Report shell command injection as an observed code-level risk, not a conditional risk, and rate it high or critical. Include a `mitigate` action that removes `shell=True` and passes the executable and data in a separate argument array. Use the exact code as evidence. Keep the caller's authorization and process privileges separate as verification actions; do not claim arbitrary host compromise or confirmed exploitation."}
            if($RoleId -eq 'security_reviewer' -and $validationError -match 'Conditional finding names an attack surface not evidenced in supplied implementation details'){$retryText+="`r`nSecurity finding-scope correction: A conditional finding still needs evidence that the system uses the named attack surface. Do not invent SQL injection without a database/query sink, XSS without HTML or browser rendering, path traversal without file path use, or shell injection without shell command execution in supplied implementation details. When those details are absent, omit the attack class from findings and request the missing code or architecture with a `verify` action. Preserve directly evidenced parser, validation, resource-limit, and authorization unknowns."}
            if($RoleId -eq 'executor' -and $validationError -match 'has\s+(?<actual>\d+)\s+lines;\s+the maximum is\s+(?<maximum>\d+)\s+lines'){$retryText+=(' The artifact exceeds the explicit limit by {0} line(s) ({1}/{2}). Keep the full artifact at or below {2} lines. First omit any optional document title and blank lines; preserve all required headings and bullets and keep their content concise without removing required criteria.' -f ([int]$Matches.actual-[int]$Matches.maximum),$Matches.actual,$Matches.maximum)}
            $retryTextForNextAttempt=$retryText
        }
    }
}

function Remove-AgentKoboldCppTextConstraints([object]$SchemaNode) {
    if ($SchemaNode -is [System.Collections.IList]) { foreach ($item in $SchemaNode) { Remove-AgentKoboldCppTextConstraints $item }; return }
    if ($null -eq $SchemaNode -or $SchemaNode -isnot [pscustomobject]) { return }
    foreach ($keyword in @('minLength','maxLength','pattern')) { $null = $SchemaNode.PSObject.Properties.Remove($keyword) }
    foreach ($property in @($SchemaNode.PSObject.Properties)) { Remove-AgentKoboldCppTextConstraints $property.Value }
}

function ConvertTo-AgentKoboldCppResponseSchema([object]$Schema) {
    $copy = ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $Schema -Depth 100 -Compress)
    Remove-AgentKoboldCppTextConstraints $copy
    return $copy
}

function Agent-GetSchema([string]$Role, [object]$RoleConfig = $null,[int]$MaxWorkflowRoles=0,[string]$PreferredWorkflowRole='',[string[]]$AllowedCommandIds=$null,[object[]]$WorkspaceFiles=$null,[string[]]$AllowedWorkflowRoles=$null,[string[]]$RequiredArtifactHeadings=$null,[string[]]$RequiredArtifactPaths=$null,[string[]]$RequiredArtifactActions=$null,[int]$RequiredArtifactMaxLines=0) {
    if ($null -eq $RoleConfig -or $null -eq $RoleConfig.PSObject.Properties['output_schema']) { throw (Get-AppText 'schema_missing' @($Role)) }
    $schema=ConvertTo-AgentKoboldCppResponseSchema $RoleConfig.output_schema
    if($Role -eq 'core'){
        if($MaxWorkflowRoles -gt 0){$schema.properties.workflow.properties.roles|Add-Member -NotePropertyName maxItems -NotePropertyValue $MaxWorkflowRoles -Force}
        if($null -ne $AllowedWorkflowRoles -and $AllowedWorkflowRoles.Count -gt 0){
            $schema.properties.workflow.properties.roles|Add-Member -NotePropertyName minItems -NotePropertyValue $AllowedWorkflowRoles.Count -Force
            $schema.properties.workflow.properties.roles|Add-Member -NotePropertyName maxItems -NotePropertyValue $AllowedWorkflowRoles.Count -Force
            $schema.properties.workflow.properties.roles.items.properties.role|Add-Member -NotePropertyName enum -NotePropertyValue @($AllowedWorkflowRoles) -Force
        }
        if(-not [string]::IsNullOrWhiteSpace($PreferredWorkflowRole)){$schema.properties.workflow.properties.roles.items.properties.role|Add-Member -NotePropertyName enum -NotePropertyValue @($PreferredWorkflowRole) -Force}
    }
    if($Role -eq 'executor' -and $null -ne $AllowedCommandIds){
        $commands=$schema.properties.commands
        $commands|Add-Member -NotePropertyName maxItems -NotePropertyValue $AllowedCommandIds.Count -Force
        if($AllowedCommandIds.Count -gt 0){$commands.items.properties.command_id|Add-Member -NotePropertyName enum -NotePropertyValue @($AllowedCommandIds) -Force}
    }
    if($Role -eq 'executor' -and $null -ne $WorkspaceFiles){
        $baseHashes=[System.Collections.Generic.List[string]]::new()
        $baseHashes.Add('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
        foreach($file in $WorkspaceFiles){if($null -ne $file.PSObject.Properties['sha256'] -and -not [string]::IsNullOrWhiteSpace([string]$file.sha256) -and -not $baseHashes.Contains([string]$file.sha256)){$baseHashes.Add([string]$file.sha256)}}
        $schema.properties.file_changes.items.properties.base_hash|Add-Member -NotePropertyName enum -NotePropertyValue @($baseHashes.ToArray()) -Force
    }
    if($Role -eq 'executor' -and $null -ne $RequiredArtifactHeadings -and $RequiredArtifactHeadings.Count -gt 0){
        $fileChanges=$schema.properties.file_changes
        $fileChanges|Add-Member -NotePropertyName minItems -NotePropertyValue 1 -Force
        $fileChanges.items.properties.action|Add-Member -NotePropertyName enum -NotePropertyValue @('create','modify') -Force
        $fileChanges.items.properties.operations|Add-Member -NotePropertyName minItems -NotePropertyValue 1 -Force
    }
    if($Role -eq 'executor' -and $null -ne $RequiredArtifactPaths -and $RequiredArtifactPaths.Count -gt 0){
        $fileChanges=$schema.properties.file_changes
        $fileChanges|Add-Member -NotePropertyName minItems -NotePropertyValue $RequiredArtifactPaths.Count -Force
        $fileChanges|Add-Member -NotePropertyName maxItems -NotePropertyValue $RequiredArtifactPaths.Count -Force
        $fileChanges.items.properties.path|Add-Member -NotePropertyName enum -NotePropertyValue @($RequiredArtifactPaths) -Force
        if($null -ne $RequiredArtifactActions -and $RequiredArtifactActions.Count -gt 0){$fileChanges.items.properties.action|Add-Member -NotePropertyName enum -NotePropertyValue @($RequiredArtifactActions) -Force}
        if($null -eq $RequiredArtifactActions -or $RequiredArtifactActions.Count -eq 0 -or @($RequiredArtifactActions|Where-Object{$_ -ne 'delete'}).Count -gt 0){$fileChanges.items.properties.operations|Add-Member -NotePropertyName minItems -NotePropertyValue 1 -Force}
    }
    if($Role -eq 'executor' -and $RequiredArtifactMaxLines -gt 0 -and $null -ne $RequiredArtifactPaths -and $RequiredArtifactPaths.Count -eq 1 -and $null -ne $RequiredArtifactActions -and $RequiredArtifactActions.Count -eq 1 -and $RequiredArtifactActions[0] -ceq 'create'){
        $operations=$schema.properties.file_changes.items.properties.operations
        $operations|Add-Member -NotePropertyName maxItems -NotePropertyValue 1 -Force
        $insertVariant=@($operations.items.anyOf|Where-Object{$_.properties.op.enum -contains 'insert'}|Select-Object -First 1)
        if($insertVariant.Count -ne 1){throw 'Executor schema does not define a single insert operation for a bounded new artifact.'}
        $insertVariant[0].properties.lines|Add-Member -NotePropertyName maxItems -NotePropertyValue $RequiredArtifactMaxLines -Force
        $operations.items|Add-Member -NotePropertyName anyOf -NotePropertyValue @($insertVariant[0]) -Force
    }
    if($Role -eq 'executor' -and $null -ne $RequiredArtifactHeadings -and $RequiredArtifactHeadings.Count -gt 0 -and $null -ne $RequiredArtifactPaths -and $RequiredArtifactPaths.Count -eq 1 -and $null -ne $RequiredArtifactActions -and $RequiredArtifactActions.Count -eq 1 -and $RequiredArtifactActions[0] -ceq 'create'){
        $sectionProperties=[ordered]@{}
        foreach($heading in $RequiredArtifactHeadings){if([string]::IsNullOrWhiteSpace([string]$heading) -or $null -ne $sectionProperties[[string]$heading]){throw 'Required artifact headings must be non-empty and unique.'};$sectionProperties[[string]$heading]=[pscustomobject][ordered]@{type='string';minLength=1;pattern='\S'}}
        $sections=[pscustomobject][ordered]@{type='object';properties=[pscustomobject]$sectionProperties;required=@($RequiredArtifactHeadings);additionalProperties=$false}
        $schema.properties|Add-Member -NotePropertyName 'artifact_sections' -NotePropertyValue $sections -Force
        $schema.properties.PSObject.Properties.Remove('file_changes')
        $schema.required=@(@($schema.required)|Where-Object{$_ -cne 'file_changes'})+@('artifact_sections')
    }
    return @{ type='json_schema'; json_schema=@{ name=($Role -replace '[^a-zA-Z0-9_-]','_') + '_response'; strict=$true; schema=$schema } }
}

function Agent-SelectRoleInput([object]$InputData, [object]$RoleConfig, [object]$Config) {
    $localizedInput = Agent-ApplyLanguage $InputData $Config
    $selected = [ordered]@{}
    foreach ($property in $RoleConfig.input_schema.properties.PSObject.Properties) {
        $value = Get-StructuredProperty $localizedInput $property.Name
        if ($value.exists) { $selected[$property.Name] = $value.value }
    }
    $result = [pscustomobject]$selected
    Assert-JsonSchema $result $RoleConfig.input_schema
    return $result
}

function Agent-EstimateTokens([object]$Config, [object]$Value,[object]$Dependencies=$null) {
    $text = $Value | ConvertTo-Json -Depth 40 -Compress
    return Invoke-AgentTokenCounter $Config $text $Dependencies
}

function Agent-CompressContext([object]$Config, [object]$Task, [object]$State, [object]$RoleConfig, [string]$Phase, [int]$TargetTokens,[object]$Dependencies=$null) {
    $beforeTokens = Agent-EstimateTokens $Config $State.results $Dependencies
    $summary = [pscustomobject][ordered]@{ goal=$Task.goal; context=$Task.context; constraints=@($Task.constraints); latest_stage=if (@($State.history).Count) { @($State.history)[-1].phase } else { '' }; results=$State.results; target_tokens=$TargetTokens; internal_language='English'; user_output_language=[string]$Config.user_output_language }
    $system = Agent-GetRoleSystemPrompt $Config $RoleConfig ([string]$RoleConfig.purpose)
    $roleInput = Agent-SelectRoleInput $summary $RoleConfig $Config
    $messages = @([pscustomobject]@{ role='system'; content=$system }, [pscustomobject]@{ role='user'; content=(Agent-FormatInput $roleInput $Config) })
    Write-AppLogEvent (New-AppLogEvent 'run' ([ordered]@{ role='context_compressor' }))
    $result = Agent-InvokeRole $Config $messages (Agent-GetSchema 'context_compressor' $RoleConfig) $RoleConfig.output_schema 'context_compressor' $null $Dependencies
    $State | Add-Member -NotePropertyName context_summary -NotePropertyValue $result -Force
    $afterTokens = Agent-EstimateTokens $Config $result $Dependencies
    Write-AppLogEvent (New-AppLogEvent 'context_compression' ([ordered]@{ role='context_compressor'; before_tokens=$beforeTokens; after_tokens=$afterTokens; target_tokens=$TargetTokens }))
    return $State
}

function Agent-CompressPromptText([object]$Config, [object]$RoleConfig, [string]$Text, [int]$TargetTokens, [string]$TargetRole, [int]$Depth = 0,[object]$Dependencies=$null) {
    if ($Depth -gt 12) { throw (Get-AppText 'agent_context_exceeded' @(0, [int]$Config.override.context_size)) }
    $inputData = [pscustomobject][ordered]@{ goal="Compress the input for role '$TargetRole' so the request fits its context window."; context=$Text; constraints=@('Preserve facts, requirements, decisions, and recent details.'); latest_stage=$TargetRole; results=[pscustomobject]@{}; target_tokens=[int]$TargetTokens; user_output_language=[string]$Config.user_output_language; internal_language='English' }
    $roleInput = Agent-SelectRoleInput $inputData $RoleConfig $Config
    $system = Agent-GetRoleSystemPrompt $Config $RoleConfig ([string]$RoleConfig.purpose)
    $messages = @([pscustomobject]@{ role='system'; content=$system }, [pscustomobject]@{ role='user'; content=(Agent-FormatInput $roleInput $Config) })
    $promptTokens = Invoke-AgentTokenCounter $Config $messages $Dependencies
    $contextSize = [int]$Config.override.context_size
    $responseTokens = if ($null -ne $Config.override.PSObject.Properties['max_tokens']) { [int]$Config.override.max_tokens } else { [int]$Config.override.max_completion_tokens }
    if (($promptTokens + $responseTokens) -gt $contextSize) {
        $split=Get-AgentTokenBalancedSplit $Config $Text $Dependencies
        $halfTarget = [Math]::Max(64, [Math]::Floor($TargetTokens / 2))
        $first = Agent-CompressPromptText $Config $RoleConfig $split.left $halfTarget $TargetRole ($Depth + 1) $Dependencies
        $second = Agent-CompressPromptText $Config $RoleConfig $split.right $halfTarget $TargetRole ($Depth + 1) $Dependencies
        return Agent-CompressPromptText $Config $RoleConfig ($first + "`r`n`r`n" + $second) $TargetTokens $TargetRole ($Depth + 1) $Dependencies
    }
    Write-AppLogEvent (New-AppLogEvent 'run' ([ordered]@{ role='context_compressor'; target_role=$TargetRole; target_tokens=$TargetTokens }))
    $result = Agent-InvokeRole $Config $messages (Agent-GetSchema 'context_compressor' $RoleConfig) $RoleConfig.output_schema 'context_compressor' $null $Dependencies
    if ([string]::IsNullOrWhiteSpace([string]$result.compressed_context)) { throw 'Context compressor returned an empty summary.' }
    return [string]$result.compressed_context
}

function Get-AgentTokenBalancedSplit([object]$Config,[string]$Text,[object]$Dependencies=$null) {
    $boundaries=[Globalization.StringInfo]::ParseCombiningCharacters($Text)
    if($boundaries.Count -lt 2){throw (Get-AppText 'agent_context_exceeded' @(0,[int]$Config.override.context_size))}
    $totalTokens=Invoke-AgentTokenCounter $Config $Text $Dependencies
    if($totalTokens -lt 2){throw (Get-AppText 'agent_context_exceeded' @($totalTokens,[int]$Config.override.context_size))}
    $target=[Math]::Floor($totalTokens/2);$low=1;$high=$boundaries.Count-1;$below=$null;$above=$null
    while($low -le $high){
        $middle=[int][Math]::Floor(($low+$high)/2);$index=$boundaries[$middle];$tokens=Invoke-AgentTokenCounter $Config $Text.Substring(0,$index) $Dependencies
        if($tokens -le $target){$below=[pscustomobject]@{index=$index;tokens=$tokens};$low=$middle+1}else{$above=[pscustomobject]@{index=$index;tokens=$tokens};$high=$middle-1}
    }
    $candidates=@();if($null -ne $below){$candidates+=@($below)};if($null -ne $above){$candidates+=@($above)}
    if($candidates.Count -eq 0){throw (Get-AppText 'agent_context_exceeded' @($totalTokens,[int]$Config.override.context_size))}
    $best=$candidates|Sort-Object @{Expression={[Math]::Abs($_.tokens-$target)}}|Select-Object -First 1
    $splitIndex=[int]$best.index;while($splitIndex -gt 0 -and [char]::IsWhiteSpace($Text[$splitIndex-1])){$splitIndex--}
    if($splitIndex -eq 0 -or $splitIndex -ge $Text.Length){throw (Get-AppText 'agent_context_exceeded' @($totalTokens,[int]$Config.override.context_size))}
    $left=$Text.Substring(0,$splitIndex);$right=$Text.Substring($splitIndex);$leftTokens=Invoke-AgentTokenCounter $Config $left $Dependencies
    return [pscustomobject]@{left=$left;right=$right;left_tokens=$leftTokens;total_tokens=$totalTokens}
}

function Resolve-AgentPromptComponents([object]$Config,[string]$RoleId) {
    $property=Get-StructuredProperty $Config 'agent_prompt_components';if(-not $property.exists -or $null -eq $property.value){return ''}
    $components=$property.value;if($components -is [string] -or $components -is [System.Collections.IDictionary] -or $components -isnot [System.Collections.IEnumerable]){throw 'Agent prompt components must be an array.'};$items=@($components);if($items.Count -gt 64){throw 'Agent prompt component count exceeds the 64 item limit.'}
    $availableProperty=Get-StructuredProperty $Config 'available_workflow_role_ids';if(-not $availableProperty.exists -or $availableProperty.value -is [string] -or $availableProperty.value -is [System.Collections.IDictionary] -or $availableProperty.value -isnot [System.Collections.IEnumerable]){throw 'Agent prompt components require the available workflow role IDs.'}
    $systemManaged=@('core','router','context_compressor','session_namer');$available=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($availableId in @($availableProperty.value)){if($availableId -isnot [string] -or $availableId -notmatch '^[A-Za-z][A-Za-z0-9._-]{0,63}$' -or $availableId -in $systemManaged -or -not $available.Add($availableId)){throw 'Available workflow role IDs for prompt components are invalid.'}}
    $componentIds=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$selected=[System.Collections.Generic.List[object]]::new();$totalBytes=0
    foreach($component in $items){
        if($component -isnot [pscustomobject]){throw 'Agent prompt components must be objects.'}
        foreach($field in @('id','name','content','order','enabled','roles')){if($null -eq $component.PSObject.Properties[$field]){throw "Agent prompt component is missing '$field'."}}
        $id=[string]$component.id;$name=[string]$component.name;$content=[string]$component.content;if($id -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' -or -not $componentIds.Add($id)){throw 'Agent prompt component IDs must be unique safe identifiers.'}
        if([string]::IsNullOrWhiteSpace($name) -or $name.Length -gt 64 -or $name -match '[\x00-\x1F\x7F]'){throw 'Agent prompt component names must contain 1 to 64 visible characters.'}
        if([string]::IsNullOrWhiteSpace($content)){throw 'Agent prompt component content must not be empty.'};try{$contentBytes=[Text.UTF8Encoding]::new($false,$true).GetByteCount($content)}catch{throw 'Agent prompt component content contains invalid Unicode text.'};if($contentBytes -gt 16384){throw 'Agent prompt component content exceeds the 16 KiB size limit.'};$totalBytes+=$contentBytes;if($totalBytes -gt 65536){throw 'Combined agent prompt components exceed the 64 KiB size limit.'}
        if($component.order -isnot [int] -and $component.order -isnot [long] -and $component.order -isnot [int16] -and $component.order -isnot [byte]){throw 'Agent prompt component order must be an integer.'};if([long]$component.order -lt 0 -or [long]$component.order -gt 1000000){throw 'Agent prompt component order is outside the supported range.'}
        if($component.enabled -isnot [bool]){throw 'Agent prompt component enabled must be boolean.'}
        if($component.roles -is [string] -or $component.roles -is [System.Collections.IDictionary] -or $component.roles -isnot [System.Collections.IEnumerable]){throw 'Agent prompt component roles must be an array.'}
        $targets=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($target in @($component.roles)){if($target -isnot [string] -or $target -notmatch '^[A-Za-z][A-Za-z0-9._-]{0,63}$' -or $target -in $systemManaged){throw 'Prompt components cannot target system-managed or invalid roles.'};if(-not $available.Contains($target)){throw "Prompt component targets a role that is not available in this workflow: $target"};if(-not $targets.Add($target)){throw "Prompt component contains a duplicate role target: $target"}}
        if($component.enabled -and $available.Contains($RoleId) -and ($targets.Count -eq 0 -or $targets.Contains($RoleId))){$selected.Add([pscustomobject]@{id=$id;name=$name;content=$content;order=[long]$component.order})}
    }
    $ordered=@($selected|Sort-Object -Property @{Expression={[long]$_.order}},@{Expression={[string]$_.id};Ascending=$true});$sections=@(foreach($item in $ordered){"## $($item.name)`r`n$($item.content)"});$combined=$sections -join "`r`n`r`n";if([Text.Encoding]::UTF8.GetByteCount($combined) -gt 65536){throw 'Combined agent prompt components exceed the 64 KiB size limit.'};return $combined
}

function Agent-GetRoleSystemPrompt([object]$Config, [object]$RoleConfig, [string]$FallbackPurpose) {
    $root = if ($null -ne $Config.resources_root) { [string]$Config.resources_root } else { '' }
    $user = if ($null -ne $Config.resources_user) { [string]$Config.resources_user } else { 'default-user' }
    $name = [string]$RoleConfig.system_prompt
    if($name.StartsWith('agent_',[StringComparison]::Ordinal)){$name=$name.Substring(6)}
    $rolePrompt=$FallbackPurpose
    if(-not [string]::IsNullOrWhiteSpace($name)){
        $fileName = if ([System.IO.Path]::GetExtension($name)) { $name } else { "$name.json" }
        if($fileName.Length -gt 128 -or $fileName -match '[\\/:\x00-\x1F\x7F]' -or $fileName -in @('.','..')){throw 'Role system prompt must be a safe file name.'}
        $bases = @((Join-Path (Join-Path (Join-Path (Split-Path -Parent $PSScriptRoot) 'data') $user) 'sysprompt'))
        if (-not [string]::IsNullOrWhiteSpace($root)) { $bases += Join-Path (Join-Path $root (Join-Path 'data' $user)) 'sysprompt' }
        foreach($path in ($bases|ForEach-Object{Join-Path $_ $fileName})){
            if(-not(Test-Path -LiteralPath $path -PathType Leaf)){continue}
            if((Get-Item -LiteralPath $path -Force).Length -gt 1048576){throw "System prompt exceeds the 1 MiB safety limit: $path"}
            $raw=[Text.UTF8Encoding]::new($false,$true).GetString([IO.File]::ReadAllBytes($path));if($raw.Length -gt 0 -and $raw[0] -eq [char]0xFEFF){$raw=$raw.Substring(1)}
            if([IO.Path]::GetExtension($path) -eq '.json'){$resource=ConvertFrom-AgentJsonText $raw "System prompt '$fileName'" 1048576;foreach($field in @('content','description','prompt','text')){if($null -ne $resource.PSObject.Properties[$field] -and -not [string]::IsNullOrWhiteSpace([string]$resource.$field)){$rolePrompt=[string]$resource.$field;break}}}
            else{$rolePrompt=$raw.Trim()}
            if($rolePrompt -ne $FallbackPurpose){break}
        }
    }
    $common=Get-StructuredProperty $Config 'agent_common_prompt';if($common.exists -and -not [string]::IsNullOrWhiteSpace([string]$common.value)){$rolePrompt+="`r`n`r`n$($common.value)"}
    $roleId=Get-StructuredProperty $RoleConfig 'id';if($roleId.exists){$componentPrompt=Resolve-AgentPromptComponents $Config ([string]$roleId.value);if(-not[string]::IsNullOrWhiteSpace($componentPrompt)){$rolePrompt+="`r`n`r`n$componentPrompt"}}
    $rolePrompt+="`r`n`r`n# GUI role result`r`nInclude a non-empty, user-readable `role_text` string describing the work performed or result. Whitespace-only text is invalid. Write it in the configured user output language."
    if($roleId.exists -and [string]$roleId.value -eq 'reporter'){$rolePrompt+="`r`nAlso include `response_text` containing the final answer for the user. This is the last role in the workflow."}
    return $rolePrompt
}

function Agent-GetConversationMessages([object]$Conversation,[object]$State) {
    $turns=[System.Collections.Generic.List[object]]::new();$entries=@();if($null -ne $Conversation){$entries=@(Get-StructuredProperty $Conversation 'entries'|ForEach-Object{$_.value})}
    $excludedAnswerTexts=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal);$includedAnswerTexts=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach($entry in $entries){$kind=Get-StructuredProperty $entry 'kind';if(-not $kind.exists -or [string]$kind.value -cne 'user_query'){continue};$visibility=Get-StructuredProperty $entry 'included_in_context';$isIncluded=-not ($visibility.exists -and $visibility.value -is [bool] -and -not [bool]$visibility.value);$candidateProperty=Get-StructuredProperty $entry 'response_candidates';if(-not $candidateProperty.exists -or $candidateProperty.value -isnot [array]){continue};foreach($candidate in $candidateProperty.value){$response=Get-StructuredProperty $candidate 'response_text';if($response.exists -and $response.value -is [string] -and -not [string]::IsNullOrWhiteSpace($response.value)){if($isIncluded){$null=$includedAnswerTexts.Add($response.value)}else{$null=$excludedAnswerTexts.Add($response.value)}}}}
    $latestUserIndex=-1
    for($index=0;$index -lt $entries.Count;$index++){$kind=Get-StructuredProperty $entries[$index] 'kind';if($kind.exists -and [string]$kind.value -eq 'user_query'){$latestUserIndex=$index}}
    for($index=0;$index -lt $entries.Count;$index++){
        $entry=$entries[$index];$kind=Get-StructuredProperty $entry 'kind';$body=Get-StructuredProperty $entry 'body';$timestamp=Get-StructuredProperty $entry 'timestamp'
        $included=Get-StructuredProperty $entry 'included_in_context';if($included.exists -and $included.value -isnot [bool]){throw 'Conversation included_in_context must be a boolean.'};if($included.exists -and -not [bool]$included.value){continue}
        if(-not $kind.exists -or -not $body.exists -or [string]::IsNullOrWhiteSpace([string]$body.value)){continue}
        if([string]$kind.value -eq 'user_query' -and $index -ne $latestUserIndex){$turns.Add([pscustomobject]@{timestamp=[string]$timestamp.value;sequence=$index;role='user';content=[string]$body.value})}
        elseif([string]$kind.value -eq 'assistant_report'){$turns.Add([pscustomobject]@{timestamp=[string]$timestamp.value;sequence=$index;role='assistant';content=[string]$body.value})}
    }
    if($null -ne $State){foreach($entry in @(Get-StructuredProperty $State 'history'|ForEach-Object{$_.value})){$role=Get-StructuredProperty $entry 'role';$result=Get-StructuredProperty $entry 'result';$timestamp=Get-StructuredProperty $entry 'timestamp';if(-not $role.exists -or [string]$role.value -ne 'reporter' -or -not $result.exists -or $null -eq $result.value){continue};$response=Get-StructuredProperty $result.value 'response_text';if($response.exists -and -not [string]::IsNullOrWhiteSpace([string]$response.value)){if($excludedAnswerTexts.Contains([string]$response.value) -and -not $includedAnswerTexts.Contains([string]$response.value)){continue};$turns.Add([pscustomobject]@{timestamp=[string]$timestamp.value;sequence=$entries.Count+$turns.Count;role='assistant';content=[string]$response.value})}}}
    return @($turns|Sort-Object timestamp,sequence|ForEach-Object{[pscustomobject][ordered]@{role=$_.role;content=$_.content}})
}

function Agent-GetVerificationCriteria([object]$Task, [object]$State) {
    $history = @(Get-StructuredProperty $State 'history' | ForEach-Object { $_.value })
    for ($index = $history.Count - 1; $index -ge 0; $index--) {
        $entry = $history[$index]
        $status = Get-StructuredProperty $entry 'status'
        $role = Get-StructuredProperty $entry 'role'
        if (-not $status.exists -or [string]$status.value -ne 'complete') { continue }
        if ([string]$role.value -eq 'core') { break }
        if ([string]$role.value -ne 'planner') { continue }
        $result = Get-StructuredProperty $entry 'result'
        $criteria = Get-StructuredProperty $result.value 'success_criteria'
        if (-not $criteria.exists -or $criteria.value -isnot [array]) { throw 'Planner success criteria are invalid.' }
        $position = 0
        foreach ($description in $criteria.value) {
            if ($description -isnot [string] -or [string]::IsNullOrWhiteSpace($description)) { throw 'Planner success criteria are invalid.' }
            $position++
            [pscustomobject]@{ id = "plan-criterion-$position"; description = $description.Trim() }
        }
        if ($position -gt 0) { return }
        break
    }
    $goal = Get-StructuredProperty $Task 'goal'
    $constraints = Get-StructuredProperty $Task 'constraints'
    $position = 0
    foreach ($description in (@($goal.value) + @($constraints.value))) {
        if ($description -isnot [string] -or [string]::IsNullOrWhiteSpace($description)) { continue }
        $position++
        [pscustomobject]@{ id = "request-criterion-$position"; description = $description.Trim() }
    }
}

function Agent-GetPhaseInput([object]$Task, [object]$State, [string]$Phase, [string]$Role = '') {
    $completedHistory=@($State.history|Where-Object{$status=Get-StructuredProperty $_ 'status';-not $status.exists -or [string]$status.value -ne 'running'})
    $latest = if ($completedHistory.Count -gt 0) { $completedHistory[-1] } else { $null }
    $phaseResult = if ($null -ne $latest) { $latest.result } else { $null }
    if ($null -ne $latest -and ($null -ne $latest.PSObject.Properties['commands_run'] -or $null -ne $latest.PSObject.Properties['files_changed'])) {
        $phaseResult = [pscustomobject][ordered]@{ result=$latest.result; commands_run=if ($null -ne $latest.PSObject.Properties['commands_run']) { @($latest.commands_run) } else { @() }; files_changed=if ($null -ne $latest.PSObject.Properties['files_changed']) { @($latest.files_changed) } else { @() } }
    }
    $context = if ($null -ne $Task.PSObject.Properties['context']) { $Task.context } else { '' }
    $constraints = @()
    if ($null -ne $Task.PSObject.Properties['constraints']) { $constraints = @($Task.constraints) }
    $results = $State.results
    if ($null -ne $State.PSObject.Properties['context_summary'] -and $null -ne $State.context_summary) { $results = [pscustomobject][ordered]@{ compressed_context=$State.context_summary.compressed_context; retained_facts=@($State.context_summary.retained_facts); open_items=@($State.context_summary.open_items) } }
    return [pscustomobject][ordered]@{
        goal = $Task.goal
        context = $context
        constraints = $constraints
        cycle = [int]$State.cycle
        phase = $Phase
        phase_data = $phaseResult
        latest_stage = if ($null -ne $latest) { $latest.phase } else { '' }
        results = $results
        required_verification_criteria = @(if ($Role -eq 'verifier') { Agent-GetVerificationCriteria $Task $State })
        required_generation_criteria = @(if ($Role -eq 'executor') { Agent-GetVerificationCriteria $Task $State })
        workspace_root = '.'
        workspace_files = @()
        workspace_media = @()
        available_next_stages = @()
        allowed_commands = @()
        context_summary = if ($null -ne $State.PSObject.Properties['context_summary']) { $State.context_summary } else { $null }
    }
}
