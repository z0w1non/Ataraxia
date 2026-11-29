[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$guiThemeDefinitions=Get-Content -LiteralPath (Join-Path $projectRoot 'configs/gui-themes.json') -Raw -Encoding UTF8|ConvertFrom-Json

function Assert-WpfControlTest([bool]$Condition,[string]$Message){if(-not $Condition){throw $Message}}
function Find-WpfTextBlock([object]$Parent,[string]$Text){if($Parent -is [Windows.Controls.TextBlock] -and $Parent.Text -ceq $Text){return $Parent};for($index=0;$index -lt [Windows.Media.VisualTreeHelper]::GetChildrenCount($Parent);$index++){$found=Find-WpfTextBlock ([Windows.Media.VisualTreeHelper]::GetChild($Parent,$index)) $Text;if($null -ne $found){return $found}};return $null}

if([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT){throw 'WPF control emulation tests require Windows.'}
if([Threading.Thread]::CurrentThread.GetApartmentState() -ne [Threading.ApartmentState]::STA){throw 'Run WPF control emulation with pwsh -STA.'}

$null=Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase,UIAutomationClient,UIAutomationTypes
. (Join-Path $projectRoot 'scripts/GuiPresentationPort.ps1')
. (Join-Path $projectRoot 'scripts/GuiInputLayout.ps1')
. (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1')
. (Join-Path $projectRoot 'scripts/GuiModelParameterEditorState.ps1')
. (Join-Path $projectRoot 'scripts/GuiTheme.ps1')
. (Join-Path $projectRoot 'scripts/GuiConversationModel.ps1')
. (Join-Path $projectRoot 'scripts/GuiPresentationPort.ps1')
. (Join-Path $projectRoot 'scripts/adapters/WpfGuiViewAdapter.ps1')
. (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1')
. (Join-Path $projectRoot 'scripts/adapters/WpfModelParameterAdapter.ps1')
. (Join-Path $projectRoot 'scripts/adapters/WpfProjectDrawerAdapter.ps1')
. (Join-Path $projectRoot 'scripts/adapters/WpfSmoothExpanderAdapter.ps1')
. (Join-Path $projectRoot 'scripts/adapters/WpfThemeAdapter.ps1')

[xml]$view=[IO.File]::ReadAllText((Join-Path $projectRoot 'scripts/presentation/AtaraxiaWindow.xaml'))
$window=[Windows.Markup.XamlReader]::Load([System.Xml.XmlNodeReader]::new($view))
$window.Resources['ExpanderChevronRightGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'chevron-right'
$window.Resources['ExpanderChevronDownGeometry']=Get-AtaraxiaWpfUiIconGeometry $projectRoot 'chevron-down'
try{
    Assert-WpfControlTest (-not $window.IsVisible) 'The emulated WPF window must remain unshown.'
    $settingsPanel=$window.FindName('SettingsPanel');$mainContent=$window.FindName('MainContent')
    Assert-WpfControlTest ($settingsPanel.Parent -eq $mainContent.Parent -and [Windows.Controls.Grid]::GetColumnSpan($settingsPanel) -eq 2) 'The settings panel is not a root-level sibling that spans the drawer and main-content columns.'
    $sessionSelector=$window.FindName('SessionSelector');$sessionOption=[pscustomobject]@{schema_verison=1;artifact_type='session';id='session-test';title='New session'};$sessionSelector.ItemsSource=@($sessionOption);$sessionSelector.SelectedItem=$sessionOption;$null=$sessionSelector.ApplyTemplate();$sessionSelector.Measure([Windows.Size]::new(220,34));$sessionSelector.Arrange([Windows.Rect]::new(0,0,220,34));$sessionSelector.UpdateLayout();$selectedSessionText=Find-WpfTextBlock $sessionSelector 'New session'
    Assert-WpfControlTest ($null -ne $selectedSessionText -and $selectedSessionText.Text -eq 'New session') 'The selected session ComboBox rendered the session object instead of its title.'
    $koboldStatusDot=$window.FindName('KoboldStatusDot')
    Assert-WpfControlTest (-not [string]::IsNullOrWhiteSpace([Windows.Automation.AutomationProperties]::GetName($koboldStatusDot))) 'The KoboldCpp status icon has no accessible status name.'
    Assert-WpfControlTest (-not [string]::IsNullOrWhiteSpace([Windows.Automation.AutomationProperties]::GetHelpText($koboldStatusDot))) 'The KoboldCpp status icon has no accessible status description.'
    Set-AtaraxiaWpfAutomationName $koboldStatusDot 'translated:gui_kobold_connected'
    Assert-WpfControlTest ([Windows.Automation.AutomationProperties]::GetName($koboldStatusDot) -eq 'translated:gui_kobold_connected') 'The KoboldCpp status icon did not expose its localized state through UI Automation.'
    $status=$window.FindName('Status');$copyStatus=$window.FindName('CopyStatus')
    Assert-WpfControlTest ($status.Height -eq $copyStatus.Height -and $copyStatus.Width -eq $copyStatus.Height -and $status.TextAlignment.ToString() -eq 'Right' -and $status.TextTrimming.ToString() -eq 'None' -and $status.ClipToBounds) 'Status text is not right aligned and left clipped beside a same-height square copy button.'
    $statusParent=[Windows.Media.VisualTreeHelper]::GetParent($status);$copyParent=[Windows.Media.VisualTreeHelper]::GetParent($copyStatus)
    Assert-WpfControlTest ($statusParent -eq $copyParent -and $statusParent -is [Windows.Controls.Grid] -and [Windows.Controls.Grid]::GetColumn($status) -ne [Windows.Controls.Grid]::GetColumn($copyStatus) -and $statusParent.ColumnDefinitions.Count -eq 3 -and $statusParent.ColumnDefinitions[1].Width.IsStar -and $statusParent.ColumnDefinitions[2].Width.IsAbsolute) 'Status text and copy button are not separated into distinct layout regions with an expanding status region.'
    $drawerTree=$window.FindName('ProjectTreePanel');$drawerRecent=$window.FindName('RecentSessionsPanel');$drawerGroup=$window.FindName('ProjectGroup');$drawerExpander=$window.FindName('ProjectGroupExpander');$drawerTitle=$window.FindName('ProjectGroupTitle');$recentExpander=$window.FindName('RecentSessionsExpander');$recentTitle=$window.FindName('RecentSessionsTitle');$recentHeaderButton=$window.FindName('RecentSessionsHeaderButton');$drawerTargets=@{};$drawerActions=@{}
    Assert-WpfControlTest ($null -eq $drawerExpander -and $drawerGroup -is [Windows.Controls.StackPanel] -and $drawerTitle -is [Windows.Controls.TextBlock] -and [object]::ReferenceEquals([Windows.Media.VisualTreeHelper]::GetParent($drawerTree),$drawerGroup)) 'The drawer project section still has a collapsible outer Expander.'
    $drawerPort=New-AtaraxiaWpfGuiViewPort @{project_tree=$drawerTree;dispatcher=$window.Dispatcher} @{} {param($Text)} ${function:Get-AtaraxiaGuiInputHeight}
    $drawerPort.register_target={param($Target,$Handle)$drawerTargets[$Target]=$Handle}.GetNewClosure();$drawerPort.bind_action={param($Target,$Action,$Handler)$drawerActions[$Target+':'+$Action]=$Handler;$Handle=$drawerTargets[$Target];if($Action -eq 'activate'){$Handle.Add_Click($Handler)}elseif($Action -eq 'expanded_change'){$expandedHandler={param($sender,$eventArgs)& $Handler ([bool]$sender.IsExpanded)}.GetNewClosure();$Handle.Add_Expanded($expandedHandler);$Handle.Add_Collapsed($expandedHandler)}}.GetNewClosure()
    $drawerView=[pscustomobject]@{projects=@([pscustomobject]@{name='Project A';is_active=$true;sessions=@([pscustomobject]@{id='session-a';title='Session A'})},[pscustomobject]@{name='Project B';is_active=$false;sessions=@([pscustomobject]@{id='session-b';title='Session B'})});recent_sessions=@([pscustomobject]@{id='recent-a';title='Recent A';project_name='Project A'})};$drawerExpandedState=@{ 'Project A'=$false;'Project B'=$false }
    $drawerPort.schedule_callback={param($Priority,$Callback)& $Callback}.GetNewClosure()
    Set-AtaraxiaWpfProjectDrawer -Owner $window -ViewModel $drawerView -ExpandedState $drawerExpandedState -SmoothExpanderRegistry (New-AtaraxiaWpfSmoothExpanderRegistry) -Port $drawerPort -GetText {param($Key)$Key} -SetIcon {param($Icon,$Name)if(-not [string]::IsNullOrWhiteSpace([string]$Name)){Set-AtaraxiaWpfPathIcon $Icon $projectRoot $Name;Set-AtaraxiaWpfPathForeground $Icon}} -OnAction {param($Action,$Value)} -ProjectTreePanel $drawerTree -RecentSessionsPanel $drawerRecent -RecentSessionsExpander $recentExpander -ProjectGroupTitle $drawerTitle -RecentSessionsTitle $recentTitle
    Assert-WpfControlTest ($null -eq $recentHeaderButton -and $recentExpander.Header -is [Windows.Controls.TextBlock]) 'Recent sessions still has a separate header button instead of the shared Expander disclosure control.'
    $window.Measure([Windows.Size]::new(1000,820));$window.Arrange([Windows.Rect]::new(0,0,1000,820));$window.UpdateLayout();$drawerTree.Measure([Windows.Size]::new(230,400));$drawerTree.Arrange([Windows.Rect]::new(0,0,230,400));$drawerTree.UpdateLayout();$drawerNode=$drawerTree.Children[0];$drawerNodeB=$drawerTree.Children[1];$drawerHeader=$drawerNode.Header;$drawerHeaderB=$drawerNodeB.Header;$projectSessions=$drawerNode.Content;$projectNameLabel=$drawerHeader.Children | Where-Object {$_ -is [Windows.Controls.TextBlock] -and $_.Text -eq 'Project A'};$newSessionButton=$drawerHeader.Children | Where-Object {$_ -is [Windows.Controls.Button]};$projectNewSessionButtons=@($drawerHeader.Children|Where-Object{$_ -is [Windows.Controls.Button]});$null=$drawerNode.ApplyTemplate();$null=$recentExpander.ApplyTemplate();$projectChevronToggle=$drawerNode.Template.FindName('ExpandToggle',$drawerNode);$projectChevron=$drawerNode.Template.FindName('Chevron',$drawerNode);$recentChevronToggle=$recentExpander.Template.FindName('ExpandToggle',$recentExpander);$recentChevron=$recentExpander.Template.FindName('Chevron',$recentExpander)
    Assert-WpfControlTest ($drawerNode -is [Windows.Controls.Expander] -and $drawerNodeB -is [Windows.Controls.Expander] -and $drawerHeader -is [Windows.Controls.DockPanel] -and $projectNameLabel -and $projectNewSessionButtons.Count -eq 1 -and $projectNewSessionButtons[0].ToolTip -eq 'gui_new_session' -and $projectChevronToggle.Width -eq $recentChevronToggle.Width -and $projectChevronToggle.Height -eq $recentChevronToggle.Height -and $projectChevron.Width -eq $recentChevron.Width -and $projectChevron.Height -eq $recentChevron.Height -and $newSessionButton.Width -eq 28 -and $newSessionButton.Height -eq 28 -and $newSessionButton.Content.Width -eq 16 -and $newSessionButton.Content.Height -eq 16 -and $drawerHeader.DesiredSize.Height -ge 28) 'Project rows do not share the recent-session Expander with icon-sized header and new-session controls, or retain a project-level use button.'
    $projectSessionButton=$projectSessions.Children[0];$recentSessionButton=$drawerRecent.Children[0]
    Assert-WpfControlTest ($projectSessionButton -is [Windows.Controls.Button] -and $recentSessionButton -is [Windows.Controls.Button] -and $projectSessionButton.Background -eq [Windows.Media.Brushes]::Transparent -and $recentSessionButton.Background -eq [Windows.Media.Brushes]::Transparent) 'Session buttons have a tinted background before mouse hover.'
    $projectHoverBackground=$drawerNode.Template.FindName('HeaderHoverBackground',$drawerNode);$projectHeaderChrome=$drawerNode.Template.FindName('HeaderChrome',$drawerNode);$recentHoverBackground=$recentExpander.Template.FindName('HeaderHoverBackground',$recentExpander);$recentHeaderChrome=$recentExpander.Template.FindName('HeaderChrome',$recentExpander);$headerHoverTrigger=@($drawerNode.Template.Triggers|Where-Object{$_.SourceName -eq 'HeaderChrome' -and $_.Property.Name -eq 'IsMouseOver'});$headerHoverSetter=@();if($headerHoverTrigger.Count -gt 0){$headerHoverSetter=@($headerHoverTrigger[0].Setters|Where-Object{$_.TargetName -eq 'HeaderHoverBackground' -and $_.Property.Name -eq 'Visibility' -and $_.Value -eq [Windows.Visibility]::Visible})};$iconStyle=$window.Resources['IconButtonHover'];$iconTemplateSetter=@($iconStyle.Setters|Where-Object{$_.Property.Name -eq 'Template'});$iconMouseTrigger=@();if($iconTemplateSetter.Count -gt 0){$iconMouseTrigger=@($iconTemplateSetter[0].Value.Triggers|Where-Object{$_ -is [Windows.Trigger] -and $_.Property.Name -eq 'IsMouseOver'})};$iconHoverSetter=@();if($iconMouseTrigger.Count -gt 0){$iconHoverSetter=@($iconMouseTrigger[0].Setters|Where-Object{$_.TargetName -eq 'Chrome' -and $_.Property.Name -eq 'Background' -and $_.Value -is [Windows.DynamicResourceExtension] -and $_.Value.ResourceKey -eq 'IconHoverBrush'})}
    Assert-WpfControlTest ($projectHoverBackground -is [Windows.Controls.Border] -and $recentHoverBackground -is [Windows.Controls.Border] -and $projectHeaderChrome -is [Windows.Controls.Grid] -and $recentHeaderChrome -is [Windows.Controls.Grid] -and [Windows.Controls.Grid]::GetColumnSpan($projectHoverBackground) -eq 2 -and [Windows.Controls.Grid]::GetColumn($projectChevronToggle) -eq 0 -and [Windows.Controls.Grid]::GetColumn($drawerNode.Template.FindName('HeaderSite',$drawerNode)) -eq 1 -and -not $projectHoverBackground.IsHitTestVisible -and $projectHoverBackground.Visibility -eq [Windows.Visibility]::Collapsed -and $projectHoverBackground.Background.Color -eq $window.Resources['IconHoverBrush'].Color -and $headerHoverSetter.Count -eq 1 -and $iconHoverSetter.Count -eq 1) 'Expander headers and icon buttons do not share the same precomputed hover color.'
    $controlCornerRadius=$window.Resources['ControlCornerRadius'];$hoverSampleButton=$newSessionButton;$null=$hoverSampleButton.ApplyTemplate();$hoverSampleChrome=$hoverSampleButton.Template.FindName('Chrome',$hoverSampleButton);$runtimeConfigInput=$window.FindName('RuntimeConfig');$null=$runtimeConfigInput.ApplyTemplate();$runtimeConfigChrome=$runtimeConfigInput.Template.FindName('Chrome',$runtimeConfigInput)
    Assert-WpfControlTest ($null -ne $controlCornerRadius -and $projectHoverBackground.CornerRadius -eq $controlCornerRadius -and $hoverSampleChrome.CornerRadius -eq $controlCornerRadius -and $runtimeConfigChrome.CornerRadius -eq $controlCornerRadius) 'Expander hover, icon button, and text input do not reuse the shared control corner radius.'
    $disclosureTemplateSetter=@($projectChevronToggle.Style.Setters|Where-Object{$_.Property.Name -eq 'Template'});$disclosureFocusTrigger=@();if($disclosureTemplateSetter.Count -gt 0){$disclosureFocusTrigger=@($disclosureTemplateSetter[0].Value.Triggers|Where-Object{$_ -is [Windows.Trigger] -and $_.Property.Name -eq 'IsKeyboardFocused'})}
    Assert-WpfControlTest ($disclosureTemplateSetter.Count -eq 1 -and $disclosureFocusTrigger.Count -eq 0 -and $projectChevronToggle.FocusVisualStyle -eq $null) 'The Expander disclosure icon still draws a border when it receives keyboard focus.'
    $projectLabelClick=[Windows.Input.MouseButtonEventArgs]::new([Windows.Input.Mouse]::PrimaryDevice,0,[Windows.Input.MouseButton]::Left);$projectLabelClick.RoutedEvent=[Windows.Input.Mouse]::MouseUpEvent;$projectNameLabel.RaiseEvent($projectLabelClick)
    Assert-WpfControlTest ($drawerNode.IsExpanded -and $drawerExpandedState['Project A']) 'Clicking the project label did not expand its Expander.'
    $projectLabelClick=[Windows.Input.MouseButtonEventArgs]::new([Windows.Input.Mouse]::PrimaryDevice,0,[Windows.Input.MouseButton]::Left);$projectLabelClick.RoutedEvent=[Windows.Input.Mouse]::MouseUpEvent;$projectNameLabel.RaiseEvent($projectLabelClick)
    Assert-WpfControlTest (-not $drawerNode.IsExpanded -and -not $drawerExpandedState['Project A']) 'Clicking the expanded project label did not collapse its Expander.'
    $recentLabelClick=[Windows.Input.MouseButtonEventArgs]::new([Windows.Input.Mouse]::PrimaryDevice,0,[Windows.Input.MouseButton]::Left);$recentLabelClick.RoutedEvent=[Windows.Input.Mouse]::MouseUpEvent;$recentTitle.RaiseEvent($recentLabelClick)
    Assert-WpfControlTest ($recentExpander.IsExpanded) 'Clicking the recent-sessions label did not expand its Expander.'
    $recentLabelClick=[Windows.Input.MouseButtonEventArgs]::new([Windows.Input.Mouse]::PrimaryDevice,0,[Windows.Input.MouseButton]::Left);$recentLabelClick.RoutedEvent=[Windows.Input.Mouse]::MouseUpEvent;$recentTitle.RaiseEvent($recentLabelClick)
    Assert-WpfControlTest (-not $recentExpander.IsExpanded) 'Clicking the expanded recent-sessions label did not collapse its Expander.'
    $collapsedTreeHeight=$drawerTree.DesiredSize.Height;$collapsedProjectHeight=$drawerNode.DesiredSize.Height
    $drawerNode.IsExpanded=$true
    $drawerTree.Measure([Windows.Size]::new(230,400));$drawerTree.UpdateLayout()
    Assert-WpfControlTest ($drawerNode.IsExpanded -and $drawerExpandedState['Project A'] -and $projectSessions.Children.Count -eq 1 -and $projectChevron.Data.ToString() -eq $window.Resources['ExpanderChevronDownGeometry'].ToString() -and $drawerNodeB.Visibility -eq [Windows.Visibility]::Visible) 'Expanding the upper project did not use the shared down-facing Expander chevron, preserve its state, or retain its session list.'
    $drawerNode.IsExpanded=$false
    $drawerTree.Measure([Windows.Size]::new(230,400));$drawerTree.UpdateLayout()
    Assert-WpfControlTest (-not $drawerNode.IsExpanded -and -not $drawerExpandedState['Project A'] -and $projectChevron.Data.ToString() -eq $window.Resources['ExpanderChevronRightGeometry'].ToString() -and $drawerNode.Visibility -eq [Windows.Visibility]::Visible -and $drawerNodeB.Visibility -eq [Windows.Visibility]::Visible -and $drawerTree.Children.Count -eq 2) 'Collapsing a project did not restore its right-facing chevron, preserve its state, or retain sibling layout.'
    Set-AtaraxiaWpfPathIcon $copyStatus.Content $projectRoot 'copy';Set-AtaraxiaWpfPathForeground $copyStatus.Content
    $copiedStatus=[System.Collections.Generic.List[string]]::new();$clipboardAdapter={param([string]$Text)$copiedStatus.Add($Text)|Out-Null}.GetNewClosure()
    $statusPort=New-AtaraxiaWpfGuiViewPort @{status=$status;status_copy=$copyStatus;dispatcher=$window.Dispatcher} @{status='Text'} $clipboardAdapter ${function:Get-AtaraxiaGuiInputHeight}
    $status.Text='A long status message that must be copied without clipping.'
    Register-AtaraxiaGuiViewAction $statusPort 'status_copy' 'activate' {Set-AtaraxiaGuiClipboardText $statusPort ([string]$status.Text)}
    $copyStatus.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent))
    Assert-WpfControlTest ($copiedStatus.Count -eq 1 -and $copiedStatus[0] -ceq $status.Text -and -not $window.IsVisible) 'Copy status click did not place the complete status text on the injected clipboard while the window stayed hidden.'
    $panel=$window.FindName('ParameterPanel')
    $state=New-AtaraxiaModelParameterEditorState
    $dirtyCalls=[pscustomobject]@{count=0};$saveCalls=[pscustomobject]@{count=0}
    $onDirty={$dirtyCalls.count++}.GetNewClosure();$onSave={$saveCalls.count++}.GetNewClosure()
    $handlers=New-AtaraxiaModelParameterEditorHandlers $state $onSave
    $port=New-AtaraxiaWpfGuiViewPort @{parameter_panel=$panel;dispatcher=$window.Dispatcher} @{} {param($Text)} ${function:Get-AtaraxiaGuiInputHeight}
    $values=[pscustomobject]@{context_size=8192;max_tokens=1024;temperature=0.70;top_p=0.90;top_k=40;presence_penalty=0.0;frequency_penalty=0.0;repetition_penalty=1.0;seed=-1;stop=@('END')}
    $controls=New-AtaraxiaWpfModelParameterControls -Panel $panel -Definitions @(Get-AtaraxiaModelParameterDefinitions) -Values $values -Port $port -Owner $window -GetText {param($Key)$Key} -OnDirty $onDirty -OnSave $handlers.on_save -GetInputResult ${function:Get-AtaraxiaModelParameterInputResult} -GetStepValue ${function:Get-AtaraxiaModelParameterStepValue}
    Assert-WpfControlTest ($controls.context_size.Text -eq '8192' -and $panel.Children[0].Children[0].Children[0].Text -eq 'context_size' -and $controls.context_size.Tag.SmallChange -eq 256) 'Context size was not rendered with its 256-token slider as the first parameter.'

    $null=$window.ApplyTemplate();$window.Measure([Windows.Size]::new(1000,820));$window.Arrange([Windows.Rect]::new(0,0,1000,820));$window.UpdateLayout()
    $buttonNodes=@($view.SelectNodes('//*[local-name()="Button"][.//*[local-name()="Path"]]'))
    foreach($node in $buttonNodes){$name=$node.GetAttribute('Name','http://schemas.microsoft.com/winfx/2006/xaml');if([string]::IsNullOrWhiteSpace($name)){continue};$button=$window.FindName($name);$automationName=[Windows.Automation.AutomationProperties]::GetName($button);Assert-WpfControlTest ($automationName -eq [string]$button.ToolTip) "Icon button $name did not expose its tooltip as the UI Automation name."}
    Assert-WpfControlTest ($panel.Children.Count -eq 10 -and $controls.stop.Text -eq 'END') 'The parameter view adapter did not materialize all expected input controls.'
    $temperature=$controls.temperature;$temperatureSlider=$temperature.Tag;$increase=$temperatureSlider.Tag.increase_button;$decrease=$temperatureSlider.Tag.decrease_button
    Assert-WpfControlTest ([Windows.Automation.AutomationProperties]::GetName($increase) -eq [string]$increase.ToolTip -and [Windows.Automation.AutomationProperties]::GetName($decrease) -eq [string]$decrease.ToolTip) 'Generated spinner buttons do not expose their localized tooltips as UI Automation names.'
    $increase.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent))
    Assert-WpfControlTest ($temperature.Text -eq '0.71' -and [math]::Abs($temperatureSlider.Value-0.71) -lt 0.000001 -and $dirtyCalls.count -gt 0) 'An emulated spinner click did not update the parameter model and dirty state.'
    $stop=$controls.stop;$stop.Text="STOP`r`nEND"
    Assert-WpfControlTest ($stop.Text -match 'STOP' -and -not $window.IsVisible) 'An emulated text entry changed no value or caused a visible window.'

    $createBrush={param($Hex)([Windows.Media.BrushConverter]::new()).ConvertFromString($Hex)}
    $darkPalette=Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark'
    Set-AtaraxiaWpfThemeResources $window.Resources $darkPalette $createBrush
    $brushColor={param($Brush)'#'+$Brush.Color.ToString().Substring(3)}
    Assert-WpfControlTest ((& $brushColor $stop.Background) -eq $darkPalette.surface -and (& $brushColor $stop.Foreground) -eq $darkPalette.primary_text -and (& $brushColor $stop.BorderBrush) -eq $darkPalette.border) 'The generated stop input did not receive the dark theme resources.'
    $lightPalette=Get-AtaraxiaThemePalette $guiThemeDefinitions 'light'
    Set-AtaraxiaWpfThemeResources $window.Resources $lightPalette $createBrush
    Assert-WpfControlTest ((& $brushColor $stop.Background) -eq $lightPalette.surface -and (& $brushColor $stop.Foreground) -eq $lightPalette.primary_text -and (& $brushColor $stop.BorderBrush) -eq $lightPalette.border) 'The generated stop input did not follow a later light theme switch.'

    $conversationControl=$window.FindName('Conversation')
    $themeSelector=$window.FindName('ThemeSelector');$modelSelector=$window.FindName('ModelFileSelector');$presetSelector=$window.FindName('ParameterPresetSelector');$scrollViewer=$window.FindName('ConversationScrollViewer');$scrollLatest=$window.FindName('ScrollToLatest')
    $valueProperties=@{theme_selector='SelectedValue';model_selector='SelectedValue';parameter_presets='SelectedValue';scroll_latest='Visibility'}
    $port=New-AtaraxiaWpfGuiViewPort @{parameter_panel=$panel;conversation=$conversationControl;theme_selector=$themeSelector;model_selector=$modelSelector;parameter_presets=$presetSelector;scroll_latest=$scrollLatest;conversation_scroll=$scrollViewer;dispatcher=$window.Dispatcher} $valueProperties {param($Text)} ${function:Get-AtaraxiaGuiInputHeight}
    $themeSelector.SelectedValuePath='key';$modelSelector.SelectedValuePath='path';$presetSelector.SelectedValuePath='id'
    $themeOptions=@([pscustomobject]@{key='system';label='System'},[pscustomobject]@{key='light';label='Light'},[pscustomobject]@{key='dark';label='Dark'})
    $modelOptions=@([pscustomobject]@{name='Qwen.gguf';path='models/Qwen.gguf'},[pscustomobject]@{name='Llama.gguf';path='models/Llama.gguf'})
    $presetOptions=@([pscustomobject]@{name='Balanced';id='balanced'},[pscustomobject]@{name='Creative';id='creative'})
    Set-AtaraxiaGuiViewItems $port 'theme_selector' $themeOptions;Set-AtaraxiaGuiViewItems $port 'model_selector' $modelOptions;Set-AtaraxiaGuiViewItems $port 'parameter_presets' $presetOptions
    Set-AtaraxiaGuiViewValue $port 'theme_selector' 'dark';Set-AtaraxiaGuiViewValue $port 'model_selector' 'models/Llama.gguf';Set-AtaraxiaGuiViewValue $port 'parameter_presets' 'creative'
    Assert-WpfControlTest ($themeSelector.SelectedItem.key -eq 'dark' -and $modelSelector.SelectedItem.name -eq 'Llama.gguf' -and $presetSelector.SelectedItem.name -eq 'Creative') 'Settings selectors did not apply their selected theme, model, and parameter preset through the view port.'
    $savePresetButton=$window.FindName('SaveParameterPreset');$deletePresetButton=$window.FindName('DeleteParameterPreset')
    $reloadPresetButton=$window.FindName('ReloadParameterPreset')
    Assert-WpfControlTest ($null -ne $reloadPresetButton -and -not [string]::IsNullOrWhiteSpace([string]$reloadPresetButton.ToolTip)) 'The preset bar does not contain a localized reload button.'
    $actionPort=New-AtaraxiaWpfGuiViewPort @{save_preset_enabled=$savePresetButton;delete_preset_enabled=$deletePresetButton;dispatcher=$window.Dispatcher} @{save_preset_enabled='IsEnabled';delete_preset_enabled='IsEnabled'} {param($Text)} ${function:Get-AtaraxiaGuiInputHeight}
    Set-AtaraxiaGuiViewValue $actionPort 'save_preset_enabled' $false;Set-AtaraxiaGuiViewValue $actionPort 'delete_preset_enabled' $false
    Assert-WpfControlTest (-not $savePresetButton.IsEnabled -and -not $deletePresetButton.IsEnabled -and -not $window.IsVisible) 'Built-in preset action values did not disable overwrite and delete on the unshown WPF controls.'
    Set-AtaraxiaGuiViewValue $actionPort 'delete_preset_enabled' $true
    $savePresetButton.ApplyTemplate();$deletePresetButton.ApplyTemplate();$disabledPresenter=$savePresetButton.Template.FindName('ButtonContent',$savePresetButton);$enabledPresenter=$deletePresetButton.Template.FindName('ButtonContent',$deletePresetButton)
    Assert-WpfControlTest ($null -ne $disabledPresenter -and $null -ne $enabledPresenter -and [double]$disabledPresenter.Opacity -lt [double]$enabledPresenter.Opacity) "Disabled button foreground content was not subdued: disabled=$(if($null -ne $disabledPresenter){$disabledPresenter.Opacity}else{'missing'}), enabled=$(if($null -ne $enabledPresenter){$enabledPresenter.Opacity}else{'missing'})."
    Set-AtaraxiaGuiViewValue $actionPort 'save_preset_enabled' $true;Set-AtaraxiaGuiViewValue $actionPort 'delete_preset_enabled' $true
    Assert-WpfControlTest ($savePresetButton.IsEnabled -and $deletePresetButton.IsEnabled) 'User-owned preset action values did not enable overwrite and delete.'
    $longBody='Conversation content for scroll emulation. ' * 160
    $conversation=[pscustomobject]@{entries=@(
        [pscustomobject]@{kind='user_query';body=$longBody;timestamp='2026-01-01T00:00:00Z'}
    )}
    $conversationTask=[pscustomobject]@{roles=@([pscustomobject]@{id='planner';display_name='Planning'},[pscustomobject]@{id='reporter';display_name='Reporter'});workflow=[pscustomobject]@{stages=@([pscustomobject]@{id='Q1_Plan';role='planner';display_name='Plan'},[pscustomobject]@{id='Q1_Report';role='reporter';display_name='Report'})}}
    $conversationState=[pscustomobject]@{history=@([pscustomobject]@{role='planner';phase='Q1_Plan';timestamp='2026-01-01T00:00:01Z';result=[pscustomobject]@{role_text=$longBody}},[pscustomobject]@{role='reporter';phase='Q1_Report';timestamp='2026-01-01T00:00:03Z';result=[pscustomobject]@{role_text='Prepared answer';response_text='Final answer'}})}
    $conversationItems=@(ConvertTo-AtaraxiaConversationView $conversation $conversationState @{planner='M0,0 L10,10'} $conversationTask)
    Set-AtaraxiaGuiViewItems $port 'conversation' $conversationItems
    $null=$conversationControl.ApplyTemplate();$conversationControl.Measure([Windows.Size]::new(900,500));$conversationControl.Arrange([Windows.Rect]::new(0,0,900,500));$conversationControl.UpdateLayout()
    $window.Measure([Windows.Size]::new(1000,820));$window.Arrange([Windows.Rect]::new(0,0,1000,820));$window.UpdateLayout()
    $expectedReporterBody='Prepared answer'+[Environment]::NewLine+[Environment]::NewLine+'Final answer'
    Assert-WpfControlTest ($conversationControl.Items.Count -eq 4 -and $null -eq $conversationControl.Items[0].PSObject.Properties['heading'] -and $conversationControl.Items[0].body -eq $longBody -and $null -eq $conversationControl.Items[0].PSObject.Properties['is_expanded'] -and $conversationControl.Items[1].heading -eq 'Plan' -and -not $conversationControl.Items[1].is_expanded -and $conversationControl.Items[1].icon_geometry -eq 'M0,0 L10,10' -and $conversationControl.Items[2].heading -eq 'Report' -and $conversationControl.Items[2].body -eq $expectedReporterBody -and $conversationControl.Items[2].is_expanded -and $conversationControl.Items[3].kind -eq 'final_answer' -and -not $window.IsVisible) 'Conversation did not render the reporter response inside its expanded role result and as a separate final answer.'
    $firstConversationItem=$conversationControl.ItemContainerGenerator.ContainerFromIndex(0)
    Assert-WpfControlTest ($null -ne $firstConversationItem -and $firstConversationItem.Content.body -eq $longBody) 'WPF did not generate an item container for the emulated conversation view.'
    $userConversationBody=$conversationControl.ItemTemplate.FindName('UserConversationBody',$firstConversationItem)
    Assert-WpfControlTest ($null -ne $userConversationBody -and $userConversationBody.Visibility -eq [Windows.Visibility]::Visible -and $userConversationBody.Text -eq $longBody) 'The user query body is not permanently visible in its WPF data template.'
    $reporterItem=$conversationControl.ItemContainerGenerator.ContainerFromIndex(2);$reporterBody=$conversationControl.ItemTemplate.FindName('ConversationBody',$reporterItem)
    Assert-WpfControlTest ($null -ne $reporterBody -and $reporterBody.Text -eq $expectedReporterBody -and $reporterItem.Content.is_expanded) 'The expanded reporter result body does not render response_text alongside the work summary.'
    $finalAnswerItem=$conversationControl.ItemContainerGenerator.ContainerFromIndex(3);$finalAnswerBody=$conversationControl.ItemTemplate.FindName('FinalAnswerBody',$finalAnswerItem)
    Assert-WpfControlTest ($null -ne $finalAnswerBody -and $finalAnswerBody.Visibility -eq [Windows.Visibility]::Visible -and $finalAnswerBody.IsReadOnly -and $finalAnswerBody.Text -eq 'Final answer') 'The reporter final answer is not visible as a plain selectable text control.'
    $finalAnswerBody.Select(0,$finalAnswerBody.Text.Length);Assert-WpfControlTest ($finalAnswerBody.SelectedText -eq 'Final answer') 'The reporter final answer cannot be selected as text.'
    $overflowContent=[Windows.Controls.StackPanel]::new();for($index=0;$index -lt 40;$index++){$overflowContent.Children.Add([Windows.Controls.Border]::new())|Out-Null;$overflowContent.Children[$index].Height=30}
    $scrollViewer.Content=$overflowContent;$null=$scrollViewer.ApplyTemplate();$scrollViewer.Measure([Windows.Size]::new(900,360));$scrollViewer.Arrange([Windows.Rect]::new(0,0,900,360));$scrollViewer.UpdateLayout()
    Assert-WpfControlTest ($scrollViewer.ScrollableHeight -gt 8) "The emulated conversation did not produce a scrollable viewport (extent=$($scrollViewer.ExtentHeight), viewport=$($scrollViewer.ViewportHeight), height=$($scrollViewer.ActualHeight), items=$($conversationControl.Items.Count))."
    $scrollState=[pscustomobject]@{ScrollableHeight=[double]$scrollViewer.ScrollableHeight;VerticalOffset=0.0}
    Register-AtaraxiaGuiViewTarget $port 'conversation_scroll' $scrollState
    Set-AtaraxiaGuiViewValue $port 'scroll_latest' $false
    $scrollState.VerticalOffset=200.0
    Invoke-AtaraxiaGuiViewOperation $port sync_scroll_to_latest_visibility 'scroll_latest' 'conversation_scroll'
    Assert-WpfControlTest ($scrollLatest.Visibility -eq [Windows.Visibility]::Visible) 'The jump-to-latest control was not shown while the conversation was scrolled away from its end.'
    $scrollState.VerticalOffset=$scrollState.ScrollableHeight
    Invoke-AtaraxiaGuiViewOperation $port sync_scroll_to_latest_visibility 'scroll_latest' 'conversation_scroll'
    Assert-WpfControlTest ($scrollLatest.Visibility -eq [Windows.Visibility]::Collapsed -and [math]::Abs($scrollState.VerticalOffset-$scrollState.ScrollableHeight) -lt 1) 'The jump-to-latest control remained visible after the scroll state reached the end.'
    Write-Output 'PASS: WPF controls were emulated without displaying a window or starting an external process.'
}finally{
    if($window.IsVisible){$window.Close()}else{$window.Close()}
}
