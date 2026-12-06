Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'JsonFileStore.ps1')

function Assert-AtaraxiaQuickRequestTemplates([object[]]$Templates=@()) {
    if($Templates -isnot [array] -or $Templates.Count -gt 64){throw 'Project quick requests must be an array with at most 64 entries.'}
    $ids=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$items=[System.Collections.Generic.List[object]]::new()
    foreach($template in $Templates){
        if($template -isnot [System.Management.Automation.PSCustomObject]){throw 'Each quick request must be an object.'}
        foreach($field in @('id','name','request')){if($null -eq $template.PSObject.Properties[$field]){throw "Quick request is missing '$field'."}}
        $id=[string]$template.id;$name=[string]$template.name;$request=[string]$template.request
        if($id -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' -or -not $ids.Add($id)){throw 'Quick request IDs must be unique safe identifiers.'}
        if([string]::IsNullOrWhiteSpace($name) -or $name.Length -gt 64 -or $name -match '[\x00-\x1F\x7F]'){throw 'Quick request names must contain 1 to 64 visible characters.'}
        if([string]::IsNullOrWhiteSpace($request)){throw 'Quick request text must not be empty.'}
        try{$requestBytes=[Text.UTF8Encoding]::new($false,$true).GetByteCount($request)}catch{throw 'Quick request text contains invalid Unicode.'}
        if($requestBytes -gt 16384){throw 'Quick request text exceeds the 16 KiB limit.'}
        Assert-AgentPlainText $request 'Quick request text' -AllowMultiline
        $items.Add([pscustomobject][ordered]@{id=$id;name=$name.Trim();request=$request})|Out-Null
    }
    return ,@($items.ToArray())
}

function ConvertTo-AtaraxiaQuickRequestVariablePropertyValue([string]$Value) {
    $trimmed=$Value.Trim();if($trimmed.StartsWith('"')){try{$decoded=ConvertFrom-Json -InputObject $trimmed -ErrorAction Stop}catch{throw 'Quick request quoted variable property is invalid JSON.'};if($decoded -isnot [string]){throw 'Quick request quoted variable property must be a string.'};return $decoded}
    if($trimmed.StartsWith('[')){try{$decoded=ConvertFrom-Json -InputObject $trimmed -ErrorAction Stop}catch{throw 'Quick request options must be a JSON string array.'};if($decoded -isnot [array] -or @($decoded|Where-Object{$_ -isnot [string]}).Count -gt 0){throw 'Quick request options must be a JSON string array.'};return ,@($decoded)}
    return $trimmed
}

function Get-AtaraxiaQuickRequestVariables([string]$Text) {
    if($null -eq $Text){throw 'Quick request text is required.'};Assert-AgentPlainText $Text 'Quick request text' 16384 -AllowMultiline
    $systemNames=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($name in @('project','session','request','date','time','CURRENT_DATE','CURRENT_TIME')){$null=$systemNames.Add($name)}
    $fields=[Collections.Generic.List[object]]::new();$fieldByName=[Collections.Generic.Dictionary[string,object]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($match in [regex]::Matches($Text,'\{\{([^{}]{1,512})\}\}')){
        $token=$match.Groups[1].Value.Trim();if($systemNames.Contains($token)){continue};if($token -match '^(?:CLIPBOARD|CURRENT_DATETIME|CURRENT_TIMEZONE|CURRENT_WEEKDAY|USER_[A-Z_]+)$'){throw "Unsupported quick request system variable: $token"}
        $tokenMatch=[regex]::Match($token,'^(?<name>[a-z][a-z0-9_]{0,63})(?:\s*\|\s*(?<type>[a-z][a-z0-9-]*)(?:\s*:\s*(?<properties>.*))?)?$');if(-not $tokenMatch.Success){throw "Unsupported quick request variable syntax: $token"};$name=[string]$tokenMatch.Groups['name'].Value;$type=if(-not $tokenMatch.Groups['type'].Success -or [string]::IsNullOrWhiteSpace($tokenMatch.Groups['type'].Value)){'text'}else{[string]$tokenMatch.Groups['type'].Value};$rawProperties=if($tokenMatch.Groups['properties'].Success){[string]$tokenMatch.Groups['properties'].Value}else{''};if($type -notin @('text','textarea','select','number','checkbox','date','datetime-local','time','month','range','email','tel','url','color')){throw "Unsupported typed quick request variable: $type"}
        $properties=[ordered]@{};$requiredMatches=[regex]::Matches($rawProperties,'(?i)(^|:)required(?=:|$)');if($requiredMatches.Count -gt 1){throw "Quick request variable '$name' repeats required."};$required=($requiredMatches.Count -eq 1);$propertyText=[regex]::Replace($rawProperties,'(?i)(^|:)required(?=:|$)','$1')
        $residual=[Text.StringBuilder]::new($propertyText);$attributeMatches=[regex]::Matches($propertyText,'(?:^|:)\s*(?<key>[a-z_]+)\s*=\s*(?<value>"(?:\\.|[^"\\])*"|\[[^\]]*\]|[^:]+)')
        foreach($attribute in $attributeMatches){$key=[string]$attribute.Groups['key'].Value;if($properties.Contains($key)){throw "Quick request variable '$name' repeats property '$key'."};$properties[$key]=ConvertTo-AtaraxiaQuickRequestVariablePropertyValue ([string]$attribute.Groups['value'].Value);for($offset=$attribute.Index;$offset -lt ($attribute.Index+$attribute.Length);$offset++){$residual[$offset]=' '}}
        $leftover=[regex]::Replace($residual.ToString(),'[:\s]','');if(-not [string]::IsNullOrEmpty($leftover)){throw "Quick request variable '$name' has malformed properties."}
        $allowed=@{text=@('placeholder','label','default');textarea=@('placeholder','label','default');select=@('options','default','label');number=@('min','max','step','default','label');range=@('min','max','step','default','label');checkbox=@('label','default');date=@('default','label');'datetime-local'=@('default','label');time=@('default','label');month=@('default','label');email=@('placeholder','label','default');tel=@('placeholder','label','default');url=@('placeholder','label','default');color=@('default','label')}
        foreach($key in $properties.Keys){if($key -notin $allowed[$type]){throw "Quick request variable '$name' does not support property '$key'."}}
        $options=@();if($type -eq 'select'){if(-not $properties.Contains('options') -or @($properties.options).Count -lt 1 -or @($properties.options).Count -gt 32){throw "Select variable '$name' requires 1 to 32 options."};$optionSet=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal);foreach($option in @($properties.options)){if([string]::IsNullOrWhiteSpace($option) -or $option.Length -gt 128 -or -not $optionSet.Add($option)){throw "Select variable '$name' has an empty, oversized, or duplicate option."};$options+=,[string]$option}}
        $minimum=$null;$maximum=$null;$step=$null;foreach($limit in @(@('min','minimum'),@('max','maximum'),@('step','step'))){$key=[string]$limit[0];if($properties.Contains($key)){$number=[decimal]0;if(-not [decimal]::TryParse([string]$properties[$key],[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture,[ref]$number)){throw "Quick request variable '$name' has an invalid numeric '$key'."};if($key -eq 'min'){$minimum=$number}elseif($key -eq 'max'){$maximum=$number}else{if($number -le 0){throw "Quick request variable '$name' step must be positive."};$step=$number}}}
        if($null -ne $minimum -and $null -ne $maximum -and $minimum -gt $maximum){throw "Quick request variable '$name' has inverted numeric limits."};if($type -in @('number','range') -and ($null -eq $minimum -or $null -eq $maximum)){$minimum=if($null -eq $minimum){[decimal]::MinValue}else{$minimum};$maximum=if($null -eq $maximum){[decimal]::MaxValue}else{$maximum}}
        if($properties.Contains('default')){$default=$properties.default;if($type -eq 'checkbox'){$boolean=$false;if($default -is [bool]){$boolean=$default}elseif(-not [bool]::TryParse([string]$default,[ref]$boolean)){throw "Quick request checkbox '$name' default must be true or false."};$default=$boolean}elseif($type -in @('number','range')){$defaultNumber=[decimal]0;if(-not [decimal]::TryParse([string]$default,[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture,[ref]$defaultNumber) -or $defaultNumber -lt $minimum -or $defaultNumber -gt $maximum){throw "Quick request numeric variable '$name' has an invalid default."};$default=$defaultNumber.ToString([Globalization.CultureInfo]::InvariantCulture)}else{$default=[string]$default}}else{$default=if($type -eq 'checkbox'){$false}else{''}}
        if($type -eq 'select' -and -not [string]::IsNullOrEmpty([string]$default) -and $default -cnotin $options){throw "Quick request select '$name' default is not one of its options."}
        if($properties.Contains('label')){$label=[string]$properties.label}else{$label=$name};if($label.Length -gt 128 -or $label -match '[\x00-\x1F\x7F]'){throw "Quick request variable '$name' label is invalid."};$placeholder=if($properties.Contains('placeholder')){[string]$properties.placeholder}else{''};if($placeholder.Length -gt 256 -or $placeholder -match '[\x00-\x1F\x7F]'){throw "Quick request variable '$name' placeholder is invalid."}
        $field=[pscustomobject][ordered]@{name=$name;type=$type;required=$required;label=$label;placeholder=$placeholder;options=@($options);minimum=$minimum;maximum=$maximum;step=$step;default=$default}
        if($fieldByName.ContainsKey($name)){if((ConvertTo-Json -InputObject $fieldByName[$name] -Depth 8 -Compress) -cne (ConvertTo-Json -InputObject $field -Depth 8 -Compress)){throw "Quick request variable '$name' has conflicting declarations."}}else{$fieldByName.Add($name,$field);$fields.Add($field)}
    }
    $recognized=[regex]::Replace($Text,'\{\{\s*(?:project|session|request|date|time|CURRENT_DATE|CURRENT_TIME)\s*\}\}','',[Text.RegularExpressions.RegexOptions]::IgnoreCase);$recognized=[regex]::Replace($recognized,'\{\{[^{}]{1,512}\}\}','');if($recognized.Contains('{{') -or $recognized.Contains('}}')){throw 'Malformed quick request variable syntax.'}
    if($fields.Count -gt 32){throw 'Quick request variable count exceeds the 32 field limit.'};return $fields.ToArray()
}

function ConvertTo-AtaraxiaQuickRequestVariableValue([object]$Field,[object]$Value) {
    $name=[string]$Field.name;$text=if($null -eq $Value){''}elseif($Value -is [string]){$Value}else{[string]$Value}
    if($Field.type -eq 'checkbox'){$checked=$false;if($Value -is [bool]){$checked=[bool]$Value}elseif(-not [bool]::TryParse($text,[ref]$checked)){throw "Quick request checkbox '$name' must be true or false."};if([bool]$Field.required -and -not $checked){throw "Quick request checkbox '$name' must be selected."};return $checked.ToString().ToLowerInvariant()}
    if([string]::IsNullOrEmpty($text)){if([bool]$Field.required){throw "Quick request variable '$name' is required."};$text=[string]$Field.default;if([string]::IsNullOrEmpty($text)){return ''}}
    if($text.Length -gt 8192){throw "Quick request variable '$name' exceeds the 8192 character limit."};Assert-AgentPlainText $text "Quick request variable '$name'" 8192 -AllowMultiline
    switch([string]$Field.type){
        'select'{if($text -cnotin @($Field.options)){throw "Quick request select '$name' must match one of its options."};return $text}
        {$_ -in @('number','range')}{$number=[decimal]0;if(-not [decimal]::TryParse($text,[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture,[ref]$number) -or $number -lt $Field.minimum -or $number -gt $Field.maximum){throw "Quick request number '$name' is outside its allowed range."};if($null -ne $Field.step){$origin=if($Field.minimum -eq [decimal]::MinValue){[decimal]0}else{[decimal]$Field.minimum};if(($number-$origin) % [decimal]$Field.step -ne 0){throw "Quick request number '$name' does not match its step."}};return $number.ToString([Globalization.CultureInfo]::InvariantCulture)}
        'date'{$parsed=[DateTime]::MinValue;if(-not [DateTime]::TryParseExact($text,'yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None,[ref]$parsed)){throw "Quick request date '$name' must use yyyy-MM-dd."};return $parsed.ToString('yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture)}
        'month'{$parsed=[DateTime]::MinValue;if(-not [DateTime]::TryParseExact(($text+'-01'),'yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None,[ref]$parsed) -or $text -notmatch '^\d{4}-\d{2}$'){throw "Quick request month '$name' must use yyyy-MM."};return $text}
        'time'{$parsed=[DateTime]::MinValue;if(-not [DateTime]::TryParseExact($text,@('HH:mm','HH:mm:ss'),[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None,[ref]$parsed)){throw "Quick request time '$name' must use HH:mm or HH:mm:ss."};return $text}
        'datetime-local'{$parsed=[DateTime]::MinValue;if(-not [DateTime]::TryParseExact($text,@("yyyy-MM-dd'T'HH:mm","yyyy-MM-dd'T'HH:mm:ss"),[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None,[ref]$parsed)){throw "Quick request datetime '$name' must use yyyy-MM-ddTHH:mm."};return $text}
        'email'{if($text -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$'){throw "Quick request email '$name' is invalid."};return $text}
        'url'{$uri=$null;if(-not [Uri]::TryCreate($text,[UriKind]::Absolute,[ref]$uri) -or $uri.Scheme -notin @('http','https')){throw "Quick request URL '$name' must be an absolute HTTP(S) URL."};return $text}
        'tel'{if($text -notmatch '^\+?[0-9(). -]{3,32}$'){throw "Quick request phone '$name' is invalid."};return $text}
        'color'{if($text -notmatch '^#(?:[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$'){throw "Quick request color '$name' must be a hex color."};return $text}
        default{return $text}
    }
}

function Expand-AtaraxiaQuickRequestTemplate([string]$Text,[object]$Context,[object]$Values) {
    $fields=@(Get-AtaraxiaQuickRequestVariables $Text);if($null -eq $Context -or $Context -isnot [System.Management.Automation.PSCustomObject]){throw 'Quick request runtime context must be an object.'};if($null -eq $Values -or $Values -isnot [System.Management.Automation.PSCustomObject]){throw 'Quick request values must be an object.'}
    foreach($name in @('project','session','request','date','time')){$property=$Context.PSObject.Properties[$name];if($null -eq $property -or $property.Value -isnot [string]){throw "Quick request context is missing '$name'."}}
    $fieldMap=[Collections.Generic.Dictionary[string,object]]::new([StringComparer]::OrdinalIgnoreCase);foreach($field in $fields){$fieldMap.Add([string]$field.name,$field)}
    $result=[regex]::Replace($Text,'\{\{([^{}]{1,512})\}\}',[System.Text.RegularExpressions.MatchEvaluator]{param($match)$token=$match.Groups[1].Value.Trim();switch -Regex ($token){'^(?i:project|session|request|date|time)$'{return [string]$Context.PSObject.Properties[$token].Value};'^(?i:CURRENT_DATE)$'{return [string]$Context.date};'^(?i:CURRENT_TIME)$'{return [string]$Context.time};default{$name=([regex]::Match($token,'^[a-z][a-z0-9_]{0,63}')).Value;$field=$fieldMap[$name];$property=$Values.PSObject.Properties[$name];if($null -eq $property){if([bool]$field.required){throw "Quick request variable '$name' has no value."};$value=$field.default}else{$value=$property.Value};return ConvertTo-AtaraxiaQuickRequestVariableValue $field $value}}})
    if([Text.UTF8Encoding]::new($false,$true).GetByteCount($result) -gt 16384){throw 'Expanded quick request exceeds the 16 KiB limit.'};Assert-AgentPlainText $result 'Expanded quick request' 16384 -AllowMultiline;return $result
}

function ConvertFrom-AtaraxiaQuickRequestTemplatesJson([string]$Json) {
    if($null -eq $Json -or [Text.Encoding]::UTF8.GetByteCount($Json) -gt 1048576){throw 'Project quick request JSON is empty or exceeds the 1 MiB limit.'}
    try{$document=ConvertFrom-AgentJsonText ('{"quick_requests":'+$Json+'}') 'Project quick request JSON' 1048590}catch{throw "Project quick request JSON is invalid: $($_.Exception.Message)"}
    if($document -isnot [pscustomobject] -or $null -eq $document.PSObject.Properties['quick_requests'] -or $document.quick_requests -isnot [array]){throw 'Project quick request JSON root must be an array.'}
    return ,(Assert-AtaraxiaQuickRequestTemplates @($document.quick_requests))
}

function ConvertFrom-OpenWebUIQuickRequestsJson([string]$Json) {
    if($null -eq $Json -or [Text.Encoding]::UTF8.GetByteCount($Json) -gt 4194304){throw 'Open WebUI Prompt JSON is empty or exceeds the 4 MiB limit.'}
    if($Json.Length -gt 0 -and $Json[0] -eq [char]0xFEFF){$Json=$Json.Substring(1)}
    try{$document=ConvertFrom-AgentJsonText $Json 'Open WebUI Prompt JSON' 4194304}catch{throw "Open WebUI Prompt JSON is invalid: $($_.Exception.Message)"}
    if($document -is [array]){$entries=@($document)}elseif($document -is [pscustomobject]){$entries=@($document)}else{throw 'Open WebUI Prompt JSON root must be a prompt object or an array of prompt objects.'}
    if($entries.Count -gt 64){throw 'Open WebUI Prompt JSON contains more than 64 prompts.'}
    $templates=[System.Collections.Generic.List[object]]::new();$commands=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($entry in $entries){
        if($entry -isnot [pscustomobject]){throw 'Each Open WebUI prompt must be an object.'}
        foreach($field in @('command','name','content')){if($null -eq $entry.PSObject.Properties[$field] -or $entry.$field -isnot [string]){throw "Open WebUI prompt field '$field' must be a string."}}
        $command=[string]$entry.command -replace '^/','';$name=[string]$entry.name;$content=[string]$entry.content
        if($command -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'){throw 'Open WebUI prompt command must be a safe identifier.'}
        if(-not $commands.Add($command)){throw 'Open WebUI prompt commands must be unique.'}
        if([string]::IsNullOrWhiteSpace($name) -or $name.Length -gt 64 -or $name -match '[\x00-\x1F\x7F]'){throw 'Open WebUI prompt name must contain 1 to 64 visible characters.'}
        if([string]::IsNullOrWhiteSpace($content)){throw 'Open WebUI prompt content must not be empty.'}
        $hash=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($command.ToLowerInvariant()))).Replace('-','').ToLowerInvariant()
        $templates.Add([pscustomobject][ordered]@{id=('owui-'+$hash.Substring(0,16));name=$name.Trim();request=$content})
    }
    $validated=Assert-AtaraxiaQuickRequestTemplates @($templates.ToArray())
    return [pscustomobject][ordered]@{templates=$validated;commands=@($commands)}
}

function Invoke-AtaraxiaOpenWebUIQuickRequestImport([string]$SourcePath,[string]$ProjectPath,[object]$Dependencies) {
    foreach($name in @('read_source','read_templates','review','save')){if($null -eq $Dependencies -or $null -eq $Dependencies.PSObject.Properties[$name] -or $Dependencies.$name -isnot [scriptblock]){throw "Open WebUI Prompt import requires the '$name' adapter."}}
    if([string]::IsNullOrWhiteSpace($SourcePath) -or [string]::IsNullOrWhiteSpace($ProjectPath)){throw 'Open WebUI Prompt import requires source and project paths.'}
    $json=& $Dependencies.read_source $SourcePath;if($json -isnot [string]){throw 'Open WebUI Prompt reader must return UTF-8 JSON text.'}
    $converted=ConvertFrom-OpenWebUIQuickRequestsJson $json;$existing=@(& $Dependencies.read_templates $ProjectPath);$validatedExisting=Assert-AtaraxiaQuickRequestTemplates $existing
    $ids=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($item in $validatedExisting){$null=$ids.Add([string]$item.id)}
    $merged=[Collections.Generic.List[object]]::new();foreach($item in $validatedExisting){$merged.Add($item)};$skipped=0
    foreach($item in $converted.templates){if($ids.Add([string]$item.id)){$merged.Add($item)}else{$skipped++}}
    if($merged.Count -gt 64){throw 'Open WebUI Prompt import would exceed the 64 project quick request limit.'}
    if($merged.Count -eq $validatedExisting.Count){return [pscustomobject]@{status='empty';imported_count=0;skipped_count=$skipped;template_count=$validatedExisting.Count}}
    $edited=& $Dependencies.review @($merged.ToArray()) $skipped
    if($null -eq $edited){return [pscustomobject]@{status='cancelled';imported_count=0;skipped_count=$skipped;template_count=$validatedExisting.Count}}
    if($edited -isnot [string]){throw 'Open WebUI Prompt review must return JSON text or null.'}
    $reviewed=ConvertFrom-AtaraxiaQuickRequestTemplatesJson $edited;$saved=& $Dependencies.save $ProjectPath @($reviewed)
    return [pscustomobject]@{status='saved';imported_count=($merged.Count-$validatedExisting.Count);skipped_count=$skipped;template_count=@($saved).Count}
}

function Get-AtaraxiaProjectQuickRequestTemplates([string]$ProjectPath,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($ProjectPath) -or -not [IO.Path]::IsPathRooted($ProjectPath) -or -not(Test-AtaraxiaStorePath $ProjectPath 'Container' $Dependencies)){throw 'Quick requests require an existing project directory.'}
    $metadataPath=Join-Path $ProjectPath 'project.json';if(-not(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies)){return ,@()}
    $metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies 1048576;if($metadata -isnot [System.Management.Automation.PSCustomObject] -or [string]$metadata.artifact_type -cne 'project'){throw 'Project metadata is invalid for quick request loading.'}
    $property=$metadata.PSObject.Properties['quick_requests'];if($null -eq $property){return ,@()};if($property.Value -isnot [array]){throw 'Project quick_requests must be an array.'}
    return ,(Assert-AtaraxiaQuickRequestTemplates @($property.Value))
}

function Set-AtaraxiaProjectQuickRequestTemplates([string]$ProjectPath,[object[]]$Templates,[object]$Dependencies=$null) {
    if([string]::IsNullOrWhiteSpace($ProjectPath) -or -not [IO.Path]::IsPathRooted($ProjectPath) -or -not(Test-AtaraxiaStorePath $ProjectPath 'Container' $Dependencies)){throw 'Quick requests require an existing project directory.'}
    $valid=Assert-AtaraxiaQuickRequestTemplates $Templates;$metadataPath=Join-Path $ProjectPath 'project.json'
    if(Test-AtaraxiaStorePath $metadataPath 'Leaf' $Dependencies){$metadata=Read-AtaraxiaJsonStoreFile $metadataPath $Dependencies 1048576;if($metadata -isnot [System.Management.Automation.PSCustomObject] -or [string]$metadata.artifact_type -cne 'project'){throw 'Project metadata is invalid for quick request saving.'}}
    else{$metadata=[pscustomobject][ordered]@{schema_version=1;artifact_type='project'}}
    $metadata|Add-Member -NotePropertyName quick_requests -NotePropertyValue @($valid) -Force;Write-AtaraxiaJsonStoreFile $metadataPath $metadata $Dependencies 20
    return ,@($valid)
}

function ConvertTo-AtaraxiaQuickRequestTemplateViewItems([object[]]$Templates=@()) {
    $valid=Assert-AtaraxiaQuickRequestTemplates $Templates;return ,@($valid|ForEach-Object{[pscustomobject][ordered]@{id=[string]$_.id;name=[string]$_.name}})
}
