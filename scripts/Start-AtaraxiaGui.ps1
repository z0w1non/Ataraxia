[CmdletBinding()]
param(
    [string]$ConfigPath,
    [switch]$NoSplash
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($ConfigPath)) { $ConfigPath = Join-Path $projectRoot 'configs/config.json' }
. (Join-Path $PSScriptRoot 'GuiApplication.ps1')
. (Join-Path $PSScriptRoot 'GuiModelParameterApplication.ps1')
. (Join-Path $PSScriptRoot 'GuiThemeApplication.ps1')
. (Join-Path $PSScriptRoot 'GuiSingleInstance.ps1')
. (Join-Path $PSScriptRoot 'adapters/PowerShellGuiSingleInstanceAdapter.ps1')
. (Join-Path $PSScriptRoot 'GuiErrorLogging.ps1')
. (Join-Path $PSScriptRoot 'GuiProcessApplication.ps1')
. (Join-Path $PSScriptRoot 'adapters/PowerShellGuiProcessAdapter.ps1')
. (Join-Path $PSScriptRoot 'WorkflowDebugLogging.ps1')
$script:workflowDebugLogPath=Get-AtaraxiaWorkflowDebugLogPath
function Write-AtaraxiaGuiWorkflowDebug([string]$Event,[System.Collections.IDictionary]$Data){$result=Write-AtaraxiaWorkflowDebugEvent $Event $Data $script:workflowDebugLogPath;if(-not $result.written){[Console]::Error.WriteLine("Workflow debug log write failed: $($result.error)")}}
Write-AtaraxiaGuiWorkflowDebug 'gui_started' ([ordered]@{process_id=$PID;debug_log_path=$script:workflowDebugLogPath})
$guiStartupPlan=New-AtaraxiaGuiStartupPlan -ScriptPath $PSCommandPath -ConfigPath $ConfigPath -NoSplash:$NoSplash
if ([Threading.Thread]::CurrentThread.GetApartmentState() -ne [Threading.ApartmentState]::STA) {
    $hostPath = (Get-Process -Id $PID).Path
    $request=New-AtaraxiaGuiStartupRelaunchRequest $hostPath $guiStartupPlan $projectRoot
    $null=Start-AtaraxiaGuiChildProcess $request
    exit 0
}
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
$script:guiInstance=Enter-AtaraxiaGuiInstance (Get-AtaraxiaGuiInstanceIdentity $ConfigPath)
if(-not $script:guiInstance.is_primary){exit 0}
. (Join-Path $PSScriptRoot 'Localization.ps1')
. (Join-Path $PSScriptRoot 'ConversationStore.ps1')
. (Join-Path $PSScriptRoot 'GuiRequestApplication.ps1')
. (Join-Path $PSScriptRoot 'GuiConversationModel.ps1')
. (Join-Path $PSScriptRoot 'GuiPresentationPort.ps1')
. (Join-Path $PSScriptRoot 'GuiScreenState.ps1')
. (Join-Path $PSScriptRoot 'GuiNavigationState.ps1')
$script:guiScreenState=New-AtaraxiaGuiScreenState
$script:guiNavigationState=New-AtaraxiaGuiNavigationState
. (Join-Path $PSScriptRoot 'GuiLocalizedPresentation.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfContextMenuAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/ModelFileSystemAdapter.ps1')
. (Join-Path $PSScriptRoot 'ProjectStore.ps1')
. (Join-Path $PSScriptRoot 'RoleContracts.ps1')
. (Join-Path $PSScriptRoot 'AgentCore.ps1')
. (Join-Path $PSScriptRoot 'SessionStore.ps1')
. (Join-Path $PSScriptRoot 'GuiTheme.ps1')
$themeDefinitionsPath=Join-Path $projectRoot 'configs/gui-themes.json'
$script:guiThemeDefinitions=[IO.File]::ReadAllText($themeDefinitionsPath,[Text.Encoding]::UTF8)|ConvertFrom-Json
. (Join-Path $PSScriptRoot 'adapters/WindowsSystemThemeAdapter.ps1')
. (Join-Path $PSScriptRoot 'GuiModelParameters.ps1')
. (Join-Path $PSScriptRoot 'GuiModelParameterEditorState.ps1')
. (Join-Path $PSScriptRoot 'GuiInputLayout.ps1')
. (Join-Path $PSScriptRoot 'CommonPrompts.ps1')
. (Join-Path $PSScriptRoot 'KoboldCppSettings.ps1')
$script:queue = [System.Collections.Concurrent.ConcurrentQueue[object]]::new()
$script:process = $null
. (Join-Path $PSScriptRoot 'GuiProcessState.ps1')
$script:guiProcessState=New-AtaraxiaGuiProcessState
$script:pendingNewProjectDialog=$false
. (Join-Path $PSScriptRoot 'adapters/PowerShellGuiProcessOutputAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/TcpConnectionAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/KoboldCppApiAdapter.ps1')
function New-AtaraxiaGuiProjectSessionAdapters {
    $script:guiJsonFileStore=$script:guiJsonStore
    $script:guiSessionStore=New-AtaraxiaSessionStoreDependencies -FileStore $script:guiJsonFileStore -ReadJson {param($Path,$MaximumBytes)Read-AtaraxiaGuiJsonFile $Path $MaximumBytes} -WriteJson {param($Path,$Value,$Depth)if($null -eq $Depth -or [int]$Depth -lt 1){$Depth=50};Write-AtaraxiaJsonStoreFile $Path $Value $script:guiJsonFileStore $Depth}
    $listProjects={param($Root)Get-AtaraxiaProjectNames $Root $script:guiJsonFileStore}.GetNewClosure()
    $resolvePath={param($Root,$Name)Get-AtaraxiaProjectPath $Root $Name}.GetNewClosure()
    $guiReadJson={param($JsonPath,$MaximumBytes)Read-AtaraxiaGuiJsonFile $JsonPath $MaximumBytes}.GetNewClosure()
    $listSessions={param($Path,$Reader)Get-AtaraxiaSessions $Path $script:guiSessionStore}.GetNewClosure()
    $listRecent={param($Root,$Maximum,$Reader)Get-AtaraxiaRecentSessions $Root $Maximum $script:guiSessionStore}.GetNewClosure()
    $projectExists={param($Path)(Test-AtaraxiaStorePath $Path 'Container' $script:guiJsonFileStore)}.GetNewClosure()
    $createProject={param($Root,$Name)New-AtaraxiaProject $Root $Name $script:guiJsonFileStore}.GetNewClosure()
    $removeProject={param($Root,$Name)$path=Get-AtaraxiaProjectPath $Root $Name;if(-not [IO.Directory]::Exists($path)){return};$item=Get-AtaraxiaStoreItem $path $script:guiJsonFileStore;if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "Project cleanup refuses to remove a reparse point: $path"};[IO.Directory]::Delete($path,$false)}.GetNewClosure()
    $removeSession={param($Path)$target=[IO.Path]::GetFullPath($Path);if(-not [IO.Directory]::Exists($target)){throw "Session directory was not found: $target"};$item=Get-Item -LiteralPath $target -Force -ErrorAction Stop;if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "Session removal refuses to recurse through a reparse point: $target"};foreach($child in Get-ChildItem -LiteralPath $target -Force -Recurse -ErrorAction Stop){if(($child.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "Session removal refuses to recurse through a reparse point: $($child.FullName)"}};[IO.Directory]::Delete($target,$true)}.GetNewClosure()
    $renameProject={param($Root,$Old,$New)Rename-AtaraxiaProject $Root $Old $New $script:guiJsonFileStore}.GetNewClosure()
    $roleContracts=Import-RoleContracts (Get-AtaraxiaConfig) $RuntimeConfig.Text
    $createSession={param($Path,$Contracts,$Title)New-AtaraxiaSession $Path $Contracts $Title $script:guiSessionStore}.GetNewClosure()
    $renameSession={param($Path,$Title,$Source)Set-AtaraxiaSessionTitle $Path $Title $Source $script:guiSessionStore}.GetNewClosure()
    $configPath=[IO.Path]::GetFullPath($RuntimeConfig.Text);$projectsRoot=Get-ProjectsRoot
    $activate={param($Name)$null=Set-AtaraxiaActiveProject $configPath $projectsRoot $Name $script:guiSessionStore}.GetNewClosure()
    $dependencies=New-AtaraxiaGuiProjectSessionDependencies $listProjects $resolvePath $listSessions $listRecent $projectExists $createProject $renameProject $createSession $renameSession $activate $removeProject $removeSession
    $dependencies|Add-Member -NotePropertyName json_reader -NotePropertyValue $guiReadJson
    return $dependencies
}
$script:koboldProcess=$null
$script:koboldStatus='disconnected'
$script:koboldStopRequested=$false
$script:koboldToggleDisabledByStopUnconfirmed=$false
$script:koboldStdoutPath=''
$script:koboldStderrPath=''
$script:koboldSetupProcess=$null
$script:koboldSetupStdoutPath=''
$script:koboldSetupStderrPath=''

$script:themeState=New-AtaraxiaGuiThemeState
$script:updatingTheme=$false

$xamlPath=Join-Path $PSScriptRoot 'presentation/AtaraxiaWindow.xaml'
[xml]$xaml=[IO.File]::ReadAllText($xamlPath)

$window = [Windows.Markup.XamlReader]::Load([System.Xml.XmlNodeReader]::new($xaml))
$windowIconPath=Join-Path $projectRoot 'assets/branding/ataraxia-app-icon.png';if(Test-Path -LiteralPath $windowIconPath -PathType Leaf){$window.Icon=[Windows.Media.Imaging.BitmapFrame]::Create([Uri]::new([IO.Path]::GetFullPath($windowIconPath)))}
foreach ($name in @('ProjectDrawer','SettingsPanel','ConversationPage','SettingsToggle','CloseSettings','SettingsTitle','ProjectGroupTitle','ProjectTreePanel','RecentSessionsExpander','RecentSessionsTitle','RecentSessionsPanel','NewProject','NewProjectIcon','NewProjectLabel','SettingsScrollViewer','SettingsGeneralTitle','SettingsModelTitle','ModelSettingsSection','ConfigLabel','RuntimeConfig','BrowseConfig','ThemeLabel','ThemeSelector','KoboldStatusDot','KoboldToggle','TaskNameLabel','TaskName','WorkspaceLabel','Workspace','BrowseTask','BrowseWorkspace','ModelFileLabel','ModelFileSelector','RefreshModels','ParameterPresetBar','ParameterPresetSelector','ReloadParameterPreset','SaveParameterPreset','SaveAsParameterPreset','RenameParameterPreset','DeleteParameterPreset','ThinkingModeToggle','ParameterPanel','ConversationLabel','ConversationScrollViewer','Conversation','Goal','ScrollToLatest','RunTask','Status','CopyStatus','Progress')) { Set-Variable -Name $name -Value $window.FindName($name) -Scope Script }
. (Join-Path $PSScriptRoot 'adapters/WpfGuiViewAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfThemeAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfWindowCaptionAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfIconAssetAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfSmoothExpanderAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfProjectDrawerAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfModelParameterAdapter.ps1')
$script:wpfSmoothExpanderRegistry=New-AtaraxiaWpfSmoothExpanderRegistry
$script:guiLocalizedPresentation=New-AtaraxiaGuiLocalizedPresentation {param($Key)Get-AppText $Key}
$script:guiViewPort=New-AtaraxiaWpfGuiViewPort @{conversation=$Conversation;models=$ModelFileSelector;status=$Status;status_copy=$CopyStatus;theme_selector=$ThemeSelector;model_selector=$ModelFileSelector;refresh_models=$RefreshModels;parameter_presets=$ParameterPresetSelector;thinking_mode=$ThinkingModeToggle;reload_parameter_preset=$ReloadParameterPreset;save_parameter_preset=$SaveParameterPreset;save_parameter_preset_enabled=$SaveParameterPreset;save_as_parameter_preset=$SaveAsParameterPreset;rename_parameter_preset=$RenameParameterPreset;delete_parameter_preset=$DeleteParameterPreset;delete_parameter_preset_enabled=$DeleteParameterPreset;run_task=$RunTask;goal=$Goal;conversation_scroll=$ConversationScrollViewer;scroll_latest=$ScrollToLatest;main_window=$window;conversation_page=$ConversationPage;project_drawer=$ProjectDrawer;settings_panel=$SettingsPanel;recent_sessions_group=$RecentSessionsExpander;new_project=$NewProject;settings_toggle=$SettingsToggle;close_settings=$CloseSettings;browse_config=$BrowseConfig;browse_task=$BrowseTask;browse_workspace=$BrowseWorkspace;kobold_toggle=$KoboldToggle;dispatcher=$window.Dispatcher} @{status='Text';conversation_page='Visibility';project_drawer='Visibility';settings_panel='Visibility';save_parameter_preset_enabled='IsEnabled';delete_parameter_preset_enabled='IsEnabled'} -InputHeightCalculator ${function:Get-AtaraxiaGuiInputHeight}

$script:createThemeBrush={param($Hex)$color=[Windows.Media.ColorConverter]::ConvertFromString([string]$Hex);[Windows.Media.SolidColorBrush]::new($color)}.GetNewClosure()
function Set-AtaraxiaGuiStatusText([object]$Value){Set-AtaraxiaGuiViewValue $script:guiViewPort 'status' $Value}
function Report-AtaraxiaGuiError([object]$ErrorRecord,[string]$Context){
    $log=Write-AtaraxiaGuiErrorLog $ErrorRecord $Context
    Set-AtaraxiaGuiStatusText (Format-AtaraxiaGuiErrorStatusText $ErrorRecord $Context $log)
}
function Invoke-AtaraxiaGuiNavigation([ValidateSet('open_settings','close_settings')][string]$Action) {
    $transition=Set-AtaraxiaGuiNavigationState $script:guiNavigationState $Action;$script:guiNavigationState=$transition.state
    foreach($target in $transition.visibility.PSObject.Properties.Name){Set-AtaraxiaGuiViewValue $script:guiViewPort $target ([bool]$transition.visibility.$target)}
}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'status_copy' 'activate' {try{Set-AtaraxiaGuiClipboardText $script:guiViewPort ([string]$Status.Text)}catch{Report-AtaraxiaGuiError $_ 'copy_status'}}
$window.Resources['ExpanderChevronRightGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'chevron-right';$window.Resources['ExpanderChevronDownGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'chevron-down';$window.Resources['CheckboxUncheckedGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'checkbox-unchecked';$window.Resources['CheckboxCheckedGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'checkbox-checked'
foreach($iconButton in @(@('NewProject','new-project'),@('SettingsToggle','settings'),@('BrowseConfig','browse-config'),@('BrowseTask','browse-task'),@('BrowseWorkspace','browse-workspace'),@('RefreshModels','refresh-models'),@('ScrollToLatest','scroll-to-latest'),@('RunTask','send'),@('CopyStatus','copy'),@('ReloadParameterPreset','refresh'),@('SaveParameterPreset','save'),@('SaveAsParameterPreset','save-as'),@('RenameParameterPreset','rename-session'),@('DeleteParameterPreset','trash'))){$iconControl=$window.FindName($iconButton[0]);$iconPath=if($iconButton[0] -eq 'NewProject'){$NewProjectIcon}else{$iconControl.Content};Set-AtaraxiaWpfPathIcon $iconPath $projectRoot $iconButton[1];if($iconButton[0] -ne 'NewProject'){$iconControl.Padding=[Windows.Thickness]::new(3)};if($iconButton[0] -match 'ParameterPreset|CopyStatus') {Set-AtaraxiaWpfPathForeground $iconPath}}
Set-AtaraxiaWpfPathForeground $CloseSettings.Content
. (Join-Path $PSScriptRoot 'GuiDialogContracts.ps1')
$script:guiDialogDefinitions=[IO.File]::ReadAllText((Join-Path $projectRoot 'configs/gui-dialog-contracts.json'))|ConvertFrom-Json
. (Join-Path $PSScriptRoot 'GuiDialogs.ps1')
. (Join-Path $PSScriptRoot 'adapters/PowerShellDialogPathAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfDialogAdapter.ps1')
$script:guiDialogContractFactory={param($Definitions,$Kind,$Title,$Message,$Value,$Icon,$PrimaryLabel,$SecondaryLabel)New-AtaraxiaDialogContract -Definitions $Definitions -Kind $Kind -Title $Title -Message $Message -Value $Value -Icon $Icon -PrimaryLabel $PrimaryLabel -SecondaryLabel $SecondaryLabel}
$script:guiDialogResultResolver={param($Contract,$Result)ConvertTo-AtaraxiaGuiDialogResult $Contract $Result}
$script:guiDialogTextResolver={param($Key)Get-AppText $Key}
$script:guiDialogRenderer={param($Contract)Render-AtaraxiaWpfDialog $Contract $window}.GetNewClosure()
$script:guiDialogPathPicker={param($Contract,$InitialDirectory,$Patterns)Render-AtaraxiaWpfPathPicker $Contract $window $InitialDirectory $Patterns $script:guiDialogTextResolver}.GetNewClosure()
$script:guiDialogService=New-AtaraxiaGuiDialogService $script:guiDialogDefinitions $script:guiDialogContractFactory $script:guiDialogResultResolver $script:guiDialogTextResolver $script:guiDialogRenderer $script:guiDialogPathPicker
function Show-AtaraxiaMessageDialog { param([string]$Message,[string]$Title,[ValidateSet('information','warning','question')][string]$Kind='information',[bool]$Confirm=$false,[string]$PrimaryLabel='',[string]$SecondaryLabel='');Invoke-AtaraxiaGuiDialogService $script:guiDialogService message @($Title,$Kind,$Message,$Confirm,$PrimaryLabel,$SecondaryLabel) }
function Invoke-AtaraxiaGuiJsonRepair([object]$Proposal,[object]$FileSystem) {
    if(-not $Proposal.repairable){$message=Get-AppText 'gui_json_repair_unavailable' @($Proposal.path,$Proposal.reason);Report-AtaraxiaGuiError ([InvalidOperationException]::new($message)) 'json_repair_unavailable';return [pscustomobject]@{applied=$false;reason='unrepairable';backup_path=''}}
    $recovered=if(@($Proposal.recovered).Count -gt 0){@($Proposal.recovered) -join ', '}else{Get-AppText 'gui_json_repair_none'}
    $defaulted=if(@($Proposal.defaulted).Count -gt 0){@($Proposal.defaulted) -join ', '}else{Get-AppText 'gui_json_repair_none'}
    $message=Get-AppText 'gui_json_repair_question' @($Proposal.path,$recovered,$defaulted,$Proposal.backup_path)
    $confirm=Show-AtaraxiaMessageDialog -Message $message -Title (Get-AppText 'gui_json_repair_title') -Kind question -Confirm $true -PrimaryLabel (Get-AppText 'gui_json_repair_apply') -SecondaryLabel (Get-AppText 'gui_cancel')
    if(-not $confirm){return [pscustomobject]@{applied=$false;reason='declined';backup_path=''}}
    $approved={param($IgnoredProposal)return $true}
    $result=Invoke-AgentJsonRepairProposal $Proposal $Proposal.path $approved $FileSystem
    if($result.applied){$null=Set-AtaraxiaGuiStatusText (Get-AppText 'gui_json_repair_done' @($result.backup_path))}
    return $result
}
$script:guiJsonFileSystem=New-AgentJsonFileSystemPort
function Read-AtaraxiaGuiJsonFile([string]$Path,[long]$MaximumBytes=4194304) { Read-AgentJsonFile $Path $MaximumBytes {param($Proposal,$FileSystem)Invoke-AtaraxiaGuiJsonRepair $Proposal $FileSystem} $script:guiJsonFileSystem }
$script:guiJsonStore=New-AtaraxiaJsonFileStoreDependencies -ReadJson {param($Path,$MaximumBytes)Read-AtaraxiaGuiJsonFile $Path $MaximumBytes}
$script:guiJsonFileStore=$script:guiJsonStore
$requestReadJson={param($Path)Read-AtaraxiaGuiJsonFile $Path}.GetNewClosure()
$requestWriteJson={param($Path,$Value)Write-AtaraxiaJsonStoreFile $Path $Value $script:guiJsonStore 100}.GetNewClosure()
$script:guiConversationStore=New-AtaraxiaStoreDependencies -ReadJson $requestReadJson -WriteJson $requestWriteJson
$requestTestFile={param($Path)Test-AtaraxiaJsonStoreFile $Path $script:guiJsonFileStore}.GetNewClosure()
$requestRemoveFile={param($Path)if(-not [IO.File]::Exists($Path)){return};$item=Get-Item -LiteralPath $Path -Force;if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "Request rollback refuses to remove a reparse point: $Path"};[IO.File]::Delete($Path)}.GetNewClosure()
$requestClock={return [DateTime]::UtcNow}.GetNewClosure()
$script:guiRequestPersistence=New-AtaraxiaGuiRequestPersistenceDependencies $requestReadJson $requestWriteJson $requestTestFile $requestRemoveFile $requestClock
function Show-AtaraxiaInputDialog([string]$Title,[string]$InitialValue='',[string]$Message='') { Invoke-AtaraxiaGuiDialogService $script:guiDialogService input @($Title,$InitialValue,$Message) }
function Show-AtaraxiaMultilineDialog([string]$Title,[string]$InitialValue='',[string]$Message='') { Invoke-AtaraxiaGuiDialogService $script:guiDialogService multiline @($Title,$InitialValue,$Message) }
function Show-AtaraxiaProjectNameDialog([string]$Title,[string]$InitialValue='',[string]$Hint='') { Invoke-AtaraxiaGuiDialogService $script:guiDialogService project_name @($Title,$InitialValue,$Hint) }
function Show-AtaraxiaCommonPromptDialog([string]$Title,[string]$InitialValue) { Invoke-AtaraxiaGuiDialogService $script:guiDialogService common_prompt @($Title,$InitialValue) }
function Show-AtaraxiaPathPicker { param([Parameter(Mandatory)][Windows.Window]$Owner,[ValidateSet('file','folder')][string]$Kind,[string]$Title,[string]$InitialDirectory,[string[]]$Patterns=@('*'));Invoke-AtaraxiaGuiDialogService $script:guiDialogService path_picker @($Kind,$Title,$InitialDirectory,$Patterns) }
$script:localizedControls=@{window=$window;theme_selector=$ThemeSelector;settings_general_title=$SettingsGeneralTitle;config_label=$ConfigLabel;theme_label=$ThemeLabel;settings_model_title=$SettingsModelTitle;thinking_mode=$ThinkingModeToggle;project_group_title=$ProjectGroupTitle;recent_sessions_title=$RecentSessionsTitle;new_project=$NewProject;new_project_label=$NewProjectLabel;session_name_label=$TaskNameLabel;workspace_label=$WorkspaceLabel;browse_config=$BrowseConfig;browse_task=$BrowseTask;browse_workspace=$BrowseWorkspace;model_file_label=$ModelFileLabel;refresh_models=$RefreshModels;conversation_label=$ConversationLabel;scroll_latest=$ScrollToLatest;run_task=$RunTask;copy_status_button=$CopyStatus;reload_parameter_preset=$ReloadParameterPreset;save_parameter_preset=$SaveParameterPreset;save_as_parameter_preset=$SaveAsParameterPreset;rename_parameter_preset=$RenameParameterPreset;delete_parameter_preset=$DeleteParameterPreset}
$RuntimeConfig.Text = [IO.Path]::GetFullPath($ConfigPath)
Register-AgentJsonRepairKind $RuntimeConfig.Text 'config'
function Set-AtaraxiaLanguage([string]$Language) {
    Set-AppLanguage $Language
    $script:guiLocalizedPresentation=New-AtaraxiaGuiLocalizedPresentation {param($Key)Get-AppText $Key}
    $script:updatingTheme=$true
    try { Set-AtaraxiaWpfLocalizedPresentation $script:localizedControls $script:guiLocalizedPresentation $script:themeState.preference } finally { $script:updatingTheme=$false }
    Set-AtaraxiaWpfAutomationName $Goal $script:guiLocalizedPresentation.labels.request_hint;Set-AtaraxiaWpfAutomationName $RuntimeConfig $script:guiLocalizedPresentation.labels.runtime_config;Set-AtaraxiaWpfAutomationName $TaskName $script:guiLocalizedPresentation.labels.session_name;Set-AtaraxiaWpfAutomationName $Workspace $script:guiLocalizedPresentation.labels.working_directory
    Set-AtaraxiaGuiStatusText $script:guiLocalizedPresentation.status_ready
    Set-KoboldToggleIcon;Set-RunTaskIcon $false
}
function Apply-AtaraxiaTheme([string]$Mode) {
    $palette=Get-AtaraxiaThemePalette $script:guiThemeDefinitions $Mode;Set-AtaraxiaWpfThemeResources $window.Resources $palette $script:createThemeBrush
    $null=Set-AtaraxiaWpfWindowCaptionTheme $window $palette.app_background $palette.primary_text
}
function Load-AtaraxiaThemePreference {
    try{$settings=Get-AtaraxiaConfig;$mode=[string]$settings.gui_theme;if($mode -notin @('system','light','dark')){$mode='system'}}catch{$mode='system'}
    $transition=Set-AtaraxiaGuiThemeState $script:themeState $mode (Get-AtaraxiaWindowsSystemTheme);$script:themeState=$transition.state
    if($transition.sync_selector){$script:updatingTheme=$true;$ThemeSelector.SelectedValue=$script:themeState.preference;$script:updatingTheme=$false}
    if($transition.apply_theme){Apply-AtaraxiaTheme $script:themeState.effective}
}
function Save-AtaraxiaThemePreference([string]$Mode) {
    $savePreference={param($Preference)$configPath=[IO.Path]::GetFullPath($RuntimeConfig.Text);$settings=Get-AtaraxiaConfig;$settings|Add-Member -NotePropertyName gui_theme -NotePropertyValue $Preference -Force;Write-AtaraxiaJsonStoreFile $configPath $settings $script:guiJsonStore 100}
    try{$transition=Invoke-AtaraxiaGuiThemePreferenceSave $script:themeState $Mode (Get-AtaraxiaWindowsSystemTheme) $savePreference}catch{$script:updatingTheme=$true;try{$ThemeSelector.SelectedValue=$script:themeState.preference}finally{$script:updatingTheme=$false};throw}
    if(-not $transition.accepted){return};$script:themeState=$transition.state;if($transition.apply_theme){Apply-AtaraxiaTheme $script:themeState.effective}
}
function Get-AtaraxiaRoleLabel([string]$RoleId) {
    $key='gui_role_'+(($RoleId -replace '[^A-Za-z0-9_]','_').ToLowerInvariant())
    try{return Get-AppText $key}catch{return $RoleId}
}
function Convert-AtaraxiaRunOutput([string]$Line) {
    $match=[regex]::Match($Line,'^\s*Run:\s*(?<role>\S.*?)\s*$')
    if(-not $match.Success){return $null}
    return [pscustomobject]@{kind='role';role=$match.Groups['role'].Value.Trim()}
}
function Set-KoboldConnectionIndicator([ValidateSet('connected','disconnected','starting','stopping','stop_unconfirmed')][string]$State,[object]$ConnectionResult=$null) {
    $previousStatus=[string]$script:koboldStatus
    $script:koboldStatus=$State
    if($previousStatus -cne $State){$diagnostic=[ordered]@{previous_status=$previousStatus;status=$State};if($null -ne $ConnectionResult -and -not [string]::IsNullOrWhiteSpace([string]$ConnectionResult.version)){$diagnostic.koboldcpp_version=[string]$ConnectionResult.version};Write-AtaraxiaGuiWorkflowDebug 'gui_kobold_status_changed' $diagnostic}
    $accessibleName=Get-AppText ('gui_kobold_'+$State)
    switch($State){
        'connected'{$KoboldStatusDot.Fill=[Windows.Media.SolidColorBrush]::new([Windows.Media.ColorConverter]::ConvertFromString('#2E7D32'))}
        'starting'{$KoboldStatusDot.Fill=[Windows.Media.SolidColorBrush]::new([Windows.Media.ColorConverter]::ConvertFromString('#D99100'))}
        'stopping'{$KoboldStatusDot.Fill=[Windows.Media.SolidColorBrush]::new([Windows.Media.ColorConverter]::ConvertFromString('#D99100'))}
        'stop_unconfirmed'{$KoboldStatusDot.Fill=[Windows.Media.SolidColorBrush]::new([Windows.Media.ColorConverter]::ConvertFromString('#D99100'))}
        default{$KoboldStatusDot.Fill=[Windows.Media.SolidColorBrush]::new([Windows.Media.ColorConverter]::ConvertFromString('#C62828'))}
    }
    Set-AtaraxiaWpfAutomationName $KoboldStatusDot $accessibleName
    $KoboldStatusDot.ToolTip=$accessibleName
    $helpText=if($State -eq 'stop_unconfirmed'){Get-AppText 'gui_kobold_stop_unconfirmed_help'}else{$accessibleName}
    [Windows.Automation.AutomationProperties]::SetHelpText($KoboldStatusDot,[string]$helpText)
    if($State -eq 'stop_unconfirmed'){$KoboldToggle.IsEnabled=$false;$script:koboldToggleDisabledByStopUnconfirmed=$true}elseif($script:koboldToggleDisabledByStopUnconfirmed){$KoboldToggle.IsEnabled=$true;$script:koboldToggleDisabledByStopUnconfirmed=$false}
    Set-KoboldToggleIcon
}
function Set-KoboldToggleIcon {
    $action=Resolve-AtaraxiaGuiKoboldToggleAction $script:koboldStatus
    $KoboldToggle.ToolTip=Get-AppText ('gui_kobold_'+$action)
    $KoboldToggle.Padding=[Windows.Thickness]::new(3)
    $icon=[Windows.Shapes.Path]$KoboldToggle.Content
    Set-AtaraxiaWpfPathIcon $icon $projectRoot ('kobold-'+$action)
}
function Set-RunTaskIcon([bool]$Stop) {
    $RunTask.ToolTip=if($Stop){Get-AppText 'gui_stop'}else{Get-AppText 'gui_send_run'}
    $icon=[Windows.Shapes.Path]$RunTask.Content
    Set-AtaraxiaWpfPathIcon $icon $projectRoot $(if($Stop){'stop'}else{'send'})
}
function Get-KoboldCppConnectionResult([string]$Trigger) {
    try{$config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$getResponse={param($Uri,$TimeoutMilliseconds)Invoke-AtaraxiaKoboldCppGet $Uri $TimeoutMilliseconds}.GetNewClosure();$result=Get-AtaraxiaGuiKoboldCppReadiness ([string]$config.api_server) $getResponse 1000}
    catch{$result=[pscustomobject][ordered]@{reachable=$false;failure_reason='configuration_or_settings_error';version='';model='';probes=@()}}
    Write-AtaraxiaGuiWorkflowDebug 'gui_kobold_connection_checked' ([ordered]@{trigger=$Trigger;reachable=[bool]$result.reachable;failure_reason=[string]$result.failure_reason;version=[string]$result.version;probes=@($result.probes|ForEach-Object{[ordered]@{route=[string]$_.route;status_code=[int]$_.status_code;elapsed_ms=[long]$_.elapsed_ms;failure_reason=[string]$_.failure_reason}})})
    return $result
}
function Read-KoboldStartupOutput([string]$Path) {
    if([string]::IsNullOrWhiteSpace($Path) -or -not [IO.File]::Exists($Path)){return ''}
    try{$lines=@(Get-Content -LiteralPath $Path -Tail 80 -ErrorAction Stop);return ($lines -join [Environment]::NewLine)}catch{return ''}
}
function Clear-KoboldStartupOutput {
    foreach($path in @($script:koboldStdoutPath,$script:koboldStderrPath)){if(-not [string]::IsNullOrWhiteSpace($path) -and [IO.File]::Exists($path)){Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue}}
    $script:koboldStdoutPath='';$script:koboldStderrPath=''
}
function Update-KoboldConnectionIndicator([string]$Trigger='explicit_refresh') {
    $connectionResult=Get-KoboldCppConnectionResult $Trigger;$apiReachable=[bool]$connectionResult.reachable
    if($null -ne $script:koboldProcess -and -not $script:koboldStopRequested){$managedStatus=Get-AtaraxiaGuiChildProcessStatus $script:koboldProcess;if($managedStatus.has_exited){Close-AtaraxiaGuiChildProcess $script:koboldProcess;$script:koboldProcess=$null;if(-not $apiReachable){$failure=Get-AtaraxiaGuiChildProcessFailure ([int]$managedStatus.exit_code) (Read-KoboldStartupOutput $script:koboldStdoutPath) (Read-KoboldStartupOutput $script:koboldStderrPath);if($null -eq $failure){$failure='KoboldCpp exited before its API became available.'};Clear-KoboldStartupOutput;Report-AtaraxiaGuiError ([InvalidOperationException]::new($failure)) 'kobold_startup'}else{Clear-KoboldStartupOutput}}}
    if($null -ne $script:koboldProcess){$managedStatus=Get-AtaraxiaGuiChildProcessStatus $script:koboldProcess;if($managedStatus.has_exited){Close-AtaraxiaGuiChildProcess $script:koboldProcess;$script:koboldProcess=$null;if($script:koboldStopRequested){Clear-KoboldStartupOutput}elseif(-not $apiReachable){$failure=Get-AtaraxiaGuiChildProcessFailure ([int]$managedStatus.exit_code) (Read-KoboldStartupOutput $script:koboldStdoutPath) (Read-KoboldStartupOutput $script:koboldStderrPath);if($null -eq $failure){$failure='KoboldCpp exited before its API became available.'};Clear-KoboldStartupOutput;Report-AtaraxiaGuiError ([InvalidOperationException]::new($failure)) 'kobold_startup'}else{Clear-KoboldStartupOutput}}}
    if($script:koboldStopRequested -and -not $apiReachable -and $null -eq $script:koboldProcess){$script:koboldStopRequested=$false}
    $setupRunning=$false;if($null -ne $script:koboldSetupProcess){$setupRunning=(-not (Get-AtaraxiaGuiChildProcessStatus $script:koboldSetupProcess).has_exited)}
    $state=Resolve-AtaraxiaGuiKoboldStatus $apiReachable ($null -ne $script:koboldProcess) $setupRunning $script:koboldStopRequested
    Set-KoboldConnectionIndicator $state $connectionResult
}
function Start-KoboldCppFromGui {
    $connectionResult=Get-KoboldCppConnectionResult 'start_action';if($connectionResult.reachable){Set-KoboldConnectionIndicator 'connected' $connectionResult;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_kobold_already_running');return}
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore
    $pathExists={param($Path)(Test-AtaraxiaStoreFile $Path $script:guiJsonFileStore)}.GetNewClosure();$resolveSettings={param($BaseSettings)Get-KoboldCppEffectiveSettings $BaseSettings}.GetNewClosure();$buildArguments={param($EffectiveSettings,$ModelPath)Get-KoboldCppLaunchArguments $EffectiveSettings $ModelPath}.GetNewClosure()
    $plan=New-AtaraxiaGuiKoboldLaunchPlan $settings $projectRoot $pathExists $resolveSettings $buildArguments
    if(-not $plan.ready){switch($plan.reason){'missing_executable'{throw (Get-AppText 'gui_kobold_missing_executable')}'model_required'{throw (Get-AppText 'gui_kobold_model_required')}'missing_model'{throw (Get-AppText 'gui_kobold_model_missing' @($plan.model_path))}default{throw 'KoboldCpp launch plan is invalid.'}}}
    $arguments=@($plan.arguments) -join ' '
    $script:koboldStdoutPath=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-kobold-'+[Guid]::NewGuid().ToString('N')+'.out')
    $script:koboldStderrPath=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-kobold-'+[Guid]::NewGuid().ToString('N')+'.err')
    $request=New-AtaraxiaGuiChildProcessRequest $plan.executable $arguments $plan.working_directory $script:koboldStdoutPath $script:koboldStderrPath
    try{$process=Start-AtaraxiaGuiChildProcess $request}catch{Clear-KoboldStartupOutput;throw}
    $script:koboldProcess=$process;Write-AtaraxiaGuiWorkflowDebug 'gui_kobold_process_started' ([ordered]@{process_id=$process.Id;executable=$plan.executable;api_server=[string]$config.api_server;stdout_path=$script:koboldStdoutPath;stderr_path=$script:koboldStderrPath});Set-KoboldConnectionIndicator 'starting';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_kobold_starting')
}
function Stop-KoboldCppFromGui {
    if($script:koboldStopRequested){return}
    $script:koboldStopRequested=$true;Set-KoboldConnectionIndicator 'stopping'
    Schedule-AtaraxiaGuiViewCallback $script:guiViewPort 'background' {Complete-KoboldCppStop}.GetNewClosure()
}
function Complete-KoboldCppStop {
    $process=$script:koboldProcess;$stopError=$null
    try{if($null -ne $process){Request-AtaraxiaGuiChildProcessStop $process}}
    catch{$stopError=$_;$script:koboldStopRequested=$false}
    Update-KoboldConnectionIndicator 'stop_completed'
    if($null -ne $stopError){Report-AtaraxiaGuiError $stopError 'stop_kobold';return}
    if($script:koboldStatus -eq 'disconnected'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_kobold_stopped')}elseif($script:koboldStatus -eq 'stop_unconfirmed'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_kobold_stop_unconfirmed')}else{Set-AtaraxiaGuiStatusText (Get-AppText 'gui_kobold_stopping')}
}
function Stop-KoboldCppOnGuiExit {
    $process=$script:koboldProcess;if($null -eq $process){return}
    $script:koboldProcess=$null
    try{$result=Stop-AtaraxiaGuiChildProcess $process 5000;if(-not $result.has_exited){throw 'KoboldCpp did not exit during GUI shutdown.'}}
    catch{$log=Write-AtaraxiaGuiErrorLog $_ 'gui_shutdown_kobold';if($log.written){[Console]::Error.WriteLine('KoboldCpp shutdown error log: '+$log.path)}else{[Console]::Error.WriteLine('KoboldCpp shutdown failed and could not be logged: '+$log.error)}}
    finally{$script:koboldStopRequested=$false;Clear-KoboldStartupOutput}
}
function Toggle-KoboldCppFromGui {
    try{if((Resolve-AtaraxiaGuiKoboldToggleAction $script:koboldStatus) -eq 'stop'){Stop-KoboldCppFromGui}else{Start-KoboldCppFromGui}}catch{Report-AtaraxiaGuiError $_ 'toggle_kobold';Update-KoboldConnectionIndicator 'toggle_error'}
}
function Start-KoboldCppAcquisitionIfMissing {
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore
    $configuredExecutable=[string]$settings.paths.executable
    $executable=if([IO.Path]::IsPathRooted($configuredExecutable)){[IO.Path]::GetFullPath($configuredExecutable)}else{[IO.Path]::GetFullPath((Join-Path $projectRoot $configuredExecutable))}
    if(Test-AtaraxiaStoreFile $executable $script:guiJsonFileStore){Start-KoboldCppFromGui;return}
    $initializer=Join-Path $PSScriptRoot 'Initialize-KoboldCpp.ps1'
    if(-not(Test-AtaraxiaStoreFile $initializer $script:guiJsonFileStore)){throw "KoboldCpp initializer was not found: $initializer"}
    $hostPath=(Get-Process -Id $PID).Path
    $configPath=[IO.Path]::GetFullPath($RuntimeConfig.Text)
    $script:koboldSetupStdoutPath=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-kobold-setup-'+[Guid]::NewGuid().ToString('N')+'.out')
    $script:koboldSetupStderrPath=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-kobold-setup-'+[Guid]::NewGuid().ToString('N')+'.err')
    $arguments='-NoLogo -NoProfile -ExecutionPolicy Bypass -File "{0}" -ConfigPath "{1}"' -f $initializer.Replace('"','\"'),$configPath.Replace('"','\"')
    $setupRequest=New-AtaraxiaGuiChildProcessRequest $hostPath $arguments $projectRoot $script:koboldSetupStdoutPath $script:koboldSetupStderrPath
    $script:koboldSetupProcess=Start-AtaraxiaGuiChildProcess $setupRequest
    $KoboldToggle.IsEnabled=$false
    Set-KoboldConnectionIndicator 'starting';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_kobold_downloading')
}
function Complete-KoboldCppAcquisitionIfFinished {
    if($null -eq $script:koboldSetupProcess){return}
    $setupStatus=Get-AtaraxiaGuiChildProcessStatus $script:koboldSetupProcess;if(-not $setupStatus.has_exited){return}
    $exitCode=$setupStatus.exit_code;$details=''
    if(Test-Path -LiteralPath $script:koboldSetupStderrPath){$details=(Get-Content -LiteralPath $script:koboldSetupStderrPath -Raw -ErrorAction SilentlyContinue).Trim()}
    if($exitCode -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_kobold_downloaded')}else{$message=Get-AppText 'gui_kobold_download_failed';if(-not [string]::IsNullOrWhiteSpace($details)){$message+=': '+$details};Set-AtaraxiaGuiStatusText $message}
    Close-AtaraxiaGuiChildProcess $script:koboldSetupProcess;$script:koboldSetupProcess=$null
    foreach($path in @($script:koboldSetupStdoutPath,$script:koboldSetupStderrPath)){if(Test-Path -LiteralPath $path){Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue}}
    $script:koboldSetupStdoutPath='';$script:koboldSetupStderrPath='';$KoboldToggle.IsEnabled=$true
    if($exitCode -eq 0){try{Start-KoboldCppFromGui}catch{Report-AtaraxiaGuiError $_ 'kobold_startup';Update-KoboldConnectionIndicator 'setup_start_error'};return}
    Update-KoboldConnectionIndicator 'setup_failed'
}
function Show-AtaraxiaStartupSplash {
    [xml]$splashXaml=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'presentation/AtaraxiaSplash.xaml'))
    $splash=[Windows.Markup.XamlReader]::Load([System.Xml.XmlNodeReader]::new($splashXaml))
    $coverPath=Join-Path $projectRoot 'assets/splash/ataraxia-project-cover.png'
    if(-not (Test-Path -LiteralPath $coverPath -PathType Leaf)){throw "Splash cover image is missing: $coverPath"}
    $coverImage=[Windows.Media.Imaging.BitmapImage]::new([Uri]::new([IO.Path]::GetFullPath($coverPath)))
    $splash.FindName('SplashImage').Source=$coverImage
    $splash.Show();$script:splashShownAt=[Diagnostics.Stopwatch]::StartNew();return $splash
}
try { $languagePath=if(Test-AtaraxiaStoreFile $RuntimeConfig.Text $script:guiJsonFileStore){$RuntimeConfig.Text}else{Join-Path $projectRoot 'configs/config.example.json'}; $languageConfig=Read-AtaraxiaGuiJsonFile $languagePath; Set-AtaraxiaLanguage ([string]$languageConfig.interface_language) } catch { Set-AtaraxiaLanguage 'English' }; Load-AtaraxiaThemePreference
$script:splashWindow=$null
if($guiStartupPlan.show_splash){$script:splashWindow=Show-AtaraxiaStartupSplash}
Update-KoboldConnectionIndicator 'startup'

Register-AtaraxiaGuiViewAction $script:guiViewPort 'theme_selector' 'selection_change' {if(-not $script:updatingTheme -and $null -ne $ThemeSelector.SelectedValue){try{Save-AtaraxiaThemePreference ([string]$ThemeSelector.SelectedValue)}catch{Report-AtaraxiaGuiError $_ 'save_theme'}}}

$script:modelParameterEditorState=New-AtaraxiaModelParameterEditorState
$script:modelParameterControls=@{};

function Initialize-AtaraxiaModelParameterEditor {Build-AtaraxiaModelParameterControls}
function Get-AtaraxiaConfig { Read-AtaraxiaGuiJsonFile $RuntimeConfig.Text }
function Get-AtaraxiaSelectedModelPath {
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings;$modelFile=[string]$settings.paths.model_file
    if([string]::IsNullOrWhiteSpace($modelFile)){return ''}
    if([IO.Path]::IsPathRooted($modelFile)){return [IO.Path]::GetFullPath($modelFile)}
    $modelDirectory=[string]$settings.paths.model_directory
    if(-not [IO.Path]::IsPathRooted($modelDirectory)){$modelDirectory=Join-Path (Split-Path -Parent $PSScriptRoot) $modelDirectory}
    return [IO.Path]::GetFullPath((Join-Path $modelDirectory $modelFile))
}
function Get-AtaraxiaAvailableModels {
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$directory=[string]$config.koboldcpp_base_settings.paths.model_directory
    if(-not [IO.Path]::IsPathRooted($directory)){$directory=Join-Path (Split-Path -Parent $PSScriptRoot) $directory}
    $dependencies=New-AtaraxiaModelFileSystemDependencies
    return @(Get-AtaraxiaModelFiles $directory $dependencies)
}
function Refresh-AtaraxiaModelSelector {
    $selectedPath=Get-AtaraxiaSelectedModelPath;$models=@(Get-AtaraxiaAvailableModels);Set-AtaraxiaGuiViewItems $script:guiViewPort 'models' $models;$ModelFileSelector.SelectedValuePath='path'
    $selected=@($models|Where-Object{$_.path -ieq $selectedPath}|Select-Object -First 1)
    if($selected.Count -gt 0){$ModelFileSelector.SelectedItem=$selected[0]}elseif(-not [string]::IsNullOrWhiteSpace($selectedPath)){$ModelFileSelector.Items.Add([pscustomobject]@{name=[IO.Path]::GetFileName($selectedPath);path=$selectedPath})|Out-Null;$ModelFileSelector.SelectedIndex=$ModelFileSelector.Items.Count-1}
}
function Sync-AtaraxiaModelParameterPresetSelector([object]$Settings) {
    $language=[string](Get-AtaraxiaConfig).interface_language
    $items=@(foreach($preset in $Settings.parameter_presets){$name=[string]$preset.name;if([string]$preset.origin -eq 'builtin' -and $language -eq 'English' -and $null -ne $preset.PSObject.Properties['name_en']){$name=[string]$preset.name_en};$suffixKey=if([string]$preset.origin -eq 'user'){'gui_parameter_preset_user_suffix'}elseif([bool]$preset.has_user_override){'gui_parameter_preset_customized_suffix'}else{'gui_parameter_preset_builtin_suffix'};[pscustomobject]@{id=[string]$preset.id;name=($name+' '+(Get-AppText $suffixKey))}})
    $active=Get-AtaraxiaModelParameterPreset $Settings ([string]$Settings.active_parameter_preset_id);$capabilities=Get-AtaraxiaModelParameterPresetCapabilities $active;Set-AtaraxiaGuiViewValue $script:guiViewPort 'save_parameter_preset_enabled' ([bool]$capabilities.can_overwrite);Set-AtaraxiaGuiViewValue $script:guiViewPort 'delete_parameter_preset_enabled' ([bool]$capabilities.can_delete)
    $wasLoading=[bool]$script:modelParameterEditorState.loading;$null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $true
    try{Set-AtaraxiaGuiViewItems $script:guiViewPort 'parameter_presets' $items;$ParameterPresetSelector.SelectedValuePath='id';$ParameterPresetSelector.SelectedValue=[string]$Settings.active_parameter_preset_id;$null=Set-AtaraxiaModelParameterEditorPreset $script:modelParameterEditorState ([string]$Settings.active_parameter_preset_id) ([string]$active.origin)}finally{$null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $wasLoading}
}
function Save-AtaraxiaModelParameterPresetSettings([object]$Settings) {
    $config=Get-AtaraxiaConfig;$settingsPath=Get-KoboldCppSettingsPath $config $RuntimeConfig.Text;$presetPath=Get-AtaraxiaUserModelParameterPresetPath;$store=$script:guiJsonStore
    $saveUserPresets={param($Value)Save-AtaraxiaUserModelParameterPresetData $presetPath $Value $store|Out-Null}.GetNewClosure();$saveSharedSettings={param($Value)Save-KoboldCppSettings $settingsPath $Value $store|Out-Null}.GetNewClosure()
    Save-AtaraxiaGuiModelParameterSettings $Settings $saveUserPresets $saveSharedSettings|Out-Null
    $config|Add-Member -NotePropertyName koboldcpp_base_settings -NotePropertyValue $Settings -Force;$config|Add-Member -NotePropertyName override -NotePropertyValue $Settings.request_parameters -Force
}
function Save-AtaraxiaSelectedModel {
    $selected=$ModelFileSelector.SelectedItem;if($null -eq $selected){return}
    if($script:modelParameterEditorState.dirty -and (Test-AtaraxiaModelParameterEditorOverwriteAllowed $script:modelParameterEditorState)){Save-AtaraxiaModelParameters}
    $settingsPath=Get-KoboldCppSettingsPath (Get-AtaraxiaConfig) $RuntimeConfig.Text;$config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings
    $modelDirectory=[string]$settings.paths.model_directory;if(-not [IO.Path]::IsPathRooted($modelDirectory)){$modelDirectory=Join-Path (Split-Path -Parent $PSScriptRoot) $modelDirectory};$modelDirectory=[IO.Path]::GetFullPath($modelDirectory)
    $modelPath=[IO.Path]::GetFullPath([string]$selected.path)
    $settings.paths.model_file=Get-AtaraxiaModelRelativePath $modelDirectory $modelPath
    $presetPath=Get-AtaraxiaUserModelParameterPresetPath;$store=$script:guiJsonStore;$saveUserPresets={param($Value)Save-AtaraxiaUserModelParameterPresetData $presetPath $Value $store|Out-Null}.GetNewClosure();$saveSharedSettings={param($Value)Save-KoboldCppSettings $settingsPath $Value $store|Out-Null}.GetNewClosure()
    Save-AtaraxiaGuiModelParameterSettings $settings $saveUserPresets $saveSharedSettings|Out-Null
    $null=Set-AtaraxiaModelParameterEditorDirty $script:modelParameterEditorState $false
    Build-AtaraxiaModelParameterControls
}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'model_selector' 'selection_change' {if((Test-AtaraxiaModelParameterEditorChangeAllowed $script:modelParameterEditorState) -and $null -ne $ModelFileSelector.SelectedItem){try{Save-AtaraxiaSelectedModel}catch{Report-AtaraxiaGuiError $_ 'select_model'}}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'refresh_models' 'activate' {try{$null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $true;Refresh-AtaraxiaModelSelector}finally{$null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $false}}
$null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $true;try{Refresh-AtaraxiaModelSelector}catch{Report-AtaraxiaGuiError $_ 'refresh_models'}finally{$null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $false}
function Get-AtaraxiaModelParameterEditorValues {
    $values=[ordered]@{}
    foreach($definition in Get-AtaraxiaModelParameterDefinitions){$control=$script:modelParameterControls[$definition.key];if($definition.kind -eq 'string'){$raw=[string]$control.Text;if($definition.key -eq 'stop'){if([string]::IsNullOrWhiteSpace($raw)){$values[$definition.key]=@()}else{$values[$definition.key]=@($raw -split "`r?`n"|Where-Object{$_ -ne ''})}}else{$values[$definition.key]=$raw}}else{$inputResult=Get-AtaraxiaModelParameterInputResult $definition.key $control.Text;if(-not $inputResult.valid){throw $inputResult.error};$values[$definition.key]=$inputResult.value}}
    return $values
}
function Save-AtaraxiaModelParameters {
    $settingsPath=Get-KoboldCppSettingsPath (Get-AtaraxiaConfig) $RuntimeConfig.Text
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings
    $presetId=[string]$script:modelParameterEditorState.active_preset_id;if([string]::IsNullOrWhiteSpace($presetId)){$presetId=[string]$settings.active_parameter_preset_id}
    $values=Get-AtaraxiaModelParameterEditorValues
    Save-AtaraxiaModelParameterPresetValues $settings $presetId $values|Out-Null
    $presetPath=Get-AtaraxiaUserModelParameterPresetPath;$store=$script:guiJsonStore;$saveUserPresets={param($Value)Save-AtaraxiaUserModelParameterPresetData $presetPath $Value $store|Out-Null}.GetNewClosure();$saveSharedSettings={param($Value)Save-KoboldCppSettings $settingsPath $Value $store|Out-Null}.GetNewClosure()
    Save-AtaraxiaGuiModelParameterSettings $settings $saveUserPresets $saveSharedSettings|Out-Null
    $config|Add-Member -NotePropertyName koboldcpp_base_settings -NotePropertyValue $settings -Force
    $config|Add-Member -NotePropertyName override -NotePropertyValue $settings.request_parameters -Force
    $script:modelParameterValues=$values
    Sync-AtaraxiaModelParameterPresetSelector $settings
    $null=Set-AtaraxiaModelParameterEditorDirty $script:modelParameterEditorState $false
}
function Build-AtaraxiaModelParameterControls {
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings;$ThinkingModeToggle.IsChecked=[bool]$config.thinking_enabled;$values=Get-AtaraxiaModelParameterValues $settings;Sync-AtaraxiaModelParameterPresetSelector $settings
    $getText={param($Key)Get-AppText $Key}.GetNewClosure()
    $editorState=$script:modelParameterEditorState
    $canOverwrite=Test-AtaraxiaModelParameterEditorOverwriteAllowed $editorState
    $onSaveAction={if(-not $canOverwrite){return};try{Save-AtaraxiaModelParameters}catch{Report-AtaraxiaGuiError $_ 'save_model_parameters'}}.GetNewClosure()
    $editorHandlers=New-AtaraxiaModelParameterEditorHandlers $editorState $onSaveAction
    $onDirty=$editorHandlers.on_dirty;$onSave=$editorHandlers.on_save
    $getInputResult=${function:Get-AtaraxiaModelParameterInputResult};$getStepValue=${function:Get-AtaraxiaModelParameterStepValue}
    $script:modelParameterControls=New-AtaraxiaWpfModelParameterControls -Panel $ParameterPanel -Definitions @(Get-AtaraxiaModelParameterDefinitions) -Values $values -Port $script:guiViewPort -Owner $window -GetText $getText -OnDirty $onDirty -OnSave $onSave -GetInputResult $getInputResult -GetStepValue $getStepValue
}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'thinking_mode' 'activate' {try{$settingsPath=Get-KoboldCppSettingsPath (Get-AtaraxiaConfig) $RuntimeConfig.Text;$config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings;$settings.thinking_enabled=[bool]$ThinkingModeToggle.IsChecked;Save-KoboldCppSettings $settingsPath $settings $script:guiJsonStore;$config|Add-Member -NotePropertyName thinking_enabled -NotePropertyValue ([bool]$settings.thinking_enabled) -Force}catch{Report-AtaraxiaGuiError $_ 'save_thinking_mode'}}
function Reload-AtaraxiaCurrentModelParameterPreset {
    $null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $true
    try{Build-AtaraxiaModelParameterControls;$null=Set-AtaraxiaModelParameterEditorDirty $script:modelParameterEditorState $false}
    finally{$null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $false}
}
function Save-AtaraxiaModelParameterPresetAs {
    $values=$null;if($script:modelParameterEditorState.dirty){$values=Get-AtaraxiaModelParameterEditorValues}
    $name=Show-AtaraxiaInputDialog (Get-AppText 'gui_parameter_preset_name_title') '' (Get-AppText 'gui_parameter_preset_name_message');if($null -eq $name){return};$name=([string]$name).Trim();if([string]::IsNullOrWhiteSpace($name)){return}
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings
    if($null -ne $values){if(Test-AtaraxiaModelParameterEditorOverwriteAllowed $script:modelParameterEditorState){Save-AtaraxiaModelParameters;$config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings}else{foreach($key in $values.Keys){$settings.request_parameters|Add-Member -NotePropertyName ([string]$key) -NotePropertyValue $values[$key] -Force}}}
    $preset=New-AtaraxiaModelParameterPreset $settings $name ([guid]::NewGuid().ToString('N'));Save-AtaraxiaModelParameterPresetSettings $settings;$null=Set-AtaraxiaModelParameterEditorPreset $script:modelParameterEditorState ([string]$preset.id);Build-AtaraxiaModelParameterControls
    $null=Set-AtaraxiaModelParameterEditorDirty $script:modelParameterEditorState $false
}
function Rename-AtaraxiaCurrentModelParameterPreset {
    if($script:modelParameterEditorState.dirty -and (Test-AtaraxiaModelParameterEditorOverwriteAllowed $script:modelParameterEditorState)){Save-AtaraxiaModelParameters}
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings;$id=[string]$settings.active_parameter_preset_id;$current=Get-AtaraxiaModelParameterPreset $settings $id
    $name=Show-AtaraxiaInputDialog (Get-AppText 'gui_parameter_preset_name_title') ([string]$current.name) (Get-AppText 'gui_parameter_preset_name_message');if($null -eq $name){return}
    Rename-AtaraxiaModelParameterPreset $settings $id ([string]$name)|Out-Null;Save-AtaraxiaModelParameterPresetSettings $settings;Build-AtaraxiaModelParameterControls
}
function Remove-AtaraxiaCurrentModelParameterPreset {
    if(-not(Test-AtaraxiaModelParameterEditorOverwriteAllowed $script:modelParameterEditorState)){return};if($script:modelParameterEditorState.dirty){Save-AtaraxiaModelParameters}
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings;$id=[string]$settings.active_parameter_preset_id;$preset=Get-AtaraxiaModelParameterPreset $settings $id
    if([string]$preset.origin -ne 'builtin' -and @($settings.parameter_presets|Where-Object{[string]$_.origin -eq 'user'}).Count -le 1 -and @($settings.parameter_presets|Where-Object{[string]$_.origin -eq 'builtin'}).Count -eq 0){$null=Show-AtaraxiaMessageDialog (Get-AppText 'gui_parameter_preset_last_error') (Get-AppText 'gui_parameter_preset_delete_title') 'warning';return}
    $confirm=Show-AtaraxiaMessageDialog (Get-AppText 'gui_parameter_preset_delete_confirm' @([string]$preset.name)) (Get-AppText 'gui_parameter_preset_delete_title') 'warning' $true (Get-AppText 'gui_delete_action') (Get-AppText 'gui_cancel');if(-not $confirm){return}
    Remove-AtaraxiaModelParameterPreset $settings $id|Out-Null;Save-AtaraxiaModelParameterPresetSettings $settings;$null=Set-AtaraxiaModelParameterEditorPreset $script:modelParameterEditorState ([string]$settings.active_parameter_preset_id);Build-AtaraxiaModelParameterControls
}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'parameter_presets' 'selection_change' {if(-not(Test-AtaraxiaModelParameterEditorChangeAllowed $script:modelParameterEditorState) -or [string]::IsNullOrWhiteSpace([string]$ParameterPresetSelector.SelectedValue) -or [string]$ParameterPresetSelector.SelectedValue -ceq [string]$script:modelParameterEditorState.active_preset_id){return};try{if($script:modelParameterEditorState.dirty -and (Test-AtaraxiaModelParameterEditorOverwriteAllowed $script:modelParameterEditorState)){Save-AtaraxiaModelParameters};$config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings;Select-AtaraxiaModelParameterPreset $settings ([string]$ParameterPresetSelector.SelectedValue)|Out-Null;Save-AtaraxiaModelParameterPresetSettings $settings;$null=Set-AtaraxiaModelParameterEditorPreset $script:modelParameterEditorState ([string]$settings.active_parameter_preset_id);Build-AtaraxiaModelParameterControls}catch{Report-AtaraxiaGuiError $_ 'select_parameter_preset';try{$config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;Sync-AtaraxiaModelParameterPresetSelector $config.koboldcpp_base_settings}catch{}}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'reload_parameter_preset' 'activate' {try{Reload-AtaraxiaCurrentModelParameterPreset}catch{Report-AtaraxiaGuiError $_ 'reload_parameter_preset'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'save_parameter_preset' 'activate' {try{Save-AtaraxiaModelParameters;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_parameter_preset_saved')}catch{Report-AtaraxiaGuiError $_ 'save_parameter_preset'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'save_as_parameter_preset' 'activate' {try{Save-AtaraxiaModelParameterPresetAs}catch{Report-AtaraxiaGuiError $_ 'create_parameter_preset'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'rename_parameter_preset' 'activate' {try{Rename-AtaraxiaCurrentModelParameterPreset}catch{Report-AtaraxiaGuiError $_ 'rename_parameter_preset'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'delete_parameter_preset' 'activate' {try{Remove-AtaraxiaCurrentModelParameterPreset}catch{Report-AtaraxiaGuiError $_ 'delete_parameter_preset'}}
function Get-ProjectsRoot { Join-Path $projectRoot 'projects' }
function Get-TaskDirectory { $settings=Get-AtaraxiaConfig; Join-Path (Get-ProjectsRoot) ([string]$settings.project_name) }
function Get-ActiveProjectPath { Join-Path (Get-ProjectsRoot) ([string](Get-AtaraxiaConfig).project_name) }
function Reset-LoadedTask {
    $script:guiScreenState=Reset-AtaraxiaGuiScreenTask $script:guiScreenState;$TaskName.Text='';$Workspace.Text='';$Goal.Text='';$Conversation.ItemsSource=@()
    Invoke-AtaraxiaGuiViewOperation $script:guiViewPort scroll_to_top 'conversation_scroll';Update-AtaraxiaScrollToLatestButton
}
function Assert-ProjectManagerIdle {
    if($script:guiProcessState.phase -eq 'running' -or $null -ne $script:process){throw (Get-AppText 'gui_project_busy')}
}
function Show-ProjectNameDialog([string]$Title,[string]$InitialValue='',[string]$Hint='') {
    $value=Show-AtaraxiaProjectNameDialog $Title $InitialValue $Hint
    if($null -eq $value){return ''};return ([string]$value).Trim()
}
function Show-CommonPromptDialog([string]$Title,[string]$InitialValue) { return Show-AtaraxiaCommonPromptDialog $Title $InitialValue }
function Load-AtaraxiaTask([string]$Path) {
    if(-not(Test-AtaraxiaStoreFile $Path $script:guiJsonFileStore)){throw "Task file was not found: $Path"}
    $sessionDirectory=Split-Path -Parent $Path;$metadataPath=Join-Path $sessionDirectory 'session.json';$conversationPath=Join-Path $sessionDirectory 'conversation.json';$journalPath=Join-Path $sessionDirectory 'request-transaction.json'
    $null=Resolve-AtaraxiaGuiRequestTransaction $Path $metadataPath $conversationPath $journalPath $script:guiRequestPersistence
    $task=Read-AtaraxiaGuiJsonFile $Path
    if($null -eq $task.PSObject.Properties['workflow'] -or $null -eq $task.PSObject.Properties['roles']){throw 'The selected file is not an Ataraxia task.'}
    $null=Set-AtaraxiaGuiScreenTask $script:guiScreenState $Path
    $TaskName.Text=[string]$task.name;$Workspace.Text=[string]$task.working_directory;$Goal.Text=[string]$task.goal
    Refresh-AtaraxiaConversation
    $RunTask.IsEnabled=$true
    Set-AtaraxiaGuiStatusText (Get-AppText 'gui_ready')
}

function Save-AtaraxiaTask {
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){throw 'No session task is loaded.'}
    $task=Read-AtaraxiaGuiJsonFile $script:guiScreenState.task_path
    $task.goal=[string]$Goal.Text;$task.working_directory=[string]$Workspace.Text
    Write-AtaraxiaJsonStoreFile $script:guiScreenState.task_path $task $script:guiJsonStore 100
}

function Refresh-AtaraxiaConversation {
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){$Conversation.ItemsSource=@();Update-AtaraxiaScrollToLatestButton;return}
    $taskDirectory=Split-Path -Parent $script:guiScreenState.task_path;$conversationPath=Join-Path $taskDirectory 'conversation.json';$statePath=Join-Path $taskDirectory 'state.json'
    $conversationData=Get-AtaraxiaConversation $conversationPath
    $state=if(Test-AtaraxiaStoreFile $statePath $script:guiJsonFileStore){Read-AtaraxiaGuiJsonFile $statePath 2097152}else{[pscustomobject]@{history=@()}}
    if($null -eq $state.PSObject.Properties['history']){$state|Add-Member -NotePropertyName history -NotePropertyValue @() -Force}
    $task=Read-AtaraxiaGuiJsonFile $script:guiScreenState.task_path
    $view=ConvertTo-AtaraxiaConversationView $conversationData $state (Get-AtaraxiaRoleIconGeometry (Join-Path $projectRoot 'assets/role-icons')) $task
    Write-AtaraxiaGuiWorkflowDebug 'gui_conversation_refreshed' ([ordered]@{task_path=[IO.Path]::GetFullPath($script:guiScreenState.task_path);conversation_item_count=@($view).Count;history_count=@($state.history).Count})
    Set-AtaraxiaGuiViewItems $script:guiViewPort 'conversation' $view
    Wire-AtaraxiaRequestCopyMenus
    Schedule-AtaraxiaGuiViewCallback $script:guiViewPort 'normal' { Register-AtaraxiaWpfSmoothExpanders $Conversation $script:guiViewPort $script:wpfSmoothExpanderRegistry; Invoke-AtaraxiaGuiViewOperation $script:guiViewPort scroll_to_end 'conversation_scroll';Update-AtaraxiaScrollToLatestButton }
}

function Update-AtaraxiaScrollToLatestButton {
    if($null -eq $ConversationScrollViewer -or $null -eq $ScrollToLatest){return}
    Invoke-AtaraxiaGuiViewOperation $script:guiViewPort sync_scroll_to_latest_visibility 'scroll_latest' 'conversation_scroll'
}

function Wire-AtaraxiaRequestCopyMenus {
    $onAction={param($Action,$EntryIndex,$Body)Invoke-AtaraxiaConversationQueryAction ([string]$Action) ([int]$EntryIndex) ([string]$Body)}.GetNewClosure()
    $onError={param($Failure)Report-AtaraxiaGuiError $Failure 'register_conversation_query_menus'}.GetNewClosure()
    $registration=New-AtaraxiaWpfConversationQueryMenuRegistrationCallback $Conversation $script:guiViewPort $script:guiLocalizedPresentation.menu_labels.copy_request $script:guiLocalizedPresentation.menu_labels.edit_request $onAction $onError
    Schedule-AtaraxiaGuiViewCallback $script:guiViewPort 'layout_idle' $registration
}

function Invoke-AtaraxiaConversationQueryAction([string]$Action,[int]$EntryIndex,[string]$Body) {
    switch($Action){
        'copy_query' {Set-AtaraxiaGuiClipboardText $script:guiViewPort $Body}
        'edit_query' {
            Assert-ProjectManagerIdle
            $edited=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_edit_request_title') $Body (Get-AppText 'gui_edit_request_message')
            if($null -eq $edited){return}
            if([string]::IsNullOrWhiteSpace([string]$edited)){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_request_required');return}
            $conversationPath=Join-Path (Split-Path -Parent $script:guiScreenState.task_path) 'conversation.json'
            $null=Update-AtaraxiaConversationUserQuery $conversationPath $EntryIndex ([string]$edited) $script:guiConversationStore
            Refresh-AtaraxiaConversation
            Set-AtaraxiaGuiStatusText (Get-AppText 'gui_request_edited')
        }
        default {throw "Unsupported conversation query action: $Action"}
    }
}

function Refresh-ProjectSessionTree {
    if($null -eq $ProjectTreePanel){return}
    $drawerViewPort=$script:guiViewPort
    $config=Get-AtaraxiaConfig;$active=[string]$config.project_name;$maximum=5
    $guiProperty=$config.PSObject.Properties['gui']
    if($null -ne $guiProperty -and $null -ne $guiProperty.Value.PSObject.Properties['recent_sessions_max']){$maximum=[int]$guiProperty.Value.recent_sessions_max}
    if($maximum -lt 0){$maximum=0}
    $viewModel=Get-AtaraxiaGuiProjectSessionOverview (New-AtaraxiaGuiProjectSessionAdapters) (Get-ProjectsRoot) $active $maximum
    $getText={param($Key)Get-AppText $Key}.GetNewClosure()
    $setIcon={param($Path,$IconName)if(-not [string]::IsNullOrWhiteSpace([string]$IconName)){Set-AtaraxiaWpfPathIcon $Path $projectRoot $IconName};Set-AtaraxiaWpfPathForeground $Path}.GetNewClosure()
    $onAction={
        param($Action,$Value)
        try {
            switch([string]$Action){
                'new_session'{Begin-AtaraxiaNewSessionScreen ([string]$Value)}
                'rename_project'{Rename-AtaraxiaProjectFromGui ([string]$Value)}
                'delete_project'{Remove-AtaraxiaGuiProjectFromDrawer ([string]$Value)}
                'edit_project_prompt'{Edit-AtaraxiaCommonPrompt 'project' (Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string]$Value))}
                'edit_session_prompt'{Edit-AtaraxiaCommonPrompt 'session' ([string]$Value.session.path)}
                'select_session'{Select-AtaraxiaDrawerSession ([string]$Value.project_name) $Value.session}
                'rename_session'{Invoke-AtaraxiaGuiSessionRename $Value.session}
                'copy_session_id'{Set-AtaraxiaGuiClipboardText $drawerViewPort ([string]$Value.session.id)}
                'delete_session'{Remove-AtaraxiaGuiSessionFromDrawer ([string]$Value.project_name) $Value.session}
                default{throw "Unknown project drawer action: $Action"}
            }
        } catch {Report-AtaraxiaGuiError $_ 'project_drawer_action'}
    }.GetNewClosure()
    Set-AtaraxiaWpfProjectDrawer -Owner $window -ViewModel $viewModel -ExpandedState $script:guiScreenState.project_tree_expanded -RecentSessionsExpanded $script:guiScreenState.recent_sessions_expanded -ActiveProjectName $active -SmoothExpanderRegistry $script:wpfSmoothExpanderRegistry -Port $drawerViewPort -GetText $getText -SetIcon $setIcon -OnAction $onAction -ProjectTreePanel $ProjectTreePanel -RecentSessionsPanel $RecentSessionsPanel -RecentSessionsExpander $RecentSessionsExpander -ProjectGroupTitle $ProjectGroupTitle -RecentSessionsTitle $RecentSessionsTitle
}
function New-AtaraxiaGuiSession([string]$ProjectName) {
    $config=Get-AtaraxiaConfig;$contracts=Import-RoleContracts $config $RuntimeConfig.Text;$dependencies=New-AtaraxiaGuiProjectSessionAdapters
    return New-AtaraxiaGuiSessionForProject $dependencies (Get-ProjectsRoot) $ProjectName ([string]$config.project_name) $contracts 'New session'
}

function Materialize-AtaraxiaPendingSession([string]$FirstPrompt) {
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.pending_session_project)){return $null}
    $created=New-AtaraxiaGuiSession $script:guiScreenState.pending_session_project;$script:guiScreenState.pending_session_project=''
    $session=$created.session;Load-AtaraxiaTask $created.task_path
    return $session
}

function Select-AtaraxiaDrawerSession([string]$ProjectName,[object]$Session) {
    Assert-ProjectManagerIdle;$projectPath=Get-AtaraxiaProjectPath (Get-ProjectsRoot) $ProjectName
    $configPath=[IO.Path]::GetFullPath($RuntimeConfig.Text);$projectsRoot=Get-ProjectsRoot
    $readMetadata={param($Path)Read-AtaraxiaGuiJsonFile $Path}.GetNewClosure()
    $activateProject={param($Name)$null=Set-AtaraxiaActiveProject $configPath $projectsRoot $Name $script:guiSessionStore}.GetNewClosure()
    $selection=Open-AtaraxiaGuiProjectSession $projectPath ([string]$Session.path) ([string](Get-AtaraxiaConfig).project_name) $readMetadata $activateProject
    Load-AtaraxiaTask $selection.task_path;Refresh-ProjectSessionTree
}

function Begin-AtaraxiaNewSessionScreen([string]$ProjectName) {
    Assert-ProjectManagerIdle;$config=Get-AtaraxiaConfig;$null=Prepare-AtaraxiaGuiProject (New-AtaraxiaGuiProjectSessionAdapters) (Get-ProjectsRoot) $ProjectName ([string]$config.project_name)
    Reset-LoadedTask;$script:guiScreenState.pending_session_project=$ProjectName;$TaskName.Text=$ProjectName;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'goal';$RunTask.IsEnabled=$true
    Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_new_session_for_project' @($ProjectName))
}

function Invoke-AtaraxiaGuiSessionRename([object]$Session) {
    if($null -eq $Session){return};Assert-ProjectManagerIdle
    $title=Show-ProjectNameDialog (Get-AppText 'gui_rename_session') ([string]$session.title);if([string]::IsNullOrWhiteSpace($title)){return}
    $null=Rename-AtaraxiaGuiSession (New-AtaraxiaGuiProjectSessionAdapters) ([string]$session.path) $title 'user';Refresh-ProjectSessionTree
}

function Remove-AtaraxiaGuiSessionFromDrawer([string]$ProjectName,[object]$Session) {
    if($null -eq $Session -or [string]::IsNullOrWhiteSpace($ProjectName)){return};Assert-ProjectManagerIdle
    $confirm=Show-AtaraxiaMessageDialog (Get-AppText 'gui_delete_session_confirm' @([string]$Session.title)) (Get-AppText 'gui_delete_session_title') 'warning' $true (Get-AppText 'gui_delete_action') (Get-AppText 'gui_cancel');if(-not $confirm){return}
    $projectPath=Get-AtaraxiaProjectPath (Get-ProjectsRoot) $ProjectName;$sessionPath=[IO.Path]::GetFullPath([string]$Session.path);$activeTaskDirectory=if(-not [string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path))}else{''}
    $null=Remove-AtaraxiaGuiSession (New-AtaraxiaGuiProjectSessionAdapters) $projectPath $sessionPath
    if($activeTaskDirectory -ieq $sessionPath){Reset-LoadedTask}
    Refresh-ProjectSessionTree
}

function Remove-AtaraxiaGuiProjectFromDrawer([string]$ProjectName) {
    if([string]::IsNullOrWhiteSpace($ProjectName)){return};Assert-ProjectManagerIdle
    $confirm=Show-AtaraxiaMessageDialog (Get-AppText 'gui_delete_project_confirm' @($ProjectName)) (Get-AppText 'gui_delete_project_title') 'warning' $true (Get-AppText 'gui_delete_action') (Get-AppText 'gui_cancel');if(-not $confirm){return}
    $root=Get-ProjectsRoot;$projectPath=Get-AtaraxiaProjectPath $root $ProjectName
    $taskPath=[string]$script:guiScreenState.task_path;$activeProject=[string](Get-AtaraxiaConfig).project_name
    $removeProject={param($ProjectsRoot,$Name)$path=Get-AtaraxiaProjectPath $ProjectsRoot $Name;if(-not [IO.Directory]::Exists($path)){throw "Project directory was not found: $path"};$item=Get-Item -LiteralPath $path -Force -ErrorAction Stop;if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "Project removal refuses to recurse through a reparse point: $path"};foreach($child in Get-ChildItem -LiteralPath $path -Force -Recurse -ErrorAction Stop){if(($child.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "Project removal refuses to recurse through a reparse point: $($child.FullName)"}};[IO.Directory]::Delete($path,$true)}.GetNewClosure()
    $dependencies=New-AtaraxiaGuiProjectSessionAdapters;$dependencies.remove_project=$removeProject
    $null=Remove-AtaraxiaGuiProject $dependencies $root $ProjectName
    if($activeProject -ieq $ProjectName -or (-not [string]::IsNullOrWhiteSpace($taskPath) -and $taskPath.StartsWith($projectPath+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase))){Reset-LoadedTask}
    Refresh-ProjectSessionTree
}

function Stop-AtaraxiaRun {
    if($script:guiProcessState.phase -ne 'running' -or $null -eq $script:process){return}
    Write-AtaraxiaGuiWorkflowDebug 'gui_agent_stop_requested' ([ordered]@{task_path=$script:guiScreenState.task_path;process_id=$script:process.Id})
    try{$null=Stop-AtaraxiaGuiChildProcess $script:process 5000}catch{}
    $script:process=$null
    $script:guiProcessState=Stop-AtaraxiaGuiProcessState $script:guiProcessState
    $outputPaths=New-AtaraxiaGuiProcessOutputPaths;$hostPath=(Get-Process -Id $PID).Path;$runner=Join-Path $PSScriptRoot 'Invoke-Agent.ps1';$rollbackRequest=New-AtaraxiaGuiRollbackLaunchRequest $hostPath $runner $script:guiScreenState.task_path ([IO.Path]::GetFullPath($RuntimeConfig.Text)) $projectRoot $outputPaths.stdout ($outputPaths.stdout+'.err')
    if($rollbackRequest.required){
        try{$rollback=Invoke-AtaraxiaGuiChildProcess $rollbackRequest;if($rollback.exit_code -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_stop_restored')}else{$message=(Read-AtaraxiaGuiProcessOutput $rollbackRequest.stdout_path $rollbackRequest.stderr_path 0).error_text;if([string]::IsNullOrWhiteSpace($message)){$message='Rollback failed.'};Set-AtaraxiaGuiStatusText $message}}finally{Remove-AtaraxiaGuiProcessOutputFiles $rollbackRequest.stdout_path $rollbackRequest.stderr_path}
    }
    $Progress.IsIndeterminate=$false;Set-RunTaskIcon $false;$RunTask.IsEnabled=$true
    Remove-AtaraxiaGuiProcessOutputFiles $script:processStdout $script:processStderr
    if(-not [string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){Refresh-AtaraxiaConversation}
}

function Finish-AtaraxiaProcess {
    if($script:guiProcessState.phase -ne 'running' -or $null -eq $script:process){return};$processStatus=Get-AtaraxiaGuiChildProcessStatus $script:process;if(-not $processStatus.has_exited){return}
    $exitCode=$processStatus.exit_code;$finalOutput=Read-AtaraxiaGuiProcessOutput $script:processStdout $script:processStderr 0;$processError=[string]$finalOutput.error_text;Write-AtaraxiaGuiWorkflowDebug 'gui_agent_process_exited' ([ordered]@{exit_code=$exitCode;has_error_output=(-not [string]::IsNullOrWhiteSpace($processError));task_path=$script:guiScreenState.task_path;stdout_path=$script:processStdout;stderr_path=$script:processStderr});$completion=Complete-AtaraxiaGuiProcess $script:guiProcessState $exitCode $script:guiScreenState.task_path $processError;$script:guiProcessState=$completion.state;Close-AtaraxiaGuiChildProcess $script:process;$script:process=$null;$Progress.IsIndeterminate=$false;Set-RunTaskIcon $false
    Remove-AtaraxiaGuiProcessOutputFiles $script:processStdout $script:processStderr
    $message=if($completion.presentation.kind -eq 'ready'){Get-AppText 'gui_ready'}else{$completion.presentation.text};Set-AtaraxiaGuiStatusText $message
    Update-KoboldConnectionIndicator 'workflow_finished'
    if($completion.refresh_session){try{Refresh-ProjectSessionTree;Refresh-AtaraxiaConversation}catch{Report-AtaraxiaGuiError $_ 'refresh_session'}}
    $RunTask.IsEnabled=$true
    if($script:pendingNewProjectDialog){$script:pendingNewProjectDialog=$false;try{New-AtaraxiaProjectFromGui}catch{Report-AtaraxiaGuiError $_ 'new_project'}}
}

function Start-AtaraxiaProcess {
    param([string]$Request,[switch]$ReplaceLatest)
    Write-AtaraxiaGuiWorkflowDebug 'gui_request_received' ([ordered]@{request_length=([string]$Request).Length;goal_length=([string]$Goal.Text).Length;replace_latest=[bool]$ReplaceLatest;process_phase=[string]$script:guiProcessState.phase;task_path=[string]$script:guiScreenState.task_path;pending_project=[string]$script:guiScreenState.pending_session_project})
    if($script:guiProcessState.phase -eq 'running' -or $null -ne $script:process){Write-AtaraxiaGuiWorkflowDebug 'gui_request_rejected_process_active' ([ordered]@{process_phase=[string]$script:guiProcessState.phase});return};$cleanRequest=$Request.Trim();if([string]::IsNullOrWhiteSpace($cleanRequest) -or [string]::IsNullOrWhiteSpace($Goal.Text)){Write-AtaraxiaGuiWorkflowDebug 'gui_request_rejected_empty' ([ordered]@{request_length=$cleanRequest.Length;goal_length=([string]$Goal.Text).Length});return}
    Assert-AgentPlainText $cleanRequest 'User query' -MaximumLength 100000 -AllowMultiline
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -and [string]::IsNullOrWhiteSpace($script:guiScreenState.pending_session_project)){$script:guiScreenState.pending_session_project=[string](Get-AtaraxiaConfig).project_name}
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -and -not [string]::IsNullOrWhiteSpace($script:guiScreenState.pending_session_project)){$null=Materialize-AtaraxiaPendingSession $cleanRequest}
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){throw 'Select or create a project before sending a query.'}
    $sessionDirectory=Split-Path -Parent $script:guiScreenState.task_path;$conversationPath=Join-Path $sessionDirectory 'conversation.json';$metadataPath=Join-Path $sessionDirectory 'session.json';$journalPath=Join-Path $sessionDirectory 'request-transaction.json'
    $null=Save-AtaraxiaGuiRequestTransaction $script:guiScreenState.task_path $metadataPath $conversationPath $journalPath $cleanRequest $script:guiRequestPersistence -ReplaceLatest:$ReplaceLatest
    Write-AtaraxiaGuiWorkflowDebug 'gui_request_saved' ([ordered]@{task_path=$script:guiScreenState.task_path;request_length=$cleanRequest.Length;replace_latest=[bool]$ReplaceLatest})
    $script:guiScreenState.editing=$false;$Goal.Clear();Refresh-AtaraxiaConversation;Refresh-ProjectSessionTree
    $runner=Join-Path $PSScriptRoot 'Invoke-Agent.ps1';$hostPath=(Get-Process -Id $PID).Path;$outputPaths=New-AtaraxiaGuiProcessOutputPaths;$script:processStdout=$outputPaths.stdout;$script:processStderr=$outputPaths.stderr
    $launchRequest=New-AtaraxiaGuiAgentLaunchRequest $hostPath $runner $script:guiScreenState.task_path ([IO.Path]::GetFullPath($RuntimeConfig.Text)) $projectRoot $script:processStdout $script:processStderr $script:workflowDebugLogPath
    $script:process=Start-AtaraxiaGuiChildProcess $launchRequest
    Write-AtaraxiaGuiWorkflowDebug 'gui_agent_process_started' ([ordered]@{process_id=$script:process.Id;host_executable=$hostPath;task_path=$script:guiScreenState.task_path;stdout_path=$script:processStdout;stderr_path=$script:processStderr;debug_log_path=$script:workflowDebugLogPath})
    $script:guiProcessState=Start-AtaraxiaGuiProcessState $script:guiProcessState
    Set-AtaraxiaGuiStatusText (Get-AppText 'gui_running_workflow');$Progress.IsIndeterminate=$true;Set-RunTaskIcon $true;$RunTask.IsEnabled=$true
}

function Receive-AtaraxiaProcessOutput {
    if($script:guiProcessState.phase -ne 'running' -or $null -eq $script:process){return}
    $reader={param($Stdout,$Stderr,$StartIndex)Read-AtaraxiaGuiProcessOutput $Stdout $Stderr $StartIndex}.GetNewClosure();$poll=Invoke-AtaraxiaGuiProcessPoll $script:guiProcessState $script:processStdout $script:processStderr $reader;$script:guiProcessState=$poll.state
    if($poll.conversation_updated -or $poll.presentation.kind -eq 'error' -or $poll.presentation.kind -eq 'role'){Write-AtaraxiaGuiWorkflowDebug 'gui_agent_output_observed' ([ordered]@{presentation_kind=[string]$poll.presentation.kind;role=[string]$poll.presentation.role;conversation_updated=[bool]$poll.conversation_updated;output_line_count=$poll.state.output_line_count})}
    if($poll.presentation.kind -eq 'role'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_running_role' @((Get-AtaraxiaRoleLabel $poll.presentation.role)))}elseif($poll.presentation.kind -eq 'error'){Set-AtaraxiaGuiStatusText $poll.presentation.text}
    if($poll.conversation_updated -and -not [string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){try{Refresh-AtaraxiaConversation}catch{Report-AtaraxiaGuiError $_ 'refresh_conversation'}}
    Finish-AtaraxiaProcess
}

function Edit-AtaraxiaCommonPrompt([ValidateSet('project','session')][string]$Scope,[string]$Path) {
    Assert-ProjectManagerIdle;if([string]::IsNullOrWhiteSpace($Path)){return}
    $initial='';$title=Get-AppText $(if($Scope -eq 'project'){'gui_project_prompt'}else{'gui_session_prompt'});$metadata=Join-Path $Path $(if($Scope -eq 'project'){'project.json'}else{'session.json'})
    if(Test-AtaraxiaStoreFile $metadata $script:guiJsonFileStore){$value=(Read-AtaraxiaGuiJsonFile $metadata).PSObject.Properties['common_prompt'];if($null -ne $value){$initial=[string]$value.Value}}
    $text=Show-CommonPromptDialog $title $initial;if($null -eq $text){return}
    Save-AtaraxiaCommonPrompt $Scope $Path $text
}

function Save-AtaraxiaCommonPrompt([ValidateSet('project','session')][string]$Scope,[string]$Path,[string]$Text) {
    if($Scope -eq 'project'){Set-AtaraxiaProjectCommonPrompt $Path $Text $script:guiSessionStore}else{Set-AtaraxiaSessionCommonPrompt $Path $Text $script:guiSessionStore}
}

function New-AtaraxiaProjectFromGui {
    Assert-ProjectManagerIdle;$name=Show-ProjectNameDialog (Get-AppText 'gui_new_project') '' (Get-AppText 'gui_project_name_hint');if([string]::IsNullOrWhiteSpace($name)){return}
    $null=Prepare-AtaraxiaGuiProject (New-AtaraxiaGuiProjectSessionAdapters) (Get-ProjectsRoot) $name ([string](Get-AtaraxiaConfig).project_name);Reset-LoadedTask;Refresh-ProjectSessionTree
}
function Request-AtaraxiaNewProjectDialog {
    if($script:guiProcessState.phase -eq 'running' -or $null -ne $script:process){$script:pendingNewProjectDialog=$true;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_project_dialog_queued');return}
    New-AtaraxiaProjectFromGui
}
function Rename-AtaraxiaProjectFromGui([string]$ProjectName) {
    Assert-ProjectManagerIdle;$old=$ProjectName;if([string]::IsNullOrWhiteSpace($old)){return};$name=Show-ProjectNameDialog (Get-AppText 'gui_rename_project') $old;if([string]::IsNullOrWhiteSpace($name) -or $name -ceq $old){return}
    $config=Get-AtaraxiaConfig;$result=Rename-AtaraxiaGuiProject (New-AtaraxiaGuiProjectSessionAdapters) (Get-ProjectsRoot) $old $name ([string]$config.project_name);if($result.active_project_changed){Reset-LoadedTask};Refresh-ProjectSessionTree
}

function Wire-AtaraxiaEvents {
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'recent_sessions_group' 'expanded_change' {param($expanded)$script:guiScreenState.recent_sessions_expanded=[bool]$expanded}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'new_project' 'activate' {try{Request-AtaraxiaNewProjectDialog}catch{Report-AtaraxiaGuiError $_ 'new_project'}}
    $SettingsToggle.ToolTip=Get-AppText 'gui_task_settings';$CloseSettings.ToolTip=Get-AppText 'gui_close_settings';$SettingsTitle.Text=Get-AppText 'gui_task_settings'
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'settings_toggle' 'activate' {
        Invoke-AtaraxiaGuiNavigation 'open_settings'
        if(-not $script:modelParameterEditorState.initialized){
            $null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $true
            try {
                Initialize-AtaraxiaModelParameterEditor
                $null=Set-AtaraxiaModelParameterEditorInitialized $script:modelParameterEditorState $true
            } catch { Report-AtaraxiaGuiError $_ 'initialize_model_editor' }
            finally { $null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $false }
            try { Refresh-AtaraxiaModelSelector }
            catch { Report-AtaraxiaGuiError $_ 'refresh_models_on_settings' }
        }
    }
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'close_settings' 'activate' {Invoke-AtaraxiaGuiNavigation 'close_settings'}
    $runTaskAction={param($Origin)Write-AtaraxiaGuiWorkflowDebug 'gui_run_action_invoked' ([ordered]@{origin=[string]$Origin;process_phase=[string]$script:guiProcessState.phase;request_length=([string]$Goal.Text).Length});try{if($script:guiProcessState.phase -eq 'running'){Stop-AtaraxiaRun}else{$replace=$script:guiScreenState.editing;Start-AtaraxiaProcess ([string]$Goal.Text) -ReplaceLatest:$replace}}catch{Write-AtaraxiaGuiWorkflowDebug 'gui_run_action_failed' ([ordered]@{origin=[string]$Origin;exception_type=$_.Exception.GetType().FullName;exception=$_.Exception.Message});Report-AtaraxiaGuiError $_ 'run_task'}}.GetNewClosure()
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'run_task' 'activate' {& $runTaskAction 'button'}.GetNewClosure()
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'goal' 'submit' {& $runTaskAction 'enter'}.GetNewClosure()
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'scroll_latest' 'activate' {Invoke-AtaraxiaGuiViewOperation $script:guiViewPort scroll_to_end 'conversation_scroll'}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'conversation_scroll' 'scroll' {Update-AtaraxiaScrollToLatestButton}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'browse_config' 'activate' {$picked=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_runtime_config') -InitialDirectory (Split-Path -Parent $RuntimeConfig.Text) -Patterns @('*.json');if($picked){$RuntimeConfig.Text=[IO.Path]::GetFullPath($picked);Load-AtaraxiaThemePreference;Refresh-AtaraxiaModelSelector;Refresh-ProjectSessionTree}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'browse_task' 'activate' {$picked=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_open_task') -InitialDirectory (Get-TaskDirectory) -Patterns @('*.task.json');if($picked){try{Load-AtaraxiaTask $picked}catch{Report-AtaraxiaGuiError $_ 'open_task'}}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'browse_workspace' 'activate' {$picked=Show-AtaraxiaPathPicker -Owner $window -Kind folder -Title (Get-AppText 'gui_browse_folder') -InitialDirectory $Workspace.Text;if($picked){$Workspace.Text=$picked}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'kobold_toggle' 'activate' {Toggle-KoboldCppFromGui}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'main_window' 'close' {if($script:modelParameterEditorState.dirty -and (Test-AtaraxiaModelParameterEditorOverwriteAllowed $script:modelParameterEditorState)){try{Save-AtaraxiaModelParameters}catch{Report-AtaraxiaGuiError $_ 'save_settings_on_close'}};if($null -ne $script:process){Stop-AtaraxiaRun}}
    $guiInstanceForPolling=$script:guiInstance;$guiViewPortForPolling=$script:guiViewPort
    $pollTick={try{if(Test-AtaraxiaGuiActivationRequested $guiInstanceForPolling){Invoke-AtaraxiaGuiViewOperation $guiViewPortForPolling activate_window 'main_window'};Receive-AtaraxiaProcessOutput;Complete-KoboldCppAcquisitionIfFinished}catch{Report-AtaraxiaGuiError $_ 'gui_timer_tick'}}.GetNewClosure()
    $script:uiTimer=Start-AtaraxiaGuiViewTimer $script:guiViewPort 250 $pollTick
}

$minimumSplashMilliseconds=1100
if($null -ne $script:splashWindow){$remaining=[Math]::Max(0,$minimumSplashMilliseconds-[int]$script:splashShownAt.ElapsedMilliseconds);Wait-AtaraxiaGuiViewDelay $script:guiViewPort $remaining;$script:splashWindow.Close();$script:splashWindow=$null}
$unhandledExceptionLogState=[pscustomobject]@{logged=$false}
$recordUnhandledGuiException={param($Exception,[string]$Context)if($unhandledExceptionLogState.logged){return};$unhandledExceptionLogState.logged=$true;try{$result=Write-AtaraxiaGuiErrorLog $Exception $Context;if(-not $result.written){[Console]::Error.WriteLine('Ataraxia GUI unhandled exception log failed: '+$result.error)}}catch{[Console]::Error.WriteLine('Ataraxia GUI unhandled exception log failed: '+$_.Exception.ToString())}}.GetNewClosure()
$dispatcherUnhandledException={param($sender,$eventArgs)& $recordUnhandledGuiException $eventArgs.Exception 'dispatcher_unhandled'}.GetNewClosure()
$domainUnhandledException={param($sender,$eventArgs)if($eventArgs.IsTerminating){& $recordUnhandledGuiException $eventArgs.ExceptionObject 'process_unhandled'}}.GetNewClosure()
$dispatcherUnhandledExceptionRegistered=$false;$domainUnhandledExceptionRegistered=$false
try {
    $window.Dispatcher.Add_UnhandledException($dispatcherUnhandledException);$dispatcherUnhandledExceptionRegistered=$true
    [AppDomain]::CurrentDomain.Add_UnhandledException($domainUnhandledException);$domainUnhandledExceptionRegistered=$true
    Set-AtaraxiaLanguage ([string](Get-AtaraxiaConfig).interface_language)
    Load-AtaraxiaThemePreference
    try {
        Initialize-AtaraxiaModelParameterEditor
        $null=Set-AtaraxiaModelParameterEditorInitialized $script:modelParameterEditorState $true
    } catch { Report-AtaraxiaGuiError $_ 'initialize_model_editor' }
    Refresh-ProjectSessionTree
    Wire-AtaraxiaEvents
    if(-not [string]::IsNullOrWhiteSpace([string](Get-AtaraxiaConfig).project_name)){$activeProject=Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string](Get-AtaraxiaConfig).project_name);if(Test-AtaraxiaStorePath $activeProject 'Container' $script:guiJsonFileStore){$script:guiScreenState.pending_session_project=''}}
    try{Start-KoboldCppAcquisitionIfMissing}catch{Report-AtaraxiaGuiError $_ 'start_kobold_acquisition'}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'main_window' 'content_ready' { Register-AtaraxiaWpfSmoothExpanders $window $script:guiViewPort $script:wpfSmoothExpanderRegistry }.GetNewClosure()
    $null=$window.ShowDialog()
} catch {
    if($null -ne $script:splashWindow){$script:splashWindow.Close()}
    if(-not $unhandledExceptionLogState.logged){$startupError=$_;$startupLog=Write-AtaraxiaGuiErrorLog $startupError 'startup';if($startupLog.written){[Console]::Error.WriteLine('Ataraxia GUI error log: '+$startupLog.path)}else{[Console]::Error.WriteLine('Ataraxia GUI error log could not be written: '+$startupLog.error)}}
    throw
} finally {
    if($dispatcherUnhandledExceptionRegistered){$window.Dispatcher.Remove_UnhandledException($dispatcherUnhandledException)}
    if($domainUnhandledExceptionRegistered){[AppDomain]::CurrentDomain.Remove_UnhandledException($domainUnhandledException)}
    if($null -ne $script:uiTimer){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $script:uiTimer}
    Stop-KoboldCppOnGuiExit
    if($null -ne $script:process){$null=Stop-AtaraxiaGuiChildProcess $script:process 3000}
    if($null -ne $script:koboldSetupProcess){$null=Stop-AtaraxiaGuiChildProcess $script:koboldSetupProcess 3000}
    if($null -ne $script:guiInstance){Exit-AtaraxiaGuiInstance $script:guiInstance}
}
