[CmdletBinding()]
param(
    [string]$ConfigPath,
    [switch]$NoSplash,
    [switch]$StartupCheck,
    [switch]$StartupCheckFull
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($ConfigPath)) { $ConfigPath = Join-Path $projectRoot 'configs/config.json' }
. (Join-Path $PSScriptRoot 'ConversationImport.ps1')
. (Join-Path $PSScriptRoot 'PromptInspection.ps1')
. (Join-Path $PSScriptRoot 'GuiApplication.ps1')
. (Join-Path $PSScriptRoot 'GuiRelatedConversationSearch.ps1')
. (Join-Path $PSScriptRoot 'GuiMessageTranslation.ps1')
. (Join-Path $PSScriptRoot 'GuiResponseRefinement.ps1')
. (Join-Path $PSScriptRoot 'GuiAudioTranscription.ps1')
. (Join-Path $PSScriptRoot 'GuiImageCaptioning.ps1')
. (Join-Path $PSScriptRoot 'GuiMicrophoneCapture.ps1')
. (Join-Path $PSScriptRoot 'GuiEmojiPicker.ps1')
. (Join-Path $PSScriptRoot 'GuiMessageTokenCount.ps1')
. (Join-Path $PSScriptRoot 'GuiNarration.ps1')
. (Join-Path $PSScriptRoot 'GuiModelParameterApplication.ps1')
. (Join-Path $PSScriptRoot 'GuiThemeApplication.ps1')
. (Join-Path $PSScriptRoot 'GuiDisplaySettings.ps1')
. (Join-Path $PSScriptRoot 'GuiSingleInstance.ps1')
. (Join-Path $PSScriptRoot 'adapters/PowerShellGuiSingleInstanceAdapter.ps1')
. (Join-Path $PSScriptRoot 'GuiErrorLogging.ps1')
. (Join-Path $PSScriptRoot 'GuiProcessApplication.ps1')
. (Join-Path $PSScriptRoot 'adapters/PowerShellGuiProcessAdapter.ps1')
. (Join-Path $PSScriptRoot 'WorkflowDebugLogging.ps1')
$script:workflowDebugLogPath=Get-AtaraxiaWorkflowDebugLogPath
function Write-AtaraxiaGuiWorkflowDebug([string]$Event,[System.Collections.IDictionary]$Data){$result=Write-AtaraxiaWorkflowDebugEvent $Event $Data $script:workflowDebugLogPath;if(-not $result.written){[Console]::Error.WriteLine("Workflow debug log write failed: $($result.error)")}}
Write-AtaraxiaGuiWorkflowDebug 'gui_started' ([ordered]@{process_id=$PID;debug_log_path=$script:workflowDebugLogPath})
$guiStartupPlan=New-AtaraxiaGuiStartupPlan -ScriptPath $PSCommandPath -ConfigPath $ConfigPath -NoSplash:($NoSplash -or $StartupCheckFull)
if ([Threading.Thread]::CurrentThread.GetApartmentState() -ne [Threading.ApartmentState]::STA) {
    $hostPath = (Get-Process -Id $PID).Path
    $request=New-AtaraxiaGuiStartupRelaunchRequest $hostPath $guiStartupPlan $projectRoot
    $null=Start-AtaraxiaGuiChildProcess $request
    exit 0
}
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
. (Join-Path $PSScriptRoot 'adapters/WpfSharedPresentationAdapter.ps1')
Initialize-AtaraxiaWpfTooltipDefaults
$script:guiInstance=Enter-AtaraxiaGuiInstance (Get-AtaraxiaGuiInstanceIdentity $ConfigPath)
if(-not $script:guiInstance.is_primary){if($StartupCheck -or $StartupCheckFull){throw 'GUI startup check cannot run while another instance owns this configuration.'};exit 0}
. (Join-Path $PSScriptRoot 'Localization.ps1')
. (Join-Path $PSScriptRoot 'ConversationStore.ps1')
. (Join-Path $PSScriptRoot 'ConversationExport.ps1')
. (Join-Path $PSScriptRoot 'GuiRequestApplication.ps1')
. (Join-Path $PSScriptRoot 'GuiRequestQueue.ps1')
. (Join-Path $PSScriptRoot 'GuiModelComparison.ps1')
. (Join-Path $PSScriptRoot 'GuiFollowUpSuggestions.ps1')
. (Join-Path $PSScriptRoot 'GuiPromptAutocomplete.ps1')
. (Join-Path $PSScriptRoot 'GuiTemporaryChat.ps1')
. (Join-Path $PSScriptRoot 'GuiWebSearch.ps1')
. (Join-Path $PSScriptRoot 'GuiMcp.ps1')
. (Join-Path $PSScriptRoot 'GuiOpenApi.ps1')
. (Join-Path $PSScriptRoot 'GuiMcpStdio.ps1')
. (Join-Path $PSScriptRoot 'GuiMcpCredentials.ps1')
. (Join-Path $PSScriptRoot 'GuiConversationModel.ps1')
. (Join-Path $PSScriptRoot 'GuiConversationQuote.ps1')
. (Join-Path $PSScriptRoot 'GuiTextCompare.ps1')
. (Join-Path $PSScriptRoot 'GuiMarkdownModel.ps1')
. (Join-Path $PSScriptRoot 'GuiPresentationPort.ps1')
. (Join-Path $PSScriptRoot 'GuiScreenState.ps1')
. (Join-Path $PSScriptRoot 'GuiNavigationState.ps1')
$script:guiScreenState=New-AtaraxiaGuiScreenState
$script:guiRequestQueue=New-AtaraxiaGuiRequestQueue { [guid]::NewGuid().ToString('N') } { [DateTime]::UtcNow }
$script:activeTurnTaskPath=''
$script:updatingGuiQueueSelection=$false
$script:guiPromptInspectionEvents=@()
$script:guiNavigationState=New-AtaraxiaGuiNavigationState
. (Join-Path $PSScriptRoot 'GuiLocalizedPresentation.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfContextMenuAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/SearxngSearchAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfWebSearchAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfMcpToolAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfMcpResourceAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfTextCompareAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfExpandedComposerAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfQuickRequestVariablesAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfSessionBranchMapAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfMcpPromptAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfMcpCredentialAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfOpenApiCredentialAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfMcpOAuthAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WindowsCredentialManagerAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/SystemSpeechAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/ModelFileSystemAdapter.ps1')
. (Join-Path $PSScriptRoot 'ProjectStore.ps1')
. (Join-Path $PSScriptRoot 'RoleContracts.ps1')
. (Join-Path $PSScriptRoot 'AgentCore.ps1')
. (Join-Path $PSScriptRoot 'SessionStore.ps1')
. (Join-Path $PSScriptRoot 'GuiWorkspaceArtifactPreview.ps1')
. (Join-Path $PSScriptRoot 'SessionSummary.ps1')
. (Join-Path $PSScriptRoot 'GuiTheme.ps1')
$themeDefinitionsPath=Join-Path $projectRoot 'configs/gui-themes.json'
$script:guiThemeDefinitions=[IO.File]::ReadAllText($themeDefinitionsPath,[Text.Encoding]::UTF8)|ConvertFrom-Json
. (Join-Path $PSScriptRoot 'adapters/WindowsSystemThemeAdapter.ps1')
. (Join-Path $PSScriptRoot 'GuiModelParameters.ps1')
. (Join-Path $PSScriptRoot 'GuiModelParameterEditorState.ps1')
. (Join-Path $PSScriptRoot 'GuiInputLayout.ps1')
. (Join-Path $PSScriptRoot 'CommonPrompts.ps1')
. (Join-Path $PSScriptRoot 'AgentProfiles.ps1')
. (Join-Path $PSScriptRoot 'PersonalMemories.ps1')
. (Join-Path $PSScriptRoot 'AgentKnowledgeNotes.ps1')
. (Join-Path $PSScriptRoot 'QuickRequestTemplates.ps1')
. (Join-Path $PSScriptRoot 'ResponseRefinementTemplates.ps1')
. (Join-Path $PSScriptRoot 'MstyPromptLibrary.ps1')
. (Join-Path $PSScriptRoot 'ExternalModelPresetImport.ps1')
. (Join-Path $PSScriptRoot 'KoboldCppSettings.ps1')
. (Join-Path $PSScriptRoot 'LmStudioTokenizer.ps1')
. (Join-Path $PSScriptRoot 'AgentHarness.ps1')
$script:queue = [System.Collections.Concurrent.ConcurrentQueue[object]]::new()
$script:process = $null
$script:relatedConversationSearchOperation=$null
$script:messageTranslationOperation=$null
$script:audioTranscriptionOperation=$null
$script:imageCaptionOperation=$null
$script:microphoneCaptureOperation=$null
$script:guiMessageTokenCountOperation=$null
$script:guiNarrationPort=$null
$script:uiTimer=$null
. (Join-Path $PSScriptRoot 'GuiProcessState.ps1')
$script:guiProcessState=New-AtaraxiaGuiProcessState
$script:modelComparisonOperation=$null
$script:followUpSuggestionOperation=$null
$script:responseRefinementOperation=$null
$script:promptAutocompleteOperation=$null
$script:pendingNewProjectDialog=$false
$script:guiSelectedMediaPaths=[Collections.Generic.List[string]]::new()
$script:guiSelectedReferencePaths=[Collections.Generic.List[string]]::new()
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
$script:guiDisplaySettings=New-AtaraxiaGuiDisplaySettings
$script:guiProjectSessionOverview=$null
$script:guiBranchNavigationSessions=@()
$script:updatingBranchNavigation=$false
$script:updatingDisplaySettings=$false

$xamlPath=Join-Path $PSScriptRoot 'presentation/AtaraxiaWindow.xaml'
[xml]$xaml=[IO.File]::ReadAllText($xamlPath)

$window = [Windows.Markup.XamlReader]::Load([System.Xml.XmlNodeReader]::new($xaml))
function Test-AtaraxiaGuiStartupControls([object]$Window) {
    if($null -eq $Window -or $Window.IsVisible){throw 'GUI startup check requires a constructed hidden window.'}
    $requiredNames=@('Conversation','SuggestPromptCompletion','SessionTitle','BranchOverview','BranchNavigationSelector','Progress','Goal','RunTask','QueueRequest','QueueList','ProjectDrawer','SettingsPanel','Status','ConversationFontScaleSlider','ConversationWidthSlider','ReduceMotionToggle')
    $missing=@($requiredNames|Where-Object{$null -eq $Window.FindName($_)})
    if($missing.Count -gt 0){throw ('GUI startup check is missing required controls: '+($missing -join ', '))}
    return [pscustomobject]@{constructed=$true;visible=[bool]$Window.IsVisible;control_count=$requiredNames.Count;required_controls=$requiredNames}
}
function Test-AtaraxiaGuiStartupInitialization([object]$Window) {
    $controls=Test-AtaraxiaGuiStartupControls $Window
    if($null -eq $script:guiViewPort -or $null -eq $script:guiLocalizedPresentation){throw 'GUI startup initialization did not construct its presentation contracts.'}
    if($null -eq $script:guiInstance -or -not [bool]$script:guiInstance.is_primary){throw 'GUI startup initialization did not acquire its per-config instance lock.'}
    if($null -eq $script:modelParameterEditorState){throw 'GUI startup initialization did not create model settings state.'}
    if($null -eq $script:guiScreenState){throw 'GUI startup initialization did not create its screen state.'}
    return [pscustomobject]@{initialized=$true;visible=$controls.visible;control_count=$controls.control_count}
}
if($StartupCheck -and -not $StartupCheckFull){$startupCheckResult=Test-AtaraxiaGuiStartupControls $window;[Console]::Out.WriteLine(('ATX_STARTUP_CHECK_PASS controls={0} visible={1}' -f $startupCheckResult.control_count,$startupCheckResult.visible.ToString().ToLowerInvariant()));exit 0}
$windowIconPath=Join-Path $projectRoot 'assets/branding/ataraxia-app-icon.png';if(Test-Path -LiteralPath $windowIconPath -PathType Leaf){$window.Icon=[Windows.Media.Imaging.BitmapFrame]::Create([Uri]::new([IO.Path]::GetFullPath($windowIconPath)))}
foreach ($name in @('ProjectDrawer','SettingsPanel','ConversationPage','InspectPrompt','SettingsToggle','CloseSettings','SettingsTitle','SettingsSearchBox','GeneralSettingsTab','ModelSettingsTab','ToolsSettingsTab','ToolsSettingsTitle','McpSettingsMessage','ManageMcpServers','ManageMcpCredentials','ConnectMcpOAuth','RunMcpTool','ReadMcpResource','UseMcpPrompt','ManageOpenApiServers','ManageOpenApiCredentials','RunOpenApiTool','SettingsGroupTabs','CommandPolicyLabel','EditCommandPolicy','ApproveTaskCommands','ProjectGroupTitle','ProjectTreePanel','SessionSearchBox','RecentSessionsExpander','RecentSessionsTitle','RecentSessionsPanel','ArchivedSessionsExpander','ArchivedSessionsTitle','ArchivedSessionsPanel','NewProject','NewProjectIcon','NewProjectLabel','ImportConversation','ImportConversationLabel','SettingsScrollViewer','SettingsGeneralTitle','SettingsModelTitle','ModelSettingsSection','WebSearchSettingsSection','WebSearchSettingsTitle','WebSearchEnabled','WebSearchEndpointLabel','WebSearchEndpoint','ConfigLabel','RuntimeConfig','BrowseConfig','ThemeLabel','ThemeSelector','ConversationFontScaleLabel','ConversationFontScaleSlider','ConversationFontScaleValue','ConversationWidthLabel','ConversationWidthSlider','ConversationWidthValue','ReduceMotionToggle','AutoScrollToggle','KoboldStatusDot','KoboldToggle','TaskNameLabel','TaskName','WorkspaceLabel','Workspace','BrowseTask','BrowseWorkspace','AttachmentsLabel','AttachMedia','AttachMediaIcon','CaptionImage','CaptionImageIcon','EmojiPicker','EmojiPickerIcon','MicrophoneCapture','MicrophoneCaptureIcon','SelectedMediaSelector','UserAttachmentList','ConnectionProfileLabel','ConnectionProfileSelector','ConnectionProfileTest','ConnectionProfileAdd','ConnectionProfileEdit','ConnectionProfileDelete','ModelFileLabel','ModelFileSelector','TranscriptionModelLabel','TranscriptionModelSelector','EmbeddingModelLabel','EmbeddingModelSelector','RefreshModels','ParameterPresetBar','ParameterPresetSelector','ReloadParameterPreset','SaveParameterPreset','SaveAsParameterPreset','RenameParameterPreset','DeleteParameterPreset','ImportModelParameterPresets','ThinkingModeToggle','CoreWorkflowToggle','ParameterPanel','SessionTitle','BranchOverview','BranchNavigationSelector','SideChat','SideChatIcon','TemporaryChat','CompareText','ExpandComposer','LoadEarlierMessages','ConversationScrollViewer','Conversation','Goal','QuickRequestSelector','ManageQuickRequests','SuggestPromptCompletion','QueuePanel','QueueCount','QueueNotice','QueueList','QueueRequest','EditQueuedRequest','RemoveQueuedRequest','ScrollToLatest','RunTask','ContinueAnswer','Status','CopyStatus','TranscribeAudio','TranscribeAudioIcon','Progress')) { Set-Variable -Name $name -Value $window.FindName($name) -Scope Script }
. (Join-Path $PSScriptRoot 'adapters/WpfGuiViewAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfThemeAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfWindowCaptionAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfIconAssetAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfMediaAttachmentAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfEmojiPickerAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfMessageTokenCountAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfSmoothExpanderAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfProjectDrawerAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfSessionPreviewAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfModelParameterAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfSettingsSearchAdapter.ps1')
$script:wpfSmoothExpanderRegistry=New-AtaraxiaWpfSmoothExpanderRegistry
$script:shouldReduceMotion={return [bool]$script:guiDisplaySettings.reduce_motion}
$script:guiLocalizedPresentation=New-AtaraxiaGuiLocalizedPresentation {param($Key)Get-AppText $Key}
$script:guiViewPort=New-AtaraxiaWpfGuiViewPort @{conversation=$Conversation;session_title=$SessionTitle;branch_overview=$BranchOverview;branch_navigation=$BranchNavigationSelector;branch_navigation_visibility=$BranchNavigationSelector;side_chat_visibility=$SideChat;progress_running=$Progress;models=$ModelFileSelector;transcription_models=$TranscriptionModelSelector;embedding_models=$EmbeddingModelSelector;transcription_model_selector=$TranscriptionModelSelector;embedding_model_selector=$EmbeddingModelSelector;status=$Status;status_copy=$CopyStatus;inspect_prompt=$InspectPrompt;theme_selector=$ThemeSelector;conversation_font_scale=$ConversationFontScaleSlider;conversation_font_scale_value=$ConversationFontScaleValue;conversation_width=$ConversationWidthSlider;conversation_width_value=$ConversationWidthValue;reduce_motion=$ReduceMotionToggle;auto_scroll=$AutoScrollToggle;connection_profile=$ConnectionProfileSelector;connection_profile_test=$ConnectionProfileTest;connection_profile_add=$ConnectionProfileAdd;connection_profile_edit=$ConnectionProfileEdit;connection_profile_delete=$ConnectionProfileDelete;edit_command_policy=$EditCommandPolicy;approve_task_commands=$ApproveTaskCommands;continue_answer=$ContinueAnswer;continue_answer_enabled=$ContinueAnswer;compare_text=$CompareText;suggest_prompt_completion=$SuggestPromptCompletion;prompt_autocomplete=$SuggestPromptCompletion;expand_composer=$ExpandComposer;attach_media=$AttachMedia;transcribe_audio=$TranscribeAudio;caption_image=$CaptionImage;emoji_picker=$EmojiPicker;microphone_capture=$MicrophoneCapture;selected_media=$SelectedMediaSelector;model_selector=$ModelFileSelector;refresh_models=$RefreshModels;parameter_presets=$ParameterPresetSelector;thinking_mode=$ThinkingModeToggle;core_workflow=$CoreWorkflowToggle;web_search_enabled=$WebSearchEnabled;web_search_endpoint=$WebSearchEndpoint;manage_mcp_servers=$ManageMcpServers;manage_mcp_credentials=$ManageMcpCredentials;connect_mcp_oauth=$ConnectMcpOAuth;run_mcp_tool=$RunMcpTool;read_mcp_resource=$ReadMcpResource;use_mcp_prompt=$UseMcpPrompt;manage_openapi_servers=$ManageOpenApiServers;manage_openapi_credentials=$ManageOpenApiCredentials;run_openapi_tool=$RunOpenApiTool;reload_parameter_preset=$ReloadParameterPreset;save_parameter_preset=$SaveParameterPreset;save_parameter_preset_enabled=$SaveParameterPreset;save_as_parameter_preset=$SaveAsParameterPreset;rename_parameter_preset=$RenameParameterPreset;delete_parameter_preset=$DeleteParameterPreset;delete_parameter_preset_enabled=$DeleteParameterPreset;import_model_parameter_presets=$ImportModelParameterPresets;run_task=$RunTask;temporary_chat=$TemporaryChat;side_chat=$SideChat;goal=$Goal;queue_request=$QueueRequest;queue_request_content=$QueueRequest;queue_request_enabled=$QueueRequest;queue_request_visibility=$QueueRequest;queue_panel=$QueuePanel;queue_panel_visibility=$QueuePanel;queue_count=$QueueCount;queue_notice=$QueueNotice;queue_list=$QueueList;edit_queued_request=$EditQueuedRequest;edit_queued_request_enabled=$EditQueuedRequest;remove_queued_request=$RemoveQueuedRequest;remove_queued_request_enabled=$RemoveQueuedRequest;quick_requests=$QuickRequestSelector;quick_requests_open=$QuickRequestSelector;quick_request_picker=$Goal;manage_quick_requests=$ManageQuickRequests;session_search=$SessionSearchBox;conversation_scroll=$ConversationScrollViewer;scroll_latest=$ScrollToLatest;load_earlier_messages=$LoadEarlierMessages;main_window=$window;conversation_page=$ConversationPage;project_drawer=$ProjectDrawer;settings_panel=$SettingsPanel;recent_sessions_group=$RecentSessionsExpander;archived_sessions_group=$ArchivedSessionsExpander;new_project=$NewProject;import_conversation=$ImportConversation;settings_toggle=$SettingsToggle;close_settings=$CloseSettings;browse_config=$BrowseConfig;browse_task=$BrowseTask;browse_workspace=$BrowseWorkspace;kobold_toggle=$KoboldToggle;dispatcher=$window.Dispatcher} @{status='Text';session_title='Text';branch_overview='Visibility';branch_navigation='SelectedValue';branch_navigation_visibility='Visibility';side_chat_visibility='Visibility';progress_running='IsIndeterminate';conversation_font_scale='Value';conversation_font_scale_value='Text';conversation_width='Value';conversation_width_value='Text';reduce_motion='IsChecked';auto_scroll='IsChecked';conversation_page='Visibility';project_drawer='Visibility';settings_panel='Visibility';save_parameter_preset_enabled='IsEnabled';delete_parameter_preset_enabled='IsEnabled';continue_answer_enabled='IsEnabled';transcribe_audio='IsEnabled';caption_image='IsEnabled';microphone_capture='IsEnabled';web_search_enabled='IsChecked';web_search_endpoint='Text';load_earlier_messages='Content';queue_request_content='Content';queue_request_enabled='IsEnabled';queue_request_visibility='Visibility';queue_panel_visibility='Visibility';queue_count='Text';queue_notice='Text';edit_queued_request_enabled='IsEnabled';remove_queued_request_enabled='IsEnabled';quick_requests_open='IsDropDownOpen'} -InputHeightCalculator ${function:Get-AtaraxiaGuiInputHeight}

$script:createThemeBrush={param($Hex)$color=[Windows.Media.ColorConverter]::ConvertFromString([string]$Hex);[Windows.Media.SolidColorBrush]::new($color)}.GetNewClosure()
function Set-AtaraxiaGuiStatusText([object]$Value){Set-AtaraxiaGuiViewValue $script:guiViewPort 'status' $Value}
function Set-AtaraxiaGuiProgressRunning([bool]$Running){$null=Set-AtaraxiaWpfProgressMotion $window $Running ([bool]$script:guiDisplaySettings.reduce_motion)}
function Update-AtaraxiaGuiRequestQueuePresentation {
    $sessionPath=[string]$script:guiScreenState.task_path;$items=@();if(-not [string]::IsNullOrWhiteSpace($sessionPath)){$items=@(Get-AtaraxiaGuiQueuedRequests $script:guiRequestQueue $sessionPath)}
    $selectedId=if($null -ne $QueueList.SelectedItem){[string]$QueueList.SelectedItem.id}else{''};$existing=@($QueueList.ItemsSource);$changed=($existing.Count -ne $items.Count);if(-not $changed){for($index=0;$index -lt $items.Count;$index++){if([string]$existing[$index].id -cne [string]$items[$index].id -or [string]$existing[$index].request -cne [string]$items[$index].request){$changed=$true;break}}};if($changed){$script:updatingGuiQueueSelection=$true;try{Set-AtaraxiaGuiViewItems $script:guiViewPort 'queue_list' @($items);$replacement=@($items|Where-Object{[string]$_.id -ceq $selectedId})|Select-Object -First 1;if($null -ne $replacement){$QueueList.SelectedItem=$replacement}}finally{$script:updatingGuiQueueSelection=$false}}
    Set-AtaraxiaGuiViewValue $script:guiViewPort 'queue_panel_visibility' ([bool]($items.Count -gt 0));Set-AtaraxiaGuiViewValue $script:guiViewPort 'queue_count' (Get-AppText 'gui_queue_count' @([int]$items.Count));Set-AtaraxiaGuiViewValue $script:guiViewPort 'queue_notice' (Get-AppText 'gui_queue_memory_notice')
    $running=($script:guiProcessState.phase -eq 'running' -and $null -ne $script:process);$actionState=Get-AtaraxiaGuiQueueActionState $script:guiRequestQueue $sessionPath $running ([string]$Goal.Text);$label=if($actionState.mode -eq 'enqueue'){Get-AppText 'gui_queue_add_request'}else{Get-AppText 'gui_queue_send_next'}
    Set-AtaraxiaGuiViewValue $script:guiViewPort 'queue_request_content' $label;Set-AtaraxiaGuiViewValue $script:guiViewPort 'queue_request_enabled' ([bool]($actionState.enabled -and $null -eq $script:modelComparisonOperation));Set-AtaraxiaGuiViewValue $script:guiViewPort 'queue_request_visibility' ([bool]$actionState.visible)
    Set-AtaraxiaGuiViewValue $script:guiViewPort 'edit_queued_request_enabled' ([bool]($null -ne $QueueList.SelectedItem));Set-AtaraxiaGuiViewValue $script:guiViewPort 'remove_queued_request_enabled' ([bool]($null -ne $QueueList.SelectedItem));Set-AtaraxiaWpfAutomationName $QueueList (Get-AppText 'gui_queue_list')
    $EditQueuedRequest.Content=Get-AppText 'gui_queue_edit';$RemoveQueuedRequest.Content=Get-AppText 'gui_queue_remove'
}

function Add-AtaraxiaGuiDraftToRequestQueue {
    if($script:guiProcessState.phase -ne 'running' -or $null -eq $script:process){throw 'Requests can be queued while a workflow is running.'}
    $request=[string]$Goal.Text;if([string]::IsNullOrWhiteSpace($request)){return}
    if([string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){throw 'Select a session before queuing a request.'}
    $media=[string[]]@($script:guiSelectedMediaPaths.ToArray());$references=[string[]]@($script:guiSelectedReferencePaths.ToArray());Assert-AtaraxiaGuiMediaSelection ([string]$Workspace.Text) $media;$hashes=[pscustomobject]@{}
    if($references.Count -gt 0){$settings=Import-AgentHarnessSettings (Get-AtaraxiaConfig) $RuntimeConfig.Text $script:guiJsonStore;$context=Get-AgentWorkspaceContext -WorkspaceDirectory ([string]$Workspace.Text) -Settings $settings -ReferencePaths $references;$referenceHashes=[ordered]@{};foreach($reference in @($context.references|Where-Object{$null -ne $_.PSObject.Properties['is_explicit_attachment'] -and [bool]$_.is_explicit_attachment})){$referenceHashes[[string]$reference.path]=[string]$reference.source_sha256};$hashes=[pscustomobject]$referenceHashes}
    $item=Add-AtaraxiaGuiQueuedRequest $script:guiRequestQueue ([string]$script:guiScreenState.task_path) $request $media $references $hashes
    $Goal.Clear();Set-AtaraxiaGuiSelectedMediaPaths @();Update-AtaraxiaGuiRequestQueuePresentation;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_queue_added' @([string]$item.id))
}

function Start-AtaraxiaGuiQueuedRequest([object]$Item) {
    if($null -eq $Item){return};Start-AtaraxiaProcess -Request ([string]$Item.request) -MediaPaths ([string[]]$Item.media_paths) -ReferencePaths ([string[]]$Item.reference_paths) -ReferenceHashes $Item.reference_hashes -UseSelectedMediaPaths -QueuedRequestId ([string]$Item.id)
}

function Invoke-AtaraxiaGuiQueueRequest {
    if($null -ne $script:modelComparisonOperation){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_running');return}
    $sessionPath=[string]$script:guiScreenState.task_path;$running=($script:guiProcessState.phase -eq 'running' -and $null -ne $script:process);$actionState=Get-AtaraxiaGuiQueueActionState $script:guiRequestQueue $sessionPath $running ([string]$Goal.Text)
    if($actionState.mode -eq 'enqueue'){Add-AtaraxiaGuiDraftToRequestQueue;return};if($actionState.mode -eq 'send_next' -and $actionState.enabled){Start-AtaraxiaGuiQueuedRequest $actionState.next_item}
}

function Edit-AtaraxiaGuiQueuedRequest {
    $selected=$QueueList.SelectedItem;if($null -eq $selected){return};$replacement=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_queue_edit') ([string]$selected.request) (Get-AppText 'gui_queue_edit_prompt');if($null -eq $replacement){return}
    $null=Update-AtaraxiaGuiQueuedRequest $script:guiRequestQueue ([string]$selected.id) ([string]$replacement);Update-AtaraxiaGuiRequestQueuePresentation
}

function Remove-AtaraxiaGuiSelectedQueuedRequest {
    $selected=$QueueList.SelectedItem;if($null -eq $selected){return};$null=Remove-AtaraxiaGuiQueuedRequest $script:guiRequestQueue ([string]$selected.id);Update-AtaraxiaGuiRequestQueuePresentation
}

function Report-AtaraxiaGuiError([object]$ErrorRecord,[string]$Context){
    $log=Write-AtaraxiaGuiErrorLog $ErrorRecord $Context
    Set-AtaraxiaGuiStatusText (Format-AtaraxiaGuiErrorStatusText $ErrorRecord $Context $log {param($Key,$FormatArgs)Get-AppText $Key $FormatArgs})
}

function Start-AtaraxiaGuiMessageTokenCount([string]$Text,[ValidateSet('user','assistant')][string]$Role='user'){
    if($null -ne $script:guiMessageTokenCountOperation){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_message_token_count_busy');return}
    try{
        $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore
        $tokenizerConfig=[pscustomobject][ordered]@{api_server=[string]$config.api_server;model_id=[string]$config.model_id;token_count_path=[string]$config.token_count_path;token_count_request_format=[string]$config.token_count_request_format;token_count_response_field=[string]$config.token_count_response_field}
        $operation=Start-AtaraxiaGuiMessageTokenCountAsync $projectRoot $tokenizerConfig $Text $null $Role;$script:guiMessageTokenCountOperation=$operation;$timerState=[pscustomobject]@{handle=$null;operation=$operation}
        $tick={if(-not [bool]$timerState.operation.async.IsCompleted){return};if($null -ne $timerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $timerState.handle;$timerState.handle=$null};try{$result=Complete-AtaraxiaGuiMessageTokenCount $timerState.operation;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_message_token_count_result' @([int]$result.token_count))}catch{Report-AtaraxiaGuiError $_ 'message_token_count';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_message_token_count_failed')}finally{$script:guiMessageTokenCountOperation=$null}}.GetNewClosure()
        $timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 100 $tick;$operation|Add-Member -NotePropertyName timer_handle -NotePropertyValue $timerState.handle -Force;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_message_token_count_running')
    }catch{Report-AtaraxiaGuiError $_ 'message_token_count';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_message_token_count_failed')}
}
function Invoke-AtaraxiaGuiNavigation([ValidateSet('open_settings','close_settings')][string]$Action) {
    $transition=Set-AtaraxiaGuiNavigationState $script:guiNavigationState $Action;$script:guiNavigationState=$transition.state
    foreach($target in $transition.visibility.PSObject.Properties.Name){Set-AtaraxiaGuiViewValue $script:guiViewPort $target ([bool]$transition.visibility.$target)}
}
function Invoke-AtaraxiaGuiWindowShortcutAction([ValidateSet('new_session','focus_session_search','focus_request','toggle_settings')][string]$Action) {
    $activeProject=if($Action -eq 'new_session'){[string](Get-AtaraxiaConfig).project_name}else{''};$pendingProject=[string]$script:guiScreenState.pending_session_project;$hasDraft=(-not [string]::IsNullOrWhiteSpace([string]$Goal.Text))
    $confirmDraft={param($ProjectName)$confirm=Show-AtaraxiaMessageDialog (Get-AppText 'gui_new_session_discard_draft_confirm' @([string]$ProjectName)) (Get-AppText 'gui_new_session_title') 'warning' $true (Get-AppText 'gui_new_session_discard_draft') (Get-AppText 'gui_cancel');return [bool]$confirm}.GetNewClosure()
    $navigate={Invoke-AtaraxiaGuiNavigation 'close_settings'}.GetNewClosure();$begin={param($ProjectName)Begin-AtaraxiaNewSessionScreen ([string]$ProjectName)}.GetNewClosure();$focus={Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'session_search'}.GetNewClosure()
    $focusRequest={Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'goal'}.GetNewClosure();$toggleSettings={if($script:guiNavigationState.page -eq 'settings'){Invoke-AtaraxiaGuiNavigation 'close_settings'}else{Invoke-AtaraxiaGuiNavigation 'open_settings'}}.GetNewClosure()
    $shortcutKey=switch($Action){'new_session'{'N'}'focus_session_search'{'K'}'focus_request'{'L'}'toggle_settings'{'OemComma'}};$result=Invoke-AtaraxiaGuiWindowShortcut $shortcutKey 'Control' $activeProject $pendingProject $hasDraft $confirmDraft $navigate $begin $focus $focusRequest $toggleSettings
    if($result.status -eq 'unavailable'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_new_session_no_project')};return $result
}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'main_window' 'shortcut' {param($action)try{Invoke-AtaraxiaGuiWindowShortcutAction ([string]$action)}catch{Report-AtaraxiaGuiError $_ ('keyboard_'+[string]$action)}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'status_copy' 'activate' {try{Set-AtaraxiaGuiClipboardText $script:guiViewPort ([string]$Status.Text)}catch{Report-AtaraxiaGuiError $_ 'copy_status'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'inspect_prompt' 'activate' {try{Show-AtaraxiaPromptInspection}catch{Report-AtaraxiaGuiError $_ 'inspect_prompt'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'compare_text' 'activate' {Start-AtaraxiaGuiTextComparison}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'prompt_autocomplete' 'activate' {Start-AtaraxiaGuiPromptAutocomplete}
$window.Resources['SettingsSearchGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'search';$window.Resources['ExpanderChevronRightGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'chevron-right';$window.Resources['ExpanderChevronDownGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'chevron-down';$window.Resources['CheckboxUncheckedGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'checkbox-unchecked';$window.Resources['CheckboxCheckedGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'checkbox-checked';$script:guiMediaAttachGeometry=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'attach-file';$script:guiMediaRemoveGeometry=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'remove-attachment';$script:guiTranscribeAudioGeometry=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'audio-transcribe';$TranscribeAudioIcon.Data=$script:guiTranscribeAudioGeometry;$script:guiCaptionImageGeometry=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'image-caption';$CaptionImageIcon.Data=$script:guiCaptionImageGeometry;$script:guiMicrophoneGeometry=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'microphone';$MicrophoneCaptureIcon.Data=$script:guiMicrophoneGeometry;$script:guiEmojiPickerGeometry=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'emoji-picker';$EmojiPickerIcon.Data=$script:guiEmojiPickerGeometry
foreach($iconButton in @(@('NewProject','new-project'),@('AttachMedia','attach-file'),@('CaptionImage','image-caption'),@('SettingsToggle','settings'),@('BrowseConfig','browse-config'),@('BrowseTask','browse-task'),@('BrowseWorkspace','browse-workspace'),@('RefreshModels','refresh-models'),@('ScrollToLatest','scroll-to-latest'),@('ConnectionProfileTest','refresh'),@('ConnectionProfileAdd','save-as'),@('ConnectionProfileEdit','rename-session'),@('ConnectionProfileDelete','trash'),@('RunTask','send'),@('SideChat','side-chat'),@('TemporaryChat','new-session'),@('CopyStatus','copy'),@('ReloadParameterPreset','refresh'),@('SaveParameterPreset','save'),@('SaveAsParameterPreset','save-as'),@('RenameParameterPreset','rename-session'),@('DeleteParameterPreset','trash'),@('ImportModelParameterPresets','import'))){$iconControl=$window.FindName($iconButton[0]);$iconPath=if($iconButton[0] -eq 'NewProject'){$NewProjectIcon}else{$iconControl.Content};Set-AtaraxiaWpfPathIcon $iconPath $projectRoot $iconButton[1];if($iconButton[0] -ne 'NewProject'){$iconControl.Padding=[Windows.Thickness]::new(3)};if($iconButton[0] -match 'ParameterPreset|CopyStatus') {Set-AtaraxiaWpfPathForeground $iconPath}}
Connect-AtaraxiaWpfSettingsSearch -SearchBox $SettingsSearchBox -GroupTabs $SettingsGroupTabs -ResolveGroup ${function:Resolve-AtaraxiaSettingsSearchGroup} -OnError { param($ErrorRecord) Report-AtaraxiaGuiError $ErrorRecord 'settings_search' }.GetNewClosure()
Set-AtaraxiaWpfPathForeground $CloseSettings.Content
. (Join-Path $PSScriptRoot 'GuiDialogContracts.ps1')
$script:guiDialogDefinitions=[IO.File]::ReadAllText((Join-Path $projectRoot 'configs/gui-dialog-contracts.json'))|ConvertFrom-Json
. (Join-Path $PSScriptRoot 'GuiDialogs.ps1')
. (Join-Path $PSScriptRoot 'adapters/PowerShellDialogPathAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfDialogAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfResponseRefinementAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfConversationImportAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfWorkspaceArtifactPreviewAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfModelComparisonAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfFollowUpSuggestionAdapter.ps1')
. (Join-Path $PSScriptRoot 'adapters/WpfTemporaryChatAdapter.ps1')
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
function Show-AtaraxiaReadonlyTextDialog([string]$Title,[string]$Value,[string]$Message='') { Invoke-AtaraxiaGuiDialogService $script:guiDialogService readonly_text @($Title,$Value,$Message) }
function Show-AtaraxiaPromptInspection {
    if(@($script:guiPromptInspectionEvents).Count -eq 0){return}
    $value=ConvertTo-AtaraxiaPromptInspectionDisplay @($script:guiPromptInspectionEvents)
    $null=Show-AtaraxiaReadonlyTextDialog (Get-AppText 'gui_inspect_prompt_title') $value (Get-AppText 'gui_inspect_prompt_message')
}
function Show-AtaraxiaPromptComponentsDialog([string]$Title,[string]$InitialValue,[string]$Message) { Invoke-AtaraxiaGuiDialogService $script:guiDialogService multiline @($Title,$InitialValue,$Message) }
function Show-AtaraxiaPathPicker { param([Parameter(Mandatory)][Windows.Window]$Owner,[ValidateSet('file','folder')][string]$Kind,[string]$Title,[string]$InitialDirectory,[string[]]$Patterns=@('*'));Invoke-AtaraxiaGuiDialogService $script:guiDialogService path_picker @($Kind,$Title,$InitialDirectory,$Patterns) }
function Start-AtaraxiaGuiTextComparison {
    try{$apply={param($Text)Invoke-AtaraxiaGuiViewOperation $script:guiViewPort set_text_focus_end 'goal' ([string]$Text)}.GetNewClosure();$dialog=New-AtaraxiaWpfTextCompareDialog $window (Get-AppText 'gui_compare_text_title') (Get-AppText 'gui_compare_text_message') (Get-AppText 'gui_compare_text_original') (Get-AppText 'gui_compare_text_proposed') (Get-AppText 'gui_compare_text_action') (Get-AppText 'gui_compare_text_original_result') (Get-AppText 'gui_compare_text_proposed_result') (Get-AppText 'gui_compare_text_ready') (Get-AppText 'gui_compare_text_apply') (Get-AppText 'gui_cancel') (Get-AppText 'gui_compare_text_failed') ([string]$Goal.Text) $apply;$null=$dialog.window.ShowDialog()}catch{Report-AtaraxiaGuiError $_ 'compare_text'}
}
$script:conversationVisibleCount=40;$script:conversationPageSession='';$script:loadingEarlierConversation=$false
$script:localizedControls=@{window=$window;inspect_prompt=$InspectPrompt;theme_selector=$ThemeSelector;model_selector=$ModelFileSelector;connection_profile=$ConnectionProfileSelector;parameter_presets=$ParameterPresetSelector;selected_media=$SelectedMediaSelector;settings_general_title=$SettingsGeneralTitle;settings_search=$SettingsSearchBox;config_label=$ConfigLabel;theme_label=$ThemeLabel;conversation_font_scale_label=$ConversationFontScaleLabel;conversation_width_label=$ConversationWidthLabel;conversation_width=$ConversationWidthSlider;reduce_motion=$ReduceMotionToggle;auto_scroll=$AutoScrollToggle;settings_model_title=$SettingsModelTitle;web_search_settings_title=$WebSearchSettingsTitle;web_search_enabled=$WebSearchEnabled;web_search_endpoint_label=$WebSearchEndpointLabel;thinking_mode=$ThinkingModeToggle;core_workflow=$CoreWorkflowToggle;settings_general_tab=$GeneralSettingsTab;settings_model_tab=$ModelSettingsTab;settings_tools_tab=$ToolsSettingsTab;mcp_settings_title=$ToolsSettingsTitle;mcp_settings_message=$McpSettingsMessage;mcp_manage_servers=$ManageMcpServers;mcp_manage_credentials=$ManageMcpCredentials;mcp_oauth_connect=$ConnectMcpOAuth;mcp_run_tool=$RunMcpTool;read_mcp_resource=$ReadMcpResource;use_mcp_prompt=$UseMcpPrompt;manage_openapi_servers=$ManageOpenApiServers;manage_openapi_credentials=$ManageOpenApiCredentials;run_openapi_tool=$RunOpenApiTool;project_group_title=$ProjectGroupTitle;recent_sessions_title=$RecentSessionsTitle;new_project=$NewProject;new_project_label=$NewProjectLabel;session_name_label=$TaskNameLabel;workspace_label=$WorkspaceLabel;connection_profile_label=$ConnectionProfileLabel;connection_profile_add=$ConnectionProfileAdd;connection_profile_edit=$ConnectionProfileEdit;connection_profile_delete=$ConnectionProfileDelete;attachments_label=$AttachmentsLabel;compare_text=$CompareText;suggest_prompt_completion=$SuggestPromptCompletion;browse_config=$BrowseConfig;browse_task=$BrowseTask;browse_workspace=$BrowseWorkspace;model_file_label=$ModelFileLabel;transcription_model_label=$TranscriptionModelLabel;embedding_model_label=$EmbeddingModelLabel;refresh_models=$RefreshModels;scroll_latest=$ScrollToLatest;run_task=$RunTask;temporary_chat=$TemporaryChat;copy_status_button=$CopyStatus;reload_parameter_preset=$ReloadParameterPreset;save_parameter_preset=$SaveParameterPreset;save_as_parameter_preset=$SaveAsParameterPreset;rename_parameter_preset=$RenameParameterPreset;delete_parameter_preset=$DeleteParameterPreset;import_model_parameter_presets=$ImportModelParameterPresets}
$RuntimeConfig.Text = [IO.Path]::GetFullPath($ConfigPath)
Register-AgentJsonRepairKind $RuntimeConfig.Text 'config'
function Set-AtaraxiaLanguage([string]$Language) {
    Set-AppLanguage $Language
    $script:guiLocalizedPresentation=New-AtaraxiaGuiLocalizedPresentation {param($Key)Get-AppText $Key}
    $script:updatingTheme=$true
    try { Set-AtaraxiaWpfLocalizedPresentation $script:localizedControls $script:guiLocalizedPresentation $script:themeState.preference;$CompareText.Content=Get-AppText 'gui_compare_text';$CompareText.ToolTip=Get-AppText 'gui_compare_text_message';Set-AtaraxiaWpfAutomationName $CompareText ([string]$CompareText.Content);$SuggestPromptCompletion.Content=Get-AppText 'gui_prompt_autocomplete_action';$SuggestPromptCompletion.ToolTip=Get-AppText 'gui_prompt_autocomplete_action';Set-AtaraxiaWpfAutomationName $SuggestPromptCompletion ([string]$SuggestPromptCompletion.Content);Set-AtaraxiaWpfAutomationName $SessionSearchBox (Get-AppText 'gui_search_sessions');$SessionSearchBox.ToolTip=Get-AppText 'gui_search_syntax';$null=Set-AtaraxiaWpfMediaAttachmentPresentation $AttachMedia $AttachMediaIcon ($script:guiSelectedMediaPaths.Count -gt 0 -or $script:guiSelectedReferencePaths.Count -gt 0) $script:guiMediaAttachGeometry $script:guiMediaRemoveGeometry (Get-AppText 'gui_attach_media') (Get-AppText 'gui_remove_media') } finally { $script:updatingTheme=$false }
    $LoadEarlierMessages.Content=Get-AppText 'gui_load_earlier_messages' @([string]$script:conversationVisibleCount);Set-AtaraxiaWpfAutomationName $Goal $script:guiLocalizedPresentation.labels.request_hint;Set-AtaraxiaWpfAutomationName $RuntimeConfig $script:guiLocalizedPresentation.labels.runtime_config;Set-AtaraxiaWpfAutomationName $TaskName $script:guiLocalizedPresentation.labels.session_name;Set-AtaraxiaWpfAutomationName $Workspace $script:guiLocalizedPresentation.labels.working_directory
    $BranchNavigationSelector.ToolTip=Get-AppText 'gui_branch_navigation';$BranchOverview.Content=Get-AppText 'gui_branch_map';$BranchOverview.ToolTip=Get-AppText 'gui_branch_map';Set-AtaraxiaWpfAutomationName $BranchOverview ([string]$BranchOverview.ToolTip);Set-AtaraxiaWpfAutomationName $BranchNavigationSelector ([string]$BranchNavigationSelector.ToolTip);$TemporaryChat.ToolTip=Get-AppText 'gui_temporary_chat';Set-AtaraxiaWpfAutomationName $TemporaryChat ([string]$TemporaryChat.ToolTip);$SideChat.ToolTip=Get-AppText 'gui_side_chat';Set-AtaraxiaWpfAutomationName $SideChat ([string]$SideChat.ToolTip)
    Set-AtaraxiaGuiStatusText $script:guiLocalizedPresentation.status_ready
    $ImportModelParameterPresets.ToolTip=Get-AppText 'gui_import_openwebui_model_presets';Set-AtaraxiaWpfAutomationName $ImportModelParameterPresets ([string]$ImportModelParameterPresets.ToolTip);$QuickRequestSelector.ToolTip=Get-AppText 'gui_quick_requests_label';[Windows.Automation.AutomationProperties]::SetName($QuickRequestSelector,(Get-AppText 'gui_quick_requests_label'));$ManageQuickRequests.Content=Get-AppText 'gui_quick_requests_manage';Set-KoboldToggleIcon;Set-RunTaskIcon $false;Update-AtaraxiaGuiRequestQueuePresentation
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
function Load-AtaraxiaGuiDisplayPreference {
    $savedScale=$null;$savedWidth=$null;$savedReducedMotion=$false;$savedAutoScroll=$true;try{$settings=Get-AtaraxiaConfig;$property=$settings.PSObject.Properties['gui_font_scale'];if($null -ne $property){$savedScale=$property.Value};$widthProperty=$settings.PSObject.Properties['gui_conversation_width'];if($null -ne $widthProperty){$savedWidth=$widthProperty.Value};$motionProperty=$settings.PSObject.Properties['gui_reduce_motion'];if($null -ne $motionProperty){$savedReducedMotion=$motionProperty.Value};$autoScrollProperty=$settings.PSObject.Properties['gui_auto_scroll'];if($null -ne $autoScrollProperty){$savedAutoScroll=$autoScrollProperty.Value}}catch{}
    $script:guiDisplaySettings=New-AtaraxiaGuiDisplaySettings $savedScale $savedWidth $savedReducedMotion $savedAutoScroll
    $script:updatingDisplaySettings=$true;try{$null=Set-AtaraxiaWpfConversationFontScale $window ([int]$script:guiDisplaySettings.scale_percent);$null=Set-AtaraxiaWpfConversationWidth $window ([int]$script:guiDisplaySettings.width_percent);$null=Set-AtaraxiaGuiViewValue $script:guiViewPort 'reduce_motion' ([bool]$script:guiDisplaySettings.reduce_motion);$null=Set-AtaraxiaWpfReducedMotion $window ([bool]$script:guiDisplaySettings.reduce_motion) ($script:guiProcessState.phase -eq 'running')}finally{$script:updatingDisplaySettings=$false}
}
function Save-AtaraxiaGuiDisplayPreference([object]$Scale) {
    $savePreference={param($Preference)$configPath=[IO.Path]::GetFullPath($RuntimeConfig.Text);$settings=Get-AtaraxiaConfig;$settings|Add-Member -NotePropertyName gui_font_scale -NotePropertyValue ([int]$Preference) -Force;Write-AtaraxiaJsonStoreFile $configPath $settings $script:guiJsonStore 100}
    $transition=Set-AtaraxiaGuiDisplayScale $script:guiDisplaySettings $Scale $savePreference
    if(-not $transition.accepted){return $false}
    if($transition.changed){$script:guiDisplaySettings=$transition.state;$script:updatingDisplaySettings=$true;try{$null=Set-AtaraxiaWpfConversationFontScale $window ([int]$transition.state.scale_percent)}finally{$script:updatingDisplaySettings=$false}}
    return $true
}
function Save-AtaraxiaGuiConversationWidth([object]$Width) {
    $savePreference={param($Preference)$configPath=[IO.Path]::GetFullPath($RuntimeConfig.Text);$settings=Get-AtaraxiaConfig;$settings|Add-Member -NotePropertyName gui_conversation_width -NotePropertyValue ([int]$Preference) -Force;Write-AtaraxiaJsonStoreFile $configPath $settings $script:guiJsonStore 100}
    $transition=Set-AtaraxiaGuiDisplayWidth $script:guiDisplaySettings $Width $savePreference
    if(-not $transition.accepted){return $false}
    if($transition.changed){$script:guiDisplaySettings=$transition.state;$null=Set-AtaraxiaWpfConversationWidth $window ([int]$transition.state.width_percent)}
    return $true
}
function Save-AtaraxiaGuiAutoScroll([object]$Value) {
    $savePreference={param($Preference)$configPath=[IO.Path]::GetFullPath($RuntimeConfig.Text);$settings=Get-AtaraxiaConfig;$settings|Add-Member -NotePropertyName gui_auto_scroll -NotePropertyValue ([bool]$Preference) -Force;Write-AtaraxiaJsonStoreFile $configPath $settings $script:guiJsonStore 100}
    $transition=Set-AtaraxiaGuiAutoScroll $script:guiDisplaySettings $Value $savePreference
    if(-not $transition.accepted){return $false}
    if($transition.changed){$script:guiDisplaySettings=$transition.state;if([bool]$transition.state.auto_scroll){Invoke-AtaraxiaGuiViewOperation $script:guiViewPort scroll_to_end 'conversation_scroll'}}
    return $true
}
function Save-AtaraxiaGuiReducedMotion([object]$Value) {
    $savePreference={param($Preference)$configPath=[IO.Path]::GetFullPath($RuntimeConfig.Text);$settings=Get-AtaraxiaConfig;$settings|Add-Member -NotePropertyName gui_reduce_motion -NotePropertyValue ([bool]$Preference) -Force;Write-AtaraxiaJsonStoreFile $configPath $settings $script:guiJsonStore 100}
    $transition=Set-AtaraxiaGuiReducedMotion $script:guiDisplaySettings $Value $savePreference
    if(-not $transition.accepted){return $false}
    if($transition.changed){$script:guiDisplaySettings=$transition.state;$null=Set-AtaraxiaWpfReducedMotion $window ([bool]$transition.state.reduce_motion) ($script:guiProcessState.phase -eq 'running')}
    return $true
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
try { $languagePath=if(Test-AtaraxiaStoreFile $RuntimeConfig.Text $script:guiJsonFileStore){$RuntimeConfig.Text}else{Join-Path $projectRoot 'configs/config.defaults.json'}; $languageConfig=Read-AtaraxiaGuiJsonFile $languagePath; Set-AtaraxiaLanguage ([string]$languageConfig.interface_language) } catch { Set-AtaraxiaLanguage 'English' }; Load-AtaraxiaThemePreference
$script:splashWindow=$null
if($guiStartupPlan.show_splash){$script:splashWindow=Show-AtaraxiaStartupSplash}
Update-KoboldConnectionIndicator 'startup'

Register-AtaraxiaGuiViewAction $script:guiViewPort 'theme_selector' 'selection_change' {if(-not $script:updatingTheme -and $null -ne $ThemeSelector.SelectedValue){try{Save-AtaraxiaThemePreference ([string]$ThemeSelector.SelectedValue)}catch{Report-AtaraxiaGuiError $_ 'save_theme'}}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'conversation_font_scale' 'value_change' {if(-not $script:updatingDisplaySettings){try{$null=Save-AtaraxiaGuiDisplayPreference ([int][math]::Round($ConversationFontScaleSlider.Value))}catch{$displaySaveError=$_;$script:updatingDisplaySettings=$true;try{$null=Set-AtaraxiaWpfConversationFontScale $window ([int]$script:guiDisplaySettings.scale_percent)}finally{$script:updatingDisplaySettings=$false};Report-AtaraxiaGuiError $displaySaveError 'save_conversation_font_scale'}}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'conversation_width' 'value_change' {if(-not $script:updatingDisplaySettings){try{$null=Save-AtaraxiaGuiConversationWidth ([int][math]::Round($ConversationWidthSlider.Value))}catch{$displaySaveError=$_;$script:updatingDisplaySettings=$true;try{$null=Set-AtaraxiaWpfConversationWidth $window ([int]$script:guiDisplaySettings.width_percent)}finally{$script:updatingDisplaySettings=$false};Report-AtaraxiaGuiError $displaySaveError 'save_conversation_width'}}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'auto_scroll' 'activate' {if(-not $script:updatingDisplaySettings){try{$null=Save-AtaraxiaGuiAutoScroll ([bool]$AutoScrollToggle.IsChecked)}catch{$autoScrollSaveError=$_;$script:updatingDisplaySettings=$true;try{$null=Set-AtaraxiaGuiViewValue $script:guiViewPort 'auto_scroll' ([bool]$script:guiDisplaySettings.auto_scroll)}finally{$script:updatingDisplaySettings=$false};Report-AtaraxiaGuiError $autoScrollSaveError 'save_auto_scroll'}}};Register-AtaraxiaGuiViewAction $script:guiViewPort 'reduce_motion' 'activate' {if(-not $script:updatingDisplaySettings){try{$null=Save-AtaraxiaGuiReducedMotion ([bool]$ReduceMotionToggle.IsChecked)}catch{$motionSaveError=$_;$script:updatingDisplaySettings=$true;try{$null=Set-AtaraxiaGuiViewValue $script:guiViewPort 'reduce_motion' ([bool]$script:guiDisplaySettings.reduce_motion);$null=Set-AtaraxiaWpfReducedMotion $window ([bool]$script:guiDisplaySettings.reduce_motion) ($script:guiProcessState.phase -eq 'running')}finally{$script:updatingDisplaySettings=$false};Report-AtaraxiaGuiError $motionSaveError 'save_reduce_motion'}}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'conversation_scroll' 'size_change' {$null=Set-AtaraxiaWpfConversationWidth $window ([int]$script:guiDisplaySettings.width_percent)}

$script:modelParameterEditorState=New-AtaraxiaModelParameterEditorState
$script:modelParameterControls=@{};

function Initialize-AtaraxiaModelParameterEditor {Build-AtaraxiaModelParameterControls}
function Get-AtaraxiaConfig { Read-AtaraxiaGuiJsonFile $RuntimeConfig.Text }
function Get-AtaraxiaGuiMcpServers { $config=Get-AtaraxiaConfig;return @(Get-AtaraxiaMcpServersFromConfig $config) }
function Save-AtaraxiaGuiMcpServers([string]$JsonText) {
    $config=Get-AtaraxiaConfig;$save={param($Updated)Write-AtaraxiaJsonStoreFile ([IO.Path]::GetFullPath($RuntimeConfig.Text)) $Updated $script:guiJsonStore 100}.GetNewClosure()
    return Set-AtaraxiaMcpServersFromJson $config $JsonText $save
}
function Get-AtaraxiaGuiOpenApiServers { return @(Get-AtaraxiaOpenApiServersFromConfig (Get-AtaraxiaConfig)) }
function Save-AtaraxiaGuiOpenApiServers([string]$JsonText) {
    $config=Get-AtaraxiaConfig;$save={param($Updated)Write-AtaraxiaJsonStoreFile ([IO.Path]::GetFullPath($RuntimeConfig.Text)) $Updated $script:guiJsonStore 100}.GetNewClosure()
    return Set-AtaraxiaOpenApiServersFromJson $config $JsonText $save
}
function Edit-AtaraxiaGuiOpenApiCredentials {
    try{$servers=@(Get-AtaraxiaGuiOpenApiServers|Where-Object{$_.enabled})}catch{Report-AtaraxiaGuiError $_ 'load_openapi_credentials';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_settings_invalid');return}
    if($servers.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_no_servers');return}
    try{$vault=New-AtaraxiaWindowsMcpCredentialVault;$save={param($server,$scheme,$secret)$null=Set-AtaraxiaOpenApiCredential $server ([string]$scheme) ([string]$secret) $vault.write}.GetNewClosure();$get={param($server,$scheme)$secret=Get-AtaraxiaOpenApiCredential $server ([string]$scheme) $vault.read;$exists=-not [string]::IsNullOrEmpty([string]$secret);$secret=$null;return $exists}.GetNewClosure();$remove={param($server,$scheme)$null=Remove-AtaraxiaOpenApiCredential $server ([string]$scheme) $vault.delete}.GetNewClosure();$confirm={param($server,$scheme)$message=Get-AppText 'gui_openapi_credentials_remove_confirm' @([string]$server.name,[string]$scheme);return [bool](Show-AtaraxiaMessageDialog $message (Get-AppText 'gui_openapi_credentials_title') 'warning' $true (Get-AppText 'gui_delete_action') (Get-AppText 'gui_cancel'))}.GetNewClosure();$dialog=New-AtaraxiaWpfOpenApiCredentialDialog $window $servers (Get-AppText 'gui_openapi_credentials_title') (Get-AppText 'gui_openapi_credentials_message') (Get-AppText 'gui_openapi_server_label') (Get-AppText 'gui_openapi_credentials_scheme') (Get-AppText 'gui_openapi_credentials_secret') (Get-AppText 'gui_openapi_credentials_save') (Get-AppText 'gui_cancel') (Get-AppText 'gui_openapi_credentials_saved') (Get-AppText 'gui_openapi_credentials_remove') (Get-AppText 'gui_openapi_credentials_removed') (Get-AppText 'gui_openapi_credentials_remove_confirm') (Get-AppText 'gui_openapi_credentials_missing') (Get-AppText 'gui_openapi_credentials_invalid') $save $get $confirm $remove;$null=$dialog.window.ShowDialog();if($dialog.state.saved){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_credentials_saved')}elseif($dialog.state.removed){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_credentials_removed')}}catch{Report-AtaraxiaGuiError $_ 'save_openapi_credentials';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_credentials_invalid')}
}
function Save-AtaraxiaGuiMcpOAuthClientId([string]$ServerId,[string]$ClientId) {
    $config=Get-AtaraxiaConfig;$save={param($Updated)Write-AtaraxiaJsonStoreFile ([IO.Path]::GetFullPath($RuntimeConfig.Text)) $Updated $script:guiJsonStore 100}.GetNewClosure()
    return Set-AtaraxiaMcpServerOAuthClientId $config $ServerId $ClientId $save
}
function Get-AtaraxiaGuiWebSearchOptions { $config=Get-AtaraxiaConfig;$property=$config.PSObject.Properties['web_search'];$settings=if($null -ne $property){$property.Value}else{[pscustomobject]@{enabled=$false;endpoint='';maximum_results=5}};return Get-AtaraxiaWebSearchOptions $settings }
function Save-AtaraxiaGuiWebSearchSettings([bool]$Enabled,[string]$Endpoint) {
    if($Enabled -or -not [string]::IsNullOrWhiteSpace($Endpoint)){$null=Assert-AtaraxiaWebSearchEndpoint $Endpoint}
    $config=Get-AtaraxiaConfig;$previous=$config.PSObject.Properties['web_search'];$maximumResults=5;if($null -ne $previous -and $null -ne $previous.Value.PSObject.Properties['maximum_results']){$maximumResults=[int]$previous.Value.maximum_results}
    $config|Add-Member -NotePropertyName web_search -NotePropertyValue ([pscustomobject][ordered]@{enabled=$Enabled;endpoint=$Endpoint.Trim();maximum_results=$maximumResults}) -Force
    Write-AtaraxiaJsonStoreFile ([IO.Path]::GetFullPath($RuntimeConfig.Text)) $config $script:guiJsonStore 100
}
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
function Get-AtaraxiaAvailableCompanionModels([string[]]$Extensions) {
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$directory=[string]$config.koboldcpp_base_settings.paths.model_directory
    if(-not [IO.Path]::IsPathRooted($directory)){$directory=Join-Path (Split-Path -Parent $PSScriptRoot) $directory}
    $dependencies=New-AtaraxiaModelFileSystemDependencies
    return @(Get-AtaraxiaModelFiles $directory $dependencies $Extensions)
}
function Get-AtaraxiaConfiguredCompanionModelPath([object]$Settings,[string]$Field) {
    $relative=[string]$Settings.paths.($Field);if([string]::IsNullOrWhiteSpace($relative)){return ''}
    $directory=[string]$Settings.paths.model_directory;if(-not [IO.Path]::IsPathRooted($directory)){$directory=Join-Path (Split-Path -Parent $PSScriptRoot) $directory}
    return [IO.Path]::GetFullPath((Join-Path $directory $relative))
}
function Refresh-AtaraxiaCompanionModelSelectors {
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings;$wasLoading=[bool]$script:modelParameterEditorState.loading;$null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $true
    try{
        foreach($selection in @(@{field='transcription_model_file';target='transcription_models';selector=$TranscriptionModelSelector;extensions=@('.bin','.gguf');label='gui_model_not_selected'},@{field='embedding_model_file';target='embedding_models';selector=$EmbeddingModelSelector;extensions=@('.gguf');label='gui_model_not_selected'})){
            $items=[Collections.Generic.List[object]]::new();$items.Add([pscustomobject]@{name=(Get-AppText $selection.label);path=''})
            $available=@(Get-AtaraxiaAvailableCompanionModels $selection.extensions);foreach($model in $available){$items.Add($model)}
            $selectedPath=Get-AtaraxiaConfiguredCompanionModelPath $settings $selection.field
            if(-not [string]::IsNullOrWhiteSpace($selectedPath) -and @($available|Where-Object{$_.path -ieq $selectedPath}).Count -eq 0){$items.Add([pscustomobject]@{name=[string]$settings.paths.($selection.field);path=$selectedPath})}
            Set-AtaraxiaGuiViewItems $script:guiViewPort $selection.target $items.ToArray();$selection.selector.SelectedValuePath='path';$selection.selector.SelectedValue=$selectedPath
        }
    }finally{$null=Set-AtaraxiaModelParameterEditorLoading $script:modelParameterEditorState $wasLoading}
}
function Refresh-AtaraxiaModelSelector {
    $selectedPath=Get-AtaraxiaSelectedModelPath;$models=@(Get-AtaraxiaAvailableModels)
    $selected=@($models|Where-Object{$_.path -ieq $selectedPath}|Select-Object -First 1)
    if($selected.Count -eq 0 -and -not [string]::IsNullOrWhiteSpace($selectedPath)){$models+=@([pscustomobject]@{name=[IO.Path]::GetFileName($selectedPath);path=$selectedPath})}
    Set-AtaraxiaGuiViewItems $script:guiViewPort 'models' $models;$ModelFileSelector.SelectedValuePath='path'
    if($selected.Count -gt 0){$ModelFileSelector.SelectedItem=$selected[0]}elseif(-not [string]::IsNullOrWhiteSpace($selectedPath)){$ModelFileSelector.SelectedValue=$selectedPath}
    Refresh-AtaraxiaCompanionModelSelectors
}
function Sync-AtaraxiaConnectionProfileSelector([object]$Settings) {
    $profiles=@();if($null -ne $Settings.PSObject.Properties['connection_profiles']){$profiles=@($Settings.connection_profiles)}
    $script:connectionProfileLoading=$true
    try{$ConnectionProfileSelector.ItemsSource=@(foreach($profile in $profiles){[pscustomobject]@{id=[string]$profile.id;name=[string]$profile.name}});$ConnectionProfileSelector.SelectedValuePath='id';$ConnectionProfileSelector.SelectedValue=[string]$Settings.active_connection_profile_id;$ConnectionProfileSelector.IsEnabled=($profiles.Count -gt 1);$ConnectionProfileTest.IsEnabled=($profiles.Count -gt 0);$ConnectionProfileAdd.IsEnabled=$true;$ConnectionProfileEdit.IsEnabled=($profiles.Count -gt 0);$ConnectionProfileDelete.IsEnabled=($profiles.Count -gt 1)}finally{$script:connectionProfileLoading=$false}
 }
function Save-AtaraxiaGuiConnectionProfileMutation([string]$Action,[object]$Profile,[string]$ProfileId) {
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settingsPath=Get-KoboldCppSettingsPath $config $RuntimeConfig.Text;$save={param($value)Save-KoboldCppSettings $settingsPath $value $script:guiJsonStore}.GetNewClosure()
    $result=Invoke-KoboldCppConnectionProfileMutation $settings $Action $Profile $ProfileId $save;Sync-AtaraxiaConnectionProfileSelector $result.settings
    $statusKey=switch($Action){'add'{'gui_connection_profile_added'}'update'{'gui_connection_profile_updated'}'delete'{'gui_connection_profile_deleted'}};Set-AtaraxiaGuiStatusText (Get-AppText $statusKey @([string]$result.profile.name));return $result
}
function Test-AtaraxiaGuiConnectionProfile {
    $profileId=[string]$ConnectionProfileSelector.SelectedValue;if([string]::IsNullOrWhiteSpace($profileId)){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_connection_profile_test_no_selection');return}
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$profile=@($settings.connection_profiles|Where-Object{[string]$_.id -ceq $profileId});if($profile.Count -ne 1){throw "Connection profile '$profileId' does not exist."}
    try{$result=Test-AtaraxiaLocalConnectionProfile $profile[0];$modelText=if([string]::IsNullOrWhiteSpace([string]$result.model_id)){Get-AppText 'gui_connection_profile_model_not_selected'}else{[string]$result.model_id};Set-AtaraxiaGuiStatusText (Get-AppText 'gui_connection_profile_test_pass' @([string]$profile[0].name,[int]$result.model_count,$modelText,[int]$result.token_count))}
    catch{Set-AtaraxiaGuiStatusText (Get-AppText 'gui_connection_profile_test_failed' @([string]$profile[0].name,[string]$_.Exception.Message))}
}
function Add-AtaraxiaGuiConnectionProfile {
    $name=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_name_title') '' (Get-AppText 'gui_connection_profile_name_message');if($null -eq $name){return}
    $hostName=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_host_title') '127.0.0.1' (Get-AppText 'gui_connection_profile_host_message');if($null -eq $hostName){return}
    $port=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_port_title') '5001' (Get-AppText 'gui_connection_profile_port_message');if($null -eq $port){return}
    $path=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_path_title') '/v1/chat/completions' (Get-AppText 'gui_connection_profile_path_message');if($null -eq $path){return}
    $protocol=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_protocol_title') 'koboldcpp' (Get-AppText 'gui_connection_profile_protocol_message');if($null -eq $protocol){return}
    $modelId=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_model_title') '' (Get-AppText 'gui_connection_profile_model_message');if($null -eq $modelId){return}
    $inputMediaTypes=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_media_title') '' (Get-AppText 'gui_connection_profile_media_message');if($null -eq $inputMediaTypes){return}
    $embeddingModelId=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_embedding_model_title') '' (Get-AppText 'gui_connection_profile_embedding_model_message');if($null -eq $embeddingModelId){return}
    $tokenCountPath=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_token_path_title') '/api/extra/tokencount' (Get-AppText 'gui_connection_profile_token_path_message');if($null -eq $tokenCountPath){return}
    $tokenCountFormat=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_token_format_title') 'messages' (Get-AppText 'gui_connection_profile_token_format_message');if($null -eq $tokenCountFormat){return}
    $tokenCountField=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_token_field_title') 'value' (Get-AppText 'gui_connection_profile_token_field_message');if($null -eq $tokenCountField){return}
    $profile=[pscustomobject][ordered]@{id='local-'+[guid]::NewGuid().ToString('N');name=([string]$name).Trim();host=([string]$hostName).Trim();port=[string]$port;generate_path=([string]$path).Trim();protocol=([string]$protocol).Trim();model_id=([string]$modelId).Trim();input_media_types=@(([string]$inputMediaTypes -split ','|ForEach-Object{$_.Trim()}|Where-Object{$_}));embedding_model_id=([string]$embeddingModelId).Trim();embedding_path='/v1/embeddings';token_count_path=([string]$tokenCountPath).Trim();token_count_request_format=([string]$tokenCountFormat).Trim();token_count_response_field=([string]$tokenCountField).Trim()};$null=Save-AtaraxiaGuiConnectionProfileMutation 'add' $profile ''
}
function Edit-AtaraxiaGuiConnectionProfile {
    $profileId=[string]$ConnectionProfileSelector.SelectedValue;if([string]::IsNullOrWhiteSpace($profileId)){return};$config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$profile=@($settings.connection_profiles|Where-Object{[string]$_.id -ceq $profileId});if($profile.Count -ne 1){throw "Connection profile '$profileId' does not exist."};$current=$profile[0]
    $name=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_name_title') ([string]$current.name) (Get-AppText 'gui_connection_profile_name_message');if($null -eq $name){return}
    $hostName=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_host_title') ([string]$current.host) (Get-AppText 'gui_connection_profile_host_message');if($null -eq $hostName){return}
    $port=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_port_title') ([string]$current.port) (Get-AppText 'gui_connection_profile_port_message');if($null -eq $port){return}
    $path=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_path_title') ([string]$current.generate_path) (Get-AppText 'gui_connection_profile_path_message');if($null -eq $path){return}
    $protocol=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_protocol_title') ([string]$current.protocol) (Get-AppText 'gui_connection_profile_protocol_message');if($null -eq $protocol){return}
    $modelId=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_model_title') ([string]$current.model_id) (Get-AppText 'gui_connection_profile_model_message');if($null -eq $modelId){return}
    $inputMediaTypes=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_media_title') (@($current.input_media_types) -join ',') (Get-AppText 'gui_connection_profile_media_message');if($null -eq $inputMediaTypes){return}
    $embeddingModelId=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_embedding_model_title') ([string]$current.embedding_model_id) (Get-AppText 'gui_connection_profile_embedding_model_message');if($null -eq $embeddingModelId){return}
    $tokenCountPath=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_token_path_title') ([string]$current.token_count_path) (Get-AppText 'gui_connection_profile_token_path_message');if($null -eq $tokenCountPath){return}
    $tokenCountFormat=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_token_format_title') ([string]$current.token_count_request_format) (Get-AppText 'gui_connection_profile_token_format_message');if($null -eq $tokenCountFormat){return}
    $tokenCountField=Show-AtaraxiaInputDialog (Get-AppText 'gui_connection_profile_token_field_title') ([string]$current.token_count_response_field) (Get-AppText 'gui_connection_profile_token_field_message');if($null -eq $tokenCountField){return}
    $updated=[pscustomobject][ordered]@{id=$profileId;name=([string]$name).Trim();host=([string]$hostName).Trim();port=[string]$port;generate_path=([string]$path).Trim();protocol=([string]$protocol).Trim();model_id=([string]$modelId).Trim();input_media_types=@(([string]$inputMediaTypes -split ','|ForEach-Object{$_.Trim()}|Where-Object{$_}));embedding_model_id=([string]$embeddingModelId).Trim();embedding_path=[string]$current.embedding_path;token_count_path=([string]$tokenCountPath).Trim();token_count_request_format=([string]$tokenCountFormat).Trim();token_count_response_field=([string]$tokenCountField).Trim()};$null=Save-AtaraxiaGuiConnectionProfileMutation 'update' $updated $profileId
}
function Remove-AtaraxiaGuiConnectionProfile {
    $profileId=[string]$ConnectionProfileSelector.SelectedValue;if([string]::IsNullOrWhiteSpace($profileId)){return};$config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$profile=@($settings.connection_profiles|Where-Object{[string]$_.id -ceq $profileId});if($profile.Count -ne 1){throw "Connection profile '$profileId' does not exist."};$selected=$profile[0]
    $confirm=Show-AtaraxiaMessageDialog (Get-AppText 'gui_connection_profile_delete_confirm' @([string]$selected.name,[string]$selected.host,[string]$selected.port,[string]$selected.generate_path)) (Get-AppText 'gui_connection_profile_delete_title') 'warning' $true (Get-AppText 'gui_delete_action') (Get-AppText 'gui_cancel');if(-not $confirm){return}
    $null=Save-AtaraxiaGuiConnectionProfileMutation 'delete' $null $profileId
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
function Import-AtaraxiaExternalModelParameterPresets {
    if([bool]$script:modelParameterEditorState.dirty){$null=Show-AtaraxiaMessageDialog (Get-AppText 'gui_openwebui_model_import_save_edits') (Get-AppText 'gui_import_openwebui_model_presets') 'information';return}
    $selectedPath=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_import_openwebui_model_presets') -InitialDirectory ([Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments)) -Patterns @('*.json')
    if([string]::IsNullOrWhiteSpace([string]$selectedPath)){return}
    $review={param($Presets,$Ignored)$ignoredText=if(@($Ignored).Count -eq 0){Get-AppText 'gui_agent_profile_import_none'}else{@($Ignored) -join ', '};$message=Get-AppText 'gui_openwebui_model_import_preview' @([int]$Presets.Count,[string]$ignoredText);$json=ConvertTo-Json -InputObject @($Presets) -Depth 20;Show-AtaraxiaMultilineDialog (Get-AppText 'gui_import_openwebui_model_presets') $json $message}.GetNewClosure()
    $dependencies=[pscustomobject]@{
        read_source={param($Path)$item=Get-Item -LiteralPath ([string]$Path) -ErrorAction Stop;if($item.Length -gt 4194304){throw 'Open WebUI model JSON exceeds the 4 MiB import limit.'};([Text.UTF8Encoding]::new($false,$true)).GetString([IO.File]::ReadAllBytes([string]$Path))}.GetNewClosure()
        read_settings={ $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$config.koboldcpp_base_settings }.GetNewClosure()
        review=$review
        save={param($Settings)Save-AtaraxiaModelParameterPresetSettings $Settings;return $Settings}.GetNewClosure()
    }
    $result=Invoke-AtaraxiaExternalModelParameterPresetImport ([string]$selectedPath) $dependencies
    switch([string]$result.status){'empty'{$null=Show-AtaraxiaMessageDialog (Get-AppText 'gui_openwebui_model_import_empty' @([int]$result.skipped_count,[int]@($result.ignored_fields).Count)) (Get-AppText 'gui_import_openwebui_model_presets') 'information'};'cancelled'{return};'saved'{Build-AtaraxiaModelParameterControls;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openwebui_model_import_saved' @([int]$result.imported_count,[int]@($result.ignored_fields).Count))};default{throw 'Open WebUI model parameter import returned an unsupported result state.'}}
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
function Save-AtaraxiaSelectedCompanionModel([string]$Field,[object]$Selector) {
    $selected=$Selector.SelectedItem;if($null -eq $selected){return}
    if($script:modelParameterEditorState.dirty -and (Test-AtaraxiaModelParameterEditorOverwriteAllowed $script:modelParameterEditorState)){Save-AtaraxiaModelParameters}
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings
    $relative='';if(-not [string]::IsNullOrWhiteSpace([string]$selected.path)){$directory=[string]$settings.paths.model_directory;if(-not [IO.Path]::IsPathRooted($directory)){$directory=Join-Path (Split-Path -Parent $PSScriptRoot) $directory};$relative=Get-AtaraxiaModelRelativePath $directory ([string]$selected.path)}
    $settings.paths.($Field)=$relative;$settingsPath=Get-KoboldCppSettingsPath $config $RuntimeConfig.Text;Save-KoboldCppSettings $settingsPath $settings $script:guiJsonStore;$null=Set-AtaraxiaModelParameterEditorDirty $script:modelParameterEditorState $false
}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'model_selector' 'selection_change' {if((Test-AtaraxiaModelParameterEditorChangeAllowed $script:modelParameterEditorState) -and $null -ne $ModelFileSelector.SelectedItem){try{Save-AtaraxiaSelectedModel}catch{Report-AtaraxiaGuiError $_ 'select_model'}}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'transcription_model_selector' 'selection_change' {if((Test-AtaraxiaModelParameterEditorChangeAllowed $script:modelParameterEditorState) -and $null -ne $TranscriptionModelSelector.SelectedItem){try{Save-AtaraxiaSelectedCompanionModel 'transcription_model_file' $TranscriptionModelSelector}catch{Report-AtaraxiaGuiError $_ 'select_transcription_model'}}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'embedding_model_selector' 'selection_change' {if((Test-AtaraxiaModelParameterEditorChangeAllowed $script:modelParameterEditorState) -and $null -ne $EmbeddingModelSelector.SelectedItem){try{Save-AtaraxiaSelectedCompanionModel 'embedding_model_file' $EmbeddingModelSelector}catch{Report-AtaraxiaGuiError $_ 'select_embedding_model'}}}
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
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings;$ThinkingModeToggle.IsChecked=[bool]$config.thinking_enabled;Sync-AtaraxiaCoreWorkflowToggle;Sync-AtaraxiaConnectionProfileSelector $settings;$values=Get-AtaraxiaModelParameterValues $settings;Sync-AtaraxiaModelParameterPresetSelector $settings
    $getText={param($Key)Get-AppText $Key}.GetNewClosure()
    $editorState=$script:modelParameterEditorState
    $canOverwrite=Test-AtaraxiaModelParameterEditorOverwriteAllowed $editorState
    $onSaveAction={if(-not $canOverwrite){return};try{Save-AtaraxiaModelParameters}catch{Report-AtaraxiaGuiError $_ 'save_model_parameters'}}.GetNewClosure()
    $editorHandlers=New-AtaraxiaModelParameterEditorHandlers $editorState $onSaveAction
    $onDirty=$editorHandlers.on_dirty;$onSave=$editorHandlers.on_save
    $getInputResult=${function:Get-AtaraxiaModelParameterInputResult};$getStepValue=${function:Get-AtaraxiaModelParameterStepValue}
    $script:modelParameterControls=New-AtaraxiaWpfModelParameterControls -Panel $ParameterPanel -Definitions @(Get-AtaraxiaModelParameterDefinitions) -Values $values -Port $script:guiViewPort -Owner $window -GetText $getText -OnDirty $onDirty -OnSave $onSave -GetInputResult $getInputResult -GetStepValue $getStepValue
}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'connection_profile_add' 'activate' {try{Add-AtaraxiaGuiConnectionProfile}catch{Report-AtaraxiaGuiError $_ 'add_connection_profile'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'connection_profile_edit' 'activate' {try{Edit-AtaraxiaGuiConnectionProfile}catch{Report-AtaraxiaGuiError $_ 'edit_connection_profile'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'connection_profile_test' 'activate' {Test-AtaraxiaGuiConnectionProfile}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'connection_profile_delete' 'activate' {try{Remove-AtaraxiaGuiConnectionProfile}catch{Report-AtaraxiaGuiError $_ 'delete_connection_profile'}}Register-AtaraxiaGuiViewAction $script:guiViewPort 'connection_profile' 'selection_change' {if($script:connectionProfileLoading -or [string]::IsNullOrWhiteSpace([string]$ConnectionProfileSelector.SelectedValue)){return};try{$config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$catalog=Initialize-KoboldCppConnectionProfiles $settings @($settings.connection_profiles) ([string]$settings.active_connection_profile_id);$settingsPath=Get-KoboldCppSettingsPath $config $RuntimeConfig.Text;$save={param($value)Save-KoboldCppSettings $settingsPath $value $script:guiJsonStore}.GetNewClosure();$null=Set-KoboldCppActiveConnectionProfile $settings $catalog ([string]$ConnectionProfileSelector.SelectedValue) $save;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_connection_profile_selected' @([string]$ConnectionProfileSelector.SelectedItem.name))}catch{Report-AtaraxiaGuiError $_ 'select_connection_profile';try{$config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;Sync-AtaraxiaConnectionProfileSelector $settings}catch{}}}Register-AtaraxiaGuiViewAction $script:guiViewPort 'thinking_mode' 'activate' {try{$settingsPath=Get-KoboldCppSettingsPath (Get-AtaraxiaConfig) $RuntimeConfig.Text;$config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=$config.koboldcpp_base_settings;$settings.thinking_enabled=[bool]$ThinkingModeToggle.IsChecked;Save-KoboldCppSettings $settingsPath $settings $script:guiJsonStore;$config|Add-Member -NotePropertyName thinking_enabled -NotePropertyValue ([bool]$settings.thinking_enabled) -Force}catch{Report-AtaraxiaGuiError $_ 'save_thinking_mode'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'core_workflow' 'activate' {try{Set-AtaraxiaProjectCoreWorkflowEnabled (Get-ActiveProjectPath) ([bool]$CoreWorkflowToggle.IsChecked) $script:guiJsonStore}catch{Report-AtaraxiaGuiError $_ 'save_core_workflow'}}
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
Register-AtaraxiaGuiViewAction $script:guiViewPort 'import_model_parameter_presets' 'activate' {try{Import-AtaraxiaExternalModelParameterPresets}catch{Report-AtaraxiaGuiError $_ 'import_external_model_presets'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'save_parameter_preset' 'activate' {try{Save-AtaraxiaModelParameters;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_parameter_preset_saved')}catch{Report-AtaraxiaGuiError $_ 'save_parameter_preset'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'save_as_parameter_preset' 'activate' {try{Save-AtaraxiaModelParameterPresetAs}catch{Report-AtaraxiaGuiError $_ 'create_parameter_preset'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'rename_parameter_preset' 'activate' {try{Rename-AtaraxiaCurrentModelParameterPreset}catch{Report-AtaraxiaGuiError $_ 'rename_parameter_preset'}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'delete_parameter_preset' 'activate' {try{Remove-AtaraxiaCurrentModelParameterPreset}catch{Report-AtaraxiaGuiError $_ 'delete_parameter_preset'}}
function Get-ProjectsRoot { Join-Path $projectRoot 'projects' }
function Get-TaskDirectory { $settings=Get-AtaraxiaConfig; Join-Path (Get-ProjectsRoot) ([string]$settings.project_name) }
function Get-ActiveProjectPath { Join-Path (Get-ProjectsRoot) ([string](Get-AtaraxiaConfig).project_name) }
function Sync-AtaraxiaCoreWorkflowToggle {
    $projectName=[string](Get-AtaraxiaConfig).project_name
    if([string]::IsNullOrWhiteSpace($projectName)){$CoreWorkflowToggle.IsEnabled=$false;$CoreWorkflowToggle.IsChecked=$true;return}
    $CoreWorkflowToggle.IsEnabled=$true
    $CoreWorkflowToggle.IsChecked=[bool](Get-AtaraxiaProjectCoreWorkflowEnabled (Get-ActiveProjectPath) $script:guiJsonStore)
}
function Reset-LoadedTask {
    $script:guiScreenState=Reset-AtaraxiaGuiScreenTask $script:guiScreenState;$script:guiPromptInspectionEvents=@();$InspectPrompt.IsEnabled=$false;$TaskName.Text='';$Workspace.Text='';$Goal.Text='';Set-AtaraxiaGuiSelectedMediaPaths @();Set-AtaraxiaGuiViewValue $script:guiViewPort 'session_title' '';$Conversation.ItemsSource=@()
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

function Start-AtaraxiaGuiRelatedConversationSearch([object]$Session) {
    Assert-ProjectManagerIdle
    if($null -ne $script:imageCaptionOperation -or $null -ne $script:relatedConversationSearchOperation -or $null -ne $script:messageTranslationOperation -or $null -ne $script:microphoneCaptureOperation -or $null -ne $script:audioTranscriptionOperation){Show-AtaraxiaMessageDialog (Get-AppText 'gui_related_conversation_search_busy') (Get-AppText 'gui_related_conversation_search_title') 'information';return}
    if($null -eq $Session -or [string]::IsNullOrWhiteSpace([string]$Session.path)){throw 'Related conversation search requires a selected session.'}
    $projectsRoot=[IO.Path]::GetFullPath((Get-ProjectsRoot)).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar);$sessionPath=[IO.Path]::GetFullPath([string]$Session.path)
    if(-not $sessionPath.StartsWith($projectsRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Related conversation search refused a session outside the projects root.'}
    $query=Show-AtaraxiaInputDialog (Get-AppText 'gui_related_conversation_search_title') '' (Get-AppText 'gui_related_conversation_search_message');if([string]::IsNullOrWhiteSpace([string]$query)){return}
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$modelId=[string]$settings.server.embedding_model_id
    if([string]::IsNullOrWhiteSpace($modelId)){Show-AtaraxiaMessageDialog (Get-AppText 'gui_related_conversation_embedding_unavailable') (Get-AppText 'gui_related_conversation_search_title') 'warning';return}
    $conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore
    $searchEntries=@(Get-AtaraxiaGuiRelatedConversationSearchEntries @($conversation.entries));$operation=Start-AtaraxiaGuiRelatedConversationSearchAsync $projectRoot $searchEntries ([string]$query) ([string]$config.api_server) $modelId ([string]$settings.server.embedding_path);$script:relatedConversationSearchOperation=$operation
    $timerState=[pscustomobject]@{handle=$null;operation=$operation};$tick={
        if(-not [bool]$timerState.operation.async.IsCompleted){return}
        if($null -ne $timerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $timerState.handle;$timerState.handle=$null}
        try{$result=Complete-AtaraxiaGuiRelatedConversationSearch $timerState.operation;$lines=[System.Collections.Generic.List[string]]::new();foreach($item in @($result.results)){$stamp=[string]$item.timestamp;$localTime=$stamp;$parsed=[DateTimeOffset]::MinValue;if([DateTimeOffset]::TryParse($stamp,[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::AssumeUniversal,[ref]$parsed)){$localTime=$parsed.ToLocalTime().ToString('g',[Globalization.CultureInfo]::CurrentCulture)};$lines.Add(('[{0}] {1:P0} — {2}' -f $localTime,[double]$item.similarity,[string]$item.body))};$text=if($lines.Count -gt 0){$lines -join ([Environment]::NewLine+([Environment]::NewLine))}else{Get-AppText 'gui_related_conversation_no_results'};Show-AtaraxiaReadonlyTextDialog (Get-AppText 'gui_related_conversation_search_title') $text (Get-AppText 'gui_related_conversation_result_message')}
        catch{Report-AtaraxiaGuiError $_ 'related_conversation_search'}finally{$script:relatedConversationSearchOperation=$null}
    }.GetNewClosure();$timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $tick;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_related_conversation_searching')
}

function Start-AtaraxiaGuiImageCaption {
    Assert-ProjectManagerIdle
    if($null -ne $script:imageCaptionOperation -or $null -ne $script:audioTranscriptionOperation -or $null -ne $script:microphoneCaptureOperation -or $null -ne $script:relatedConversationSearchOperation -or $null -ne $script:messageTranslationOperation){Show-AtaraxiaMessageDialog (Get-AppText 'gui_message_translation_busy') (Get-AppText 'gui_caption_image') 'information';return}
    $path=[string]$SelectedMediaSelector.SelectedValue;if([string]::IsNullOrWhiteSpace($path) -or [IO.Path]::GetExtension($path).ToLowerInvariant() -notin @('.png','.jpg','.jpeg','.webp')){return}
    if([string]::IsNullOrWhiteSpace([string]$Workspace.Text) -or -not [IO.Directory]::Exists([string]$Workspace.Text)){throw 'Choose an existing workspace before describing an image.'}
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;if(-not (Test-AtaraxiaLocalImageCaptionSupported $config)){Show-AtaraxiaMessageDialog (Get-AppText 'gui_caption_image_unavailable') (Get-AppText 'gui_caption_image') 'warning';return}
    $prompt=Show-AtaraxiaInputDialog (Get-AppText 'gui_caption_image_prompt_title') '' (Get-AppText 'gui_caption_image_prompt_message');if($null -eq $prompt){return}
    Assert-AtaraxiaGuiMediaSelection ([string]$Workspace.Text) @($path);$harness=Import-AgentHarnessSettings $config $RuntimeConfig.Text $script:guiJsonStore;$harness.workspace.max_media_bytes=[Math]::Min([long]$harness.workspace.max_media_bytes,10485760);$harness.workspace.max_total_media_bytes=[Math]::Min([long]$harness.workspace.max_total_media_bytes,10485760);$dependencies=New-AgentWorkspaceFileSystemDependencies;$media=@(Get-AgentWorkspaceMedia -WorkspaceDirectory ([string]$Workspace.Text) -Settings $harness -Dependencies $dependencies -MediaPaths @($path) -OnlySelectedMedia);if($media.Count -ne 1 -or -not [string]$media[0].mime_type.StartsWith('image/',[StringComparison]::OrdinalIgnoreCase)){throw 'Selected image is missing, unsupported, or exceeds the captioning limit.'}
    $captionConfig=[pscustomobject][ordered]@{api_server=[string]$config.api_server;generate_path=[string]$config.generate_path;protocol=[string]$config.protocol;model_id=[string]$config.model_id;input_media_types=@($config.input_media_types)};$operation=Start-AtaraxiaGuiImageCaptionAsync $projectRoot $captionConfig $media[0] ([string]$prompt);$script:imageCaptionOperation=$operation;$timerState=[pscustomobject]@{handle=$null;operation=$operation;path=$path}
    $tick={if(-not [bool]$timerState.operation.async.IsCompleted){return};if($null -ne $timerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $timerState.handle;$timerState.handle=$null};try{$result=Complete-AtaraxiaGuiImageCaption $timerState.operation;$reviewAdapter={param($Suggested)Show-AtaraxiaMultilineDialog (Get-AppText 'gui_caption_image_review_title') ([string]$Suggested) (Get-AppText 'gui_caption_image_review_message')}.GetNewClosure();$reviewState=Complete-AtaraxiaGuiImageCaptionReview ([string]$Goal.Text) ([string]$result.caption.caption) ([string]$timerState.path) ([string]$SelectedMediaSelector.SelectedValue) ([int]$Goal.SelectionStart) ([int]$Goal.SelectionLength) $reviewAdapter;if($reviewState.status -ceq 'stale_selection'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_caption_image_stale');return};if($reviewState.status -ceq 'cancelled'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_caption_image_cancelled');return};$Goal.Text=[string]$reviewState.text;$Goal.SelectionStart=[int]$reviewState.selection_start;$Goal.SelectionLength=[int]$reviewState.selection_length;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'goal';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_caption_image_inserted')}catch{Report-AtaraxiaGuiError $_ 'image_caption';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_caption_image_unavailable')}finally{$script:imageCaptionOperation=$null}}.GetNewClosure()
    $timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $tick;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_caption_image_running')
}

function Start-AtaraxiaGuiAudioTranscription {
    Assert-ProjectManagerIdle
    if($null -ne $script:imageCaptionOperation -or $null -ne $script:microphoneCaptureOperation -or $null -ne $script:audioTranscriptionOperation -or $null -ne $script:relatedConversationSearchOperation -or $null -ne $script:messageTranslationOperation){Show-AtaraxiaMessageDialog (Get-AppText 'gui_message_translation_busy') (Get-AppText 'gui_transcribe_audio') 'information';return}
    $path=[string]$SelectedMediaSelector.SelectedValue;if([string]::IsNullOrWhiteSpace($path) -or [IO.Path]::GetExtension($path).ToLowerInvariant() -notin @('.wav','.mp3','.flac')){return}
    if([string]::IsNullOrWhiteSpace([string]$Workspace.Text) -or -not [IO.Directory]::Exists([string]$Workspace.Text)){throw 'Choose an existing workspace before transcribing audio.'}
    $config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;if([string]$config.protocol -cne 'koboldcpp'){Show-AtaraxiaMessageDialog (Get-AppText 'gui_transcription_unavailable') (Get-AppText 'gui_transcribe_audio') 'warning';return}
    Assert-AtaraxiaGuiMediaSelection ([string]$Workspace.Text) @($path);$harness=Import-AgentHarnessSettings $config $RuntimeConfig.Text $script:guiJsonStore;$harness.workspace.max_media_bytes=[Math]::Min([long]$harness.workspace.max_media_bytes,10485760);$harness.workspace.max_total_media_bytes=[Math]::Min([long]$harness.workspace.max_total_media_bytes,10485760);$dependencies=New-AgentWorkspaceFileSystemDependencies;$media=@(Get-AgentWorkspaceMedia -WorkspaceDirectory ([string]$Workspace.Text) -Settings $harness -Dependencies $dependencies -MediaPaths @($path) -OnlySelectedMedia);if($media.Count -ne 1){throw 'Selected audio is missing, unsupported, or exceeds the transcription limit.'}
    $operation=Start-AtaraxiaGuiAudioTranscriptionAsync $projectRoot ([string]$config.api_server) $media[0] 'auto';$script:audioTranscriptionOperation=$operation;$timerState=[pscustomobject]@{handle=$null;operation=$operation}
    $tick={if(-not [bool]$timerState.operation.async.IsCompleted){return};if($null -ne $timerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $timerState.handle;$timerState.handle=$null};try{$result=Complete-AtaraxiaGuiAudioTranscription $timerState.operation;$insertion=Insert-AtaraxiaGuiTranscriptionText ([string]$Goal.Text) ([string]$result.transcription.transcript) ([int]$Goal.SelectionStart) ([int]$Goal.SelectionLength);$Goal.Text=[string]$insertion.text;$Goal.SelectionStart=[int]$insertion.selection_start;$Goal.SelectionLength=0;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'goal';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_transcription_inserted')}catch{Report-AtaraxiaGuiError $_ 'audio_transcription';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_transcription_unavailable')}finally{$script:audioTranscriptionOperation=$null}}.GetNewClosure()
    $timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $tick;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_transcription_running')
}

function Start-AtaraxiaGuiMicrophoneCapture {
    if($null -ne $script:microphoneCaptureOperation){$script:microphoneCaptureOperation.stop_event.Set()|Out-Null;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_microphone_running');return}
    Assert-ProjectManagerIdle
    if($null -ne $script:imageCaptionOperation -or $null -ne $script:microphoneCaptureOperation -or $null -ne $script:audioTranscriptionOperation -or $null -ne $script:relatedConversationSearchOperation -or $null -ne $script:messageTranslationOperation){Show-AtaraxiaMessageDialog (Get-AppText 'gui_message_translation_busy') (Get-AppText 'gui_microphone_start') 'information';return}
    if(-not ('Ataraxia.Audio.WinMmCapture' -as [type])){Add-Type -Path (Join-Path $projectRoot 'scripts/adapters/WinMmAudioCapture.cs')}
    if([Ataraxia.Audio.WinMmCapture]::GetInputDeviceCount() -lt 1){throw 'No Windows microphone input device is available.'}
    $stopEvent=[Threading.ManualResetEvent]::new($false);$operation=Start-AtaraxiaGuiMicrophoneCaptureAsync $projectRoot $stopEvent 60 10485760;$script:microphoneCaptureOperation=$operation;$timerState=[pscustomobject]@{handle=$null;operation=$operation;stage='capture'}
    $tick={
        if(-not [bool]$timerState.operation.async.IsCompleted){return}
        if($null -ne $timerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $timerState.handle;$timerState.handle=$null}
        try{
            if($timerState.stage -ceq 'capture'){$captured=Complete-AtaraxiaGuiMicrophoneCapture $timerState.operation;$script:microphoneCaptureOperation=$null;$timerState.stage='transcription';$config=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;if([string]$config.protocol -cne 'koboldcpp'){throw 'Local microphone transcription requires KoboldCpp.'};$timerState.operation=Start-AtaraxiaGuiAudioTranscriptionAsync $projectRoot ([string]$config.api_server) $captured.audio 'auto';$script:audioTranscriptionOperation=$timerState.operation;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_transcription_running');$timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $timerState.tick;return}
            $result=Complete-AtaraxiaGuiAudioTranscription $timerState.operation;$insertion=Insert-AtaraxiaGuiTranscriptionText ([string]$Goal.Text) ([string]$result.transcription.transcript) ([int]$Goal.SelectionStart) ([int]$Goal.SelectionLength);$Goal.Text=[string]$insertion.text;$Goal.SelectionStart=[int]$insertion.selection_start;$Goal.SelectionLength=0;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'goal';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_transcription_inserted')
        }catch{if($timerState.stage -ceq 'capture'){$script:microphoneCaptureOperation=$null};Report-AtaraxiaGuiError $_ 'microphone_transcription';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_transcription_unavailable')}
        finally{if($timerState.stage -ceq 'transcription'){$script:audioTranscriptionOperation=$null};$MicrophoneCapture.ToolTip=Get-AppText 'gui_microphone_start';Set-AtaraxiaWpfAutomationName $MicrophoneCapture (Get-AppText 'gui_microphone_start')}
    }.GetNewClosure()
    $timerState.tick=$tick;$timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $timerState.tick;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_microphone_running');$MicrophoneCapture.ToolTip=Get-AppText 'gui_microphone_stop';Set-AtaraxiaWpfAutomationName $MicrophoneCapture (Get-AppText 'gui_microphone_stop')
}

function Start-AtaraxiaGuiMessageTranslation([string]$SourceText) {
    Assert-ProjectManagerIdle
    if($null -ne $script:imageCaptionOperation -or $null -ne $script:relatedConversationSearchOperation -or $null -ne $script:messageTranslationOperation -or $null -ne $script:microphoneCaptureOperation -or $null -ne $script:audioTranscriptionOperation){Show-AtaraxiaMessageDialog (Get-AppText 'gui_message_translation_busy') (Get-AppText 'gui_message_translation_title') 'information';return}
    if([string]::IsNullOrWhiteSpace($SourceText)){return}
    $defaultLanguage=if([string](Get-AtaraxiaConfig).interface_language -ceq 'ja'){'English'}else{'Japanese'};$targetLanguage=Show-AtaraxiaInputDialog (Get-AppText 'gui_message_translation_title') $defaultLanguage (Get-AppText 'gui_message_translation_target');if([string]::IsNullOrWhiteSpace([string]$targetLanguage)){return}
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$translationConfig=[pscustomobject][ordered]@{api_server=[string]$config.api_server;generate_path=[string]$config.generate_path;protocol=[string]$config.protocol;model_id=[string]$config.model_id}
    $operation=Start-AtaraxiaGuiMessageTranslationAsync $projectRoot $SourceText ([string]$targetLanguage) $translationConfig;$script:messageTranslationOperation=$operation;$timerState=[pscustomobject]@{handle=$null;operation=$operation}
    $tick={if(-not [bool]$timerState.operation.async.IsCompleted){return};if($null -ne $timerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $timerState.handle;$timerState.handle=$null};try{$result=Complete-AtaraxiaGuiMessageTranslation $timerState.operation;$text=(Get-AppText 'gui_message_translation_source')+[Environment]::NewLine+[string]$result.translation.source+[Environment]::NewLine+[Environment]::NewLine+(Get-AppText 'gui_message_translation_result' @([string]$result.translation.target_language))+[Environment]::NewLine+[string]$result.translation.translation;Show-AtaraxiaReadonlyTextDialog (Get-AppText 'gui_message_translation_title') $text (Get-AppText 'gui_message_translation_notice')}catch{Report-AtaraxiaGuiError $_ 'message_translation'}finally{$script:messageTranslationOperation=$null}}.GetNewClosure()
    $timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $tick;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_message_translation_running')
}
function Load-AtaraxiaTask([string]$Path) {
    $script:guiPromptInspectionEvents=@();$InspectPrompt.IsEnabled=$false
    if(-not(Test-AtaraxiaStoreFile $Path $script:guiJsonFileStore)){throw "Task file was not found: $Path"}
    $sessionDirectory=Split-Path -Parent $Path;$metadataPath=Join-Path $sessionDirectory 'session.json';$conversationPath=Join-Path $sessionDirectory 'conversation.json';$journalPath=Join-Path $sessionDirectory 'request-transaction.json'
    $null=Resolve-AtaraxiaGuiRequestTransaction $Path $metadataPath $conversationPath $journalPath $script:guiRequestPersistence
    $recovery=Resolve-AtaraxiaSessionInterruptedTurns $sessionDirectory $script:guiSessionStore;if($recovery.status -eq 'recovered' -and $recovery.interrupted_count -gt 0){Write-AtaraxiaGuiWorkflowDebug 'gui_interrupted_turns_recovered' ([ordered]@{count=[int]$recovery.interrupted_count})}
    $task=Read-AtaraxiaGuiJsonFile $Path
    if($null -eq $task.PSObject.Properties['workflow'] -or $null -eq $task.PSObject.Properties['roles']){throw 'The selected file is not an Ataraxia task.'}
    $null=Set-AtaraxiaGuiScreenTask $script:guiScreenState $Path
    $TaskName.Text=[string]$task.name;$Workspace.Text=[string]$task.working_directory;$Goal.Text=[string]$task.goal;Set-AtaraxiaGuiSelectedMediaPaths @()
    Refresh-AtaraxiaConversation
    $RunTask.IsEnabled=$true
    Set-AtaraxiaGuiStatusText (Get-AppText 'gui_ready');Update-AtaraxiaGuiRequestQueuePresentation
}

function Save-AtaraxiaTask {
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){throw 'No session task is loaded.'}
    $task=Read-AtaraxiaGuiJsonFile $script:guiScreenState.task_path
    $task.goal=[string]$Goal.Text;$task.working_directory=[string]$Workspace.Text
    Write-AtaraxiaJsonStoreFile $script:guiScreenState.task_path $task $script:guiJsonStore 100
}

function Test-AtaraxiaReporterContinuationAvailable([object]$Task,[object]$State) {
    if($null -eq $Task -or $null -eq $State){return $false}
    try{$copy=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $State -Depth 100);$null=Enter-AgentReporterContinuation $Task $copy;return $true}catch{return $false}
}

function Update-AtaraxiaGuiBranchNavigation([object]$SessionMetadata) {
    if($null -eq $BranchNavigationSelector){return}
    $script:guiBranchNavigationSessions=@();$navigation=$null
    if($null -ne $SessionMetadata -and $null -ne $script:guiProjectSessionOverview){
        $sessionDirectory=Split-Path -Parent $script:guiScreenState.task_path;$projectName=Split-Path -Leaf (Split-Path -Parent (Split-Path -Parent $sessionDirectory));$project=@($script:guiProjectSessionOverview.projects|Where-Object{[string]$_.name -ieq $projectName})
        if($project.Count -eq 1){$navigation=Get-AtaraxiaGuiSessionBranchNavigation @($project[0].sessions) ([string]$SessionMetadata.id);if($navigation.can_navigate){$script:guiBranchNavigationSessions=@(foreach($session in $navigation.sessions){$copy=$session.PSObject.Copy();$copy|Add-Member -NotePropertyName project_name -NotePropertyValue $projectName -Force;$copy})}}
    }
    $script:updatingBranchNavigation=$true
    try{
        Set-AtaraxiaGuiViewItems $script:guiViewPort 'branch_navigation' @($script:guiBranchNavigationSessions)
        Set-AtaraxiaGuiViewValue $script:guiViewPort 'branch_navigation_visibility' ([bool](@($script:guiBranchNavigationSessions).Count -gt 1));Set-AtaraxiaGuiViewValue $script:guiViewPort 'side_chat_visibility' ([bool](-not [string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)))
        Set-AtaraxiaGuiViewValue $script:guiViewPort 'branch_overview' ([bool](@($script:guiBranchNavigationSessions).Count -gt 1))
        Set-AtaraxiaGuiViewValue $script:guiViewPort 'branch_navigation' $(if(@($script:guiBranchNavigationSessions).Count -gt 1){[string]$SessionMetadata.id}else{''})
    }finally{$script:updatingBranchNavigation=$false}
}

function Start-AtaraxiaGuiSessionBranchMap {
    if(@($script:guiBranchNavigationSessions).Count -lt 2){return}
    try{$dialog=New-AtaraxiaWpfSessionBranchMapDialog $window @($script:guiBranchNavigationSessions) (Get-AppText 'gui_branch_map_title') (Get-AppText 'gui_branch_map_message') (Get-AppText 'gui_branch_map_open') (Get-AppText 'gui_cancel');$null=$dialog.window.ShowDialog();$selected=@($script:guiBranchNavigationSessions|Where-Object{[string]$_.id -ceq [string]$dialog.state.result});if($selected.Count -ne 1){return};$currentPath=if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){''}else{[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path))};if($currentPath -ine [IO.Path]::GetFullPath([string]$selected[0].path)){Select-AtaraxiaDrawerSession ([string]$selected[0].project_name) $selected[0]}}catch{Report-AtaraxiaGuiError $_ 'navigate_session_branch_map'}
}

function Refresh-AtaraxiaConversation {
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){Set-AtaraxiaGuiViewValue $script:guiViewPort 'session_title' '';Update-AtaraxiaGuiBranchNavigation $null;Set-AtaraxiaGuiViewValue $script:guiViewPort 'continue_answer_enabled' $false;$Conversation.ItemsSource=@();if($null -ne $LoadEarlierMessages){$LoadEarlierMessages.Visibility=[Windows.Visibility]::Collapsed};Update-AtaraxiaScrollToLatestButton;return}
    $taskDirectory=Split-Path -Parent $script:guiScreenState.task_path;$conversationPath=Join-Path $taskDirectory 'conversation.json';$statePath=Join-Path $taskDirectory 'state.json'
    $conversationData=Get-AtaraxiaConversation $conversationPath
    $state=if(Test-AtaraxiaStoreFile $statePath $script:guiJsonFileStore){Read-AtaraxiaGuiJsonFile $statePath 2097152}else{[pscustomobject]@{history=@()}}
    if($null -eq $state.PSObject.Properties['history']){$state|Add-Member -NotePropertyName history -NotePropertyValue @() -Force}
    $task=Read-AtaraxiaGuiJsonFile $script:guiScreenState.task_path;$metadataPath=Join-Path $taskDirectory 'session.json';$sessionMetadata=if(Test-AtaraxiaStoreFile $metadataPath $script:guiJsonFileStore){Read-AtaraxiaGuiJsonFile $metadataPath 262144}else{$null};Set-AtaraxiaGuiViewValue $script:guiViewPort 'continue_answer_enabled' ([string]::IsNullOrWhiteSpace([string]$Goal.Text) -and (Test-AtaraxiaReporterContinuationAvailable $task $state))
    Set-AtaraxiaGuiViewValue $script:guiViewPort 'session_title' (Get-AtaraxiaGuiSessionDisplayTitle $sessionMetadata $task);Update-AtaraxiaGuiBranchNavigation $sessionMetadata
    $allView=ConvertTo-AtaraxiaConversationView $conversationData $state (Get-AtaraxiaRoleIconGeometry (Join-Path $projectRoot 'assets/role-icons')) $task ([string]$script:guiLocalizedPresentation.labels.final_answer) (Get-AppText 'gui_imported_assistant') (Get-AppText 'gui_imported_system_context' @('{0}')) (Get-AppText 'gui_attachments') (Get-AppText 'gui_response_time' @('{0}'))
    $sessionKey=[IO.Path]::GetFullPath($script:guiScreenState.task_path);if($script:conversationPageSession -cne $sessionKey){$script:conversationPageSession=$sessionKey;$script:conversationVisibleCount=40};if($script:conversationVisibleCount -lt 1){$script:conversationVisibleCount=40};$page=Get-AtaraxiaConversationDisplayPage $allView $script:conversationVisibleCount 20;$view=$page.items
    $hasImageAttachments=@($view|Where-Object{$_.kind -eq 'user'}|ForEach-Object{@($_.attachments|Where-Object{[string]$_ -match '(?i)\.(png|jpe?g)$'})}).Count -gt 0
    if($hasImageAttachments){try{$previewWorkspaceDirectory=Resolve-AgentWorkspaceDirectory ([string]$task.working_directory) $taskDirectory;$previewSettings=Import-AgentHarnessSettings (Get-AtaraxiaConfig) $RuntimeConfig.Text $script:guiJsonStore;$previewSettings.workspace.max_media_bytes=[Math]::Min([long]$previewSettings.workspace.max_media_bytes,2097152);$previewSettings.workspace.max_total_media_bytes=[Math]::Min([long]$previewSettings.workspace.max_total_media_bytes,8388608);$previewDependencies=New-AgentWorkspaceFileSystemDependencies;$readSelectedPreviewMedia={param($WorkspaceDirectory,$Settings,$Dependencies,[string[]]$Paths)Get-AgentWorkspaceMedia -WorkspaceDirectory $WorkspaceDirectory -Settings $Settings -Dependencies $Dependencies -MediaPaths $Paths -OnlySelectedMedia}.GetNewClosure();$null=Get-AtaraxiaWpfConversationImagePreviewData $view $previewWorkspaceDirectory $previewSettings $previewDependencies $readSelectedPreviewMedia}catch{$null=Set-AtaraxiaWpfConversationImagePreviews $view @()}}else{$null=Set-AtaraxiaWpfConversationImagePreviews $view @()}
    if($null -ne $LoadEarlierMessages){$LoadEarlierMessages.Visibility=if($page.has_earlier){[Windows.Visibility]::Visible}else{[Windows.Visibility]::Collapsed};$LoadEarlierMessages.Content=Get-AppText 'gui_load_earlier_messages' @([string]$page.hidden_count)}
    Write-AtaraxiaGuiWorkflowDebug 'gui_conversation_refreshed' ([ordered]@{task_path=[IO.Path]::GetFullPath($script:guiScreenState.task_path);conversation_item_count=@($view).Count;history_count=@($state.history).Count})
    Set-AtaraxiaGuiViewItems $script:guiViewPort 'conversation' $view
    Wire-AtaraxiaRequestCopyMenus
    Schedule-AtaraxiaGuiViewCallback $script:guiViewPort 'layout_idle' { Register-AtaraxiaWpfSmoothExpanders $Conversation $script:guiViewPort $script:wpfSmoothExpanderRegistry $script:shouldReduceMotion; $null=Set-AtaraxiaWpfConversationWidth $window ([int]$script:guiDisplaySettings.width_percent);if($script:loadingEarlierConversation){$script:loadingEarlierConversation=$false}elseif(Test-AtaraxiaGuiShouldAutoScroll $script:guiDisplaySettings){Invoke-AtaraxiaGuiViewOperation $script:guiViewPort scroll_to_end 'conversation_scroll'};Update-AtaraxiaScrollToLatestButton }
}

function Update-AtaraxiaScrollToLatestButton {
    if($null -eq $ConversationScrollViewer -or $null -eq $ScrollToLatest){return}
    Invoke-AtaraxiaGuiViewOperation $script:guiViewPort sync_scroll_to_latest_visibility 'scroll_latest' 'conversation_scroll'
}

function Wire-AtaraxiaRequestCopyMenus {
    $onAction={param($Action,$EntryIndex,$Body,$CandidateId,$Excerpt,$MessageMetadata)Invoke-AtaraxiaConversationQueryAction ([string]$Action) ([int]$EntryIndex) ([string]$Body) ([string]$CandidateId) ([string]$Excerpt) $MessageMetadata}.GetNewClosure()
    $onError={param($Failure)Report-AtaraxiaGuiError $Failure 'register_conversation_query_menus'}.GetNewClosure()
    $compareLabel='';try{$profileSettings=Import-KoboldCppSettings (Get-AtaraxiaConfig) $RuntimeConfig.Text $script:guiJsonStore;if(@($profileSettings.connection_profiles).Count -ge 2){$compareLabel=[string]$script:guiLocalizedPresentation.menu_labels.compare_models}}catch{}
    $registration=New-AtaraxiaWpfConversationQueryMenuRegistrationCallback $Conversation $script:guiViewPort $script:guiLocalizedPresentation.menu_labels.copy_request $script:guiLocalizedPresentation.menu_labels.edit_request $onAction $onError $script:guiLocalizedPresentation.menu_labels.regenerate_request $script:guiLocalizedPresentation.menu_labels.branch_request $script:guiLocalizedPresentation.menu_labels.previous_response $script:guiLocalizedPresentation.menu_labels.next_response $script:guiLocalizedPresentation.menu_labels.exclude_from_agent_context $script:guiLocalizedPresentation.menu_labels.include_in_agent_context $script:guiLocalizedPresentation.menu_labels.translate_message $script:guiLocalizedPresentation.menu_labels.narrate_message $script:guiLocalizedPresentation.menu_labels.stop_narration $compareLabel $script:guiLocalizedPresentation.menu_labels.suggest_follow_ups $script:guiLocalizedPresentation.menu_labels.preview_workspace_artifacts $script:guiLocalizedPresentation.menu_labels.search_web $script:guiLocalizedPresentation.menu_labels.quote_selection $script:guiLocalizedPresentation.menu_labels.feedback_positive $script:guiLocalizedPresentation.menu_labels.feedback_negative $script:guiLocalizedPresentation.menu_labels.feedback_clear $script:guiLocalizedPresentation.menu_labels.favorite_response $script:guiLocalizedPresentation.menu_labels.unfavorite_response $script:guiLocalizedPresentation.menu_labels.copy_code_blocks $script:guiLocalizedPresentation.menu_labels.compare_responses $script:guiLocalizedPresentation.menu_labels.export_message $script:guiLocalizedPresentation.menu_labels.refine_response
    Schedule-AtaraxiaGuiViewCallback $script:guiViewPort 'layout_idle' $registration
    $countAction={param($Body,$Role)Start-AtaraxiaGuiMessageTokenCount ([string]$Body) ([string]$Role)}.GetNewClosure();$countRegistration={try{$null=Register-AtaraxiaWpfMessageTokenCountMenus $Conversation $script:guiViewPort (Get-AppText 'gui_message_token_count_menu') $countAction}catch{Report-AtaraxiaGuiError $_ 'register_message_token_count_menus'}}.GetNewClosure();Schedule-AtaraxiaGuiViewCallback $script:guiViewPort 'layout_idle' $countRegistration
}

function Show-AtaraxiaWorkspaceArtifactPreview([int]$EntryIndex,[string]$Body,[string]$CandidateId) {
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -or [string]::IsNullOrWhiteSpace($CandidateId)){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_artifact_preview_stale');return}
    $sessionPath=Split-Path -Parent $script:guiScreenState.task_path;$conversationPath=Join-Path $sessionPath 'conversation.json';$conversation=Get-AtaraxiaConversation $conversationPath $script:guiConversationStore;$entries=@($conversation.entries);$latest=-1
    for($index=$entries.Count-1;$index -ge 0;$index--){if([string]$entries[$index].kind -ceq 'user_query'){$latest=$index;break}}
    if($latest -ne $EntryIndex -or $EntryIndex -lt 0 -or [string]$entries[$EntryIndex].body -cne $Body -or [string]$entries[$EntryIndex].turn_status -cne 'completed' -or [string]$entries[$EntryIndex].active_candidate_id -cne $CandidateId){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_artifact_preview_stale');return}
    $candidate=@($entries[$EntryIndex].response_candidates|Where-Object{[string]$_.id -ceq $CandidateId});if($candidate.Count -ne 1){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_artifact_preview_stale');return}
    $baseSnapshot=Get-AtaraxiaSessionTurnSnapshot $sessionPath $conversation $EntryIndex 'base';$completedSnapshot=Get-AtaraxiaSessionTurnSnapshot $sessionPath $conversation $EntryIndex 'completed' $CandidateId
    if($null -eq $baseSnapshot -or $null -eq $completedSnapshot -or [string]$completedSnapshot.manifest.response_text -cne [string]$candidate[0].response_text){throw 'The selected response does not have matching verified workspace snapshots.'}
    $artifacts=@(Get-AtaraxiaWorkspaceArtifactPreviewItems $baseSnapshot $completedSnapshot);if($artifacts.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_artifact_preview_empty');return}
    $readBytes={param($SourcePath)$sourceItem=Get-Item -LiteralPath ([string]$SourcePath) -Force -ErrorAction Stop;if(($sourceItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or $sourceItem.PSIsContainer -or [long]$sourceItem.Length -gt 1048576){throw 'Workspace artifact snapshot source is unsafe or exceeds the preview size limit.'};return ,[IO.File]::ReadAllBytes([string]$SourcePath)}.GetNewClosure();$loadContent={param($Artifact)Read-AtaraxiaWorkspaceArtifactPreviewContent $Artifact $readBytes}.GetNewClosure()
    $dialog=New-AtaraxiaWpfWorkspaceArtifactPreviewDialog $window $artifacts (Get-AppText 'gui_artifact_preview_title') (Get-AppText 'gui_artifact_preview_description') (Get-AppText 'gui_artifact_preview_close') (Get-AppText 'gui_artifact_preview_unsupported') (Get-AppText 'gui_artifact_preview_too_large') (Get-AppText 'gui_artifact_preview_invalid') $loadContent;$null=$dialog.window.ShowDialog()
}

function Edit-AtaraxiaGuiMcpServers {
    try{$servers=@(Get-AtaraxiaGuiMcpServers)}catch{Report-AtaraxiaGuiError $_ 'load_mcp_settings';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid');return}
    $initial=ConvertTo-Json -InputObject ([pscustomobject]@{servers=$servers}) -Depth 12
    $edited=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_mcp_servers_editor_title') $initial (Get-AppText 'gui_mcp_servers_editor_message')
    if($null -eq $edited){return}
    try{$null=Save-AtaraxiaGuiMcpServers ([string]$edited);Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_saved')}catch{Report-AtaraxiaGuiError $_ 'save_mcp_settings';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid')}
}

function Start-AtaraxiaGuiMcpOAuthDialog {
    try{$servers=@(Get-AtaraxiaGuiMcpServers|Where-Object{$_.enabled -and $_.transport -ceq 'streamable-http'})}catch{Report-AtaraxiaGuiError $_ 'load_mcp_oauth';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid');return}
    if($servers.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_no_servers');return}
    try{
        $vault=New-AtaraxiaWindowsMcpCredentialVault
        $begin={param($server,$clientId,$scopes)Start-AtaraxiaMcpOAuthAuthorizationAsync $projectRoot $server $clientId $scopes}.GetNewClosure()
        $poll={param($operation)if(-not $operation.ready){$started=Complete-AtaraxiaMcpOAuthAuthorizationAsync $operation;if(-not $started.completed){return [pscustomobject]@{completed=$false}};if($null -ne $started.operation){$operation.authorization=$started.operation;$operation.ready=$true}else{throw 'MCP OAuth metadata discovery or authorization startup failed.'}};$expires=[DateTimeOffset]::MinValue;if(-not [DateTimeOffset]::TryParse([string]$operation.authorization.expires_at,[ref]$expires) -or [DateTimeOffset]::UtcNow -gt $expires){$operation.authorization.authorization.code_verifier='';$operation.authorization.consumed=$true;Stop-AtaraxiaMcpOAuthListener $operation.authorization;throw 'MCP OAuth authorization timed out.'};return Receive-AtaraxiaMcpOAuthLoopbackCallback $operation.authorization.listener_handle}.GetNewClosure()
        $complete={param($pending,$callbackUri)$operation=$pending.authorization;$token=$null;try{$token=Complete-AtaraxiaMcpOAuthAuthorization $operation $callbackUri {param($Uri,$Headers,$Body,$TimeoutSeconds,$MaximumResponseBytes)Invoke-AtaraxiaMcpOAuthTokenHttpPost $Uri $Headers $Body $TimeoutSeconds $MaximumResponseBytes};$null=Set-AtaraxiaMcpOAuthCredential $operation.validated_server $operation.client_id ([Uri]$operation.metadata.token_endpoint) $token $vault.write;try{$null=Save-AtaraxiaGuiMcpOAuthClientId $operation.server_id $operation.client_id}catch{Remove-AtaraxiaMcpOAuthCredential $operation.validated_server $operation.client_id $vault.delete|Out-Null;throw};return [pscustomobject]@{connected=$true;server_id=$operation.server_id;client_id=$operation.client_id;granted_scopes=[string[]]@($token.granted_scopes)}}finally{if($null -ne $token){$token.access_token='';$token.refresh_token=''}}}.GetNewClosure()
        $cancel={param($operation)if($operation.ready -and $null -ne $operation.authorization){$operation.authorization.authorization.code_verifier='';$operation.authorization.consumed=$true;Stop-AtaraxiaMcpOAuthListener $operation.authorization}else{Stop-AtaraxiaMcpOAuthAuthorizationAsync $operation}}.GetNewClosure()
        $disconnect=[pscustomobject]@{label=(Get-AppText 'gui_mcp_oauth_disconnect');confirm_title=(Get-AppText 'gui_mcp_oauth_disconnect_confirm_title');confirm_message=(Get-AppText 'gui_mcp_oauth_disconnect_confirm_message');revoking_label=(Get-AppText 'gui_mcp_oauth_revoking');disconnected_label=(Get-AppText 'gui_mcp_oauth_disconnected');get_stored={param($server,$clientId)$record=Get-AtaraxiaMcpOAuthCredential $server $clientId $vault.read;$exists=$null -ne $record;if($null -ne $record){$record.access_token='';$record.refresh_token=''};return $exists}.GetNewClosure();confirm={param($server,$confirmTitle,$confirmMessage)[bool](Show-AtaraxiaMessageDialog $confirmMessage $confirmTitle 'warning' $true (Get-AppText 'gui_mcp_oauth_disconnect') (Get-AppText 'gui_cancel'))}.GetNewClosure();begin={param($server,$clientId)Start-AtaraxiaMcpOAuthRevocationAsync $projectRoot $server $clientId}.GetNewClosure();poll={param($operation)Complete-AtaraxiaMcpOAuthRevocationAsync $operation}.GetNewClosure();complete={param($operation,$result)if(-not [bool]$result.revoked){return $false};$null=Save-AtaraxiaGuiMcpOAuthClientId ([string]$result.server_id) '';return $true}.GetNewClosure();cancel={param($operation)Stop-AtaraxiaMcpOAuthRevocationAsync $operation}.GetNewClosure()}
        $dialog=New-AtaraxiaWpfMcpOAuthDialog $window $servers (Get-AppText 'gui_mcp_oauth_title') (Get-AppText 'gui_mcp_oauth_message') (Get-AppText 'gui_mcp_server_label') (Get-AppText 'gui_mcp_oauth_client_id') (Get-AppText 'gui_mcp_oauth_scopes') (Get-AppText 'gui_mcp_oauth_start') (Get-AppText 'gui_cancel') (Get-AppText 'gui_mcp_oauth_waiting') (Get-AppText 'gui_mcp_oauth_connected') (Get-AppText 'gui_mcp_oauth_cancelled') (Get-AppText 'gui_mcp_oauth_failed') $begin $poll $complete $cancel $disconnect
        $null=$dialog.window.ShowDialog();if($dialog.state.connected){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_oauth_connected')}elseif($dialog.state.disconnected){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_oauth_disconnected')}elseif($dialog.state.cancelled){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_oauth_cancelled')}elseif(-not [string]::IsNullOrWhiteSpace($dialog.state.error)){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_oauth_failed')};$dialog.window.Close()
    }catch{Report-AtaraxiaGuiError $_ 'connect_mcp_oauth';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_oauth_failed')}
}

function Edit-AtaraxiaGuiMcpCredentials {
    try{$servers=@(Get-AtaraxiaGuiMcpServers|Where-Object{$_.transport -ceq 'streamable-http'})}catch{Report-AtaraxiaGuiError $_ 'load_mcp_credentials';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid');return}
    if($servers.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_no_servers');return}
    try{$vault=New-AtaraxiaWindowsMcpCredentialVault;$save={param($server,$token)$null=Set-AtaraxiaMcpCredential $server ([string]$token) $vault.write}.GetNewClosure();$get={param($server)$saved=Get-AtaraxiaMcpCredential $server $vault.read;$exists=-not [string]::IsNullOrEmpty([string]$saved);$saved=$null;return $exists}.GetNewClosure();$remove={param($server)$null=Remove-AtaraxiaMcpCredential $server $vault.delete}.GetNewClosure();$confirmRemove={param($server)$message=Get-AppText 'gui_mcp_credentials_remove_confirm' @([string]$server.name);return [bool](Show-AtaraxiaMessageDialog $message (Get-AppText 'gui_mcp_credentials_title') 'warning' $true (Get-AppText 'gui_delete_action') (Get-AppText 'gui_cancel'))}.GetNewClosure();$dialog=New-AtaraxiaWpfMcpCredentialDialog $window $servers (Get-AppText 'gui_mcp_credentials_title') (Get-AppText 'gui_mcp_credentials_message') (Get-AppText 'gui_mcp_server_label') (Get-AppText 'gui_mcp_credentials_token') (Get-AppText 'gui_mcp_credentials_save') (Get-AppText 'gui_cancel') (Get-AppText 'gui_mcp_credentials_saved') (Get-AppText 'gui_mcp_credentials_remove') (Get-AppText 'gui_mcp_credentials_removed') $save $get $confirmRemove $remove;$null=$dialog.window.ShowDialog();if($dialog.state.saved){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_credentials_saved')}elseif($dialog.state.removed){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_credentials_removed')}}catch{Report-AtaraxiaGuiError $_ 'save_mcp_credentials';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_failed')}
}

function Start-AtaraxiaGuiMcpToolDialog {
    try{$servers=@(Get-AtaraxiaGuiMcpServers|Where-Object{$_.enabled})}catch{Report-AtaraxiaGuiError $_ 'load_mcp_settings';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid');return}
    if($servers.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_no_servers');return}
    $stdioHarnessSettings=$null;try{if(@($servers|Where-Object{$_.transport -ceq 'stdio'}).Count -gt 0){$stdioHarnessSettings=Import-AgentHarnessSettings (Get-AtaraxiaConfig) $RuntimeConfig.Text $script:guiJsonStore}}catch{Report-AtaraxiaGuiError $_ 'load_mcp_stdio_policy';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid');return}
    $startDiscovery={param($server)Start-AtaraxiaGuiMcpOperationAsync $projectRoot 'discover' $server $null $null $null $stdioHarnessSettings}.GetNewClosure()
    $completeDiscovery={param($operation)Complete-AtaraxiaGuiMcpOperationAsync $operation}.GetNewClosure()
    $stopDiscovery={param($operation)Stop-AtaraxiaGuiMcpOperationAsync $operation}.GetNewClosure()
    $validateArguments={param($tool,$arguments)$null=Test-AtaraxiaMcpToolArguments $tool $arguments}.GetNewClosure()
    $confirmAction={param($server,$tool,$arguments)$argumentText=ConvertTo-Json -InputObject $arguments -Depth 30;$message=Get-AppText 'gui_mcp_confirm_message' @([string]$server.name,[string]$tool.name,$argumentText);return [bool](Show-AtaraxiaMessageDialog $message (Get-AppText 'gui_mcp_confirm_title') 'question' $true (Get-AppText 'gui_mcp_run') (Get-AppText 'gui_cancel'))}.GetNewClosure()
    $startCall={param($server,$tool,$arguments)$operation=Start-AtaraxiaGuiMcpOperationAsync $projectRoot 'call' $server $tool $arguments $null $stdioHarnessSettings;$operation|Add-Member -NotePropertyName started_utc -NotePropertyValue ([DateTimeOffset]::UtcNow) -Force;$operation|Add-Member -NotePropertyName server_id -NotePropertyValue ([string]$server.id) -Force;$operation|Add-Member -NotePropertyName tool_name -NotePropertyValue ([string]$tool.name) -Force;Write-AtaraxiaGuiWorkflowDebug 'mcp_tool_call_started' ([ordered]@{server_id=[string]$server.id;tool_name=[string]$tool.name});return $operation}.GetNewClosure()
    $completeCall={param($operation)$result=Complete-AtaraxiaGuiMcpOperationAsync $operation;if($result.completed){$duration=0.0;if($null -ne $operation.started_utc){$duration=[Math]::Max(0,([DateTimeOffset]::UtcNow-[DateTimeOffset]$operation.started_utc).TotalMilliseconds)};$outcome=if($result.error -or $result.is_error){'failed'}else{'succeeded'};Write-AtaraxiaGuiWorkflowDebug 'mcp_tool_call_completed' ([ordered]@{server_id=[string]$operation.server_id;tool_name=[string]$operation.tool_name;outcome=$outcome;elapsed_ms=[long][Math]::Round($duration)})};return $result}.GetNewClosure()
    $stopCall={param($operation)if($null -ne $operation -and -not [bool]$operation.disposed){Write-AtaraxiaGuiWorkflowDebug 'mcp_tool_call_cancelled' ([ordered]@{server_id=[string]$operation.server_id;tool_name=[string]$operation.tool_name})};Stop-AtaraxiaGuiMcpOperationAsync $operation}.GetNewClosure()
    $insertResult={param($text,$server,$tool)$context=Get-AppText 'gui_mcp_untrusted_context' @([string]$server.name,[string]$tool.name,[string]$text);Invoke-AtaraxiaGuiViewOperation $script:guiViewPort insert_text 'goal' $context;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_result_inserted')}.GetNewClosure()
    $dialog=New-AtaraxiaWpfMcpToolDialog $window $servers (Get-AppText 'gui_mcp_dialog_title') (Get-AppText 'gui_mcp_dialog_message') (Get-AppText 'gui_mcp_server_label') (Get-AppText 'gui_mcp_discover') (Get-AppText 'gui_mcp_tools_label') (Get-AppText 'gui_mcp_schema_label') (Get-AppText 'gui_mcp_arguments_label') (Get-AppText 'gui_mcp_result_label') (Get-AppText 'gui_mcp_run') (Get-AppText 'gui_mcp_insert_result') (Get-AppText 'gui_cancel') (Get-AppText 'gui_mcp_discovering') (Get-AppText 'gui_mcp_running') (Get-AppText 'gui_mcp_no_servers') (Get-AppText 'gui_mcp_no_tools') (Get-AppText 'gui_mcp_invalid_arguments') (Get-AppText 'gui_mcp_cancelled') (Get-AppText 'gui_mcp_failed') $startDiscovery $completeDiscovery $stopDiscovery $validateArguments $confirmAction $startCall $completeCall $stopCall $insertResult
    $null=$dialog.window.ShowDialog()
}

function Start-AtaraxiaGuiMcpResourceDialog {
    try{$servers=@(Get-AtaraxiaGuiMcpServers|Where-Object{$_.enabled})}catch{Report-AtaraxiaGuiError $_ 'load_mcp_resources';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid');return}
    if($servers.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_no_servers');return}
    $stdioHarnessSettings=$null;try{if(@($servers|Where-Object{$_.transport -ceq 'stdio'}).Count -gt 0){$stdioHarnessSettings=Import-AgentHarnessSettings (Get-AtaraxiaConfig) $RuntimeConfig.Text $script:guiJsonStore}}catch{Report-AtaraxiaGuiError $_ 'load_mcp_stdio_policy';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid');return}
    $startDiscovery={param($server)Start-AtaraxiaGuiMcpOperationAsync $projectRoot 'resources' $server $null $null $null $stdioHarnessSettings}.GetNewClosure();$completeDiscovery={param($operation)Complete-AtaraxiaGuiMcpOperationAsync $operation}.GetNewClosure();$stopDiscovery={param($operation)Stop-AtaraxiaGuiMcpOperationAsync $operation}.GetNewClosure()
    $startRead={param($server,$resource)$operation=Start-AtaraxiaGuiMcpOperationAsync $projectRoot 'read_resource' $server $resource $null $null $stdioHarnessSettings;$operation|Add-Member -NotePropertyName started_utc -NotePropertyValue ([DateTimeOffset]::UtcNow) -Force;$operation|Add-Member -NotePropertyName server_id -NotePropertyValue ([string]$server.id) -Force;Write-AtaraxiaGuiWorkflowDebug 'mcp_resource_read_started' ([ordered]@{server_id=[string]$server.id;resource_name=[string]$resource.name;resource_uri=[string]$resource.uri});return $operation}.GetNewClosure()
    $completeRead={param($operation)$result=Complete-AtaraxiaGuiMcpOperationAsync $operation;if($result.completed){$duration=if($null -ne $operation.started_utc){[long][Math]::Round([Math]::Max(0,([DateTimeOffset]::UtcNow-[DateTimeOffset]$operation.started_utc).TotalMilliseconds))}else{0};Write-AtaraxiaGuiWorkflowDebug 'mcp_resource_read_completed' ([ordered]@{server_id=[string]$operation.server_id;outcome=if($result.error){'failed'}else{'succeeded'};elapsed_ms=$duration})};return $result}.GetNewClosure();$stopRead={param($operation)Stop-AtaraxiaGuiMcpOperationAsync $operation}.GetNewClosure()
    $insert={param($text,$server,$resource)$context=Get-AppText 'gui_mcp_resources_untrusted' @([string]$server.name,[string]$resource.title,[string]$resource.uri,[string]$text);Invoke-AtaraxiaGuiViewOperation $script:guiViewPort insert_text 'goal' $context;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_result_inserted')}.GetNewClosure()
    $dialog=New-AtaraxiaWpfMcpResourceDialog $window $servers (Get-AppText 'gui_mcp_resources_title') (Get-AppText 'gui_mcp_resources_message') (Get-AppText 'gui_mcp_server_label') (Get-AppText 'gui_mcp_resources_discover') (Get-AppText 'gui_mcp_resources_label') (Get-AppText 'gui_mcp_resources_read') (Get-AppText 'gui_mcp_resources_contents') (Get-AppText 'gui_mcp_resources_insert') (Get-AppText 'gui_cancel') (Get-AppText 'gui_mcp_resources_discovering') (Get-AppText 'gui_mcp_resources_reading') (Get-AppText 'gui_mcp_resources_empty') (Get-AppText 'gui_mcp_resources_select') (Get-AppText 'gui_mcp_failed') $startDiscovery $completeDiscovery $stopDiscovery $startRead $completeRead $stopRead $insert
    $null=$dialog.window.ShowDialog()
}

function Start-AtaraxiaGuiMcpPromptDialog {
    try{$servers=@(Get-AtaraxiaGuiMcpServers|Where-Object{$_.enabled})}catch{Report-AtaraxiaGuiError $_ 'load_mcp_prompts';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid');return}
    if($servers.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_no_servers');return}
    $stdioHarnessSettings=$null;try{if(@($servers|Where-Object{$_.transport -ceq 'stdio'}).Count -gt 0){$stdioHarnessSettings=Import-AgentHarnessSettings (Get-AtaraxiaConfig) $RuntimeConfig.Text $script:guiJsonStore}}catch{Report-AtaraxiaGuiError $_ 'load_mcp_stdio_policy';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid');return}
    $startDiscovery={param($server)Start-AtaraxiaGuiMcpOperationAsync $projectRoot 'prompts' $server $null $null $null $stdioHarnessSettings}.GetNewClosure();$completeDiscovery={param($operation)Complete-AtaraxiaGuiMcpOperationAsync $operation}.GetNewClosure();$stopDiscovery={param($operation)Stop-AtaraxiaGuiMcpOperationAsync $operation}.GetNewClosure()
    $validateArguments={param($prompt,$arguments)Assert-JsonSchema $arguments $prompt.argumentsSchema}.GetNewClosure();$startGet={param($server,$prompt,$arguments)$operation=Start-AtaraxiaGuiMcpOperationAsync $projectRoot 'get_prompt' $server $prompt $arguments $null $stdioHarnessSettings;$operation|Add-Member -NotePropertyName started_utc -NotePropertyValue ([DateTimeOffset]::UtcNow) -Force;$operation|Add-Member -NotePropertyName server_id -NotePropertyValue ([string]$server.id) -Force;$operation|Add-Member -NotePropertyName prompt_name -NotePropertyValue ([string]$prompt.name) -Force;Write-AtaraxiaGuiWorkflowDebug 'mcp_prompt_get_started' ([ordered]@{server_id=[string]$server.id;prompt_name=[string]$prompt.name});return $operation}.GetNewClosure()
    $completeGet={param($operation)$result=Complete-AtaraxiaGuiMcpOperationAsync $operation;if($result.completed){$duration=if($null -ne $operation.started_utc){[long][Math]::Round([Math]::Max(0,([DateTimeOffset]::UtcNow-[DateTimeOffset]$operation.started_utc).TotalMilliseconds))}else{0};Write-AtaraxiaGuiWorkflowDebug 'mcp_prompt_get_completed' ([ordered]@{server_id=[string]$operation.server_id;prompt_name=[string]$operation.prompt_name;outcome=if($result.error){'failed'}else{'succeeded'};elapsed_ms=$duration})};return $result}.GetNewClosure();$stopGet={param($operation)Stop-AtaraxiaGuiMcpOperationAsync $operation}.GetNewClosure()
    $insert={param($text,$server,$prompt)$context=Get-AppText 'gui_mcp_prompts_untrusted' @([string]$server.name,[string]$prompt.title,[string]$text);Invoke-AtaraxiaGuiViewOperation $script:guiViewPort insert_text 'goal' $context;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_result_inserted')}.GetNewClosure()
    $dialog=New-AtaraxiaWpfMcpPromptDialog $window $servers (Get-AppText 'gui_mcp_prompts_title') (Get-AppText 'gui_mcp_prompts_message') (Get-AppText 'gui_mcp_server_label') (Get-AppText 'gui_mcp_prompts_discover') (Get-AppText 'gui_mcp_prompts_label') (Get-AppText 'gui_mcp_prompts_schema') (Get-AppText 'gui_mcp_prompts_arguments') (Get-AppText 'gui_mcp_prompts_get') (Get-AppText 'gui_mcp_prompts_contents') (Get-AppText 'gui_mcp_prompts_insert') (Get-AppText 'gui_cancel') (Get-AppText 'gui_mcp_prompts_discovering') (Get-AppText 'gui_mcp_prompts_getting') (Get-AppText 'gui_mcp_prompts_empty') (Get-AppText 'gui_mcp_prompts_select') (Get-AppText 'gui_mcp_prompts_invalid_arguments') (Get-AppText 'gui_mcp_failed') $startDiscovery $completeDiscovery $stopDiscovery $validateArguments $startGet $completeGet $stopGet $insert
    $null=$dialog.window.ShowDialog()
}

function Edit-AtaraxiaGuiOpenApiServers {
    try{$servers=@(Get-AtaraxiaGuiOpenApiServers)}catch{Report-AtaraxiaGuiError $_ 'load_openapi_settings';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_settings_invalid');return}
    $initial=ConvertTo-Json -InputObject @($servers) -Depth 12
    $edited=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_openapi_servers_title') $initial (Get-AppText 'gui_openapi_servers_message')
    if($null -eq $edited){return}
    try{$null=Save-AtaraxiaGuiOpenApiServers ([string]$edited);Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_settings_saved')}catch{Report-AtaraxiaGuiError $_ 'save_openapi_settings';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_settings_invalid')}
}

function Start-AtaraxiaGuiOpenApiDialog {
    try{$servers=@(Get-AtaraxiaGuiOpenApiServers|Where-Object{$_.enabled})}catch{Report-AtaraxiaGuiError $_ 'load_openapi_servers';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_settings_invalid');return}
    if($servers.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_no_servers');return}
    $vault=New-AtaraxiaWindowsMcpCredentialVault;$credentialLookup={param($server,$scheme)Get-AtaraxiaOpenApiCredential $server ([string]$scheme) $vault.read}.GetNewClosure()
    $startDiscovery={param($server)Start-AtaraxiaGuiOpenApiOperationAsync $projectRoot 'discover' $server}.GetNewClosure();$completeDiscovery={param($operation)Complete-AtaraxiaGuiOpenApiOperationAsync $operation}.GetNewClosure();$stopDiscovery={param($operation)Stop-AtaraxiaGuiOpenApiOperationAsync $operation}.GetNewClosure()
    $validate={param($operation,$arguments)Assert-JsonSchema $arguments $operation.inputSchema}.GetNewClosure()
    $confirm={param($server,$operation,$arguments)$request=New-AtaraxiaOpenApiRequest $server $operation $arguments $credentialLookup;$safeHeaders=[ordered]@{};foreach($header in $request.headers.PSObject.Properties){$safeHeaders[$header.Name]=if($header.Name -in @($request.credential_headers)){Get-AppText 'gui_openapi_confirm_credential_value'}else{[string]$header.Value}};$headers=ConvertTo-Json -InputObject ([pscustomobject]$safeHeaders) -Depth 8;$body=if([string]::IsNullOrWhiteSpace([string]$request.body)){Get-AppText 'gui_openapi_empty_body'}else{[string]$request.body};$message=Get-AppText 'gui_openapi_confirm_message' @([string]$server.name,[string]$request.method,[string]$request.uri.AbsoluteUri,$headers,$body);return [bool](Show-AtaraxiaMessageDialog $message (Get-AppText 'gui_openapi_confirm_title') 'question' $true (Get-AppText 'gui_openapi_run') (Get-AppText 'gui_cancel'))}.GetNewClosure()
    $startCall={param($server,$operation,$arguments)$handle=Start-AtaraxiaGuiOpenApiOperationAsync $projectRoot 'call' $server $operation $arguments $credentialLookup;$handle|Add-Member -NotePropertyName started_utc -NotePropertyValue ([DateTimeOffset]::UtcNow) -Force;Write-AtaraxiaGuiWorkflowDebug 'openapi_operation_started' ([ordered]@{server_id=[string]$server.id;operation_id=[string]$operation.operationId});return $handle}.GetNewClosure()
    $completeCall={param($operation)$result=Complete-AtaraxiaGuiOpenApiOperationAsync $operation;if($result.completed){$elapsed=if($null -ne $operation.started_utc){[long][Math]::Round([Math]::Max(0,([DateTimeOffset]::UtcNow-[DateTimeOffset]$operation.started_utc).TotalMilliseconds))}else{0};Write-AtaraxiaGuiWorkflowDebug 'openapi_operation_completed' ([ordered]@{outcome=if($result.error -or $result.is_error){'failed'}else{'completed'};elapsed_ms=$elapsed})};return $result}.GetNewClosure();$stopCall={param($operation)Stop-AtaraxiaGuiOpenApiOperationAsync $operation}.GetNewClosure()
    $insert={param($text,$server,$operation)$context=Get-AppText 'gui_openapi_untrusted_result' @([string]$server.name,[string]$operation.operationId,[string]$text);Invoke-AtaraxiaGuiViewOperation $script:guiViewPort insert_text 'goal' $context;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_result_inserted')}.GetNewClosure()
    $dialog=New-AtaraxiaWpfMcpToolDialog $window $servers (Get-AppText 'gui_openapi_dialog_title') (Get-AppText 'gui_openapi_dialog_message') (Get-AppText 'gui_openapi_server_label') (Get-AppText 'gui_openapi_discover') (Get-AppText 'gui_openapi_operations_label') (Get-AppText 'gui_openapi_schema_label') (Get-AppText 'gui_openapi_arguments_label') (Get-AppText 'gui_openapi_result_label') (Get-AppText 'gui_openapi_run') (Get-AppText 'gui_openapi_insert_result') (Get-AppText 'gui_cancel') (Get-AppText 'gui_openapi_discovering') (Get-AppText 'gui_openapi_running') (Get-AppText 'gui_openapi_no_servers') (Get-AppText 'gui_openapi_no_operations') (Get-AppText 'gui_openapi_invalid_arguments') (Get-AppText 'gui_openapi_cancelled') (Get-AppText 'gui_openapi_failed') $startDiscovery $completeDiscovery $stopDiscovery $validate $confirm $startCall $completeCall $stopCall $insert
    $null=$dialog.window.ShowDialog()
}

function Start-AtaraxiaGuiWebSearch([int]$EntryIndex,[string]$Body) {
    try{$options=Get-AtaraxiaGuiWebSearchOptions;if(-not $options.enabled){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_web_search_disabled');return}}catch{Report-AtaraxiaGuiError $_ 'web_search_settings';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_web_search_invalid_settings');return}
    $query=$Body;if($query.Length -gt 512){$query=$query.Substring(0,512)}
    $start={param($text)Start-AtaraxiaGuiWebSearchAsync $projectRoot $options ([string]$text)}.GetNewClosure()
    $complete={param($operation)Complete-AtaraxiaGuiWebSearchAsync $operation}.GetNewClosure();$stop={param($operation)Stop-AtaraxiaGuiWebSearchAsync $operation}.GetNewClosure()
    $insert={param($context)Invoke-AtaraxiaGuiViewOperation $script:guiViewPort insert_text 'goal' ([string]$context);Set-AtaraxiaGuiStatusText (Get-AppText 'gui_web_search_inserted')}.GetNewClosure()
    $startPageRead={param($url)Start-AtaraxiaGuiWebPageReadAsync $projectRoot ([string]$url)}.GetNewClosure();$completePageRead={param($operation)Complete-AtaraxiaGuiWebPageReadAsync $operation}.GetNewClosure();$stopPageRead={param($operation)Stop-AtaraxiaGuiWebPageReadAsync $operation}.GetNewClosure()
    $previewPage={param($page,$owner)$preview=New-AtaraxiaWpfWebPagePreviewDialog $owner $page (Get-AppText 'gui_web_search_page_preview_title') (Get-AppText 'gui_web_search_insert_page') (Get-AppText 'gui_cancel') $insert (Get-AppText 'gui_web_search_page_insert_failed');$null=$preview.window.ShowDialog();return [bool]$preview.state.inserted}.GetNewClosure()
    $dialog=New-AtaraxiaWpfWebSearchDialog $window $query $options.endpoint (Get-AppText 'gui_web_search_title') (Get-AppText 'gui_web_search_message') (Get-AppText 'gui_web_search_run') (Get-AppText 'gui_web_search_insert') (Get-AppText 'gui_cancel') (Get-AppText 'gui_web_search_running') (Get-AppText 'gui_web_search_no_results') (Get-AppText 'gui_web_search_failed') (Get-AppText 'gui_web_search_empty') $start $complete $stop $insert (Get-AppText 'gui_web_search_read_page') (Get-AppText 'gui_web_search_reading_page') (Get-AppText 'gui_web_search_page_failed') $startPageRead $completePageRead $stopPageRead $previewPage
    $null=$dialog.window.ShowDialog()
}

function Invoke-AtaraxiaGuiConversationMessageExport([int]$EntryIndex,[string]$Body,[string]$CandidateId,[object]$MessageMetadata) {
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -or $null -eq $MessageMetadata){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_message_export_unavailable');return}
    $sessionDirectory=Split-Path -Parent $script:guiScreenState.task_path;$sessionMetadata=Read-AtaraxiaGuiJsonFile (Join-Path $sessionDirectory 'session.json');if($null -eq $sessionMetadata -or [string]::IsNullOrWhiteSpace([string]$sessionMetadata.id)){throw 'Message export could not resolve the active session metadata.'}
    $session=[pscustomobject]@{id=[string]$sessionMetadata.id;title=[string]$sessionMetadata.title};$message=[pscustomobject]@{kind=[string]$MessageMetadata.kind;heading=[string]$MessageMetadata.heading;role=[string]$MessageMetadata.role;timestamp=[string]$MessageMetadata.timestamp;entry_id=[string]$MessageMetadata.entry_id;entry_index=$EntryIndex;candidate_id=$CandidateId;body=$Body}
    $pickDirectory={param($SelectedSession)$directory=[Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments);if(-not(Test-Path -LiteralPath $directory -PathType Container)){$directory=[Environment]::GetFolderPath([Environment+SpecialFolder]::UserProfile)};Show-AtaraxiaPathPicker -Owner $window -Kind folder -Title (Get-AppText 'gui_export_choose_folder') -InitialDirectory $directory}.GetNewClosure()
    $promptFileName={param($SelectedSession,$SelectedMessage)$defaultName='message';if(-not [string]::IsNullOrWhiteSpace([string]$SelectedMessage.heading)){$defaultName=([regex]::Replace([string]$SelectedMessage.heading,'[\\/:*?"<>|\x00-\x1f]',' ')-replace '\s+',' ').Trim()};if([string]::IsNullOrWhiteSpace($defaultName)){$defaultName='message'};if($defaultName.Length -gt 48){$defaultName=$defaultName.Substring(0,48).Trim()};Show-AtaraxiaInputDialog (Get-AppText 'gui_export_filename_title') $defaultName (Get-AppText 'gui_export_filename_message')}.GetNewClosure()
    $confirmOverwrite={param($Path)Show-AtaraxiaMessageDialog (Get-AppText 'gui_export_overwrite_confirm' @($Path)) (Get-AppText 'gui_export_overwrite_title') 'warning' $true (Get-AppText 'gui_overwrite_action') (Get-AppText 'gui_cancel')}.GetNewClosure();$writeFile={param($Path,$Content)Write-AtaraxiaConversationExportFile $Path $Content}.GetNewClosure();$result=Invoke-AtaraxiaGuiConversationMessageFileExport $session $message $pickDirectory $promptFileName $confirmOverwrite $writeFile;if($result.status -eq 'saved'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_message_export_saved' @([string]$result.path))}
}

function Invoke-AtaraxiaConversationQueryAction([string]$Action,[int]$EntryIndex,[string]$Body,[string]$CandidateId='',[string]$Excerpt='',[object]$MessageMetadata=$null) {
    switch($Action){
        'export_message' {Invoke-AtaraxiaGuiConversationMessageExport $EntryIndex $Body $CandidateId $MessageMetadata}
        'copy_query' {Set-AtaraxiaGuiClipboardText $script:guiViewPort $Body}
        'copy_code_blocks' {$codeText=Get-AtaraxiaMarkdownCodeBlockClipboardText $Body;if(-not [string]::IsNullOrWhiteSpace($codeText)){Set-AtaraxiaGuiClipboardText $script:guiViewPort $codeText}}
        'quote_selection' {try{$quote=Get-AtaraxiaConversationQuoteInsertion $Excerpt ([string]$Goal.Text) ([int]$Goal.SelectionStart) ([int]$Goal.SelectionLength);Invoke-AtaraxiaGuiViewOperation $script:guiViewPort insert_text 'goal' ([string]$quote.inserted_text);Set-AtaraxiaGuiStatusText (Get-AppText 'gui_quote_added')}catch{Set-AtaraxiaGuiStatusText (Get-AppText 'gui_quote_selection_invalid')}}
        'translate_query' {Start-AtaraxiaGuiMessageTranslation $Body}
        'preview_artifacts' {try{Show-AtaraxiaWorkspaceArtifactPreview $EntryIndex $Body $CandidateId}catch{Report-AtaraxiaGuiError $_ 'preview_workspace_artifacts';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_artifact_preview_invalid')}}
        'search_web' {try{Start-AtaraxiaGuiWebSearch $EntryIndex $Body}catch{Report-AtaraxiaGuiError $_ 'web_search';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_web_search_failed')}}
        'narrate_message' {try{if($null -eq $script:guiNarrationPort){$script:guiNarrationPort=New-AtaraxiaSystemSpeechPort};$null=Invoke-AtaraxiaNarration $Body $script:guiNarrationPort;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_narration_started')}catch{Report-AtaraxiaGuiError $_ 'narrate_final_answer';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_narration_unavailable')}}
        'stop_narration' {try{if($null -ne $script:guiNarrationPort){Stop-AtaraxiaNarration $script:guiNarrationPort};Set-AtaraxiaGuiStatusText (Get-AppText 'gui_narration_stopped')}catch{Report-AtaraxiaGuiError $_ 'stop_narration'}}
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
        'regenerate_query' {
            Assert-ProjectManagerIdle
            if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){throw 'No session task is loaded.'}
            $conversationPath=Join-Path (Split-Path -Parent $script:guiScreenState.task_path) 'conversation.json'
            $savedConversation=Get-AtaraxiaConversation $conversationPath $script:guiConversationStore
            $task=Read-AtaraxiaGuiJsonFile $script:guiScreenState.task_path
            $Goal.Text=[string]$task.goal
            $restoreBase={param($QueryIndex,$QueryBody)$null=Restore-AtaraxiaSessionTurnSnapshot (Split-Path -Parent $script:guiScreenState.task_path) $savedConversation ([int]$QueryIndex) 'base' '' $script:guiSessionStore;Load-AtaraxiaTask $script:guiScreenState.task_path}.GetNewClosure()
            $restorePrevious={param($QueryIndex,$QueryBody)$entry=$savedConversation.entries[[int]$QueryIndex];$candidateProperty=$entry.PSObject.Properties['active_candidate_id'];$candidateId=if($null -ne $candidateProperty){[string]$candidateProperty.Value}else{''};if([string]::IsNullOrWhiteSpace($candidateId)){throw 'The previous completed response has no selected candidate to restore.'};$null=Set-AtaraxiaSessionResponseCandidate (Split-Path -Parent $script:guiScreenState.task_path) ([int]$QueryIndex) $QueryBody $candidateId $script:guiSessionStore;Load-AtaraxiaTask $script:guiScreenState.task_path}.GetNewClosure()
            $queryEntry=$savedConversation.entries[$EntryIndex];$mediaProperty=$queryEntry.PSObject.Properties['attachments'];$referenceProperty=$queryEntry.PSObject.Properties['reference_attachments'];$referenceHashesProperty=$queryEntry.PSObject.Properties['reference_attachment_hashes'];$sendRequest={param($Query)if($null -ne $mediaProperty -or $null -ne $referenceProperty){$savedMedia=if($null -ne $mediaProperty){@($mediaProperty.Value)}else{@()};$savedReferences=if($null -ne $referenceProperty){@($referenceProperty.Value)}else{@()};$savedReferenceHashes=if($null -ne $referenceHashesProperty){$referenceHashesProperty.Value}else{$null};Start-AtaraxiaProcess -Request $Query -ReplaceLatest -MediaPaths $savedMedia -ReferencePaths $savedReferences -ReferenceHashes $savedReferenceHashes -UseSelectedMediaPaths}else{Start-AtaraxiaProcess -Request $Query -ReplaceLatest}}.GetNewClosure()
            $null=Invoke-AtaraxiaGuiConversationRegeneration $savedConversation $EntryIndex $Body $sendRequest $restoreBase $restorePrevious
        }
        'select_response_candidate' {
            Assert-ProjectManagerIdle
            if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){throw 'No session task is loaded.'}
            $sessionDirectory=Split-Path -Parent $script:guiScreenState.task_path
            $selection=Set-AtaraxiaSessionResponseCandidate $sessionDirectory $EntryIndex $Body $CandidateId $script:guiSessionStore;$importedSelectionProperty=$selection.PSObject.Properties['imported_entry']
            if($null -eq $importedSelectionProperty -or -not [bool]$importedSelectionProperty.Value){Load-AtaraxiaTask $script:guiScreenState.task_path};Refresh-ProjectSessionTree;Refresh-AtaraxiaConversation
        }
        'feedback_positive' {Save-AtaraxiaConversationFeedback $EntryIndex $Body $CandidateId 'positive'}
        'feedback_negative' {Save-AtaraxiaConversationFeedback $EntryIndex $Body $CandidateId 'negative'}
        'feedback_clear' {Save-AtaraxiaConversationFeedback $EntryIndex $Body $CandidateId 'clear'}
        'toggle_response_favorite' {Save-AtaraxiaConversationFavorite $EntryIndex $Body $CandidateId}
        'compare_responses' {Start-AtaraxiaGuiSavedResponseComparison $EntryIndex $Body}
        'compare_models' {Start-AtaraxiaGuiModelComparison $EntryIndex $Body}
        'suggest_follow_ups' {Start-AtaraxiaGuiFollowUpSuggestions $EntryIndex $Body}
        'refine_response' {Start-AtaraxiaGuiResponseRefinement $EntryIndex $Body}
        'toggle_context_visibility' {
            Assert-ProjectManagerIdle
            if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){throw 'No session task is loaded.'}
            $sessionDirectory=Split-Path -Parent $script:guiScreenState.task_path;$conversationPath=Join-Path $sessionDirectory 'conversation.json';$savedConversation=Get-AtaraxiaConversation $conversationPath $script:guiSessionStore
            if($EntryIndex -lt 0 -or $EntryIndex -ge $savedConversation.entries.Count){throw 'Conversation entry no longer exists.'};$entry=$savedConversation.entries[$EntryIndex];if([string]$entry.body -cne $Body){throw 'Conversation entry no longer matches the requested visibility change.'};$visibility=Get-StructuredProperty $entry 'included_in_context';$current=if($visibility.exists){[bool]$visibility.value}else{$true};$null=Set-AtaraxiaSessionConversationEntryVisibility $sessionDirectory $EntryIndex $Body (-not $current) $script:guiSessionStore;Refresh-AtaraxiaConversation
        }
        'branch_query' {
            Assert-ProjectManagerIdle
            if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){throw 'No session task is loaded.'}
            $sessionDirectory=[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path));$projectPath=Split-Path -Parent (Split-Path -Parent $sessionDirectory);$projectName=Split-Path -Leaf $projectPath
            $savedConversation=Get-AtaraxiaConversation (Join-Path $sessionDirectory 'conversation.json') $script:guiConversationStore
            $config=Get-AtaraxiaConfig;$contracts=Import-RoleContracts $config $RuntimeConfig.Text;$branchId='branch-'+[guid]::NewGuid().ToString('N')
            $createBranch={param($ForkIndex)New-AtaraxiaSessionBranch $projectPath $sessionDirectory $contracts ([int]$ForkIndex) $branchId $script:guiSessionStore}.GetNewClosure()
            $branch=Invoke-AtaraxiaGuiConversationBranch $savedConversation $EntryIndex $Body $createBranch
            Load-AtaraxiaTask (Join-Path ([string]$branch.path) ([string]$branch.task_file));Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_branch_created')
        }
        default {throw "Unsupported conversation query action: $Action"}
    }
}

function Save-AtaraxiaConversationFeedback([int]$EntryIndex,[string]$Body,[string]$CandidateId,[ValidateSet('positive','negative','clear')][string]$Feedback) {
    Assert-ProjectManagerIdle;if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -or [string]::IsNullOrWhiteSpace($CandidateId)){throw 'No response candidate is selected for feedback.'};$sessionDirectory=Split-Path -Parent $script:guiScreenState.task_path;$conversationPath=Join-Path $sessionDirectory 'conversation.json';$null=Update-AtaraxiaConversationCandidateFeedback $conversationPath $EntryIndex $Body $CandidateId $Feedback $script:guiConversationStore;Refresh-AtaraxiaConversation;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_feedback_saved')
}

function Save-AtaraxiaConversationFavorite([int]$EntryIndex,[string]$Body,[string]$CandidateId) {
    Assert-ProjectManagerIdle
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -or [string]::IsNullOrWhiteSpace($CandidateId)){throw 'No response candidate is selected for favorites.'}
    $sessionDirectory=Split-Path -Parent $script:guiScreenState.task_path;$conversationPath=Join-Path $sessionDirectory 'conversation.json';$conversation=Get-AtaraxiaConversation $conversationPath $script:guiConversationStore
    if($EntryIndex -lt 0 -or $EntryIndex -ge $conversation.entries.Count){throw 'Conversation entry no longer exists.'}
    $entry=$conversation.entries[$EntryIndex];if([string]$entry.body -cne $Body){throw 'Conversation entry no longer matches the requested favorite change.'}
    $candidate=@($entry.response_candidates|Where-Object{[string]$_.id -ceq $CandidateId});if($candidate.Count -ne 1){throw 'Response candidate is missing or ambiguous.'}
    $isFavorite=[bool](Get-StructuredProperty $candidate[0] 'is_favorite').value;$newValue=-not $isFavorite
    $null=Update-AtaraxiaConversationCandidateFavorite $conversationPath $EntryIndex $Body $CandidateId $newValue $script:guiConversationStore
    Refresh-AtaraxiaConversation
    Set-AtaraxiaGuiStatusText (Get-AppText $(if($newValue){'gui_favorite_saved'}else{'gui_favorite_removed'}))
}

function Refresh-ProjectSessionTree {
    if($null -eq $ProjectTreePanel){return}
    $drawerViewPort=$script:guiViewPort
    $config=Get-AtaraxiaConfig;$active=[string]$config.project_name;$maximum=5
    $guiProperty=$config.PSObject.Properties['gui']
    if($null -ne $guiProperty -and $null -ne $guiProperty.Value.PSObject.Properties['recent_sessions_max']){$maximum=[int]$guiProperty.Value.recent_sessions_max}
    if($maximum -lt 0){$maximum=0}
    $viewModel=Get-AtaraxiaGuiProjectSessionOverview (New-AtaraxiaGuiProjectSessionAdapters) (Get-ProjectsRoot) $active $maximum;$script:guiProjectSessionOverview=$viewModel
    $searchQuery=if($null -ne $SessionSearchBox){[string]$SessionSearchBox.Text}else{''};$searchResults=@()
    if(-not [string]::IsNullOrWhiteSpace($searchQuery)){$searchSessions=[System.Collections.Generic.List[object]]::new();foreach($project in @($viewModel.projects)){foreach($session in @($project.sessions)){$searchSessions.Add($session)}};foreach($session in @($viewModel.archived_sessions)){$searchSessions.Add($session)};$projectsRoot=[IO.Path]::GetFullPath((Get-ProjectsRoot)).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar);$readSearchConversation={param($Session)$sessionPath=[IO.Path]::GetFullPath([string]$Session.path);if(-not $sessionPath.StartsWith($projectsRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Session search refused a session outside the projects root.'};$conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore;$statePath=Join-Path $sessionPath 'state.json';$state=if(Test-Path -LiteralPath $statePath -PathType Leaf){Read-AtaraxiaGuiJsonFile $statePath 4194304}else{[pscustomobject]@{history=@()}};return [pscustomobject]@{conversation=$conversation;state=$state}}.GetNewClosure();$searchResults=@(Search-AtaraxiaGuiSessions @($searchSessions.ToArray()) $searchQuery $readSearchConversation)}
    $getText={param($Key)Get-AppText $Key}.GetNewClosure()
    $getSessionPreview={param($Session)$sessionPath=[IO.Path]::GetFullPath([string]$Session.path);$projectsRoot=[IO.Path]::GetFullPath((Get-ProjectsRoot)).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar);if(-not $sessionPath.StartsWith($projectsRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Session preview refused a path outside the projects root.'};$conversationPath=Join-Path $sessionPath 'conversation.json';if(-not(Test-AtaraxiaStoreFile $conversationPath $script:guiJsonFileStore)){return [pscustomobject]@{items=@();turn_count=0;character_count=0}};$conversation=Get-AtaraxiaConversation $conversationPath $script:guiConversationStore;return Get-AtaraxiaGuiSessionPreview $conversation 2 960}.GetNewClosure()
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
                'manage_project_prompt_versions'{Manage-AtaraxiaPromptVersions 'project' (Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string]$Value))}
                'manage_session_prompt_versions'{Manage-AtaraxiaPromptVersions 'session' ([string]$Value.session.path)}
                'edit_project_prompt_components'{Edit-AtaraxiaPromptComponents 'project' (Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string]$Value))}
                'import_project_sillytavern_prompts'{Import-AtaraxiaSillyTavernPromptPreset 'project' (Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string]$Value))}
                'import_project_openwebui_prompts'{Import-AtaraxiaOpenWebUIQuickRequests (Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string]$Value))}
                'import_project_msty_prompts'{Import-AtaraxiaMstyPromptLibrary (Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string]$Value))}
                'edit_project_knowledge_notes'{Edit-AtaraxiaKnowledgeNotes (Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string]$Value))}
                'import_sillytavern_lorebook'{Import-AtaraxiaSillyTavernLorebook (Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string]$Value))}
                'import_openwebui_note'{Import-AtaraxiaOpenWebUiNote (Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string]$Value))}
                'edit_session_prompt_components'{Edit-AtaraxiaPromptComponents 'session' ([string]$Value.session.path)}
                'import_session_sillytavern_prompts'{Import-AtaraxiaSillyTavernPromptPreset 'session' ([string]$Value.session.path)}
                'select_agent_profile'{Select-AtaraxiaGuiSessionAgentProfile $Value.session}
                  'select_parameter_preset'{Select-AtaraxiaGuiSessionModelParameterPreset $Value.session}
                  'select_project_agent_profile'{Select-AtaraxiaGuiProjectAgentProfile ([string]$Value)}
                'manage_agent_profiles'{Edit-AtaraxiaAgentProfiles}
                'manage_personal_memories'{Edit-AtaraxiaPersonalMemories}
                'insert_personal_memory'{Insert-AtaraxiaPersonalMemory}
                'import_sillytavern_profile'{Import-AtaraxiaSillyTavernAgentProfile}
                'import_openwebui_skill_profile'{Import-AtaraxiaOpenWebUISkillProfile}
                'select_session'{Select-AtaraxiaDrawerSession ([string]$Value.project_name) $Value.session}
                'rename_session'{Invoke-AtaraxiaGuiSessionRename $Value.session}
                'edit_session_tags'{Assert-ProjectManagerIdle;$tagText=Show-AtaraxiaInputDialog (Get-AppText 'gui_session_tags_title') (@($Value.session.tags) -join ', ') (Get-AppText 'gui_session_tags_message');if($null -eq $tagText){break};$dependencies=New-AtaraxiaGuiProjectSessionAdapters;$updated=Set-AtaraxiaSessionTags ([string]$Value.session.path) (ConvertFrom-AtaraxiaSessionTagsText ([string]$tagText)) $script:guiSessionStore;$activePath=if(-not [string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path))}else{''};if($activePath -ieq [IO.Path]::GetFullPath([string]$Value.session.path)){$script:guiSelectedSessionTitle=[string]$updated.title};Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_tags_saved')}
                'copy_session_id'{Set-AtaraxiaGuiClipboardText $drawerViewPort ([string]$Value.session.id)}
                'edit_session_summary'{Assert-ProjectManagerIdle;$sessionPath=[string]$Value.session.path;$saved=Get-AtaraxiaSessionSummary $sessionPath;$summary=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_session_summary_title') ([string]$saved.summary) (Get-AppText 'gui_session_summary_message');if($null -eq $summary){break};$updated=Save-AtaraxiaSessionSummary $sessionPath ([string]$summary);Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_summary_saved' @([int]@($updated.history).Count))}
                'generate_session_summary'{Assert-ProjectManagerIdle;$sessionPath=[string]$Value.session.path;$conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore;$saved=Get-AtaraxiaSessionSummary $sessionPath;$generationConfig=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $generationConfig $RuntimeConfig.Text $script:guiJsonStore;$sendSummaryCompletion={param($Config,$Request)Invoke-AgentCompletion $Config $Request $null}.GetNewClosure();$generated=Invoke-AtaraxiaSessionSummaryGeneration $conversation ([string]$saved.summary) $generationConfig $sendSummaryCompletion;$reviewSummary={param($Initial)Show-AtaraxiaMultilineDialog (Get-AppText 'gui_session_summary_title') ([string]$Initial) (Get-AppText 'gui_session_summary_message')}.GetNewClosure();$reviewed=Complete-AtaraxiaSessionSummaryReview $sessionPath ([string]$generated.summary) $reviewSummary;if($reviewed.status -eq 'cancelled'){break};Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_summary_saved' @([int]@($reviewed.summary_state.history).Count))}
                'related_conversation_search'{Start-AtaraxiaGuiRelatedConversationSearch $Value.session}
                'reference_conversation'{Assert-ProjectManagerIdle;$readReference={param($SelectedSession)$projectsRoot=[IO.Path]::GetFullPath((Get-ProjectsRoot)).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar);$sessionPath=[IO.Path]::GetFullPath([string]$SelectedSession.path);if(-not $sessionPath.StartsWith($projectsRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Conversation reference refused a session outside the projects root.'};$conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore;$statePath=Join-Path $sessionPath 'state.json';$state=if(Test-Path -LiteralPath $statePath -PathType Leaf){Read-AtaraxiaGuiJsonFile $statePath 4194304}else{[pscustomobject]@{history=@()}};return [pscustomobject]@{conversation=$conversation;state=$state}}.GetNewClosure();$insertReference={param($text)Invoke-AtaraxiaGuiViewOperation $drawerViewPort insert_text 'goal' ([string]$text)}.GetNewClosure();$null=Invoke-AtaraxiaConversationReferenceInsertion $Value.session $readReference $insertReference;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_reference_conversation_notice')}
                'restore_session_summary'{Assert-ProjectManagerIdle;$sessionPath=[string]$Value.session.path;$saved=Get-AtaraxiaSessionSummary $sessionPath;if(@($saved.history).Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_summary_no_previous');break};$restored=Restore-AtaraxiaPreviousSessionSummary $sessionPath;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_summary_restored' @([int]@($restored.history).Count))}
                'create_checkpoint'{Assert-ProjectManagerIdle;$checkpointName=Show-AtaraxiaInputDialog (Get-AppText 'gui_checkpoint_name_title') '' (Get-AppText 'gui_checkpoint_name_message');if($null -eq $checkpointName){break};$checkpoint=Save-AtaraxiaSessionCheckpoint ([string]$Value.session.path) ([string]$checkpointName) $script:guiSessionStore;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_checkpoint_saved' @([string]$checkpoint.checkpoint_name))}
                'restore_checkpoint'{Assert-ProjectManagerIdle;$checkpoints=@(Get-AtaraxiaSessionCheckpoints ([string]$Value.session.path));if($checkpoints.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_checkpoint_none');break};$checkpointNames=(@($checkpoints|ForEach-Object{[string]$_.checkpoint_name}) -join [Environment]::NewLine);$checkpointName=Show-AtaraxiaInputDialog (Get-AppText 'gui_checkpoint_restore_title') '' (Get-AppText 'gui_checkpoint_restore_message' @($checkpointNames));if([string]::IsNullOrWhiteSpace([string]$checkpointName)){break};$match=@($checkpoints|Where-Object{[string]$_.checkpoint_name -ieq ([string]$checkpointName).Trim()});if($match.Count -ne 1){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_checkpoint_not_found' @([string]$checkpointName));break};$confirm=Show-AtaraxiaMessageDialog (Get-AppText 'gui_checkpoint_restore_confirm' @([string]$Value.session.title,[string]$match[0].checkpoint_name)) (Get-AppText 'gui_checkpoint_restore_title') 'warning' $true (Get-AppText 'gui_checkpoint_restore_action') (Get-AppText 'gui_cancel');if(-not $confirm){break};$restored=Restore-AtaraxiaSessionCheckpoint ([string]$Value.session.path) ([string]$match[0].checkpoint_name) $script:guiSessionStore;$activeSessionPath=if(-not [string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path))}else{''};$targetSessionPath=[IO.Path]::GetFullPath([string]$Value.session.path);if($activeSessionPath -ieq $targetSessionPath){Load-AtaraxiaTask $script:guiScreenState.task_path;Refresh-AtaraxiaConversation};Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_checkpoint_restored' @([string]$restored.checkpoint_name))}
                'delete_checkpoint'{Assert-ProjectManagerIdle;$checkpoints=@(Get-AtaraxiaSessionCheckpoints ([string]$Value.session.path));if($checkpoints.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_checkpoint_none');break};$checkpointNames=(@($checkpoints|ForEach-Object{[string]$_.checkpoint_name}) -join [Environment]::NewLine);$checkpointName=Show-AtaraxiaInputDialog (Get-AppText 'gui_checkpoint_delete_title') '' (Get-AppText 'gui_checkpoint_delete_message' @($checkpointNames));if([string]::IsNullOrWhiteSpace([string]$checkpointName)){break};$match=@($checkpoints|Where-Object{[string]$_.checkpoint_name -ieq ([string]$checkpointName).Trim()});if($match.Count -ne 1){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_checkpoint_not_found' @([string]$checkpointName));break};$confirm=Show-AtaraxiaMessageDialog (Get-AppText 'gui_checkpoint_delete_confirm' @([string]$Value.session.title,[string]$match[0].checkpoint_name)) (Get-AppText 'gui_checkpoint_delete_title') 'warning' $true (Get-AppText 'gui_checkpoint_delete_action') (Get-AppText 'gui_cancel');if(-not $confirm){break};$removed=Remove-AtaraxiaSessionCheckpoint ([string]$Value.session.path) ([string]$match[0].checkpoint_name) $script:guiSessionStore;Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_checkpoint_deleted' @([string]$removed.checkpoint_name,[string]$removed.removed_blob_count))}
                'snapshot_storage'{Assert-ProjectManagerIdle;$sessionPath=[string]$Value.session.path;$usage=Get-AtaraxiaSessionSnapshotStorageUsage $sessionPath $script:guiSessionStore;$checkpoints=@(Get-AtaraxiaSessionCheckpoints $sessionPath);$formatCount={param([long]$Number)$Number.ToString('N0',[Globalization.CultureInfo]::CurrentCulture)};$message=Get-AppText 'gui_snapshot_storage_message' @([string](& $formatCount $checkpoints.Count),[string](& $formatCount $usage.snapshot_count),[string](& $formatCount $usage.total_blob_bytes),[string](& $formatCount $usage.blob_count),[string](& $formatCount $usage.referenced_blob_bytes),[string](& $formatCount $usage.referenced_blob_count),[string](& $formatCount $usage.orphan_blob_bytes),[string](& $formatCount $usage.orphan_blob_count));$null=Show-AtaraxiaMessageDialog $message (Get-AppText 'gui_snapshot_storage_title' @([string]$Value.session.title)) 'information'}
                'cleanup_snapshot_orphans'{Assert-ProjectManagerIdle;$sessionPath=[string]$Value.session.path;$usage=Get-AtaraxiaSessionSnapshotStorageUsage $sessionPath $script:guiSessionStore;if([long]$usage.orphan_blob_count -le 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_snapshot_storage_cleanup_none');break};$formatCount={param([long]$Number)$Number.ToString('N0',[Globalization.CultureInfo]::CurrentCulture)};$confirm=Show-AtaraxiaMessageDialog (Get-AppText 'gui_snapshot_storage_cleanup_confirm' @([string]$Value.session.title,[string](& $formatCount $usage.orphan_blob_count),[string](& $formatCount $usage.orphan_blob_bytes))) (Get-AppText 'gui_snapshot_storage_cleanup_title') 'warning' $true (Get-AppText 'gui_snapshot_storage_cleanup_action') (Get-AppText 'gui_cancel');if(-not $confirm){break};$cleanup=Remove-AtaraxiaSessionOrphanSnapshotBlobs $sessionPath $script:guiSessionStore ([int]$usage.orphan_blob_count) ([long]$usage.orphan_blob_bytes);Set-AtaraxiaGuiStatusText (Get-AppText 'gui_snapshot_storage_cleanup_done' @([string](& $formatCount $cleanup.removed_blob_count),[string](& $formatCount $cleanup.removed_bytes)))}
                'export_session'{$sessionPath=[IO.Path]::GetFullPath([string]$Value.session.path);$conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore;$statePath=Join-Path $sessionPath 'state.json';$state=if(Test-Path -LiteralPath $statePath -PathType Leaf){Read-AtaraxiaGuiJsonFile $statePath 4194304}else{[pscustomobject]@{history=@()}};$export=ConvertTo-AtaraxiaConversationExport $Value.session $conversation $state ([string]$Value.format);Set-AtaraxiaGuiClipboardText $drawerViewPort $export;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_conversation_export_copied' @([string]$Value.format))}
                'save_session'{$pickDirectory={param($Session)$directory=[Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments);if(-not(Test-Path -LiteralPath $directory -PathType Container)){$directory=[Environment]::GetFolderPath([Environment+SpecialFolder]::UserProfile)};Show-AtaraxiaPathPicker -Owner $window -Kind folder -Title (Get-AppText 'gui_export_choose_folder') -InitialDirectory $directory}.GetNewClosure();$promptFileName={param($Session,$Format)Show-AtaraxiaInputDialog (Get-AppText 'gui_export_filename_title') 'conversation' (Get-AppText 'gui_export_filename_message')}.GetNewClosure();$confirmOverwrite={param($Path)Show-AtaraxiaMessageDialog (Get-AppText 'gui_export_overwrite_confirm' @($Path)) (Get-AppText 'gui_export_overwrite_title') 'warning' $true (Get-AppText 'gui_overwrite_action') (Get-AppText 'gui_cancel')}.GetNewClosure();$readSession={param($Session)$sessionPath=[IO.Path]::GetFullPath([string]$Session.path);$conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore;$statePath=Join-Path $sessionPath 'state.json';$state=if(Test-Path -LiteralPath $statePath -PathType Leaf){Read-AtaraxiaGuiJsonFile $statePath 4194304}else{[pscustomobject]@{history=@()}};return [pscustomobject]@{conversation=$conversation;state=$state}}.GetNewClosure();$writeFile={param($Path,$Content)Write-AtaraxiaConversationExportFile $Path $Content}.GetNewClosure();$exportResult=Invoke-AtaraxiaGuiConversationFileExport $Value.session ([string]$Value.format) $pickDirectory $promptFileName $confirmOverwrite $readSession $writeFile;if($exportResult.status -eq 'saved'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_conversation_export_saved' @([string]$Value.format,[string]$exportResult.path))}}
                'toggle_session_pin'{$pinnedProperty=$Value.session.PSObject.Properties['pinned'];$isPinned=($null -ne $pinnedProperty -and [bool]$pinnedProperty.Value);$updated=Set-AtaraxiaSessionPinned ([string]$Value.session.path) (-not $isPinned) $script:guiSessionStore;Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText $(if($updated.pinned){'gui_session_pinned'}else{'gui_session_unpinned'}))}
                'toggle_session_unread'{$unreadProperty=$Value.session.PSObject.Properties['unread'];$isUnread=($null -ne $unreadProperty -and [bool]$unreadProperty.Value);$updated=Set-AtaraxiaSessionUnread ([string]$Value.session.path) (-not $isUnread) $script:guiSessionStore;Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText $(if($updated.unread){'gui_session_marked_unread'}else{'gui_session_marked_read'}))}
                'set_session_status'{$updated=Set-AtaraxiaSessionStatus ([string]$Value.session.path) ([string]$Value.value) $script:guiSessionStore;Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_status_saved')}
                'set_session_priority'{$updated=Set-AtaraxiaSessionPriority ([string]$Value.session.path) ([string]$Value.value) $script:guiSessionStore;Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_priority_saved')}
                'toggle_session_archive'{$archivedProperty=$Value.session.PSObject.Properties['archived'];$isArchived=($null -ne $archivedProperty -and [bool]$archivedProperty.Value);$updated=Set-AtaraxiaSessionArchived ([string]$Value.session.path) (-not $isArchived) $script:guiSessionStore;Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText $(if($updated.archived){'gui_session_archived'}else{'gui_session_unarchived'}))}
                'delete_session'{Remove-AtaraxiaGuiSessionFromDrawer ([string]$Value.project_name) $Value.session}
                default{throw "Unknown project drawer action: $Action"}
            }
        } catch {Report-AtaraxiaGuiError $_ 'project_drawer_action'}
    }.GetNewClosure()
    Set-AtaraxiaWpfProjectDrawer -Owner $window -ViewModel $viewModel -ExpandedState $script:guiScreenState.project_tree_expanded -RecentSessionsExpanded $script:guiScreenState.recent_sessions_expanded -ActiveProjectName $active -SmoothExpanderRegistry $script:wpfSmoothExpanderRegistry -ShouldReduceMotion $script:shouldReduceMotion -Port $drawerViewPort -GetText $getText -SetIcon $setIcon -OnAction $onAction -GetSessionPreview $getSessionPreview -ProjectTreePanel $ProjectTreePanel -RecentSessionsPanel $RecentSessionsPanel -RecentSessionsExpander $RecentSessionsExpander -ProjectGroupTitle $ProjectGroupTitle -RecentSessionsTitle $RecentSessionsTitle -ArchivedSessionsPanel $ArchivedSessionsPanel -ArchivedSessionsExpander $ArchivedSessionsExpander -ArchivedSessionsTitle $ArchivedSessionsTitle -ArchivedSessionsExpanded $script:guiScreenState.archived_sessions_expanded -SearchQuery $searchQuery -SearchResults $searchResults
    Sync-AtaraxiaCoreWorkflowToggle
    Refresh-AtaraxiaQuickRequests
    if(-not [string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){$activeSessionPath=Split-Path -Parent $script:guiScreenState.task_path;$activeMetadataPath=Join-Path $activeSessionPath 'session.json';if(Test-AtaraxiaStoreFile $activeMetadataPath $script:guiJsonFileStore){Update-AtaraxiaGuiBranchNavigation (Read-AtaraxiaGuiJsonFile $activeMetadataPath 262144)}}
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
    $unreadProperty=$Session.PSObject.Properties['unread'];if($null -ne $unreadProperty -and [bool]$unreadProperty.Value){$null=Set-AtaraxiaSessionUnread ([string]$Session.path) $false $script:guiSessionStore}
    Load-AtaraxiaTask $selection.task_path;Refresh-ProjectSessionTree
}

function Begin-AtaraxiaNewSessionScreen([string]$ProjectName) {
    Assert-ProjectManagerIdle;$config=Get-AtaraxiaConfig;$null=Prepare-AtaraxiaGuiProject (New-AtaraxiaGuiProjectSessionAdapters) (Get-ProjectsRoot) $ProjectName ([string]$config.project_name)
    Reset-LoadedTask;$script:guiScreenState.pending_session_project=$ProjectName;$TaskName.Text=$ProjectName;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'goal';$RunTask.IsEnabled=$true
    Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_new_session_for_project' @($ProjectName))
}

function Import-AtaraxiaConversationFromGui {
    Assert-ProjectManagerIdle;$config=Get-AtaraxiaConfig;$projectName=[string]$config.project_name;if([string]::IsNullOrWhiteSpace($projectName)){throw 'Select a project before importing a conversation.'}
    $projectPath=Get-AtaraxiaProjectPath (Get-ProjectsRoot) $projectName;$picked=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_import_conversation_title') -InitialDirectory $projectPath -Patterns @('*.jsonl','*.json','*.zip');if([string]::IsNullOrWhiteSpace([string]$picked)){return}
    $extension=[IO.Path]::GetExtension([string]$picked);$format=if($extension -ieq '.jsonl'){'jsonl'}elseif($extension -in @('.json','.zip')){'json'}else{throw 'Conversation import supports only JSON, JSONL, and ZIP files.'};$content=Read-AtaraxiaConversationImportFile ([IO.Path]::GetFullPath([string]$picked));$conversationId='';$choices=@(Get-AtaraxiaConversationImportChoices $content $format);if($choices.Count -gt 1){$choiceDialog=New-AtaraxiaWpfConversationChoiceDialog $window $choices (Get-AppText 'gui_import_conversation_choose_title') (Get-AppText 'gui_import_conversation_choose_message') (Get-AppText 'gui_import_conversation_choose_label') (Get-AppText 'gui_import_conversation_choose_action') (Get-AppText 'gui_cancel');$null=$choiceDialog.window.ShowDialog();if($choiceDialog.state.cancelled){$choiceDialog.window.Close();return};$conversationId=$choiceDialog.state.conversation_id;$choiceDialog.window.Close()}elseif($choices.Count -eq 1){$conversationId=[string]$choices[0].id};$dependencies=New-AtaraxiaGuiProjectSessionAdapters;$projectsRoot=Get-ProjectsRoot;$activeProject=[string]$config.project_name;$contracts=Import-RoleContracts $config $RuntimeConfig.Text
    $createSession={param($Title)New-AtaraxiaGuiSessionForProject $dependencies $projectsRoot $projectName $activeProject $contracts ([string]$Title)}.GetNewClosure();$saveConversation={param($Session,$Conversation)$path=Join-Path ([string]$Session.path) 'conversation.json';Save-AtaraxiaConversation $path $Conversation $script:guiSessionStore}.GetNewClosure();$removeSession={param($Session)$null=Remove-AtaraxiaGuiSession $dependencies $projectPath ([string]$Session.path)}.GetNewClosure();$updateSessionMetadata={param($Session,$Metadata)$path=[string]$Session.path;if(@($Metadata.tags).Count -gt 0){$null=Set-AtaraxiaSessionTags $path @($Metadata.tags) $script:guiSessionStore};if([bool]$Metadata.pinned){$null=Set-AtaraxiaSessionPinned $path $true $script:guiSessionStore};if([bool]$Metadata.archived){$null=Set-AtaraxiaSessionArchived $path $true $script:guiSessionStore}}.GetNewClosure()
    $result=Invoke-AtaraxiaGuiConversationImport $content $format $createSession $saveConversation $removeSession $conversationId $updateSessionMetadata;Load-AtaraxiaTask $result.task_path;Refresh-AtaraxiaConversation;Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_import_conversation_complete' @([string]$result.message_count,[string]$result.session.title))
}

function Invoke-AtaraxiaGuiSessionRename([object]$Session) {
    if($null -eq $Session){return};Assert-ProjectManagerIdle
    $title=Show-ProjectNameDialog (Get-AppText 'gui_rename_session') ([string]$session.title);if([string]::IsNullOrWhiteSpace($title)){return}
    $sessionPath=[IO.Path]::GetFullPath([string]$session.path);$null=Rename-AtaraxiaGuiSession (New-AtaraxiaGuiProjectSessionAdapters) $sessionPath $title 'user'
    if(-not [string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -and [IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path)) -ieq $sessionPath){Refresh-AtaraxiaConversation}
    Refresh-ProjectSessionTree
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
    Set-AtaraxiaGuiProgressRunning $false;Set-RunTaskIcon $false;$RunTask.IsEnabled=$true
    Remove-AtaraxiaGuiProcessOutputFiles $script:processStdout $script:processStderr
    if($null -ne $script:activeTurnStopwatch){$script:activeTurnStopwatch.Stop();$script:activeTurnStopwatch=$null};$script:activeGenerationMetadata=$null
    try{$conversationPath=Join-Path (Split-Path -Parent $script:guiScreenState.task_path) 'conversation.json';$conversation=Get-AtaraxiaConversation $conversationPath $script:guiConversationStore;$latest=-1;for($index=$conversation.entries.Count-1;$index -ge 0;$index--){if($conversation.entries[$index].kind -eq 'user_query'){$latest=$index;break}};if($latest -ge 0){$conversation=Set-AtaraxiaConversationTurnStatus $conversation $latest 'stopped' 'running';Save-AtaraxiaConversation $conversationPath $conversation $script:guiConversationStore}}catch{Write-AtaraxiaGuiWorkflowDebug 'gui_turn_status_update_failed' ([ordered]@{status='stopped';exception=$_.Exception.Message})}
    if(-not [string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){Refresh-AtaraxiaConversation}
}

function Start-AtaraxiaGuiSavedResponseComparison([int]$EntryIndex,[string]$Body) {
    Assert-ProjectManagerIdle
    if([string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){throw 'Saved response comparison requires a selected session.'}
    $sessionPath=Split-Path -Parent $script:guiScreenState.task_path;$conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore;$entries=@($conversation.entries)
    if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count -or [string]$entries[$EntryIndex].body -cne $Body){throw 'Saved response comparison no longer matches the selected conversation entry.'}
    $entry=$entries[$EntryIndex];$candidateProperty=$entry.PSObject.Properties['response_candidates'];$candidates=if($null -ne $candidateProperty){@($candidateProperty.Value)}else{@()};$activeId=[string](Get-StructuredProperty $entry 'active_candidate_id').value
    if($candidates.Count -lt 2 -or [string]::IsNullOrWhiteSpace($activeId)){throw 'Saved response comparison requires at least two candidates and a selected response.'}
    $dialog=New-AtaraxiaWpfResponseComparisonDialog $window $candidates $activeId (Get-AppText 'gui_compare_responses_title') (Get-AppText 'gui_compare_responses_message') (Get-AppText 'gui_compare_responses_select') (Get-AppText 'gui_cancel');$null=$dialog.window.ShowDialog()
    if(-not [bool]$dialog.state.cancelled -and -not [string]::IsNullOrWhiteSpace([string]$dialog.state.selected_candidate_id)){Invoke-AtaraxiaConversationQueryAction 'select_response_candidate' $EntryIndex $Body ([string]$dialog.state.selected_candidate_id)}
}

function Complete-AtaraxiaGuiModelComparison([object]$TimerState) {
    if($null -eq $TimerState -or $null -eq $TimerState.operation -or -not [bool]$TimerState.operation.async.IsCompleted){return}
    if($null -ne $TimerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $TimerState.handle;$TimerState.handle=$null}
    try{
        $completed=Complete-AtaraxiaModelComparisonAsync $TimerState.operation;$result=$completed.result;$activePath=if(-not [string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path))}else{''}
        if($activePath -cne [string]$TimerState.session_path){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_stale');return}
        $conversationPath=Join-Path $activePath 'conversation.json';$conversation=Get-AtaraxiaConversation $conversationPath $script:guiConversationStore;$entries=@($conversation.entries)
        if([int]$TimerState.query_index -lt 0 -or [int]$TimerState.query_index -ge $entries.Count -or [string]$entries[[int]$TimerState.query_index].kind -cne 'user_query' -or [string]$entries[[int]$TimerState.query_index].body -cne [string]$TimerState.request_text){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_stale');return}
        $latest=-1;for($index=$entries.Count-1;$index -ge 0;$index--){if([string]$entries[$index].kind -ceq 'user_query'){$latest=$index;break}};$currentActive=[string](Get-StructuredProperty $entries[[int]$TimerState.query_index] 'active_candidate_id').value
        if($latest -ne [int]$TimerState.query_index -or $currentActive -cne [string]$TimerState.source_candidate_id){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_stale');return}
        if(@($result.candidates).Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_failed');return}
        $profileSettings=$TimerState.settings;$profileCatalog=Initialize-KoboldCppConnectionProfiles $profileSettings @($profileSettings.connection_profiles) ([string]$profileSettings.active_connection_profile_id);$persisted=[Collections.Generic.List[object]]::new();$persistenceFailures=0
        foreach($candidate in @($result.candidates)){
            try{$profile=@($TimerState.profiles|Where-Object{[string]$_.id -ceq [string]$candidate.profile_id});if($profile.Count -ne 1){throw 'The selected local profile no longer exists.'};$settingsForProfile=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $profileSettings -Depth 60);$catalogForProfile=Initialize-KoboldCppConnectionProfiles $settingsForProfile @($settingsForProfile.connection_profiles) ([string]$settingsForProfile.active_connection_profile_id);$null=Select-KoboldCppConnectionProfile $settingsForProfile $catalogForProfile ([string]$candidate.profile_id);$profileRecord=@($profileCatalog.profiles|Where-Object{[string]$_.id -ceq [string]$candidate.profile_id})[0]
                $configForProfile=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $TimerState.config -Depth 60);$configForProfile|Add-Member -NotePropertyName api_server -NotePropertyValue ('http://'+[string]$profileRecord.host+':'+[string]$profileRecord.port) -Force;$configForProfile|Add-Member -NotePropertyName generate_path -NotePropertyValue ([string]$profileRecord.generate_path) -Force;$configForProfile|Add-Member -NotePropertyName protocol -NotePropertyValue ([string]$profileRecord.protocol) -Force;$configForProfile|Add-Member -NotePropertyName model_id -NotePropertyValue ([string]$profileRecord.model_id) -Force;$configForProfile|Add-Member -NotePropertyName override -NotePropertyValue $settingsForProfile.request_parameters -Force;$configForProfile|Add-Member -NotePropertyName thinking_enabled -NotePropertyValue ([bool]$settingsForProfile.thinking_enabled) -Force
                $generation=New-AtaraxiaConversationGenerationMetadata $configForProfile $settingsForProfile ([DateTime]::UtcNow.ToString('o'));$generation|Add-Member -NotePropertyName elapsed_ms -NotePropertyValue ([long]$candidate.elapsed_ms) -Force;$null=Save-AtaraxiaSessionTurnSnapshot $activePath $script:guiSessionStore 'completed' '' -1 $generation ([string]$candidate.response_text);$persisted.Add($candidate)|Out-Null
            }catch{$persistenceFailures++;Write-AtaraxiaGuiWorkflowDebug 'model_comparison_candidate_commit_failed' ([ordered]@{profile_id=[string]$candidate.profile_id;exception_type=$_.Exception.GetType().FullName})}
        }
        if($persisted.Count -gt 0){$null=Set-AtaraxiaSessionResponseCandidate $activePath ([int]$TimerState.query_index) ([string]$TimerState.request_text) ([string]$TimerState.source_candidate_id) $script:guiSessionStore;Refresh-AtaraxiaConversation;Refresh-ProjectSessionTree}
        $failureCount=@($result.failures).Count+$persistenceFailures;if($persisted.Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_failed')}elseif($failureCount -gt 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_partial' @([int]$persisted.Count,[int]$failureCount))}else{Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_saved' @([int]$persisted.Count))}
    }catch{Report-AtaraxiaGuiError $_ 'compare_local_models';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_failed')}
    finally{$script:modelComparisonOperation=$null;if($null -ne $RunTask -and $script:guiProcessState.phase -ne 'running'){$RunTask.IsEnabled=$true};Update-AtaraxiaGuiRequestQueuePresentation}
}

function Start-AtaraxiaGuiModelComparison([int]$EntryIndex,[string]$Body) {
    Assert-ProjectManagerIdle;if($null -ne $script:modelComparisonOperation -or $null -ne $script:followUpSuggestionOperation -or $null -ne $script:responseRefinementOperation){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_running');return};if([string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){throw 'Model comparison requires a selected session.'}
    $sessionPath=[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path));$conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore;$entries=@($conversation.entries)
    if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count -or [string]$entries[$EntryIndex].kind -cne 'user_query' -or [string]$entries[$EntryIndex].body -cne $Body){throw 'Model comparison request no longer matches the selected conversation turn.'}
    $latest=-1;for($index=$entries.Count-1;$index -ge 0;$index--){if([string]$entries[$index].kind -ceq 'user_query'){$latest=$index;break}};$entry=$entries[$EntryIndex];if($EntryIndex -ne $latest -or [string](Get-StructuredProperty $entry 'turn_status').value -cne 'completed'){throw 'Only the latest completed turn can be compared.'}
    $candidateProperty=$entry.PSObject.Properties['response_candidates'];$candidates=if($null -ne $candidateProperty){@($candidateProperty.Value)}else{@()};$activeId=[string](Get-StructuredProperty $entry 'active_candidate_id').value;$activeCandidate=@($candidates|Where-Object{[string]$_.id -ceq $activeId});if($activeCandidate.Count -ne 1 -or [string]::IsNullOrWhiteSpace([string]$activeCandidate[0].response_text)){throw 'The latest completed turn has no selected final response to compare.'}
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$profiles=@($settings.connection_profiles);if($profiles.Count -lt 2){throw 'Configure at least two local model connection profiles before comparing responses.'}
    $picker=New-AtaraxiaWpfModelComparisonProfilePicker $window $profiles (Get-AppText 'gui_compare_models_title') (Get-AppText 'gui_compare_models_message') (Get-AppText 'gui_compare_models') (Get-AppText 'gui_cancel');$null=$picker.window.ShowDialog();if([bool]$picker.state.cancelled){return};$selectedProfiles=@($picker.state.selected_profiles)
    $null=New-AtaraxiaModelComparisonJobs $selectedProfiles ([string]$settings.active_connection_profile_id) ([string]$Body) ([string]$activeCandidate[0].response_text) $settings.request_parameters ([bool]$settings.thinking_enabled);$operation=Start-AtaraxiaModelComparisonAsync $projectRoot $selectedProfiles ([string]$settings.active_connection_profile_id) ([string]$Body) ([string]$activeCandidate[0].response_text) $settings.request_parameters ([bool]$settings.thinking_enabled)
    $script:modelComparisonOperation=[pscustomobject]@{operation=$operation;handle=$null;session_path=$sessionPath;query_index=$EntryIndex;request_text=[string]$Body;source_candidate_id=$activeId;profiles=$selectedProfiles;settings=$settings;config=$config};$timerState=$script:modelComparisonOperation;$tick={Complete-AtaraxiaGuiModelComparison $timerState}.GetNewClosure();$timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $tick;$RunTask.IsEnabled=$false;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_compare_models_running')
}

function Complete-AtaraxiaGuiFollowUpSuggestions([object]$TimerState) {
    if($null -eq $TimerState -or $null -eq $TimerState.operation -or -not [bool]$TimerState.operation.async.IsCompleted){return}
    if($null -ne $TimerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $TimerState.handle;$TimerState.handle=$null}
    try{
        $completed=Complete-AtaraxiaGuiFollowUpSuggestionsAsync $TimerState.operation;$suggestionResult=$completed.result;$activePath=if(-not [string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path))}else{''}
        if($activePath -cne [string]$TimerState.session_path){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_followup_stale');return}
        $conversation=Get-AtaraxiaConversation (Join-Path $activePath 'conversation.json') $script:guiConversationStore;$entries=@($conversation.entries)
        if([int]$TimerState.query_index -lt 0 -or [int]$TimerState.query_index -ge $entries.Count -or [string]$entries[[int]$TimerState.query_index].kind -cne 'user_query' -or [string]$entries[[int]$TimerState.query_index].body -cne [string]$TimerState.request_text){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_followup_stale');return}
        $latest=-1;for($index=$entries.Count-1;$index -ge 0;$index--){if([string]$entries[$index].kind -ceq 'user_query'){$latest=$index;break}};$activeId=[string](Get-StructuredProperty $entries[[int]$TimerState.query_index] 'active_candidate_id').value
        if($latest -ne [int]$TimerState.query_index -or $activeId -cne [string]$TimerState.source_candidate_id){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_followup_stale');return}
        $picker=New-AtaraxiaWpfFollowUpSuggestionPicker $window ([string[]]@($suggestionResult.suggestions)) (Get-AppText 'gui_followup_title') (Get-AppText 'gui_followup_message') (Get-AppText 'gui_followup_insert') (Get-AppText 'gui_cancel');$null=$picker.window.ShowDialog()
        if([bool]$picker.state.cancelled -or [string]::IsNullOrWhiteSpace([string]$picker.state.selected_text)){return}
        $currentPath=if(-not [string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path))}else{''};if($currentPath -cne [string]$TimerState.session_path){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_followup_stale');return}
        Invoke-AtaraxiaGuiViewOperation $script:guiViewPort insert_text 'goal' ([string]$picker.state.selected_text)
    }catch{Report-AtaraxiaGuiError $_ 'generate_follow_up_suggestions';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_followup_failed')}
    finally{$script:followUpSuggestionOperation=$null}
}

function Start-AtaraxiaGuiTemporaryChat {
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore
    $chatConfig=[pscustomobject][ordered]@{api_server=[string]$config.api_server;generate_path=[string]$config.generate_path;protocol=[string]$config.protocol;model_id=[string]$config.model_id;request_parameters=$settings.request_parameters;thinking_enabled=[bool]$settings.thinking_enabled}
    $startTurn={param($State,$RequestText)Start-AtaraxiaTemporaryChatTurnAsync $State $RequestText $chatConfig}.GetNewClosure()
    $pollTurn={param($Operation)Complete-AtaraxiaTemporaryChatTurnAsync $Operation}.GetNewClosure()
    $stopTurn={param($Operation)Stop-AtaraxiaTemporaryChatTurnAsync $Operation}.GetNewClosure()
    $dialog=New-AtaraxiaWpfTemporaryChatDialog $window (New-AtaraxiaTemporaryChatState) (Get-AppText 'gui_temporary_chat_title') (Get-AppText 'gui_temporary_chat_message') (Get-AppText 'gui_temporary_chat_composer') (Get-AppText 'gui_temporary_chat_send') (Get-AppText 'gui_cancel') (Get-AppText 'gui_temporary_chat_working') (Get-AppText 'gui_temporary_chat_failed') (Get-AppText 'gui_temporary_chat_user') (Get-AppText 'gui_temporary_chat_assistant') $startTurn $pollTurn $stopTurn
    $null=$dialog.window.ShowDialog()
}

function Start-AtaraxiaGuiSideChat {
    if($script:guiProcessState.phase -eq 'running' -or $null -ne $script:modelComparisonOperation -or $null -ne $script:followUpSuggestionOperation -or $null -ne $script:responseRefinementOperation){throw 'Side chat is unavailable while another model operation is running.'}
    if([string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){throw 'Side chat requires a selected session.'}
    $sessionDirectory=[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path));$conversation=Get-AtaraxiaConversation (Join-Path $sessionDirectory 'conversation.json') $script:guiConversationStore;$initialState=New-AtaraxiaTemporaryChatStateFromConversation $conversation
    if(@($initialState.messages).Count -eq 0){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_side_chat_no_context');return}
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore
    $chatConfig=[pscustomobject][ordered]@{api_server=[string]$config.api_server;generate_path=[string]$config.generate_path;protocol=[string]$config.protocol;model_id=[string]$config.model_id;request_parameters=$settings.request_parameters;thinking_enabled=[bool]$settings.thinking_enabled}
    $startTurn={param($State,$RequestText)Start-AtaraxiaTemporaryChatTurnAsync $State $RequestText $chatConfig}.GetNewClosure();$pollTurn={param($Operation)Complete-AtaraxiaTemporaryChatTurnAsync $Operation}.GetNewClosure();$stopTurn={param($Operation)Stop-AtaraxiaTemporaryChatTurnAsync $Operation}.GetNewClosure()
    $dialog=New-AtaraxiaWpfTemporaryChatDialog $window $initialState (Get-AppText 'gui_side_chat_title') (Get-AppText 'gui_side_chat_message') (Get-AppText 'gui_temporary_chat_composer') (Get-AppText 'gui_temporary_chat_send') (Get-AppText 'gui_cancel') (Get-AppText 'gui_temporary_chat_working') (Get-AppText 'gui_temporary_chat_failed') (Get-AppText 'gui_temporary_chat_user') (Get-AppText 'gui_temporary_chat_assistant') $startTurn $pollTurn $stopTurn
    $null=$dialog.window.ShowDialog()
}

function Test-AtaraxiaGuiResponseRefinementSource([string]$SessionPath,[int]$EntryIndex,[string]$RequestText,[string]$CandidateId,[string]$ResponseText) {
    if([string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path) -or [IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path)) -cne [IO.Path]::GetFullPath($SessionPath)){return $false}
    $conversation=Get-AtaraxiaConversation (Join-Path $SessionPath 'conversation.json') $script:guiConversationStore;return Test-AtaraxiaGuiResponseRefinementCandidate $conversation $EntryIndex $RequestText $CandidateId $ResponseText
}

function Complete-AtaraxiaGuiResponseRefinement([object]$TimerState) {
    if(-not [bool]$TimerState.operation.async.IsCompleted){return};if($null -ne $TimerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $TimerState.handle;$TimerState.handle=$null}
    try{$completed=Complete-AtaraxiaGuiResponseRefinementAsync $TimerState.operation;$result=$completed.result;if(-not (Test-AtaraxiaGuiResponseRefinementSource $TimerState.session_path $TimerState.query_index $TimerState.request_text $TimerState.source_candidate_id $TimerState.source_response)){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_refine_response_stale');return};$reviewed=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_refine_response_review_title') ([string]$result.revision) (Get-AppText 'gui_refine_response_review_message');if($null -eq $reviewed){return};if(-not (Test-AtaraxiaGuiResponseRefinementSource $TimerState.session_path $TimerState.query_index $TimerState.request_text $TimerState.source_candidate_id $TimerState.source_response)){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_refine_response_stale');return};$generation=New-AtaraxiaConversationGenerationMetadata $TimerState.config $TimerState.settings ([DateTime]::UtcNow.ToString('o'));$generation|Add-Member -NotePropertyName response_refinement -NotePropertyValue $true -Force;$generation|Add-Member -NotePropertyName source_candidate_id -NotePropertyValue ([string]$TimerState.source_candidate_id) -Force;$generation|Add-Member -NotePropertyName refinement_template_id -NotePropertyValue ([string]$TimerState.refinement_template_id) -Force;$generation|Add-Member -NotePropertyName refinement_template_name -NotePropertyValue ([string]$TimerState.refinement_template_name) -Force;$generation|Add-Member -NotePropertyName elapsed_ms -NotePropertyValue ([long]$result.elapsed_ms) -Force;$null=Save-AtaraxiaSessionTurnSnapshot $TimerState.session_path $script:guiSessionStore 'completed' $TimerState.request_text $TimerState.query_index $generation ([string]$reviewed);Refresh-AtaraxiaConversation;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_refine_response_saved')}
    catch{Report-AtaraxiaGuiError $_ 'response_refinement';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_refine_response_failed')}
    finally{$script:responseRefinementOperation=$null}
}

function Start-AtaraxiaGuiResponseRefinement([int]$EntryIndex,[string]$RequestText) {
    if($null -ne $script:responseRefinementOperation -or $script:guiProcessState.phase -eq 'running' -or $null -ne $script:followUpSuggestionOperation -or $null -ne $script:modelComparisonOperation){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_refine_response_running');return}
    if([string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){throw 'Response refinement requires a selected session.'};$sessionPath=[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path));$conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore;$entries=@($conversation.entries);if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count -or [string]$entries[$EntryIndex].kind -cne 'user_query' -or [string]$entries[$EntryIndex].body -cne $RequestText){throw 'The selected request no longer matches the conversation.'};$entry=$entries[$EntryIndex];$candidateId=[string](Get-StructuredProperty $entry 'active_candidate_id').value;$candidateProperty=$entry.PSObject.Properties['response_candidates'];$matches=if($null -ne $candidateProperty){@($candidateProperty.Value|Where-Object{[string]$_.id -ceq $candidateId})}else{@()};if($matches.Count -ne 1 -or -not (Test-AtaraxiaGuiResponseRefinementSource $sessionPath $EntryIndex $RequestText $candidateId ([string]$matches[0].response_text))){throw 'Response refinement requires the selected candidate from the latest completed turn.'};$source=[string]$matches[0].response_text
    $templates=Get-AtaraxiaProjectResponseRefinementTemplates $sessionPath $script:guiJsonStore;$picker=New-AtaraxiaWpfResponseRefinementPicker $window $templates (Get-AppText 'gui_refine_response_prompt_title') (Get-AppText 'gui_refine_response_prompt_message') (Get-AppText 'gui_refine_response_template_label') (Get-AppText 'gui_refine_response_custom_label') (Get-AppText 'gui_apply') (Get-AppText 'gui_cancel');$null=$picker.window.ShowDialog();if([bool]$picker.state.cancelled -or -not [bool]$picker.state.committed){return};$refinement=$picker.state.result
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$settings=Get-AtaraxiaEffectiveSessionModelParameterSettings $settings (Read-AtaraxiaGuiJsonFile (Join-Path $sessionPath 'session.json') 262144);$localConfig=[pscustomobject][ordered]@{api_server=[string]$config.api_server;generate_path=[string]$config.generate_path;protocol=[string]$config.protocol;model_id=[string]$config.model_id;request_parameters=$settings.request_parameters;thinking_enabled=[bool]$settings.thinking_enabled};$null=New-AtaraxiaGuiResponseRefinementPlan $RequestText $source ([string]$refinement.prompt) $localConfig;$operation=Start-AtaraxiaGuiResponseRefinementAsync $projectRoot $RequestText $source ([string]$refinement.prompt) $localConfig
    $script:responseRefinementOperation=[pscustomobject]@{operation=$operation;handle=$null;session_path=$sessionPath;query_index=$EntryIndex;request_text=$RequestText;source_candidate_id=$candidateId;source_response=$source;config=$localConfig;settings=$settings;refinement_template_id=[string]$refinement.template_id;refinement_template_name=[string]$refinement.template_name};$timerState=$script:responseRefinementOperation;$tick={Complete-AtaraxiaGuiResponseRefinement $timerState}.GetNewClosure();$timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $tick;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_refine_response_running')
}

function Start-AtaraxiaGuiFollowUpSuggestions([int]$EntryIndex,[string]$Body) {
    if($null -ne $script:followUpSuggestionOperation -or $null -ne $script:responseRefinementOperation){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_followup_running');return}
    if($null -ne $script:modelComparisonOperation -or $script:guiProcessState.phase -eq 'running'){throw 'Follow-up suggestions are unavailable while another local model operation is running.'}
    if([string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){throw 'Follow-up suggestions require a selected session.'}
    $sessionPath=[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path));$conversation=Get-AtaraxiaConversation (Join-Path $sessionPath 'conversation.json') $script:guiConversationStore;$entries=@($conversation.entries)
    if($EntryIndex -lt 0 -or $EntryIndex -ge $entries.Count -or [string]$entries[$EntryIndex].kind -cne 'user_query' -or [string]$entries[$EntryIndex].body -cne $Body){throw 'The request no longer matches the selected conversation entry.'}
    $latest=-1;for($index=$entries.Count-1;$index -ge 0;$index--){if([string]$entries[$index].kind -ceq 'user_query'){$latest=$index;break}};$entry=$entries[$EntryIndex];if($EntryIndex -ne $latest -or [string](Get-StructuredProperty $entry 'turn_status').value -cne 'completed'){throw 'Follow-up suggestions require the latest completed turn.'}
    $candidateProperty=$entry.PSObject.Properties['response_candidates'];$candidates=if($null -ne $candidateProperty){@($candidateProperty.Value)}else{@()};$activeId=[string](Get-StructuredProperty $entry 'active_candidate_id').value;$active=@($candidates|Where-Object{[string]$_.id -ceq $activeId});if($active.Count -ne 1 -or [string]::IsNullOrWhiteSpace([string]$active[0].response_text)){throw 'Follow-up suggestions require a selected completed response.'}
    $config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$localConfig=[pscustomobject][ordered]@{api_server=[string]$config.api_server;generate_path=[string]$config.generate_path;protocol=[string]$config.protocol;model_id=[string]$config.model_id;request_parameters=$settings.request_parameters;thinking_enabled=[bool]$settings.thinking_enabled};$null=New-AtaraxiaGuiFollowUpSuggestionPlan ([string]$Body) ([string]$active[0].response_text) $localConfig;$operation=Start-AtaraxiaGuiFollowUpSuggestionsAsync $projectRoot ([string]$Body) ([string]$active[0].response_text) $localConfig
    $script:followUpSuggestionOperation=[pscustomobject]@{operation=$operation;handle=$null;session_path=$sessionPath;query_index=$EntryIndex;request_text=[string]$Body;source_candidate_id=$activeId};$timerState=$script:followUpSuggestionOperation;$tick={Complete-AtaraxiaGuiFollowUpSuggestions $timerState}.GetNewClosure();$timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $tick;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_followup_running')
}

function Complete-AtaraxiaGuiPromptAutocomplete([object]$TimerState) {
    if(-not [bool]$TimerState.operation.async.IsCompleted){return};if($null -ne $TimerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $TimerState.handle;$TimerState.handle=$null}
    try{$completed=Complete-AtaraxiaGuiPromptAutocompleteAsync $TimerState.operation;$result=$completed.result;$freshness=Complete-AtaraxiaGuiPromptAutocompleteReview ([string]$TimerState.draft) ([string]$Goal.Text) '' $false;if($freshness.status -ceq 'stale'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_autocomplete_stale');return};$reviewed=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_prompt_autocomplete_review_title') ([string]$result.completion) (Get-AppText 'gui_prompt_autocomplete_review_message');$reviewState=Complete-AtaraxiaGuiPromptAutocompleteReview ([string]$TimerState.draft) ([string]$Goal.Text) ([string]$reviewed) ($null -ne $reviewed);if($reviewState.status -ceq 'stale'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_autocomplete_stale');return};if($reviewState.status -ceq 'cancelled'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_autocomplete_cancelled');return};$Goal.Text=[string]$reviewState.text;$Goal.SelectionStart=$Goal.Text.Length;$Goal.SelectionLength=0;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'goal';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_autocomplete_inserted')}
    catch{Report-AtaraxiaGuiError $_ 'prompt_autocomplete';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_autocomplete_failed')}
    finally{$script:promptAutocompleteOperation=$null}
}

function Start-AtaraxiaGuiPromptAutocomplete {
    if($null -ne $script:promptAutocompleteOperation){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_autocomplete_running');return};$draft=[string]$Goal.Text
    try{$config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$localConfig=[pscustomobject][ordered]@{api_server=[string]$config.api_server;generate_path=[string]$config.generate_path;protocol=[string]$config.protocol;model_id=[string]$config.model_id;request_parameters=$settings.request_parameters;thinking_enabled=[bool]$settings.thinking_enabled};$null=New-AtaraxiaGuiPromptAutocompletePlan $draft $localConfig;$operation=Start-AtaraxiaGuiPromptAutocompleteAsync $projectRoot $draft $localConfig;$script:promptAutocompleteOperation=[pscustomobject]@{operation=$operation;handle=$null;draft=$draft};$timerState=$script:promptAutocompleteOperation;$tick={Complete-AtaraxiaGuiPromptAutocomplete $timerState}.GetNewClosure();$timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 150 $tick;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_autocomplete_running')}
    catch{Report-AtaraxiaGuiError $_ 'prompt_autocomplete';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_autocomplete_failed')}
}

function Restore-AtaraxiaGuiFailedTurn([string]$TaskPath) {
    $rollback={param($Path)$outputPaths=New-AtaraxiaGuiProcessOutputPaths;$hostPath=(Get-Process -Id $PID).Path;$runner=Join-Path $PSScriptRoot 'Invoke-Agent.ps1';$request=New-AtaraxiaGuiRollbackLaunchRequest $hostPath $runner $Path ([IO.Path]::GetFullPath($RuntimeConfig.Text)) $projectRoot $outputPaths.stdout ($outputPaths.stdout+'.err');if(-not $request.required){return [pscustomobject]@{exit_code=1;error_text='No session task is available for rollback.'}};try{$result=Invoke-AtaraxiaGuiChildProcess $request;$output=Read-AtaraxiaGuiProcessOutput $request.stdout_path $request.stderr_path 0;return [pscustomobject]@{exit_code=[int]$result.exit_code;error_text=[string]$output.error_text}}finally{Remove-AtaraxiaGuiProcessOutputFiles $request.stdout_path $request.stderr_path}}.GetNewClosure()
    $readConversation={param($Path)Get-AtaraxiaConversation $Path $script:guiConversationStore}.GetNewClosure()
    $restoreBase={param($SessionPath,$Conversation,$EntryIndex,$Stage)Restore-AtaraxiaSessionTurnSnapshot $SessionPath $Conversation $EntryIndex $Stage '' $script:guiSessionStore}.GetNewClosure()
    return Invoke-AtaraxiaGuiFailedTurnRecovery $TaskPath ([pscustomobject]@{rollback=$rollback;read_conversation=$readConversation;restore_base=$restoreBase})
}

function Finish-AtaraxiaProcess {
    if($script:guiProcessState.phase -ne 'running' -or $null -eq $script:process){return};$processStatus=Get-AtaraxiaGuiChildProcessStatus $script:process;if(-not $processStatus.has_exited){return}
    $completedTaskPath=[string]$script:activeTurnTaskPath;$script:activeTurnTaskPath=''
    $exitCode=$processStatus.exit_code;$elapsedMs=if($null -ne $script:activeTurnStopwatch){$script:activeTurnStopwatch.Stop();[long]$script:activeTurnStopwatch.ElapsedMilliseconds}else{0L};if($exitCode -eq 0 -and $null -ne $script:activeGenerationMetadata){$script:activeGenerationMetadata|Add-Member -NotePropertyName elapsed_ms -NotePropertyValue $elapsedMs -Force};$script:activeTurnStopwatch=$null;$finalOutput=Read-AtaraxiaGuiProcessOutput $script:processStdout $script:processStderr 0;$inspectionUpdate=Get-AtaraxiaGuiProcessUpdate -Lines @($finalOutput.lines) -ErrorText '';if(@($inspectionUpdate.prompt_inspection_events).Count -gt 0){$script:guiPromptInspectionEvents=@($inspectionUpdate.prompt_inspection_events);$InspectPrompt.IsEnabled=$true}else{$script:guiPromptInspectionEvents=@();$InspectPrompt.IsEnabled=$false};$processError=[string]$finalOutput.error_text;Write-AtaraxiaGuiWorkflowDebug 'gui_agent_process_exited' ([ordered]@{exit_code=$exitCode;has_error_output=(-not [string]::IsNullOrWhiteSpace($processError));task_path=$script:guiScreenState.task_path;stdout_path=$script:processStdout;stderr_path=$script:processStderr});$completion=Complete-AtaraxiaGuiProcess $script:guiProcessState $exitCode $script:guiScreenState.task_path $processError;$script:guiProcessState=$completion.state;Close-AtaraxiaGuiChildProcess $script:process;$script:process=$null;Set-AtaraxiaGuiProgressRunning $false;Set-RunTaskIcon $false
    Remove-AtaraxiaGuiProcessOutputFiles $script:processStdout $script:processStderr
    $message=if($completion.presentation.kind -eq 'ready'){Get-AppText 'gui_ready'}else{$completion.presentation.text}
    if($exitCode -ne 0 -and -not [string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){
        try{$recovery=Restore-AtaraxiaGuiFailedTurn $script:guiScreenState.task_path;if($recovery.status -eq 'restored'){Load-AtaraxiaTask $script:guiScreenState.task_path;$Goal.Clear();$script:guiScreenState.editing=$false};$message+=[Environment]::NewLine+(Format-AtaraxiaGuiFailedTurnRecoveryMessage $recovery {param($Key,$FormatArgs)Get-AppText $Key $FormatArgs});if($recovery.status -eq 'restored'){Write-AtaraxiaGuiWorkflowDebug 'gui_failed_turn_restored' ([ordered]@{query_entry_index=[int]$recovery.query_entry_index;snapshot_stage='base'})}else{Write-AtaraxiaGuiWorkflowDebug 'gui_failed_turn_restore_failed' ([ordered]@{status=[string]$recovery.status;exit_code=[int]$exitCode})}}catch{Write-AtaraxiaGuiWorkflowDebug 'gui_failed_turn_restore_failed' ([ordered]@{status='exception';exception_type=$_.Exception.GetType().FullName;exception=$_.Exception.Message});$message+=[Environment]::NewLine+(Format-AtaraxiaGuiFailedTurnRecoveryMessage ([pscustomobject]@{status='exception';error_text=$_.Exception.Message}) {param($Key,$FormatArgs)Get-AppText $Key $FormatArgs})}
    }
    try{$conversationPath=Join-Path (Split-Path -Parent $script:guiScreenState.task_path) 'conversation.json';$conversation=Get-AtaraxiaConversation $conversationPath $script:guiConversationStore;$latest=-1;for($index=$conversation.entries.Count-1;$index -ge 0;$index--){if($conversation.entries[$index].kind -eq 'user_query'){$latest=$index;break}};if($latest -ge 0){$targetStatus=if($exitCode -eq 0){'completed'}else{'failed'};$conversation=Set-AtaraxiaConversationTurnStatus $conversation $latest $targetStatus 'running';Save-AtaraxiaConversation $conversationPath $conversation $script:guiConversationStore}}catch{Write-AtaraxiaGuiWorkflowDebug 'gui_turn_status_update_failed' ([ordered]@{status=$(if($exitCode -eq 0){'completed'}else{'failed'});exception=$_.Exception.Message})}
    Set-AtaraxiaGuiStatusText $message
    Update-KoboldConnectionIndicator 'workflow_finished'
    if($completion.presentation.kind -eq 'ready' -and $completion.refresh_session){try{$snapshot=Save-AtaraxiaSessionTurnSnapshot (Split-Path -Parent $script:guiScreenState.task_path) $script:guiSessionStore -GenerationMetadata $script:activeGenerationMetadata;Write-AtaraxiaGuiWorkflowDebug 'gui_turn_snapshot_saved' ([ordered]@{query_entry_index=$snapshot.query_entry_index;workspace_file_count=$snapshot.workspace_file_count;workspace_bytes=$snapshot.workspace_bytes})}catch{Write-AtaraxiaGuiWorkflowDebug 'gui_turn_snapshot_failed' ([ordered]@{exception_type=$_.Exception.GetType().FullName;exception=$_.Exception.Message});Report-AtaraxiaGuiError $_ 'save_turn_snapshot'}};$script:activeGenerationMetadata=$null
    if($completion.refresh_session){try{Refresh-ProjectSessionTree;Refresh-AtaraxiaConversation}catch{Report-AtaraxiaGuiError $_ 'refresh_session'}}
    $RunTask.IsEnabled=$true;Update-AtaraxiaGuiRequestQueuePresentation
    $queueDispatch=Resolve-AtaraxiaGuiQueuedDispatch $script:guiRequestQueue ($exitCode -eq 0) ([bool]$script:pendingNewProjectDialog) ([string]$Goal.Text) $completedTaskPath ([string]$script:guiScreenState.task_path);if($queueDispatch.should_dispatch){try{Start-AtaraxiaGuiQueuedRequest $queueDispatch.item;return}catch{Report-AtaraxiaGuiError $_ 'dispatch_queued_request'}}
    if($script:pendingNewProjectDialog){$script:pendingNewProjectDialog=$false;try{New-AtaraxiaProjectFromGui}catch{Report-AtaraxiaGuiError $_ 'new_project'};Update-AtaraxiaGuiRequestQueuePresentation}
}

function Set-AtaraxiaGuiSelectedMediaPaths([string[]]$Paths=@()) {
    $script:guiSelectedMediaPaths.Clear();$script:guiSelectedReferencePaths.Clear();$seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($path in @($Paths)){if(-not [string]::IsNullOrWhiteSpace([string]$path) -and $seen.Add([string]$path)){$extension=[IO.Path]::GetExtension([string]$path).ToLowerInvariant();if($extension -in @('.png','.jpg','.jpeg','.webp','.wav','.mp3','.flac')){$script:guiSelectedMediaPaths.Add([string]$path)}else{$script:guiSelectedReferencePaths.Add([string]$path)}}}
    $items=@(foreach($path in @($script:guiSelectedMediaPaths.ToArray())+@($script:guiSelectedReferencePaths.ToArray())){[pscustomobject]@{path=[string]$path}})
    $SelectedMediaSelector.ItemsSource=$items;$SelectedMediaSelector.SelectedValuePath='path';if($items.Count -gt 0){$SelectedMediaSelector.SelectedValue=[string]$items[-1].path};$hasAttachments=($items.Count -gt 0);$null=Set-AtaraxiaWpfMediaAttachmentPresentation $AttachMedia $AttachMediaIcon $hasAttachments $script:guiMediaAttachGeometry $script:guiMediaRemoveGeometry (Get-AppText 'gui_attach_media') (Get-AppText 'gui_remove_media')
}

function Assert-AtaraxiaGuiMediaSelection([string]$WorkspaceDirectory,[string[]]$MediaPaths) {
    if(@($MediaPaths).Count -eq 0){return}
    if([string]::IsNullOrWhiteSpace($WorkspaceDirectory) -or -not [IO.Directory]::Exists($WorkspaceDirectory)){throw 'Choose an existing workspace before attaching media.'}
    $config=Get-AtaraxiaConfig;$harness=Import-AgentHarnessSettings $config $RuntimeConfig.Text $script:guiJsonStore;$dependencies=New-AgentWorkspaceFileSystemDependencies
    $null=Get-AgentWorkspaceMedia -WorkspaceDirectory $WorkspaceDirectory -Settings $harness -Dependencies $dependencies -MediaPaths $MediaPaths -OnlySelectedMedia
}

function Add-AtaraxiaGuiMediaAttachment {
    if([string]::IsNullOrWhiteSpace([string]$Workspace.Text) -or -not [IO.Directory]::Exists([string]$Workspace.Text)){throw 'Choose an existing workspace before attaching a file.'}
    $config=Get-AtaraxiaConfig;$harness=Import-AgentHarnessSettings $config $RuntimeConfig.Text $script:guiJsonStore;$patterns=@($harness.workspace.media_extensions|ForEach-Object{'*'+[string]$_})+@('.md','.markdown','.txt','.rst','.csv','.json','.jsonl','.xml','.html','.htm','.yml','.yaml','.toml','.epub','.pdf'|ForEach-Object{'*'+$_})
    $picked=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_attach_media_title') -InitialDirectory ([IO.Path]::GetFullPath([string]$Workspace.Text)) -Patterns $patterns
    if([string]::IsNullOrWhiteSpace([string]$picked)){return}
    $relative=Get-AgentWorkspaceMediaRelativePath ([string]$Workspace.Text) ([string]$picked)
    if(@(@($script:guiSelectedMediaPaths.ToArray())+@($script:guiSelectedReferencePaths.ToArray())|Where-Object{[string]$_ -ieq $relative}).Count -gt 0){return}
    $extension=[IO.Path]::GetExtension($relative).ToLowerInvariant();$next=@($script:guiSelectedMediaPaths.ToArray())+@($script:guiSelectedReferencePaths.ToArray())+@($relative)
    if($extension -in @('.png','.jpg','.jpeg','.webp','.wav','.mp3','.flac')){Assert-AtaraxiaGuiMediaSelection ([string]$Workspace.Text) @($script:guiSelectedMediaPaths.ToArray()+@($relative))}else{$null=Get-AgentWorkspaceContext -WorkspaceDirectory ([string]$Workspace.Text) -Settings $harness -Dependencies (New-AgentWorkspaceFileSystemDependencies) -ReferencePaths @($script:guiSelectedReferencePaths.ToArray()+@($relative))}
    Set-AtaraxiaGuiSelectedMediaPaths $next;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_attachment_added')
}

function Remove-AtaraxiaGuiMediaAttachment {
    $selected=[string]$SelectedMediaSelector.SelectedValue;if([string]::IsNullOrWhiteSpace($selected)){return}
    $script:guiSelectedMediaPaths.Remove($selected)|Out-Null;$script:guiSelectedReferencePaths.Remove($selected)|Out-Null;Set-AtaraxiaGuiSelectedMediaPaths @($script:guiSelectedMediaPaths.ToArray()+@($script:guiSelectedReferencePaths.ToArray()))
}

function Start-AtaraxiaProcess {
    param([string]$Request,[switch]$ReplaceLatest,[string[]]$MediaPaths=$null,[switch]$UseSelectedMediaPaths,[switch]$ContinueReporter,[string[]]$ReferencePaths=$null,[object]$ReferenceHashes=$null,[string]$QueuedRequestId='')
    if($null -ne $script:modelComparisonOperation){throw (Get-AppText 'gui_compare_models_running')}
    if($null -ne $script:responseRefinementOperation){throw (Get-AppText 'gui_refine_response_running')}
    Write-AtaraxiaGuiWorkflowDebug 'gui_request_received' ([ordered]@{request_length=([string]$Request).Length;goal_length=([string]$Goal.Text).Length;replace_latest=[bool]$ReplaceLatest;process_phase=[string]$script:guiProcessState.phase;task_path=[string]$script:guiScreenState.task_path;pending_project=[string]$script:guiScreenState.pending_session_project})
    if($script:guiProcessState.phase -eq 'running' -or $null -ne $script:process){Write-AtaraxiaGuiWorkflowDebug 'gui_request_rejected_process_active' ([ordered]@{process_phase=[string]$script:guiProcessState.phase});return};$cleanRequest=$Request.Trim();if([string]::IsNullOrWhiteSpace($cleanRequest) -or (-not $ContinueReporter -and [string]::IsNullOrWhiteSpace($Goal.Text))){Write-AtaraxiaGuiWorkflowDebug 'gui_request_rejected_empty' ([ordered]@{request_length=$cleanRequest.Length;goal_length=([string]$Goal.Text).Length});return}
    if($ContinueReporter -and ([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -or -not [string]::IsNullOrWhiteSpace([string]$Goal.Text) -or -not $UseSelectedMediaPaths -or @($MediaPaths).Count -ne 0 -or @($ReferencePaths).Count -ne 0)){throw 'Reporter continuation requires a loaded completed session, an empty draft, and no new attachments.'}
    Assert-AgentPlainText $cleanRequest 'User query' -MaximumLength 100000 -AllowMultiline
    if(-not $ContinueReporter -and [string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -and [string]::IsNullOrWhiteSpace($script:guiScreenState.pending_session_project)){$script:guiScreenState.pending_session_project=[string](Get-AtaraxiaConfig).project_name}
    if(-not $ContinueReporter -and [string]::IsNullOrWhiteSpace($script:guiScreenState.task_path) -and -not [string]::IsNullOrWhiteSpace($script:guiScreenState.pending_session_project)){$null=Materialize-AtaraxiaPendingSession $cleanRequest}
    if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){throw 'Select or create a project before sending a query.'}
    $sessionDirectory=Split-Path -Parent $script:guiScreenState.task_path;$conversationPath=Join-Path $sessionDirectory 'conversation.json';$metadataPath=Join-Path $sessionDirectory 'session.json';$journalPath=Join-Path $sessionDirectory 'request-transaction.json';$generationConfig=Get-AtaraxiaConfig;$generationSettings=Import-KoboldCppSettings $generationConfig $RuntimeConfig.Text $script:guiJsonStore;$generationSettings=Get-AtaraxiaEffectiveSessionModelParameterSettings $generationSettings (Read-AtaraxiaGuiJsonFile $metadataPath 262144);$script:activeGenerationMetadata=New-AtaraxiaConversationGenerationMetadata $generationConfig $generationSettings ([DateTime]::UtcNow.ToString('o'))
    if($ContinueReporter){$continuationTask=Read-AtaraxiaGuiJsonFile $script:guiScreenState.task_path;$continuationState=Read-AtaraxiaGuiJsonFile (Join-Path $sessionDirectory 'state.json') 2097152;if(-not (Test-AtaraxiaReporterContinuationAvailable $continuationTask $continuationState)){throw 'Reporter continuation is unavailable because this session has no completed final answer.'}}
    $selectedPaths=@();$selectedReferences=@();$selectedReferenceHashes=[pscustomobject]@{};if($UseSelectedMediaPaths){$selectedPaths=if($PSBoundParameters.ContainsKey('MediaPaths')){@($MediaPaths)}else{@($script:guiSelectedMediaPaths.ToArray())};$selectedReferences=if($PSBoundParameters.ContainsKey('ReferencePaths')){@($ReferencePaths)}else{@($script:guiSelectedReferencePaths.ToArray())};Assert-AtaraxiaGuiMediaSelection ([string]$Workspace.Text) $selectedPaths;if($selectedReferences.Count -gt 0){$referenceSettings=Import-AgentHarnessSettings (Get-AtaraxiaConfig) $RuntimeConfig.Text $script:guiJsonStore;if($PSBoundParameters.ContainsKey('ReferenceHashes')){$selectedReferenceHashes=$ReferenceHashes;$referenceContext=Get-AgentWorkspaceContext -WorkspaceDirectory ([string]$Workspace.Text) -Settings $referenceSettings -ReferencePaths $selectedReferences -ExpectedSourceHashes $selectedReferenceHashes}else{$referenceContext=Get-AgentWorkspaceContext -WorkspaceDirectory ([string]$Workspace.Text) -Settings $referenceSettings -ReferencePaths $selectedReferences;$hashMap=[ordered]@{};foreach($reference in @($referenceContext.references|Where-Object{$null -ne $_.PSObject.Properties['is_explicit_attachment'] -and [bool]$_.is_explicit_attachment})){$hashMap[[string]$reference.path]=[string]$reference.source_sha256};$selectedReferenceHashes=[pscustomobject]$hashMap}}}
    $conversationBefore=Get-AtaraxiaConversation $conversationPath $script:guiConversationStore
    if(-not $ContinueReporter){$knowledgeMetadata=Read-AtaraxiaGuiJsonFile $metadataPath 262144;$projectPath=Split-Path -Parent (Split-Path -Parent $sessionDirectory);$knowledgeCatalog=Read-AtaraxiaProjectKnowledgeNoteCatalog $projectPath $script:guiJsonFileStore;$knowledgeScan=Get-AtaraxiaKnowledgeNoteScanText $knowledgeCatalog $conversationBefore $cleanRequest -ReplaceLatest:$ReplaceLatest;$knowledgeEvidence=Get-AtaraxiaSessionKnowledgeEvidence $knowledgeMetadata $cleanRequest $knowledgeScan;if($null -eq $knowledgeEvidence){$knowledgeEvidence=@(Find-AtaraxiaKnowledgeNotes $knowledgeCatalog $knowledgeScan)};$knowledgeRead={param($Path)Read-AtaraxiaGuiJsonFile $Path 262144}.GetNewClosure();$knowledgeWrite={param($Path,$Value)Write-AtaraxiaJsonStoreFile $Path $Value $script:guiJsonFileStore}.GetNewClosure();$null=Set-AtaraxiaSessionKnowledgeEvidence $sessionDirectory $cleanRequest @($knowledgeEvidence) ([pscustomobject]@{read_json=$knowledgeRead;write_json=$knowledgeWrite}) $knowledgeScan}
    if(-not $ReplaceLatest){$null=Save-AtaraxiaSessionTurnSnapshot $sessionDirectory $script:guiSessionStore 'base' $cleanRequest @($conversationBefore.entries).Count $script:activeGenerationMetadata}
    if($UseSelectedMediaPaths){$null=Save-AtaraxiaGuiRequestTransaction $script:guiScreenState.task_path $metadataPath $conversationPath $journalPath $cleanRequest $script:guiRequestPersistence -ReplaceLatest:$ReplaceLatest -MediaPaths $selectedPaths -ReferencePaths $selectedReferences -ReferenceHashes $selectedReferenceHashes;Set-AtaraxiaGuiSelectedMediaPaths @()}else{$null=Save-AtaraxiaGuiRequestTransaction $script:guiScreenState.task_path $metadataPath $conversationPath $journalPath $cleanRequest $script:guiRequestPersistence -ReplaceLatest:$ReplaceLatest}
    if(-not [string]::IsNullOrWhiteSpace($QueuedRequestId)){$null=Remove-AtaraxiaGuiQueuedRequest $script:guiRequestQueue $QueuedRequestId;Update-AtaraxiaGuiRequestQueuePresentation}
    Write-AtaraxiaGuiWorkflowDebug 'gui_request_saved' ([ordered]@{task_path=$script:guiScreenState.task_path;request_length=$cleanRequest.Length;replace_latest=[bool]$ReplaceLatest})
    $script:guiScreenState.editing=$false;$Goal.Clear();Refresh-AtaraxiaConversation;Refresh-ProjectSessionTree
    $runner=Join-Path $PSScriptRoot 'Invoke-Agent.ps1';$hostPath=(Get-Process -Id $PID).Path;$outputPaths=New-AtaraxiaGuiProcessOutputPaths;$script:processStdout=$outputPaths.stdout;$script:processStderr=$outputPaths.stderr
    $script:guiPromptInspectionEvents=@();$InspectPrompt.IsEnabled=$false;$launchRequest=New-AtaraxiaGuiAgentLaunchRequest $hostPath $runner $script:guiScreenState.task_path ([IO.Path]::GetFullPath($RuntimeConfig.Text)) $projectRoot $script:processStdout $script:processStderr $script:workflowDebugLogPath -ContinueReporter:$ContinueReporter -CapturePromptInspection
    try{$script:process=Start-AtaraxiaGuiChildProcess $launchRequest;$script:activeTurnStopwatch=[Diagnostics.Stopwatch]::StartNew()}catch{try{$conversation=Get-AtaraxiaConversation $conversationPath $script:guiConversationStore;$latest=-1;for($index=$conversation.entries.Count-1;$index -ge 0;$index--){if($conversation.entries[$index].kind -eq 'user_query'){$latest=$index;break}};if($latest -ge 0){$conversation=Set-AtaraxiaConversationTurnStatus $conversation $latest 'failed' 'running';Save-AtaraxiaConversation $conversationPath $conversation $script:guiConversationStore}}catch{};$script:activeGenerationMetadata=$null;throw}
    Write-AtaraxiaGuiWorkflowDebug 'gui_agent_process_started' ([ordered]@{process_id=$script:process.Id;host_executable=$hostPath;task_path=$script:guiScreenState.task_path;stdout_path=$script:processStdout;stderr_path=$script:processStderr;debug_log_path=$script:workflowDebugLogPath})
    $script:guiProcessState=Start-AtaraxiaGuiProcessState $script:guiProcessState
    $script:activeTurnTaskPath=[IO.Path]::GetFullPath([string]$script:guiScreenState.task_path);Set-AtaraxiaGuiStatusText (Get-AppText 'gui_running_workflow');Set-AtaraxiaGuiProgressRunning $true;Set-AtaraxiaGuiViewValue $script:guiViewPort 'continue_answer_enabled' $false;Set-RunTaskIcon $true;$RunTask.IsEnabled=$true;Update-AtaraxiaGuiRequestQueuePresentation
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

function Manage-AtaraxiaPromptVersions([ValidateSet('project','session')][string]$Scope,[string]$Path) {
    Assert-ProjectManagerIdle;if([string]::IsNullOrWhiteSpace($Path)){return};$versions=@(Get-AtaraxiaPromptVersions $Scope $Path $script:guiSessionStore);$names=if($versions.Count -gt 0){@($versions|ForEach-Object{"$($_.name)  [$($_.created_at)]"}) -join [Environment]::NewLine}else{Get-AppText 'gui_prompt_versions_empty'}
    $choice=Show-AtaraxiaInputDialog (Get-AppText 'gui_prompt_versions') '' (Get-AppText 'gui_prompt_versions_message' @([string]$names));if([string]::IsNullOrWhiteSpace([string]$choice)){return};$name=([string]$choice).Trim()
    if($name.StartsWith('+',[StringComparison]::Ordinal)){$saved=Save-AtaraxiaPromptVersion $Scope $Path $name.Substring(1).Trim() $script:guiSessionStore;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_version_saved' @([string]$saved.name));return}
    $match=@($versions|Where-Object{[string]::Equals([string]$_.name,$name,[StringComparison]::OrdinalIgnoreCase)});if($match.Count -ne 1){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_version_not_found' @($name));return}
    $confirmed=Show-AtaraxiaMessageDialog (Get-AppText 'gui_prompt_version_restore_confirm' @($name)) (Get-AppText 'gui_prompt_versions') 'warning' $true (Get-AppText 'gui_prompt_version_restore') (Get-AppText 'gui_cancel');if(-not $confirmed){return};$null=Restore-AtaraxiaPromptVersion $Scope $Path $name $script:guiSessionStore;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_version_restored' @($name));Refresh-ProjectSessionTree
}

function Add-AtaraxiaPromptRoleIds([object[]]$Roles,[System.Collections.Generic.HashSet[string]]$RoleIds) {
    $systemManaged=@('core','router','context_compressor','session_namer')
    foreach($role in @($Roles)){$idProperty=if($null -ne $role){$role.PSObject.Properties['id']}else{$null};if($null -eq $idProperty){continue};$id=[string]$idProperty.Value;if($id -match '^[A-Za-z][A-Za-z0-9._-]{0,63}$' -and $id -notin $systemManaged){$null=$RoleIds.Add($id)}}
}

function Get-AtaraxiaPromptComponentRoleIds([ValidateSet('project','session')][string]$Scope,[string]$Path) {
    $roleIds=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);$contracts=Import-RoleContracts (Get-AtaraxiaConfig) $RuntimeConfig.Text;Add-AtaraxiaPromptRoleIds @($contracts.generic_agent.roles) $roleIds
    if($Scope -eq 'session'){$sessions=@([pscustomobject]@{path=$Path;task_file=(Read-AtaraxiaGuiJsonFile (Join-Path $Path 'session.json') 262144).task_file})}else{$sessions=@(Get-AtaraxiaSessions $Path $script:guiSessionStore)}
    foreach($session in $sessions){$taskFile=[string]$session.task_file;if([IO.Path]::GetFileName($taskFile) -cne $taskFile -or $taskFile -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]*\.task\.json$'){continue};$taskPath=Join-Path ([string]$session.path) $taskFile;if(-not(Test-AtaraxiaStoreFile $taskPath $script:guiJsonFileStore)){continue};try{$task=Read-AtaraxiaGuiJsonFile $taskPath 4194304;Add-AtaraxiaPromptRoleIds @($task.roles) $roleIds}catch{if($Scope -eq 'session'){throw}}
    }
    $values=[string[]]$roleIds.ToArray();[Array]::Sort($values,[StringComparer]::Ordinal);return $values
}

function Edit-AtaraxiaPromptComponents([ValidateSet('project','session')][string]$Scope,[string]$Path) {
    Assert-ProjectManagerIdle;if([string]::IsNullOrWhiteSpace($Path)){return};$metadataPath=Join-Path $Path $(if($Scope -eq 'project'){'project.json'}else{'session.json'});$components=@()
    if(Test-AtaraxiaStoreFile $metadataPath $script:guiJsonFileStore){$metadata=Read-AtaraxiaGuiJsonFile $metadataPath;$property=$metadata.PSObject.Properties['prompt_components'];if($null -ne $property){if($property.Value -isnot [array]){throw 'Stored prompt_components must be an array.'};$components=@($property.Value)}}
    $initial=ConvertTo-Json -InputObject @($components) -Depth 30;$title=Get-AppText $(if($Scope -eq 'project'){'gui_prompt_components_project'}else{'gui_prompt_components_session'});$text=Show-AtaraxiaPromptComponentsDialog $title $initial (Get-AppText 'gui_prompt_components_message');if($null -eq $text){return}
    $roleIds=Get-AtaraxiaPromptComponentRoleIds $Scope $Path;$validated=ConvertFrom-AtaraxiaPromptComponentsJson ([string]$text) $roleIds;$result=Set-AtaraxiaPromptComponents $Scope $Path $validated $roleIds $script:guiSessionStore;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_components_saved' @([int]$result.component_count));Refresh-ProjectSessionTree
}

function Import-AtaraxiaSillyTavernPromptPreset([ValidateSet('project','session')][string]$Scope,[string]$Path) {
    Assert-ProjectManagerIdle;if([string]::IsNullOrWhiteSpace($Path)){return}
    $selectedPath=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_import_sillytavern_prompts') -InitialDirectory ([Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments)) -Patterns @('*.json')
    if([string]::IsNullOrWhiteSpace([string]$selectedPath)){return}
    $review={param($Components,$Ignored,$ReviewScope)$previewMessage=Get-AppText 'gui_import_sillytavern_prompts_preview' @([int]$Components.Count,[int]$Ignored.Count,(@($Ignored) -join ', '));$initial=ConvertTo-Json -InputObject @($Components) -Depth 30;Show-AtaraxiaPromptComponentsDialog (Get-AppText 'gui_import_sillytavern_prompts') $initial $previewMessage}.GetNewClosure()
    $dependencies=[pscustomobject]@{
        read_preset={param($PresetPath)$item=Get-Item -LiteralPath ([string]$PresetPath) -ErrorAction Stop;if($item.Length -gt 4194304){throw 'SillyTavern prompt preset exceeds the 4 MiB import limit.'};([Text.UTF8Encoding]::new($false,$true)).GetString([IO.File]::ReadAllBytes([string]$PresetPath))}.GetNewClosure()
        read_components={param($ReadScope,$TargetPath)$metadataPath=Join-Path ([string]$TargetPath) $(if($ReadScope -eq 'project'){'project.json'}else{'session.json'});if(-not(Test-AtaraxiaStoreFile $metadataPath $script:guiJsonFileStore)){return @()};$metadata=Read-AtaraxiaGuiJsonFile $metadataPath;$property=$metadata.PSObject.Properties['prompt_components'];if($null -eq $property){return @()};if($property.Value -isnot [array]){throw 'Stored prompt_components must be an array.'};return @($property.Value)}.GetNewClosure()
        get_role_ids={param($RoleScope,$TargetPath)Get-AtaraxiaPromptComponentRoleIds $RoleScope $TargetPath}.GetNewClosure()
        review=$review
        save={param($SaveScope,$TargetPath,$Components,$RoleIds)Set-AtaraxiaPromptComponents $SaveScope $TargetPath $Components $RoleIds $script:guiSessionStore}.GetNewClosure()
    }
    $result=Invoke-AtaraxiaSillyTavernPromptPresetImport $Scope $Path ([string]$selectedPath) $dependencies
    switch([string]$result.status){'empty'{$null=Show-AtaraxiaMessageDialog (Get-AppText 'gui_import_sillytavern_prompts_empty' @([int]@($result.ignored_entries).Count)) (Get-AppText 'gui_import_sillytavern_prompts') 'information'};'cancelled'{return};'saved'{Set-AtaraxiaGuiStatusText (Get-AppText 'gui_prompt_components_saved' @([int]$result.component_count));Refresh-ProjectSessionTree};default{throw 'SillyTavern prompt preset import returned an unsupported result state.'}}
}

function Import-AtaraxiaOpenWebUIQuickRequests([string]$ProjectPath) {
    Assert-ProjectManagerIdle;if([string]::IsNullOrWhiteSpace($ProjectPath)){return}
    $selectedPath=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_import_openwebui_prompts') -InitialDirectory $ProjectPath -Patterns @('*.json')
    if([string]::IsNullOrWhiteSpace([string]$selectedPath)){return}
    $review={param($Templates,$Skipped)$preview=Get-AppText 'gui_import_openwebui_prompts_preview' @([int]$Templates.Count,[int]$Skipped);$initial=ConvertTo-Json -InputObject @($Templates) -Depth 10;Show-AtaraxiaMultilineDialog (Get-AppText 'gui_import_openwebui_prompts') $initial $preview}.GetNewClosure()
    $dependencies=[pscustomobject]@{
        read_source={param($Path)$item=Get-Item -LiteralPath ([string]$Path) -ErrorAction Stop;if($item.Length -gt 4194304){throw 'Open WebUI Prompt JSON exceeds the 4 MiB import limit.'};([Text.UTF8Encoding]::new($false,$true)).GetString([IO.File]::ReadAllBytes([string]$Path))}.GetNewClosure()
        read_templates={param($Path)Get-AtaraxiaProjectQuickRequestTemplates ([string]$Path) $script:guiJsonStore}.GetNewClosure()
        review=$review
        save={param($Path,$Templates)Set-AtaraxiaProjectQuickRequestTemplates ([string]$Path) $Templates $script:guiJsonStore}.GetNewClosure()
    }
    $result=Invoke-AtaraxiaOpenWebUIQuickRequestImport ([string]$selectedPath) $ProjectPath $dependencies
    switch([string]$result.status){'empty'{$null=Show-AtaraxiaMessageDialog (Get-AppText 'gui_import_openwebui_prompts_empty' @([int]$result.skipped_count)) (Get-AppText 'gui_import_openwebui_prompts') 'information'};'cancelled'{return};'saved'{Refresh-AtaraxiaQuickRequests;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_import_openwebui_prompts_saved' @([int]$result.imported_count,[int]$result.template_count))};default{throw 'Open WebUI Prompt import returned an unsupported result state.'}}
}

function Import-AtaraxiaMstyPromptLibrary([string]$ProjectPath) {
    Assert-ProjectManagerIdle;if([string]::IsNullOrWhiteSpace($ProjectPath)){return}
    $selectedPath=Show-AtaraxiaPathPicker -Owner $window -Kind directory -Title (Get-AppText 'gui_import_msty_prompts') -InitialDirectory ([Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments))
    if([string]::IsNullOrWhiteSpace([string]$selectedPath)){return}
    $review={param($Catalog,$Ignored,$Counts)$preview=Get-AppText 'gui_import_msty_prompts_preview' @([int]$Counts.system_count,[int]$Counts.user_count,[int]$Counts.refinement_count,[int]$Ignored.Count,(@($Ignored) -join ', '));$initial=ConvertTo-Json -InputObject $Catalog -Depth 20 -Compress;Show-AtaraxiaMultilineDialog (Get-AppText 'gui_import_msty_prompts') $initial $preview}.GetNewClosure()
    $dependencies=[pscustomobject]@{
        read_files={param($Root)$filesystem=[pscustomobject]@{enumerate_children={param($Path)@(Get-ChildItem -LiteralPath $Path -Force -ErrorAction Stop)}.GetNewClosure();get_attributes={param($Path)[IO.File]::GetAttributes([string]$Path)}.GetNewClosure();read_bytes={param($Path),([IO.File]::ReadAllBytes([string]$Path))}.GetNewClosure()};Read-AtaraxiaMstyPromptLibraryFiles ([string]$Root) $filesystem}.GetNewClosure()
        get_role_ids={param($Path)Get-AtaraxiaPromptComponentRoleIds 'project' ([string]$Path)}.GetNewClosure()
        read_catalog={param($Path)$metadataPath=Join-Path ([string]$Path) 'project.json';$metadata=if(Test-AtaraxiaStoreFile $metadataPath $script:guiJsonFileStore){Read-AtaraxiaJsonStoreFile $metadataPath $script:guiJsonFileStore 1048576}else{[pscustomobject]@{artifact_type='project'}};if([string]$metadata.artifact_type -cne 'project'){throw 'Project metadata is invalid for Msty prompt import.'};$components=if($null -ne $metadata.PSObject.Properties['prompt_components']){@($metadata.prompt_components)}else{@()};$requests=@(Get-AtaraxiaProjectQuickRequestTemplates ([string]$Path) $script:guiJsonStore);$refinements=@(Get-AtaraxiaProjectResponseRefinementTemplates ([string]$Path) $script:guiJsonStore);return [pscustomobject]@{prompt_components=$components;quick_requests=$requests;response_refinements=$refinements}}.GetNewClosure()
        review=$review
        save={param($Path,$Catalog)$metadataPath=Join-Path ([string]$Path) 'project.json';if(Test-AtaraxiaStoreFile $metadataPath $script:guiJsonStore){$metadata=Read-AtaraxiaJsonStoreFile $metadataPath $script:guiJsonStore 1048576}else{$metadata=[pscustomobject][ordered]@{schema_version=1;artifact_type='project'}};$metadata|Add-Member -NotePropertyName prompt_components -NotePropertyValue @($Catalog.prompt_components) -Force;$metadata|Add-Member -NotePropertyName quick_requests -NotePropertyValue @($Catalog.quick_requests) -Force;$metadata|Add-Member -NotePropertyName response_refinements -NotePropertyValue @($Catalog.response_refinements) -Force;Write-AtaraxiaJsonStoreFile $metadataPath $metadata $script:guiJsonStore 40;return $Catalog}.GetNewClosure()
    }
    $result=Invoke-AtaraxiaMstyPromptLibraryImport ([string]$selectedPath) $ProjectPath $dependencies
    switch([string]$result.status){'empty'{$null=Show-AtaraxiaMessageDialog (Get-AppText 'gui_import_msty_prompts_empty' @([int]$result.ignored_files.Count)) (Get-AppText 'gui_import_msty_prompts') 'information'};'cancelled'{return};'saved'{Refresh-AtaraxiaQuickRequests;Refresh-ProjectSessionTree;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_import_msty_prompts_saved' @([int]$result.imported_system_count,[int]$result.imported_user_count,[int]$result.imported_refinement_count))};default{throw 'Msty prompt import returned an unsupported result state.'}}
}

function Refresh-AtaraxiaQuickRequests {
    $config=Get-AtaraxiaConfig;$project=Get-ActiveProjectPath;$items=@();$viewItems=@()
    if(-not [string]::IsNullOrWhiteSpace([string]$config.project_name) -and (Test-Path -LiteralPath $project -PathType Container)){try{$items=@(Get-AtaraxiaProjectQuickRequestTemplates $project $script:guiJsonStore);$viewItems=ConvertTo-AtaraxiaQuickRequestTemplateViewItems @($items)}catch{Write-AtaraxiaGuiWorkflowDebug 'gui_quick_requests_load_failed' ([ordered]@{project_path=[string]$project;exception_type=$_.Exception.GetType().FullName;exception=$_.Exception.Message});$viewItems=ConvertTo-AtaraxiaQuickRequestTemplateViewItems @()}}
    Set-AtaraxiaGuiViewItems $script:guiViewPort 'quick_requests' $viewItems
}
function Edit-AtaraxiaQuickRequests {
    Assert-ProjectManagerIdle;$project=Get-ActiveProjectPath;if([string]::IsNullOrWhiteSpace([string](Get-AtaraxiaConfig).project_name)){throw 'Quick requests require an active project.'}
    $items=Get-AtaraxiaProjectQuickRequestTemplates $project $script:guiJsonStore;$initial=ConvertTo-Json -InputObject @($items) -Depth 10
    $text=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_quick_requests_title') $initial (Get-AppText 'gui_quick_requests_message');if($null -eq $text){return}
    $validated=ConvertFrom-AtaraxiaQuickRequestTemplatesJson ([string]$text);$null=Set-AtaraxiaProjectQuickRequestTemplates $project $validated $script:guiJsonStore;Refresh-AtaraxiaQuickRequests;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_quick_requests_saved' @([int]$validated.Count))
}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'goal' 'quick_request_picker' {param($Sender,$EventArgs)if(-not (Test-AtaraxiaGuiQuickRequestPickerAvailable ([string]$Goal.Text) ([int]$QuickRequestSelector.Items.Count))){return $false};Set-AtaraxiaGuiViewValue $script:guiViewPort 'quick_requests_open' $true;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'quick_requests';return $true}.GetNewClosure()
Register-AtaraxiaGuiViewAction $script:guiViewPort 'quick_requests' 'selection_change' {if($null -eq $QuickRequestSelector.SelectedItem){return};$template=Get-AtaraxiaProjectQuickRequestTemplates (Get-ActiveProjectPath) $script:guiJsonStore|Where-Object id -CEQ ([string]$QuickRequestSelector.SelectedValue)|Select-Object -First 1;if($null -ne $template){try{$projectPath=Get-ActiveProjectPath;$sessionName='';if(-not [string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){$sessionMetadataPath=Join-Path (Split-Path -Parent $script:guiScreenState.task_path) 'session.json';if(Test-AtaraxiaStoreFile $sessionMetadataPath $script:guiJsonFileStore){$sessionMetadata=Read-AtaraxiaGuiJsonFile $sessionMetadataPath 262144;if($null -ne $sessionMetadata.PSObject.Properties['title']){$sessionName=[string]$sessionMetadata.title}}};$requestText=[string]$template.request;$context=New-AtaraxiaPromptMacroContext (Split-Path -Leaf $projectPath) $sessionName ([string]$Goal.Text) ([DateTimeOffset]::Now);$variableFields=@(Get-AtaraxiaQuickRequestVariables $requestText);$values=[pscustomobject]@{};if($variableFields.Count -gt 0){$variableDialog=New-AtaraxiaWpfQuickRequestVariablesDialog $window $variableFields (Get-AppText 'gui_quick_request_variables_title') (Get-AppText 'gui_quick_request_variables_message') (Get-AppText 'gui_quick_request_variables_apply') (Get-AppText 'gui_cancel');$null=$variableDialog.window.ShowDialog();if(-not $variableDialog.state.committed){$QuickRequestSelector.SelectedIndex=-1;return};$values=$variableDialog.state.values};$insert=Expand-AtaraxiaQuickRequestTemplate $requestText $context $values;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort insert_text 'goal' $insert;$QuickRequestSelector.SelectedIndex=-1}catch{Report-AtaraxiaGuiError $_ 'quick_requests';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_quick_request_macro_error')}}}
Register-AtaraxiaGuiViewAction $script:guiViewPort 'manage_quick_requests' 'activate' {try{Edit-AtaraxiaQuickRequests}catch{Report-AtaraxiaGuiError $_ 'manage_quick_requests'}}
function Get-AtaraxiaGuiAgentProfileCatalog {
    $path=Get-AtaraxiaUserAgentProfileCatalogPath
    if(Test-AtaraxiaStoreFile $path $script:guiJsonFileStore){return Assert-AtaraxiaAgentProfileCatalog (Read-AtaraxiaGuiJsonFile $path 1048576)}
    return New-AtaraxiaAgentProfileCatalog
}

function Edit-AtaraxiaAgentProfiles {
    $catalog=Get-AtaraxiaGuiAgentProfileCatalog;$initial=ConvertTo-Json -InputObject $catalog -Depth 20;$text=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_agent_profile_manage_title') $initial (Get-AppText 'gui_agent_profile_manage_message');if($null -eq $text){return}
    $validated=ConvertFrom-AtaraxiaAgentProfileCatalogJson ([string]$text);$saved=Save-AtaraxiaAgentProfileCatalog $validated (Get-AtaraxiaUserAgentProfileCatalogPath);Set-AtaraxiaGuiStatusText (Get-AppText 'gui_agent_profile_saved' @([int]$saved.profiles.Count))
}

function Get-AtaraxiaGuiPersonalMemoryCatalog {
    $path=Get-AtaraxiaUserPersonalMemoryCatalogPath
    if(Test-AtaraxiaStoreFile $path $script:guiJsonFileStore){return Assert-AtaraxiaPersonalMemoryCatalog (Read-AtaraxiaGuiJsonFile $path 2097152)}
    return New-AtaraxiaPersonalMemoryCatalog
}

function Edit-AtaraxiaPersonalMemories {
    $ports=[pscustomobject]@{
        load={Get-AtaraxiaGuiPersonalMemoryCatalog}.GetNewClosure()
        edit={param($Initial)Show-AtaraxiaMultilineDialog (Get-AppText 'gui_personal_memory_manage_title') ([string]$Initial) (Get-AppText 'gui_personal_memory_manage_message')}.GetNewClosure()
        save={param($Catalog)Save-AtaraxiaPersonalMemoryCatalog $Catalog (Get-AtaraxiaUserPersonalMemoryCatalogPath)}.GetNewClosure()
    }
    $result=Invoke-AtaraxiaPersonalMemoryManagement $ports
    if($result.status -eq 'saved'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_personal_memory_saved' @([int]$result.catalog.entries.Count))}
}

function Insert-AtaraxiaPersonalMemory {
    $ports=[pscustomobject]@{
        load={Get-AtaraxiaGuiPersonalMemoryCatalog}.GetNewClosure()
        choose={param($Entries)
            if($Entries.Count -eq 1){return [string]$Entries[0].id}
            $choices=@(foreach($entry in $Entries){$preview=[string]$entry.text;if($preview.Length -gt 120){$preview=$preview.Substring(0,120)+'…'};$label=if([string]::IsNullOrWhiteSpace([string]$entry.path)){$entry.type}else{$entry.type+' / '+$entry.path};[pscustomobject]@{id=[string]$entry.id;title=('{0} — {1} — {2}' -f $label,[string]$entry.id,$preview)}})
            $dialog=New-AtaraxiaWpfConversationChoiceDialog $window $choices (Get-AppText 'gui_personal_memory_choose_title') (Get-AppText 'gui_personal_memory_choose_message') (Get-AppText 'gui_personal_memory_choose_label') (Get-AppText 'gui_personal_memory_choose_action') (Get-AppText 'gui_cancel');$null=$dialog.window.ShowDialog();$selectedId=if($dialog.state.cancelled){$null}else{[string]$dialog.state.conversation_id};$dialog.window.Close();return $selectedId
        }.GetNewClosure()
        insert={param($Text)Invoke-AtaraxiaGuiViewOperation $script:guiViewPort insert_text 'goal' ([string]$Text)}.GetNewClosure()
    }
    $result=Invoke-AtaraxiaPersonalMemoryInsertion $ports
    if($result.status -eq 'empty'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_personal_memory_empty')}
    elseif($result.status -eq 'inserted'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_personal_memory_inserted')}
}

function Import-AtaraxiaOpenWebUISkillProfile {
    $selectedPath=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_openwebui_skill_import_title') -InitialDirectory ([Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments)) -Patterns @('*.json')
    if([string]::IsNullOrWhiteSpace([string]$selectedPath)){return}
    $review={param($Profiles,$Fields,$Files)$ignored=if(@($Fields).Count -eq 0){Get-AppText 'gui_agent_profile_import_none'}else{@($Fields) -join ', '};$ignoredFiles=if(@($Files).Count -eq 0){Get-AppText 'gui_agent_profile_import_none'}else{@($Files) -join ', '};$message=Get-AppText 'gui_openwebui_skill_import_preview' @([int]$Profiles.Count,[string]$ignored,[string]$ignoredFiles);$initial=ConvertTo-Json -InputObject @($Profiles) -Depth 20;Show-AtaraxiaMultilineDialog (Get-AppText 'gui_openwebui_skill_import_title') $initial $message}.GetNewClosure()
    $dependencies=[pscustomobject]@{
        read_source={param($Path)$stream=$null;try{$stream=[IO.File]::Open([string]$Path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read);if($stream.Length -lt 1 -or $stream.Length -gt 4194304){throw 'Open WebUI Skills JSON exceeds the 4 MiB import limit.'};$bytes=[byte[]]::new([int]$stream.Length);$offset=0;while($offset -lt $bytes.Length){$read=$stream.Read($bytes,$offset,$bytes.Length-$offset);if($read -le 0){throw 'Open WebUI Skills JSON ended unexpectedly.'};$offset+=$read};([Text.UTF8Encoding]::new($false,$true)).GetString($bytes)}finally{if($null -ne $stream){$stream.Dispose()}}}.GetNewClosure()
        read_catalog={Get-AtaraxiaGuiAgentProfileCatalog}.GetNewClosure()
        review=$review
        save={param($Catalog)Save-AtaraxiaAgentProfileCatalog $Catalog (Get-AtaraxiaUserAgentProfileCatalogPath)}.GetNewClosure()
    }
    $result=Invoke-AtaraxiaOpenWebUISkillProfileImport ([string]$selectedPath) $dependencies
    if($result.status -eq 'saved'){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openwebui_skill_import_saved' @([int]$result.imported_count,[int]$result.catalog.profiles.Count))}
}

function Import-AtaraxiaSillyTavernAgentProfile {
    $selectedPath=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_agent_profile_import_title') -InitialDirectory ([Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments)) -Patterns @('*.json','*.png')
    if([string]::IsNullOrWhiteSpace([string]$selectedPath)){return}
    $converted=ConvertFrom-SillyTavernCharacterCardFile ([string]$selectedPath)
    $ignored=if(@($converted.ignored_fields).Count -eq 0){Get-AppText 'gui_agent_profile_import_none'}else{@($converted.ignored_fields) -join ', '}
    $previewMessage=Get-AppText 'gui_agent_profile_import_preview' @([string]$converted.source_format,[string]$ignored)
    $initial=ConvertTo-Json -InputObject $converted.profile -Depth 10
    $edited=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_agent_profile_import_title') $initial $previewMessage
    if($null -eq $edited){return}
    $profile=Assert-AtaraxiaAgentProfile (ConvertFrom-AgentJsonText ([string]$edited) 'Imported SillyTavern working profile' 32768)
    $catalog=Get-AtaraxiaGuiAgentProfileCatalog
    if(@($catalog.profiles|Where-Object{[string]$_.id -ceq [string]$profile.id}).Count -gt 0){$null=Show-AtaraxiaMessageDialog (Get-AppText 'gui_agent_profile_import_duplicate' @([string]$profile.id)) (Get-AppText 'gui_agent_profile_import_title') 'warning';return}
    $updated=New-AtaraxiaAgentProfileCatalog (@($catalog.profiles)+@($profile)) ([string]$catalog.default_profile_id)
    $saved=Save-AtaraxiaAgentProfileCatalog $updated (Get-AtaraxiaUserAgentProfileCatalogPath)
    Set-AtaraxiaGuiStatusText (Get-AppText 'gui_agent_profile_import_saved' @([string]$profile.name,[int]$saved.profiles.Count))
}

function Select-AtaraxiaGuiSessionAgentProfile([object]$Session) {
    Assert-ProjectManagerIdle;$catalog=Get-AtaraxiaGuiAgentProfileCatalog;$sessionPath=[IO.Path]::GetFullPath([string]$Session.path);$metadata=Read-AtaraxiaGuiJsonFile (Join-Path $sessionPath 'session.json') 262144;$activeProperty=$metadata.PSObject.Properties['active_agent_profile_id'];$initial=if($null -eq $activeProperty){'@default'}elseif([string]::IsNullOrWhiteSpace([string]$activeProperty.Value)){'@none'}else{[string]$activeProperty.Value};$choices=[System.Collections.Generic.List[string]]::new();$choices.Add('@default');$choices.Add('@none');foreach($profile in $catalog.profiles){$choices.Add(([string]$profile.id+' — '+[string]$profile.name))};$message=(Get-AppText 'gui_agent_profile_select_message')+[Environment]::NewLine+[Environment]::NewLine+($choices -join [Environment]::NewLine);$selection=Show-AtaraxiaInputDialog (Get-AppText 'gui_agent_profile_select_title') $initial $message;if($null -eq $selection){return};$choice=([string]$selection).Trim()
    if($choice -eq '@default'){$null=Clear-AtaraxiaSessionAgentProfileSelection $sessionPath $script:guiSessionStore;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_agent_profile_default');return}
    if($choice -eq '@none'){$null=Set-AtaraxiaSessionAgentProfile $sessionPath $null $script:guiSessionStore;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_agent_profile_disabled');return}
    $matches=@($catalog.profiles|Where-Object{[string]$_.id -ceq $choice});if($matches.Count -ne 1){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_agent_profile_select_message');return};$null=Set-AtaraxiaSessionAgentProfile $sessionPath $matches[0] $script:guiSessionStore;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_agent_profile_selected' @([string]$matches[0].name))
}

function Select-AtaraxiaGuiSessionModelParameterPreset([object]$Session) {
    Assert-ProjectManagerIdle;$config=Get-AtaraxiaConfig;$settings=Import-KoboldCppSettings $config $RuntimeConfig.Text $script:guiJsonStore;$sessionPath=[IO.Path]::GetFullPath([string]$Session.path);$metadata=Read-AtaraxiaGuiJsonFile (Join-Path $sessionPath 'session.json') 262144;$activeProperty=$metadata.PSObject.Properties['active_parameter_preset_id'];$initial=if($null -eq $activeProperty){'@default'}else{[string]$activeProperty.Value};$choices=[System.Collections.Generic.List[string]]::new();$choices.Add('@default');foreach($preset in $settings.parameter_presets){$choices.Add(([string]$preset.id+' — '+[string]$preset.name))};$message=(Get-AppText 'gui_session_parameter_preset_message')+[Environment]::NewLine+[Environment]::NewLine+($choices -join [Environment]::NewLine);$selection=Show-AtaraxiaInputDialog (Get-AppText 'gui_session_parameter_preset') $initial $message;if($null -eq $selection){return};$choice=([string]$selection).Trim();$preset=$null;if($choice -ne '@default'){$matches=@($settings.parameter_presets|Where-Object{[string]$_.id -ceq $choice});if($matches.Count -ne 1){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_parameter_preset_message');return};$preset=$matches[0]};$dependencies=[pscustomobject]@{read_json={param($Path)Read-AtaraxiaGuiJsonFile $Path 262144}.GetNewClosure();write_json={param($Path,$Value)Write-AtaraxiaJsonStoreFile $Path $Value $script:guiJsonStore 30}.GetNewClosure()};$null=Set-AtaraxiaSessionModelParameterPreset $sessionPath $preset $dependencies;if($null -eq $preset){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_parameter_preset_default')}else{Set-AtaraxiaGuiStatusText (Get-AppText 'gui_session_parameter_preset_selected' @([string]$preset.name))}
}

function Select-AtaraxiaGuiProjectAgentProfile([string]$ProjectName) {
    Assert-ProjectManagerIdle;$catalog=Get-AtaraxiaGuiAgentProfileCatalog;$projectPath=Get-AtaraxiaProjectPath (Get-ProjectsRoot) $ProjectName;$metadata=Read-AtaraxiaGuiJsonFile (Join-Path $projectPath 'project.json') 262144;$activeProperty=$metadata.PSObject.Properties['default_agent_profile_id'];$initial=if($null -eq $activeProperty){'@default'}else{[string]$activeProperty.Value};$choices=[System.Collections.Generic.List[string]]::new();$choices.Add('@default');foreach($profile in $catalog.profiles){$choices.Add(([string]$profile.id+' — '+[string]$profile.name))};$message=(Get-AppText 'gui_project_agent_profile_message')+[Environment]::NewLine+[Environment]::NewLine+($choices -join [Environment]::NewLine);$selection=Show-AtaraxiaInputDialog (Get-AppText 'gui_project_agent_profile') $initial $message;if($null -eq $selection){return};$choice=([string]$selection).Trim();$profile=$null;if($choice -ne '@default'){$matches=@($catalog.profiles|Where-Object{[string]$_.id -ceq $choice});if($matches.Count -ne 1){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_project_agent_profile_message');return};$profile=$matches[0]};$dependencies=[pscustomobject]@{read_json={param($Path)Read-AtaraxiaGuiJsonFile $Path 262144}.GetNewClosure();write_json={param($Path,$Value)Write-AtaraxiaJsonStoreFile $Path $Value $script:guiJsonStore 30}.GetNewClosure()};$null=Set-AtaraxiaProjectAgentProfile $projectPath $profile $dependencies;if($null -eq $profile){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_project_agent_profile_default')}else{Set-AtaraxiaGuiStatusText (Get-AppText 'gui_project_agent_profile_selected' @([string]$profile.name))}
}

function Edit-AtaraxiaKnowledgeNotes([string]$ProjectPath) {
    $catalog=Read-AtaraxiaProjectKnowledgeNoteCatalog $ProjectPath $script:guiJsonFileStore;$initial=ConvertTo-Json -InputObject $catalog -Depth 20;$text=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_edit_knowledge_notes_title') $initial (Get-AppText 'gui_edit_knowledge_notes_message');if($null -eq $text){return}
    $validated=ConvertFrom-AtaraxiaKnowledgeNoteCatalogJson ([string]$text);$saved=Save-AtaraxiaProjectKnowledgeNoteCatalog $ProjectPath $validated $script:guiJsonFileStore;Set-AtaraxiaGuiStatusText (Get-AppText 'gui_knowledge_notes_saved' @([int]$saved.notes.Count))
}

function Import-AtaraxiaSillyTavernLorebook([string]$ProjectPath) {
    Assert-ProjectManagerIdle
    $selectedPath=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_import_sillytavern_lorebook_title') -InitialDirectory $ProjectPath -Patterns @('*.json','*.png')
    if([string]::IsNullOrWhiteSpace([string]$selectedPath)){return}
    $review={param($Catalog,$SourceFormat,$Converted)$ignored=if(@($Converted.ignored_entries).Count -eq 0){Get-AppText 'gui_agent_profile_import_none'}else{@($Converted.ignored_entries) -join ', '};$preview=Get-AppText 'gui_import_sillytavern_lorebook_preview' @([string]$SourceFormat,[int]@($Converted.notes).Count,[string]$ignored);$initial=ConvertTo-Json -InputObject $Catalog -Depth 20;Show-AtaraxiaMultilineDialog (Get-AppText 'gui_import_sillytavern_lorebook_title') $initial $preview}.GetNewClosure()
    $dependencies=[pscustomobject]@{convert_card={param($Path)ConvertFrom-SillyTavernLorebookFile ([string]$Path)}.GetNewClosure();read_catalog={param($Path)Read-AtaraxiaProjectKnowledgeNoteCatalog ([string]$Path) $script:guiJsonFileStore}.GetNewClosure();save_catalog={param($Path,$Catalog)Save-AtaraxiaProjectKnowledgeNoteCatalog ([string]$Path) $Catalog $script:guiJsonFileStore}.GetNewClosure();review=$review}
    $result=Invoke-AtaraxiaSillyTavernLorebookImport $ProjectPath ([string]$selectedPath) $dependencies
    switch([string]$result.status){
        'missing'{$null=Show-AtaraxiaMessageDialog (Get-AppText 'gui_import_sillytavern_lorebook_missing') (Get-AppText 'gui_import_sillytavern_lorebook_title') 'information'}
        'empty'{$null=Show-AtaraxiaMessageDialog (Get-AppText 'gui_import_sillytavern_lorebook_empty' @([int]@($result.ignored_entries).Count)) (Get-AppText 'gui_import_sillytavern_lorebook_title') 'information'}
        'cancelled'{return}
        'saved'{Set-AtaraxiaGuiStatusText (Get-AppText 'gui_import_sillytavern_lorebook_saved' @([int]$result.added_count,[int]$result.note_count))}
        default{throw 'SillyTavern Lorebook import returned an unsupported result state.'}
    }
}

function Import-AtaraxiaOpenWebUiNote([string]$ProjectPath) {
    Assert-ProjectManagerIdle
    $selectedPath=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_import_openwebui_notes_title') -InitialDirectory $ProjectPath -Patterns @('*.md','*.txt','*.pdf','*.zip')
    if([string]::IsNullOrWhiteSpace([string]$selectedPath)){return}
    $review={param($Catalog,$SourceFormat,$Converted)$titles=@($Converted.notes|ForEach-Object{[string]$_.title}) -join ', ';$ignored=@($Converted.ignored_entries|ForEach-Object{[string]$_}) -join ', ';if([string]::IsNullOrWhiteSpace($ignored)){$ignored=Get-AppText 'gui_agent_profile_import_none'};$preview=Get-AppText 'gui_import_openwebui_notes_preview' @([string]$SourceFormat,[int]@($Converted.notes).Count,[string]$titles,[string]$ignored);$initial=ConvertTo-Json -InputObject $Catalog -Depth 20;Show-AtaraxiaMultilineDialog (Get-AppText 'gui_import_openwebui_notes_title') $initial $preview}.GetNewClosure()
    $dependencies=[pscustomobject]@{convert_note={param($Path,$PdfTextReader)ConvertFrom-OpenWebUiKnowledgeExport ([string]$Path) $PdfTextReader};pdf_text_reader={param([byte[]]$Bytes,[long]$MaximumExpandedBytes)ConvertFrom-AtaraxiaPdfBytes $Bytes $MaximumExpandedBytes};read_catalog={param($Path)Read-AtaraxiaProjectKnowledgeNoteCatalog ([string]$Path) $script:guiJsonFileStore}.GetNewClosure();save_catalog={param($Path,$Catalog)Save-AtaraxiaProjectKnowledgeNoteCatalog ([string]$Path) $Catalog $script:guiJsonFileStore}.GetNewClosure();review=$review}
    $result=Invoke-AtaraxiaOpenWebUiNoteImport $ProjectPath ([string]$selectedPath) $dependencies
    switch([string]$result.status){
        'cancelled'{return}
        'saved'{Set-AtaraxiaGuiStatusText (Get-AppText 'gui_import_openwebui_notes_saved' @([int]$result.added_count,[int]$result.note_count))}
        default{throw 'Open WebUI note import returned an unsupported result state.'}
    }
}

function Edit-AtaraxiaCommandPolicy {
    $config=Get-AtaraxiaConfig;$settings=Import-AgentHarnessSettings $config $RuntimeConfig.Text $script:guiJsonStore
    $initial=ConvertTo-Json -InputObject ([object[]]@($settings.allowed_commands)) -Depth 20
    $text=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_command_policy_title') $initial (Get-AppText 'gui_command_policy_message')
    if($null -eq $text){return}
    $save={param($value)Write-AtaraxiaJsonStoreFile $settings.source_path $value $script:guiJsonStore 50}.GetNewClosure()
    $updated=Update-AgentHarnessCommandRules $settings ([string]$text) $save
    Set-AtaraxiaGuiStatusText (Get-AppText 'gui_command_policy_saved' @([int]$updated.allowed_commands.Count))
}

function Edit-AtaraxiaTaskCommandApprovals {
    Assert-ProjectManagerIdle
    if([string]::IsNullOrWhiteSpace([string]$script:guiScreenState.task_path)){Set-AtaraxiaGuiStatusText (Get-AppText 'gui_task_command_approvals_no_session');return}
    $config=Get-AtaraxiaConfig;$settings=Import-AgentHarnessSettings $config $RuntimeConfig.Text $script:guiJsonStore;$task=Read-AtaraxiaGuiJsonFile $script:guiScreenState.task_path 4194304
    $rulesText=if(@($settings.allowed_commands).Count -eq 0){Get-AppText 'gui_task_command_approvals_none'}else{@($settings.allowed_commands|ForEach-Object{('{0}: {1}; arguments pattern: {2}; timeout: {3}s' -f [string]$_.id,[string]$_.executable,[string]$_.arguments_regex,[int]$_.timeout_seconds)}) -join [Environment]::NewLine}
    $existingApprovals=if($null -ne $task.PSObject.Properties['approved_command_ids']){@($task.approved_command_ids)}else{@()};$initial=ConvertTo-Json -InputObject ([string[]]$existingApprovals) -Depth 8;$message=Get-AppText 'gui_task_command_approvals_message' @([string]$rulesText)
    $text=Show-AtaraxiaMultilineDialog (Get-AppText 'gui_task_command_approvals_title') $initial $message;if($null -eq $text){return}
    $save={param($Value)Write-AtaraxiaJsonStoreFile $script:guiScreenState.task_path $Value $script:guiJsonStore 100}.GetNewClosure();$updated=Update-AgentTaskCommandApprovals $settings $task ([string]$text) $save
    Set-AtaraxiaGuiStatusText (Get-AppText 'gui_task_command_approvals_saved' @([int]@($updated.approved_command_ids).Count))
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
    try{$webSearchOptions=Get-AtaraxiaGuiWebSearchOptions}catch{Report-AtaraxiaGuiError $_ 'load_web_search_settings';$webSearchOptions=[pscustomobject]@{enabled=$false;endpoint='';maximum_results=5};Set-AtaraxiaGuiStatusText (Get-AppText 'gui_web_search_invalid_settings')};$WebSearchEnabled.IsChecked=[bool]$webSearchOptions.enabled;$WebSearchEndpoint.Text=[string]$webSearchOptions.endpoint
    $saveWebSearchEnabled={param($sender,$eventArgs)try{Save-AtaraxiaGuiWebSearchSettings ([bool]$sender.IsChecked) ([string]$WebSearchEndpoint.Text);Set-AtaraxiaGuiStatusText (Get-AppText 'gui_web_search_settings_saved')}catch{$sender.IsChecked=$false;Report-AtaraxiaGuiError $_ 'save_web_search_settings';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_web_search_invalid_settings')}}.GetNewClosure()
    $saveWebSearchEndpoint={param($sender,$eventArgs)try{Save-AtaraxiaGuiWebSearchSettings ([bool]$WebSearchEnabled.IsChecked) ([string]$sender.Text)}catch{Report-AtaraxiaGuiError $_ 'save_web_search_endpoint';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_web_search_invalid_settings')}}.GetNewClosure()
    $WebSearchEnabled.Add_Checked($saveWebSearchEnabled);$WebSearchEnabled.Add_Unchecked($saveWebSearchEnabled);$WebSearchEndpoint.Add_LostFocus($saveWebSearchEndpoint)
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'manage_mcp_servers' 'activate' {try{Edit-AtaraxiaGuiMcpServers}catch{Report-AtaraxiaGuiError $_ 'manage_mcp_servers';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_settings_invalid')}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'manage_mcp_credentials' 'activate' {try{Edit-AtaraxiaGuiMcpCredentials}catch{Report-AtaraxiaGuiError $_ 'manage_mcp_credentials';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_failed')}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'connect_mcp_oauth' 'activate' {try{Start-AtaraxiaGuiMcpOAuthDialog}catch{Report-AtaraxiaGuiError $_ 'connect_mcp_oauth';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_oauth_failed')}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'run_mcp_tool' 'activate' {try{Start-AtaraxiaGuiMcpToolDialog}catch{Report-AtaraxiaGuiError $_ 'run_mcp_tool';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_failed')}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'read_mcp_resource' 'activate' {try{Start-AtaraxiaGuiMcpResourceDialog}catch{Report-AtaraxiaGuiError $_ 'read_mcp_resource';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_failed')}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'use_mcp_prompt' 'activate' {try{Start-AtaraxiaGuiMcpPromptDialog}catch{Report-AtaraxiaGuiError $_ 'use_mcp_prompt';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_mcp_failed')}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'manage_openapi_servers' 'activate' {try{Edit-AtaraxiaGuiOpenApiServers}catch{Report-AtaraxiaGuiError $_ 'manage_openapi_servers';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_settings_invalid')}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'manage_openapi_credentials' 'activate' {try{Edit-AtaraxiaGuiOpenApiCredentials}catch{Report-AtaraxiaGuiError $_ 'manage_openapi_credentials';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_credentials_invalid')}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'run_openapi_tool' 'activate' {try{Start-AtaraxiaGuiOpenApiDialog}catch{Report-AtaraxiaGuiError $_ 'run_openapi_tool';Set-AtaraxiaGuiStatusText (Get-AppText 'gui_openapi_failed')}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'recent_sessions_group' 'expanded_change' {param($expanded)$script:guiScreenState.recent_sessions_expanded=[bool]$expanded}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'archived_sessions_group' 'expanded_change' {param($expanded)$script:guiScreenState.archived_sessions_expanded=[bool]$expanded}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'branch_overview' 'activate' {Start-AtaraxiaGuiSessionBranchMap};Register-AtaraxiaGuiViewAction $script:guiViewPort 'branch_navigation' 'selection_change' {if($script:updatingBranchNavigation -or [string]::IsNullOrWhiteSpace([string]$BranchNavigationSelector.SelectedValue)){return};try{$target=@($script:guiBranchNavigationSessions|Where-Object{[string]$_.id -ceq [string]$BranchNavigationSelector.SelectedValue});if($target.Count -ne 1){throw 'Selected session branch is no longer available.'};$currentPath=if([string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){''}else{[IO.Path]::GetFullPath((Split-Path -Parent $script:guiScreenState.task_path))};if($currentPath -ieq [IO.Path]::GetFullPath([string]$target[0].path)){return};Select-AtaraxiaDrawerSession ([string]$target[0].project_name) $target[0]}catch{Report-AtaraxiaGuiError $_ 'navigate_session_branch'}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'new_project' 'activate' {try{Request-AtaraxiaNewProjectDialog}catch{Report-AtaraxiaGuiError $_ 'new_project'}}
    Set-AtaraxiaWpfAutomationName $SessionSearchBox (Get-AppText 'gui_search_sessions');$SessionSearchBox.ToolTip=Get-AppText 'gui_search_syntax';$TranscribeAudio.ToolTip=Get-AppText 'gui_transcribe_audio';Set-AtaraxiaWpfAutomationName $TranscribeAudio (Get-AppText 'gui_transcribe_audio');$TranscribeAudioIcon.Data=$script:guiTranscribeAudioGeometry;$TranscribeAudio.IsEnabled=$false;$CaptionImage.ToolTip=Get-AppText 'gui_caption_image';Set-AtaraxiaWpfAutomationName $CaptionImage (Get-AppText 'gui_caption_image');$CaptionImageIcon.Data=$script:guiCaptionImageGeometry;$CaptionImage.IsEnabled=$false;$MicrophoneCapture.ToolTip=Get-AppText 'gui_microphone_start';Set-AtaraxiaWpfAutomationName $MicrophoneCapture (Get-AppText 'gui_microphone_start');$EmojiPicker.ToolTip=Get-AppText 'gui_emoji_picker';Set-AtaraxiaWpfAutomationName $EmojiPicker (Get-AppText 'gui_emoji_picker');$null=Set-AtaraxiaWpfMediaAttachmentPresentation $AttachMedia $AttachMediaIcon ($script:guiSelectedMediaPaths.Count -gt 0 -or $script:guiSelectedReferencePaths.Count -gt 0) $script:guiMediaAttachGeometry $script:guiMediaRemoveGeometry (Get-AppText 'gui_attach_media') (Get-AppText 'gui_remove_media');$ImportConversationLabel.Text=Get-AppText 'gui_import_conversation';$script:sessionSearchTimerState=[pscustomobject]@{handle=$null};$timerState=$script:sessionSearchTimerState;$searchTick={if($null -ne $timerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $timerState.handle;$timerState.handle=$null};try{Refresh-ProjectSessionTree}catch{Report-AtaraxiaGuiError $_ 'search_sessions'}}.GetNewClosure();$searchChanged={if($null -ne $timerState.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $timerState.handle};$timerState.handle=Start-AtaraxiaGuiViewTimer $script:guiViewPort 350 $searchTick}.GetNewClosure();Register-AtaraxiaGuiViewAction $script:guiViewPort 'session_search' 'text_change' $searchChanged
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'selected_media' 'selection_change' {$path=[string]$SelectedMediaSelector.SelectedValue;Set-AtaraxiaGuiViewValue $script:guiViewPort 'transcribe_audio' ($path -match '(?i)\.(wav|mp3|flac)$');$captionSupported=$false;if($path -match '(?i)\.(png|jpe?g|webp)$'){try{$candidate=Get-AtaraxiaConfig;$null=Import-KoboldCppSettings $candidate $RuntimeConfig.Text $script:guiJsonStore;$captionSupported=Test-AtaraxiaLocalImageCaptionSupported $candidate}catch{$captionSupported=$false}};Set-AtaraxiaGuiViewValue $script:guiViewPort 'caption_image' $captionSupported}.GetNewClosure();Register-AtaraxiaGuiViewAction $script:guiViewPort 'caption_image' 'activate' {try{Start-AtaraxiaGuiImageCaption}catch{Report-AtaraxiaGuiError $_ 'image_caption'}};Register-AtaraxiaGuiViewAction $script:guiViewPort 'transcribe_audio' 'activate' {try{Start-AtaraxiaGuiAudioTranscription}catch{Report-AtaraxiaGuiError $_ 'audio_transcription'}};$null=Register-AtaraxiaGuiViewAction $script:guiViewPort 'emoji_picker' 'activate' {$onEmoji={param($Emoji)try{$insertion=Insert-AtaraxiaGuiEmoji ([string]$Goal.Text) ([string]$Emoji) ([int]$Goal.SelectionStart) ([int]$Goal.SelectionLength);$Goal.Text=[string]$insertion.text;$Goal.SelectionStart=[int]$insertion.selection_start;$Goal.SelectionLength=0;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'goal'}catch{Report-AtaraxiaGuiError $_ 'insert_emoji'}}.GetNewClosure();$getText={param($Key)Get-AppText ([string]$Key)}.GetNewClosure();$picker=New-AtaraxiaWpfEmojiPickerMenu $EmojiPicker $getText $onEmoji;$picker.menu.IsOpen=$true}.GetNewClosure();Register-AtaraxiaGuiViewAction $script:guiViewPort 'microphone_capture' 'activate' {try{Start-AtaraxiaGuiMicrophoneCapture}catch{Report-AtaraxiaGuiError $_ 'microphone_transcription';$MicrophoneCapture.ToolTip=Get-AppText 'gui_microphone_start';Set-AtaraxiaWpfAutomationName $MicrophoneCapture (Get-AppText 'gui_microphone_start')}};Register-AtaraxiaGuiViewAction $script:guiViewPort 'attach_media' 'activate' {if($script:guiSelectedMediaPaths.Count -gt 0 -or $script:guiSelectedReferencePaths.Count -gt 0){try{Remove-AtaraxiaGuiMediaAttachment}catch{Report-AtaraxiaGuiError $_ 'remove_media'}}else{try{Add-AtaraxiaGuiMediaAttachment}catch{Report-AtaraxiaGuiError $_ 'attach_media'}}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'import_conversation' 'activate' {try{Import-AtaraxiaConversationFromGui}catch{Report-AtaraxiaGuiError $_ 'import_conversation'}}
    $SettingsToggle.ToolTip=Get-AppText 'gui_task_settings_shortcut';$CloseSettings.ToolTip=Get-AppText 'gui_close_settings';$SettingsTitle.Text=Get-AppText 'gui_task_settings';$CommandPolicyLabel.Text=Get-AppText 'gui_command_policy_title';$EditCommandPolicy.Content=Get-AppText 'gui_command_policy_edit';$ApproveTaskCommands.Content=Get-AppText 'gui_task_command_approvals_edit';$ContinueAnswer.Content=Get-AppText 'gui_continue_answer';$ContinueAnswer.ToolTip=Get-AppText 'gui_continue_answer_tooltip'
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
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'edit_command_policy' 'activate' {try{Edit-AtaraxiaCommandPolicy}catch{Report-AtaraxiaGuiError $_ 'edit_command_policy'}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'approve_task_commands' 'activate' {try{Edit-AtaraxiaTaskCommandApprovals}catch{Report-AtaraxiaGuiError $_ 'task_command_approvals'}}
    $runTaskAction={param($Origin)Write-AtaraxiaGuiWorkflowDebug 'gui_run_action_invoked' ([ordered]@{origin=[string]$Origin;process_phase=[string]$script:guiProcessState.phase;request_length=([string]$Goal.Text).Length});try{if($script:guiProcessState.phase -eq 'running'){Stop-AtaraxiaRun}else{$replace=$script:guiScreenState.editing;Start-AtaraxiaProcess ([string]$Goal.Text) -ReplaceLatest:$replace -UseSelectedMediaPaths}}catch{Write-AtaraxiaGuiWorkflowDebug 'gui_run_action_failed' ([ordered]@{origin=[string]$Origin;exception_type=$_.Exception.GetType().FullName;exception=$_.Exception.Message});Report-AtaraxiaGuiError $_ 'run_task'}}.GetNewClosure()
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'run_task' 'activate' {& $runTaskAction 'button'}.GetNewClosure()
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'temporary_chat' 'activate' {try{Start-AtaraxiaGuiTemporaryChat}catch{Report-AtaraxiaGuiError $_ 'temporary_chat'}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'side_chat' 'activate' {try{Start-AtaraxiaGuiSideChat}catch{Report-AtaraxiaGuiError $_ 'side_chat'}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'goal' 'submit' {& $runTaskAction 'enter'}.GetNewClosure()
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'queue_request' 'activate' {try{Invoke-AtaraxiaGuiQueueRequest}catch{Report-AtaraxiaGuiError $_ 'queue_request'}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'goal' 'text_change' {Update-AtaraxiaGuiRequestQueuePresentation;$ExpandComposer.Visibility=if(Test-AtaraxiaGuiComposerNeedsExpandedEditor ([string]$Goal.Text)){[Windows.Visibility]::Visible}else{[Windows.Visibility]::Collapsed}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'expand_composer' 'activate' {try{$updateDraft={param($Text)$Goal.Text=[string]$Text}.GetNewClosure();$dialog=New-AtaraxiaWpfExpandedComposerDialog $window (Get-AppText 'gui_expand_composer_title') (Get-AppText 'gui_expand_composer_close') (Get-AppText 'gui_request_hint') ([string]$Goal.Text) $updateDraft;$null=$dialog.window.ShowDialog()}catch{Report-AtaraxiaGuiError $_ 'expand_composer'}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'queue_list' 'selection_change' {if(-not $script:updatingGuiQueueSelection){Update-AtaraxiaGuiRequestQueuePresentation}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'edit_queued_request' 'activate' {try{Edit-AtaraxiaGuiQueuedRequest}catch{Report-AtaraxiaGuiError $_ 'edit_queued_request'}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'remove_queued_request' 'activate' {try{Remove-AtaraxiaGuiSelectedQueuedRequest}catch{Report-AtaraxiaGuiError $_ 'remove_queued_request'}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'goal' 'composer_format' {param($format)$formatted=Invoke-AtaraxiaGuiMarkdownSelection ([string]$Goal.Text) ([int]$Goal.SelectionStart) ([int]$Goal.SelectionLength) ([string]$format);$Goal.Text=$formatted.text;$Goal.SelectionStart=$formatted.selection_start;$Goal.SelectionLength=$formatted.selection_length;Invoke-AtaraxiaGuiViewOperation $script:guiViewPort focus 'goal'}.GetNewClosure()
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'goal' 'lost_focus' {if(-not [string]::IsNullOrWhiteSpace([string]$Goal.Text)){Set-AtaraxiaGuiViewValue $script:guiViewPort 'continue_answer_enabled' $false}elseif(-not [string]::IsNullOrWhiteSpace($script:guiScreenState.task_path)){try{$currentTask=Read-AtaraxiaGuiJsonFile $script:guiScreenState.task_path;$currentState=Read-AtaraxiaGuiJsonFile (Join-Path (Split-Path -Parent $script:guiScreenState.task_path) 'state.json') 2097152;Set-AtaraxiaGuiViewValue $script:guiViewPort 'continue_answer_enabled' (Test-AtaraxiaReporterContinuationAvailable $currentTask $currentState)}catch{Set-AtaraxiaGuiViewValue $script:guiViewPort 'continue_answer_enabled' $false}}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'continue_answer' 'activate' {try{Start-AtaraxiaProcess -Request (Get-AppText 'gui_continue_answer_prompt') -ContinueReporter -UseSelectedMediaPaths -MediaPaths @()}catch{Report-AtaraxiaGuiError $_ 'continue_answer'}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'load_earlier_messages' 'activate' {$script:conversationVisibleCount+=20;$script:loadingEarlierConversation=$true;Refresh-AtaraxiaConversation}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'scroll_latest' 'activate' {Invoke-AtaraxiaGuiViewOperation $script:guiViewPort scroll_to_end 'conversation_scroll'}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'conversation_scroll' 'scroll' {Update-AtaraxiaScrollToLatestButton}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'browse_config' 'activate' {$picked=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_runtime_config') -InitialDirectory (Split-Path -Parent $RuntimeConfig.Text) -Patterns @('*.json');if($picked){$RuntimeConfig.Text=[IO.Path]::GetFullPath($picked);Load-AtaraxiaThemePreference;Load-AtaraxiaGuiDisplayPreference;Refresh-AtaraxiaModelSelector;Refresh-ProjectSessionTree}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'browse_task' 'activate' {$picked=Show-AtaraxiaPathPicker -Owner $window -Kind file -Title (Get-AppText 'gui_open_task') -InitialDirectory (Get-TaskDirectory) -Patterns @('*.task.json');if($picked){try{Load-AtaraxiaTask $picked}catch{Report-AtaraxiaGuiError $_ 'open_task'}}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'browse_workspace' 'activate' {$picked=Show-AtaraxiaPathPicker -Owner $window -Kind folder -Title (Get-AppText 'gui_browse_folder') -InitialDirectory $Workspace.Text;if($picked){$Workspace.Text=$picked}}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'kobold_toggle' 'activate' {Toggle-KoboldCppFromGui}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'main_window' 'close' {
        param($sender,$eventArgs)
        if($script:guiRequestQueue.items.Count -gt 0){$confirm=Show-AtaraxiaMessageDialog (Get-AppText 'gui_queue_close_warning' @([int]$script:guiRequestQueue.items.Count)) (Get-AppText 'gui_queue_close_title') 'warning' $true (Get-AppText 'gui_queue_close_action') (Get-AppText 'gui_cancel');if(-not $confirm){$eventArgs.Cancel=$true;return};$script:guiRequestQueue.items.Clear();Update-AtaraxiaGuiRequestQueuePresentation}
        if($null -ne $script:modelComparisonOperation){try{Stop-AtaraxiaModelComparisonAsync $script:modelComparisonOperation.operation}catch{};if($null -ne $script:modelComparisonOperation.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $script:modelComparisonOperation.handle};$script:modelComparisonOperation=$null}
        if($null -ne $script:followUpSuggestionOperation){try{Stop-AtaraxiaGuiFollowUpSuggestionsAsync $script:followUpSuggestionOperation.operation}catch{};if($null -ne $script:followUpSuggestionOperation.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $script:followUpSuggestionOperation.handle};$script:followUpSuggestionOperation=$null}
        if($null -ne $script:responseRefinementOperation){try{Stop-AtaraxiaGuiResponseRefinementAsync $script:responseRefinementOperation.operation}catch{};if($null -ne $script:responseRefinementOperation.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $script:responseRefinementOperation.handle};$script:responseRefinementOperation=$null}
        if($null -ne $script:promptAutocompleteOperation){try{Stop-AtaraxiaGuiPromptAutocompleteAsync $script:promptAutocompleteOperation.operation}catch{};if($null -ne $script:promptAutocompleteOperation.handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $script:promptAutocompleteOperation.handle};$script:promptAutocompleteOperation=$null}
        if($script:modelParameterEditorState.dirty -and (Test-AtaraxiaModelParameterEditorOverwriteAllowed $script:modelParameterEditorState)){try{Save-AtaraxiaModelParameters}catch{Report-AtaraxiaGuiError $_ 'save_settings_on_close'}};if($null -ne $script:process){Stop-AtaraxiaRun}
    }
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
    Load-AtaraxiaGuiDisplayPreference
    try {
        Initialize-AtaraxiaModelParameterEditor
        $null=Set-AtaraxiaModelParameterEditorInitialized $script:modelParameterEditorState $true
    } catch { Report-AtaraxiaGuiError $_ 'initialize_model_editor' }
    Refresh-ProjectSessionTree
    Wire-AtaraxiaEvents
    if(-not [string]::IsNullOrWhiteSpace([string](Get-AtaraxiaConfig).project_name)){$activeProject=Get-AtaraxiaProjectPath (Get-ProjectsRoot) ([string](Get-AtaraxiaConfig).project_name);if(Test-AtaraxiaStorePath $activeProject 'Container' $script:guiJsonFileStore){$script:guiScreenState.pending_session_project=''}}
    if($StartupCheckFull){
        $startupCheckResult=Test-AtaraxiaGuiStartupInitialization $window
        [Console]::Out.WriteLine(('ATX_STARTUP_CHECK_FULL_PASS controls={0} initialized=true visible={1}' -f $startupCheckResult.control_count,$startupCheckResult.visible.ToString().ToLowerInvariant()))
        exit 0
    }
    try{Start-KoboldCppAcquisitionIfMissing}catch{Report-AtaraxiaGuiError $_ 'start_kobold_acquisition'}
    Register-AtaraxiaGuiViewAction $script:guiViewPort 'main_window' 'content_ready' { Register-AtaraxiaWpfSmoothExpanders $window $script:guiViewPort $script:wpfSmoothExpanderRegistry $script:shouldReduceMotion }.GetNewClosure()
    $null=$window.ShowDialog()
} catch {
    if($null -ne $script:splashWindow){$script:splashWindow.Close()}
    if(-not $unhandledExceptionLogState.logged){$startupError=$_;$startupLog=Write-AtaraxiaGuiErrorLog $startupError 'startup';if($startupLog.written){[Console]::Error.WriteLine('Ataraxia GUI error log: '+$startupLog.path)}else{[Console]::Error.WriteLine('Ataraxia GUI error log could not be written: '+$startupLog.error)}}
    throw
} finally {
    if($null -ne $script:relatedConversationSearchOperation){Stop-AtaraxiaGuiRelatedConversationSearch $script:relatedConversationSearchOperation;$script:relatedConversationSearchOperation=$null}
    if($null -ne $script:messageTranslationOperation){Stop-AtaraxiaGuiMessageTranslation $script:messageTranslationOperation;$script:messageTranslationOperation=$null}
    if($null -ne $script:guiMessageTokenCountOperation){if($null -ne $script:guiMessageTokenCountOperation.timer_handle){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $script:guiMessageTokenCountOperation.timer_handle};Stop-AtaraxiaGuiMessageTokenCount $script:guiMessageTokenCountOperation;$script:guiMessageTokenCountOperation=$null}
    if($null -ne $script:imageCaptionOperation){Stop-AtaraxiaGuiImageCaption $script:imageCaptionOperation;$script:imageCaptionOperation=$null};if($null -ne $script:microphoneCaptureOperation){Stop-AtaraxiaGuiMicrophoneCapture $script:microphoneCaptureOperation;$script:microphoneCaptureOperation=$null};if($null -ne $script:audioTranscriptionOperation){Stop-AtaraxiaGuiAudioTranscription $script:audioTranscriptionOperation;$script:audioTranscriptionOperation=$null}
    if($null -ne $script:guiNarrationPort){try{Stop-AtaraxiaNarration $script:guiNarrationPort;& $script:guiNarrationPort.dispose}catch{[Console]::Error.WriteLine('Narration shutdown failed: '+$_.Exception.Message)};$script:guiNarrationPort=$null}
    if($dispatcherUnhandledExceptionRegistered){$window.Dispatcher.Remove_UnhandledException($dispatcherUnhandledException)}
    if($domainUnhandledExceptionRegistered){[AppDomain]::CurrentDomain.Remove_UnhandledException($domainUnhandledException)}
    if($null -ne $script:uiTimer){Stop-AtaraxiaGuiViewTimer $script:guiViewPort $script:uiTimer}
    Stop-KoboldCppOnGuiExit
    if($null -ne $script:process){$null=Stop-AtaraxiaGuiChildProcess $script:process 3000}
    if($null -ne $script:koboldSetupProcess){$null=Stop-AtaraxiaGuiChildProcess $script:koboldSetupProcess 3000}
    if($null -ne $script:guiInstance){Exit-AtaraxiaGuiInstance $script:guiInstance}
}

