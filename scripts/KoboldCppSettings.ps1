Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'StructuredData.ps1')
. (Join-Path $PSScriptRoot 'JsonFileStore.ps1')
. (Join-Path $PSScriptRoot 'GuiModelParameters.ps1')
. (Join-Path $PSScriptRoot 'ModelParameterPresets.ps1')
. (Join-Path $PSScriptRoot 'KoboldCppConnectionProfiles.ps1')

function Get-KoboldCppSettingsPath([object]$Config, [string]$ConfigPath) {
    if ([string]::IsNullOrWhiteSpace($ConfigPath)) { throw 'KoboldCpp settings require the application config.json path.' }
    $resolved=[IO.Path]::GetFullPath($ConfigPath);Register-AgentJsonRepairKind $resolved 'config';return $resolved
}

function Get-KoboldCppLegacySettingsPath([object]$Config, [string]$ConfigPath) {
    $configuredPath = if ($null -ne $Config.PSObject.Properties['koboldcpp_settings_path'] -and -not [string]::IsNullOrWhiteSpace([string]$Config.koboldcpp_settings_path)) { [string]$Config.koboldcpp_settings_path } else { 'koboldcpp-settings.json' }
    if ([IO.Path]::IsPathRooted($configuredPath)) { return [IO.Path]::GetFullPath($configuredPath) }
    $baseDirectory = Split-Path -Parent ([IO.Path]::GetFullPath($ConfigPath))
    return [IO.Path]::GetFullPath((Join-Path $baseDirectory $configuredPath))
}

function Resolve-KoboldCppBuild([ValidateSet('auto','cuda','nocuda','oldpc')][string]$Build,[string[]]$VideoControllerNames=@()) {
    if($Build -ne 'auto'){return $Build}
    if(@($VideoControllerNames|Where-Object{[string]$_ -match '(?i)NVIDIA|GeForce|Quadro|Tesla'}).Count -gt 0){return 'cuda'}
    return 'nocuda'
}

function Get-KoboldCppBuildSelection([ValidateSet('auto','cuda','nocuda','oldpc')][string]$RequestedBuild,[scriptblock]$ReadVideoControllerNames) {
    $names=@();$detection_succeeded=$true
    if($RequestedBuild -eq 'auto'){
        if($ReadVideoControllerNames -isnot [scriptblock]){throw 'Automatic KoboldCpp build selection requires a hardware information adapter.'}
        try{$names=@(& $ReadVideoControllerNames|ForEach-Object{[string]$_})}catch{$detection_succeeded=$false;$names=@()}
    }
    return [pscustomobject][ordered]@{requested_build=$RequestedBuild;build=(Resolve-KoboldCppBuild $RequestedBuild $names);video_controller_names=[string[]]$names;detection_succeeded=[bool]$detection_succeeded}
}

function New-LegacyKoboldCppSettings([object]$Config) {
    $legacy = if ($null -ne $Config.PSObject.Properties['koboldcpp']) { $Config.koboldcpp } else { [pscustomobject]@{} }
    $serverUri = if ($null -ne $Config.PSObject.Properties['api_server']) { [uri][string]$Config.api_server } else { [uri]'http://127.0.0.1:5001' }
    $requestParameters = if ($null -ne $Config.PSObject.Properties['override']) { $Config.override } else { [pscustomobject]@{ context_size=8192; max_tokens=1024 } }
    return [pscustomobject][ordered]@{
        server=[pscustomobject][ordered]@{ host=$serverUri.Host; port=$serverUri.Port; generate_path=if ($null -ne $Config.PSObject.Properties['generate_path']) { [string]$Config.generate_path } else { '/v1/chat/completions' } }
        paths=[pscustomobject][ordered]@{ install_directory=if ($null -ne $legacy.PSObject.Properties['install_directory']) { [string]$legacy.install_directory } else { 'runtime/koboldcpp' }; model_directory=if ($null -ne $legacy.PSObject.Properties['model_directory']) { [string]$legacy.model_directory } else { 'models' }; model_file=if ($null -ne $legacy.PSObject.Properties['model_file']) { [string]$legacy.model_file } else { '' }; transcription_model_file=''; embedding_model_file=''; executable=if ($null -ne $legacy.PSObject.Properties['executable']) { [string]$legacy.executable } else { 'runtime/koboldcpp/koboldcpp.exe' } }
        startup_parameters=@()
        thinking_enabled=$false
        request_parameters=$requestParameters
        release_tag=if ($null -ne $legacy.PSObject.Properties['release_tag']) { [string]$legacy.release_tag } else { '' }
        sha256=if ($null -ne $legacy.PSObject.Properties['sha256']) { [string]$legacy.sha256 } else { '' }
    }
}

function Import-KoboldCppSettings([object]$Config, [string]$ConfigPath,[object]$Dependencies=$null) {
    $settingsPath = Get-KoboldCppSettingsPath $Config $ConfigPath
    $integratedSettings = $Config.PSObject.Properties['koboldcpp']
    $legacyPath = Get-KoboldCppLegacySettingsPath $Config $ConfigPath
    $legacyPathProperty = $Config.PSObject.Properties['koboldcpp_settings_path']
    $legacyExists = ($null -eq $integratedSettings -or $null -ne $legacyPathProperty) -and (Test-AtaraxiaJsonStoreFile $legacyPath $Dependencies)
    if ($null -ne $integratedSettings -and $integratedSettings.Value -is [pscustomobject]) {
        $settings = $integratedSettings.Value
    } elseif ($legacyExists) {
        $settings = Read-AtaraxiaJsonStoreFile $legacyPath $Dependencies
    } else {
        $settings = New-LegacyKoboldCppSettings $Config
    }
    if ($null -eq $settings.server -or $null -eq $settings.paths -or $null -eq $settings.request_parameters -or $null -eq $settings.startup_parameters) { throw "KoboldCpp settings are incomplete: $settingsPath" }
    foreach($name in @('transcription_model_file','embedding_model_file')){if($null -eq $settings.paths.PSObject.Properties[$name]){$settings.paths|Add-Member -NotePropertyName $name -NotePropertyValue ''};if($settings.paths.($name) -isnot [string]){throw "KoboldCpp paths.$name must be a relative model path or an empty string."}}
    if($null -ne $settings.PSObject.Properties['connection_profiles']){$activeId=[string]$settings.active_connection_profile_id;$catalog=Initialize-KoboldCppConnectionProfiles $settings @($settings.connection_profiles) $activeId;$settings.connection_profiles=[object[]]$catalog.profiles;$null=Select-KoboldCppConnectionProfile $settings $catalog $activeId}else{foreach($default in @([pscustomobject]@{name='protocol';value='koboldcpp'},[pscustomobject]@{name='model_id';value=''},[pscustomobject]@{name='token_count_path';value='/api/extra/tokencount'},[pscustomobject]@{name='token_count_request_format';value='messages'},[pscustomobject]@{name='token_count_response_field';value='value'},[pscustomobject]@{name='embedding_model_id';value=''},[pscustomobject]@{name='embedding_path';value='/v1/embeddings'},[pscustomobject]@{name='input_media_types';value=[string[]]@()})){if($null -eq $settings.server.PSObject.Properties[$default.name]){$settings.server|Add-Member -NotePropertyName $default.name -NotePropertyValue $default.value}}}
    $thinkingEnabled=$false;if($null -ne $settings.PSObject.Properties['thinking_enabled']){if($settings.thinking_enabled -isnot [bool]){throw "KoboldCpp setting thinking_enabled must be a boolean: $settingsPath"};$thinkingEnabled=[bool]$settings.thinking_enabled}else{$settings|Add-Member -NotePropertyName thinking_enabled -NotePropertyValue $false}
    $catalogPath=Join-Path (Split-Path -Parent $PSScriptRoot) 'configs/model-parameter-presets.json'
    $catalog=Read-AtaraxiaJsonStoreFile $catalogPath $Dependencies
    $presetPath=Get-AtaraxiaUserModelParameterPresetPath
    $hasPresetData=Test-AtaraxiaJsonStoreFile $presetPath $Dependencies
    $presetData=if($hasPresetData){Read-AtaraxiaJsonStoreFile $presetPath $Dependencies}else{$null}
    Initialize-AtaraxiaModelParameterPresetCatalog $settings @($catalog.presets) $presetData|Out-Null
    if(-not $hasPresetData){Save-AtaraxiaUserModelParameterPresetData $presetPath $settings $Dependencies|Out-Null}
    if($hasPresetData -and $null -ne $settings.user_preset_data.PSObject.Properties['pending_shared_settings']){
        . (Join-Path $PSScriptRoot 'GuiModelParameterApplication.ps1')
        $saveShared={param($value)Save-KoboldCppSettings $settingsPath $value $Dependencies}
        $savePresets={param($value)Save-AtaraxiaUserModelParameterPresetData $presetPath $value $Dependencies}
        $null=Resolve-AtaraxiaPendingSharedModelParameterSettings $settings $saveShared $savePresets
    }
    $server = [string]$settings.server.host
    $port = [int]$settings.server.port
    if ([string]::IsNullOrWhiteSpace($server) -or $port -lt 1 -or $port -gt 65535 -or [uri]::CheckHostName($server) -eq [UriHostNameType]::Unknown) { throw "KoboldCpp server host or port is invalid: $settingsPath" }
    try{$null=New-AgentHttpUri "http://${server}:$port" ([string]$settings.server.generate_path)}catch{throw "KoboldCpp server endpoint is invalid: $settingsPath. $($_.Exception.Message)"}
    $contextSize = Get-StructuredProperty $settings.request_parameters 'context_size'
    if (-not $contextSize.exists -or [int]$contextSize.value -lt 1) { throw "KoboldCpp request_parameters.context_size must be positive: $settingsPath" }
    $effectiveSettings = Get-KoboldCppEffectiveSettings $settings
    $Config | Add-Member -NotePropertyName api_server -NotePropertyValue "http://${server}:$port" -Force
    $Config | Add-Member -NotePropertyName generate_path -NotePropertyValue ([string]$settings.server.generate_path) -Force
    $Config | Add-Member -NotePropertyName protocol -NotePropertyValue ([string]$settings.server.protocol) -Force
    $Config | Add-Member -NotePropertyName model_id -NotePropertyValue ([string]$settings.server.model_id) -Force
    $Config | Add-Member -NotePropertyName token_count_path -NotePropertyValue ([string]$settings.server.token_count_path) -Force
    $Config | Add-Member -NotePropertyName token_count_request_format -NotePropertyValue ([string]$settings.server.token_count_request_format) -Force
    $Config | Add-Member -NotePropertyName token_count_response_field -NotePropertyValue ([string]$settings.server.token_count_response_field) -Force
    $Config | Add-Member -NotePropertyName embedding_model_id -NotePropertyValue ([string]$settings.server.embedding_model_id) -Force
    $Config | Add-Member -NotePropertyName embedding_path -NotePropertyValue ([string]$settings.server.embedding_path) -Force
    $Config | Add-Member -NotePropertyName input_media_types -NotePropertyValue ([string[]]@($settings.server.input_media_types)) -Force
    $Config | Add-Member -NotePropertyName override -NotePropertyValue $effectiveSettings.request_parameters -Force
    $Config | Add-Member -NotePropertyName thinking_enabled -NotePropertyValue $thinkingEnabled -Force
    $Config | Add-Member -NotePropertyName koboldcpp -NotePropertyValue $settings -Force
    if ($null -ne $legacyPathProperty) { $Config.PSObject.Properties.Remove('koboldcpp_settings_path') }
    $Config | Add-Member -NotePropertyName koboldcpp_settings -NotePropertyValue $effectiveSettings -Force
    $Config | Add-Member -NotePropertyName koboldcpp_base_settings -NotePropertyValue $settings -Force
    if ($null -eq $integratedSettings -or $legacyExists -or $null -ne $legacyPathProperty) {
        Save-KoboldCppSettings $settingsPath $settings $Dependencies
        $configDirectory = [IO.Path]::GetDirectoryName($settingsPath)
        $legacyIsSibling = [string]::Equals([IO.Path]::GetDirectoryName($legacyPath), $configDirectory, [StringComparison]::OrdinalIgnoreCase)
        if ($legacyExists -and $legacyIsSibling) {
            $legacyItem = Get-Item -LiteralPath $legacyPath -Force
            if (($legacyItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0) { Remove-Item -LiteralPath $legacyPath -Force }
        }
    }
    return $settings
}

function Get-KoboldCppEffectiveSettings([object]$Settings) {
    $json = $Settings | ConvertTo-Json -Depth 60
    return ($json | ConvertFrom-Json)
}

function Resolve-KoboldCppOptionalModelPath([object]$Settings,[string]$Field,[string[]]$AllowedExtensions) {
    if($null -eq $Settings.paths.PSObject.Properties[$Field]){return ''}
    $configured=[string]$Settings.paths.($Field);if([string]::IsNullOrWhiteSpace($configured)){return ''}
    if([IO.Path]::IsPathRooted($configured) -or $configured -match '(^|[\\/])\.\.([\\/]|$)'){throw "KoboldCpp paths.$Field must stay inside the model directory."}
    $modelDirectory=[string]$Settings.paths.model_directory
    if(-not [IO.Path]::IsPathRooted($modelDirectory)){$modelDirectory=Join-Path (Split-Path -Parent $PSScriptRoot) $modelDirectory}
    $root=[IO.Path]::GetFullPath($modelDirectory).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    $candidate=[IO.Path]::GetFullPath((Join-Path $root $configured));$prefix=$root+[IO.Path]::DirectorySeparatorChar
    if(-not $candidate.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)){throw "KoboldCpp paths.$Field must stay inside the model directory."}
    if([IO.Path]::GetExtension($candidate) -notin $AllowedExtensions){throw "KoboldCpp paths.$Field has an unsupported model file extension."}
    if(-not (Test-Path -LiteralPath $candidate -PathType Leaf)){throw "Configured KoboldCpp model file does not exist: $candidate"}
    $rootItem=Get-Item -LiteralPath $root -Force;if(($rootItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "KoboldCpp paths.$Field cannot use a reparse point as its model directory."}
    $current=$candidate
    while($current.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)){$item=Get-Item -LiteralPath $current -Force;if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "KoboldCpp paths.$Field cannot traverse a reparse point."};$current=[IO.Path]::GetDirectoryName($current)}
    return $candidate
}

function Get-KoboldCppLaunchArguments([object]$Settings, [string]$ModelPath) {
    if ([string]::IsNullOrWhiteSpace($ModelPath)) { throw 'A model path is required to build KoboldCpp launch arguments.' }
    $arguments = [System.Collections.Generic.List[string]]::new()
    $arguments.Add('--model')
    $arguments.Add(('"{0}"' -f $ModelPath))
    $arguments.Add('--port')
    $arguments.Add([string][int]$Settings.server.port)
    $contextSize = Get-StructuredProperty $Settings.request_parameters 'context_size'
    if (-not $contextSize.exists -or [int]$contextSize.value -lt 1) { throw 'KoboldCpp request_parameters.context_size must be a positive integer.' }
    $arguments.Add('--contextsize')
    $arguments.Add([string][int]$contextSize.value)
    foreach($companion in @(@{field='transcription_model_file';flag='--transcribemodel';extensions=@('.bin','.gguf')},@{field='embedding_model_file';flag='--embeddingsmodel';extensions=@('.gguf')})){
        $companionPath=Resolve-KoboldCppOptionalModelPath $Settings $companion.field $companion.extensions
        if(-not [string]::IsNullOrWhiteSpace($companionPath)){$arguments.Add([string]$companion.flag);$arguments.Add(('"{0}"' -f $companionPath))}
    }
    foreach ($parameter in @($Settings.startup_parameters)) {
        if ($null -eq $parameter -or [string]$parameter.name -notmatch '^[A-Za-z][A-Za-z0-9_-]*$') { throw 'Invalid KoboldCpp startup parameter.' }
        if ([string]$parameter.name -in @('model','port','contextsize','transcribemodel','whispermodel','embeddingsmodel')) { throw "Startup parameter '$($parameter.name)' is managed by shared settings." }
        $arguments.Add("--$($parameter.name)")
        if ($null -ne $parameter.PSObject.Properties['value']) {
            $value = if ($parameter.value -is [bool]) { $parameter.value.ToString().ToLowerInvariant() } else { [string]$parameter.value }
            if ($value -match '\s') { $value = '"{0}"' -f $value }
            $arguments.Add($value)
        }
    }
    $jinjaConfigured=@($Settings.startup_parameters|Where-Object{[string]$_.name -in @('jinja','jinja_kwargs','jinja-kwargs','jinjathink')}).Count -gt 0
    if(-not $jinjaConfigured){$arguments.Add('--jinja')}
    return $arguments.ToArray()
}

function Save-KoboldCppSettings([string]$Path, [object]$Settings,[object]$Dependencies=$null) {
    $persisted=Copy-AtaraxiaModelParameterPresetValue $Settings
    foreach($runtimeField in @('parameter_presets','active_parameter_preset_id','user_preset_data','preset_catalog_needs_save')){$persisted.PSObject.Properties.Remove($runtimeField)}
    $resolvedPath=[IO.Path]::GetFullPath($Path)
    if ((Get-AgentJsonRepairKind $resolvedPath) -eq 'config') {
        $configuration=if(Test-AtaraxiaJsonStoreFile $resolvedPath $Dependencies){Read-AtaraxiaJsonStoreFile $resolvedPath $Dependencies}else{[pscustomobject][ordered]@{}}
        $configuration|Add-Member -NotePropertyName koboldcpp -NotePropertyValue $persisted -Force
        $legacyPathProperty=$configuration.PSObject.Properties['koboldcpp_settings_path'];if($null -ne $legacyPathProperty){$configuration.PSObject.Properties.Remove('koboldcpp_settings_path')}
        Write-AtaraxiaJsonStoreFile $resolvedPath $configuration $Dependencies 60
        return
    }
    Write-AtaraxiaJsonStoreFile $resolvedPath $persisted $Dependencies 60
}
