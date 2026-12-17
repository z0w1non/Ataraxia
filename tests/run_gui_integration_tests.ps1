
Test-Case 'Optional GUI integration: repeated launch reuses the window for the same config' {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { return }
    $ownerGuid=[Guid]::NewGuid().ToString('N')
    $tempDirectory=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-launch-smoke-'+$ownerGuid)
    $previousErrorLogPath=$env:ATARAXIA_ERROR_LOG_PATH
    $launcher=$null;$secondLauncher=$null;$childIds=@();$secondChildIds=@()
    try {
        New-Item -ItemType Directory -Path $tempDirectory -Force|Out-Null
        [IO.File]::WriteAllText((Join-Path $tempDirectory '.ataraxia-test-owner'),$ownerGuid,[Text.UTF8Encoding]::new($false))
        $config=Read-Json (Join-Path $projectRoot 'configs/config.defaults.json')
        $runtimeConfig=Read-Json (Join-Path $projectRoot 'configs/config.json')
        foreach($name in @('api_type','json_retry_limit','llm_input_format','json_pretty','json_indent','interface_language','user_output_language','gui','gui_theme','gui_font_scale','gui_conversation_width','gui_reduce_motion','gui_auto_scroll')){
            $property=$runtimeConfig.PSObject.Properties[$name]
            if($null -ne $property){$config|Add-Member -NotePropertyName $name -NotePropertyValue $property.Value -Force}
        }
        $config.mcp_servers=@();$config.openapi_servers=@();$config.resources_root='';$config.resources_user='default-user'
        $settings=Read-Json (Join-Path $projectRoot 'configs/koboldcpp-settings.json')
        $settings.paths.executable=(Get-Process -Id $PID).Path
        $settings.paths.model_directory=$tempDirectory
        $settings.paths.install_directory=$tempDirectory
        $settingsPath=Join-Path $tempDirectory 'koboldcpp-settings.json'
        $logRoot=Join-Path $tempDirectory 'diagnostic-logs';$null=New-Item -ItemType Directory -Path $logRoot -Force;$env:ATARAXIA_ERROR_LOG_PATH=Join-Path $logRoot 'gui-startup.log'
        $configPath=Join-Path $tempDirectory 'gui-smoke-config.json'
        $config.koboldcpp_settings_path=$settingsPath
        $config.role_contracts_path=Join-Path $projectRoot 'configs/role-contracts.json'
        $config.agent_harness_path=Join-Path $projectRoot 'configs/agent-harness.json'
        $config.project_name='GuiStartupSmoke'
        [IO.File]::WriteAllText($settingsPath,($settings|ConvertTo-Json -Depth 60),[Text.UTF8Encoding]::new($false))
        [IO.File]::WriteAllText($configPath,($config|ConvertTo-Json -Depth 60),[Text.UTF8Encoding]::new($false))
        $launcher=Start-Process -FilePath (Join-Path $projectRoot 'Ataraxia.exe') -ArgumentList @('-NoSplash','-ConfigPath',$configPath) -WorkingDirectory $projectRoot -PassThru
        Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Text;
using System.Runtime.InteropServices;
public static class AtaraxiaGuiWindowProbe {
    [StructLayout(LayoutKind.Sequential)] private struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Auto)] private struct PROCESSENTRY32 {
        public uint dwSize; public uint cntUsage; public uint th32ProcessID; public IntPtr th32DefaultHeapID;
        public uint th32ModuleID; public uint cntThreads; public uint th32ParentProcessID;
        public int pcPriClassBase; public uint dwFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst=260)] public string szExeFile;
    }
    private delegate bool EnumWindowsProc(IntPtr handle, IntPtr state);
    [DllImport("kernel32.dll", SetLastError=true)] private static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint processId);
    [DllImport("kernel32.dll", CharSet=CharSet.Auto)] private static extern bool Process32First(IntPtr snapshot, ref PROCESSENTRY32 entry);
    [DllImport("kernel32.dll", CharSet=CharSet.Auto)] private static extern bool Process32Next(IntPtr snapshot, ref PROCESSENTRY32 entry);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr state);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, EnumWindowsProc callback, IntPtr state);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr handle);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr handle);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr handle, int command);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr handle, out uint processId);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr handle, out RECT rect);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr handle, StringBuilder text, int maxLength);
    public static int[] GetChildProcessIds(int expectedParentId) {
        var result = new List<int>();
        IntPtr snapshot = CreateToolhelp32Snapshot(0x00000002, 0);
        if (snapshot == IntPtr.Zero || snapshot == new IntPtr(-1)) return result.ToArray();
        try {
            var entry = new PROCESSENTRY32(); entry.dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32));
            if (Process32First(snapshot, ref entry)) do {
                if (entry.th32ParentProcessID == (uint)expectedParentId) result.Add((int)entry.th32ProcessID);
                entry.dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32));
            } while (Process32Next(snapshot, ref entry));
        } finally { CloseHandle(snapshot); }
        return result.ToArray();
    }
    public static bool HasMainWindow(int expectedProcessId) {
        bool found = false;
        EnumWindows(delegate(IntPtr handle, IntPtr state) {
            uint processId; GetWindowThreadProcessId(handle, out processId);
            if (processId != (uint)expectedProcessId || !IsWindowVisible(handle)) return true;
            RECT rect; if (!GetWindowRect(handle, out rect)) return true;
            if (rect.Right - rect.Left >= 700 && rect.Bottom - rect.Top >= 500) { found = true; return false; }
            return true;
        }, IntPtr.Zero);
        return found;
    }
    public static IntPtr GetMainWindowHandle(int expectedProcessId) {
        IntPtr found = IntPtr.Zero;
        EnumWindows(delegate(IntPtr handle, IntPtr state) {
            uint processId; GetWindowThreadProcessId(handle, out processId);
            if (processId != (uint)expectedProcessId || !IsWindowVisible(handle)) return true;
            RECT rect; if (!GetWindowRect(handle, out rect)) return true;
            if (rect.Right - rect.Left >= 700 && rect.Bottom - rect.Top >= 500) { found = handle; return false; }
            return true;
        }, IntPtr.Zero);
        return found;
    }
    public static bool MinimizeWindow(IntPtr handle) { return ShowWindow(handle, 6); }
    public static bool IsWindowMinimized(IntPtr handle) { return IsIconic(handle); }
    public static string DescribeWindows(int expectedProcessId) {
        var result = new StringBuilder();
        EnumWindows(delegate(IntPtr handle, IntPtr state) {
            uint processId; GetWindowThreadProcessId(handle, out processId);
            if (processId != (uint)expectedProcessId) return true;
            RECT rect; if (!GetWindowRect(handle, out rect)) return true;
            var title = new StringBuilder(256); GetWindowText(handle, title, title.Capacity);
            result.AppendFormat("visible={0}, size={1}x{2}, title='{3}'; ", IsWindowVisible(handle), rect.Right-rect.Left, rect.Bottom-rect.Top, title);
            return true;
        }, IntPtr.Zero);
        return result.ToString();
    }
    public static string DescribeWindowText(int expectedProcessId) {
        var result = new StringBuilder();
        EnumWindows(delegate(IntPtr handle, IntPtr state) {
            uint processId; GetWindowThreadProcessId(handle, out processId);
            if (processId != (uint)expectedProcessId) return true;
            EnumChildWindows(handle, delegate(IntPtr child, IntPtr childState) {
                var text = new StringBuilder(1024); GetWindowText(child, text, text.Capacity);
                if (text.Length > 0) result.Append(text).Append(" | ");
                return true;
            }, IntPtr.Zero);
            return true;
        }, IntPtr.Zero);
        return result.ToString();
    }
    public static IntPtr[] GetVisibleWindows(int expectedProcessId) {
        var result = new List<IntPtr>();
        EnumWindows(delegate(IntPtr handle, IntPtr state) {
            uint processId; GetWindowThreadProcessId(handle, out processId);
            if (processId == (uint)expectedProcessId && IsWindowVisible(handle)) result.Add(handle);
            return true;
        }, IntPtr.Zero);
        return result.ToArray();
    }
}
'@
        Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
        $deadline=[DateTime]::UtcNow.AddSeconds(12);$mainWindowSeen=$false
        do {
            $childIds=@([AtaraxiaGuiWindowProbe]::GetChildProcessIds($launcher.Id))
            foreach($childId in $childIds){if([AtaraxiaGuiWindowProbe]::HasMainWindow($childId)){$mainWindowSeen=$true;break}}
            if($mainWindowSeen){break}
            $launcher.Refresh();if($launcher.HasExited){break}
            Start-Sleep -Milliseconds 200
        } while([DateTime]::UtcNow -lt $deadline)
        if($mainWindowSeen){
            Start-Sleep -Milliseconds 2500
            $launcher.Refresh()
            $childIds=@([AtaraxiaGuiWindowProbe]::GetChildProcessIds($launcher.Id))
            $mainWindowSeen=$false
            foreach($childId in $childIds){if([AtaraxiaGuiWindowProbe]::HasMainWindow($childId)){$mainWindowSeen=$true;break}}
            $startupLogPath=Join-Path $logRoot 'gui-startup.log'
            Assert-True (-not (Test-Path -LiteralPath $startupLogPath)) ("Visible GUI launch wrote a startup error log: $(if(Test-Path -LiteralPath $startupLogPath){Get-Content -LiteralPath $startupLogPath -Raw}else{''})")
        }
        $launcher.Refresh();$windowDetails=@($childIds|ForEach-Object{"PID ${_}: $([AtaraxiaGuiWindowProbe]::DescribeWindows($_))"}) -join ' '
        $launcherText=[AtaraxiaGuiWindowProbe]::DescribeWindowText($launcher.Id)
        $childWindowText=@($childIds|ForEach-Object{
            $processId=[int]$_;$descriptions=[System.Collections.Generic.List[string]]::new()
            foreach($handle in [AtaraxiaGuiWindowProbe]::GetVisibleWindows($processId)){
                try{$element=[Windows.Automation.AutomationElement]::FromHandle($handle);$descendants=$element.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition);for($i=0;$i -lt $descendants.Count;$i++){$name=[string]$descendants[$i].Current.Name;if(-not[string]::IsNullOrWhiteSpace($name)){$descriptions.Add($name)}}}catch{}
            }
            "PID ${processId}: $($descriptions -join ' | ')"
        }) -join ' '
        Assert-True $mainWindowSeen ("Ataraxia.exe did not create its main GUI window. LauncherExited=$($launcher.HasExited); ChildPids=$($childIds -join ','); Windows=$windowDetails; ChildMessage=$childWindowText; LauncherWindows=$([AtaraxiaGuiWindowProbe]::DescribeWindows($launcher.Id)); Message=$launcherText")
        $mainGuiProcessId=@($childIds|Where-Object{[AtaraxiaGuiWindowProbe]::HasMainWindow([int]$_)}|Select-Object -First 1)
        $mainWindowHandle=[AtaraxiaGuiWindowProbe]::GetMainWindowHandle([int]$mainGuiProcessId[0])
        Assert-True ($mainWindowHandle -ne [IntPtr]::Zero) 'Main GUI window handle could not be found for activation verification.'
        $mainElement=[Windows.Automation.AutomationElement]::FromHandle($mainWindowHandle)
        $settingsIdCondition=[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::AutomationIdProperty,'SettingsToggle')
        $settingsButton=$mainElement.FindFirst([Windows.Automation.TreeScope]::Descendants,$settingsIdCondition)
        Assert-True ($null -ne $settingsButton -and $settingsButton.Current.Name.StartsWith('設定',[StringComparison]::Ordinal)) 'Settings toggle was not exposed to UI Automation with a stable identifier and localized accessible name.'
        $settingsButton.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
        $mainElement=[Windows.Automation.AutomationElement]::FromHandle($mainWindowHandle)
        $modelTabCondition=[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::NameProperty,'モデル')
        $modelTab=$mainElement.FindFirst([Windows.Automation.TreeScope]::Descendants,$modelTabCondition)
        Assert-True ($null -ne $modelTab) 'Model settings tab was not exposed to UI Automation.'
        $modelTabSelection=$modelTab.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern);$modelTabSelection.Select();Start-Sleep -Milliseconds 250
        Assert-True $modelTabSelection.Current.IsSelected 'Model settings tab selection was not applied through UI Automation.'
        $parameterEditCount=0;$parameterDeadline=[DateTime]::UtcNow.AddSeconds(8)
        do {
            $mainElement=[Windows.Automation.AutomationElement]::FromHandle($mainWindowHandle)
            $editCondition=[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::Edit)
            $parameterEditCount=$mainElement.FindAll([Windows.Automation.TreeScope]::Descendants,$editCondition).Count
            if($parameterEditCount -ge 10){break}
            Start-Sleep -Milliseconds 200
        } while([DateTime]::UtcNow -lt $parameterDeadline)
        $uiDetails=$mainElement.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)|ForEach-Object{"$($_.Current.AutomationId):$($_.Current.ControlType.ProgrammaticName):$($_.Current.Name)"}
        Assert-True ($parameterEditCount -ge 10) "Opening settings did not display the model parameter inputs through the real GUI action. EditControls=$parameterEditCount; UI=$($uiDetails -join ' | ')"
        $null=[AtaraxiaGuiWindowProbe]::MinimizeWindow($mainWindowHandle)
        Start-Sleep -Milliseconds 150
        Assert-True ([AtaraxiaGuiWindowProbe]::IsWindowMinimized($mainWindowHandle)) 'GUI window could not be minimized for the repeated-launch check.'
        $secondLauncher=Start-Process -FilePath (Join-Path $projectRoot 'Ataraxia.exe') -ArgumentList @('-NoSplash','-ConfigPath',$configPath) -WorkingDirectory $projectRoot -PassThru
        $secondDeadline=[DateTime]::UtcNow.AddSeconds(8);$secondMainWindowSeen=$false;$existingWindowRestored=$false
        do {
            $secondChildIds=@([AtaraxiaGuiWindowProbe]::GetChildProcessIds($secondLauncher.Id))
            foreach($childId in $secondChildIds){if([AtaraxiaGuiWindowProbe]::HasMainWindow($childId)){$secondMainWindowSeen=$true;break}}
            $secondLauncher.Refresh();$existingWindowRestored=(-not [AtaraxiaGuiWindowProbe]::IsWindowMinimized($mainWindowHandle))
            if($secondLauncher.HasExited -and $existingWindowRestored){break}
            Start-Sleep -Milliseconds 100
        } while([DateTime]::UtcNow -lt $secondDeadline)
        $secondLauncher.Refresh();$childIds=@([AtaraxiaGuiWindowProbe]::GetChildProcessIds($launcher.Id))
        $mainWindowSeen=@($childIds|Where-Object{[AtaraxiaGuiWindowProbe]::HasMainWindow([int]$_)}).Count -gt 0
        $secondLauncher.Refresh();$launcher.Refresh();$secondLauncherWindows=[AtaraxiaGuiWindowProbe]::DescribeWindows($secondLauncher.Id);$existingWindowMinimized=[AtaraxiaGuiWindowProbe]::IsWindowMinimized($mainWindowHandle)
        Assert-True ($secondLauncher.HasExited -and $secondLauncher.ExitCode -eq 0 -and -not $secondMainWindowSeen -and $mainWindowSeen -and $existingWindowRestored) ("Launching the same config created another GUI, failed cleanly, or did not restore the existing window. SecondExited=$($secondLauncher.HasExited); SecondExitCode=$(if($secondLauncher.HasExited){$secondLauncher.ExitCode}else{'running'}); SecondMainWindowSeen=$secondMainWindowSeen; ExistingWindowRestored=$existingWindowRestored; ExistingWindowMinimized=$existingWindowMinimized; SecondChildren=$($secondChildIds -join ','); SecondLauncherWindows=$secondLauncherWindows")
    } finally {
        try {
        $ownedProcessIds=@(@($secondChildIds)+@($childIds)+@($(if($null -ne $secondLauncher){$secondLauncher.Id})) + @($(if($null -ne $launcher){$launcher.Id}))|Where-Object{$_ -gt 0}|Select-Object -Unique)
        foreach($processId in $ownedProcessIds){Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue}
        $aliveProcesses=@()
        if($ownedProcessIds.Count -gt 0){$processDeadline=[DateTime]::UtcNow.AddSeconds(5);do{$aliveProcesses=@($ownedProcessIds|ForEach-Object{Get-Process -Id $_ -ErrorAction SilentlyContinue});if($aliveProcesses.Count -eq 0){break};Start-Sleep -Milliseconds 100}while([DateTime]::UtcNow -lt $processDeadline)}
        Assert-True ($aliveProcesses.Count -eq 0) ("GUI integration processes did not exit; temporary files were preserved: $tempDirectory")
        $logPath=Join-Path $tempDirectory 'diagnostic-logs/gui-startup.log'
        if(Test-Path $logPath){Write-Output ('GUI_STARTUP_LOG '+$logPath);Get-Content -LiteralPath $logPath -Raw}
        $testRoot=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
        $testPath=[IO.Path]::GetFullPath($tempDirectory).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
        $ownerPath=Join-Path $testPath '.ataraxia-test-owner'
        Assert-True ([IO.Path]::GetDirectoryName($testPath).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar) -ieq $testRoot -and [IO.Path]::GetFileName($testPath) -ceq ('ataraxia-launch-smoke-'+$ownerGuid) -and (Test-Path -LiteralPath $ownerPath -PathType Leaf) -and [IO.File]::ReadAllText($ownerPath).Trim() -ceq $ownerGuid) ("GUI integration temporary path ownership could not be proven; files were preserved: $testPath")
        $reparsePoints=@(Get-Item -LiteralPath $testPath -Force|Where-Object{($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0})
        if($reparsePoints.Count -eq 0){$reparsePoints=@(Get-ChildItem -LiteralPath $testPath -Force -Recurse -ErrorAction Stop|Where-Object{($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0})}
        Assert-True ($reparsePoints.Count -eq 0) ("GUI integration temporary path contains a reparse point; files were preserved: $testPath")
        [IO.Directory]::Delete($testPath,$true)
        Assert-True (-not (Test-Path -LiteralPath $testPath)) ("GUI integration temporary path remains after cleanup: $testPath")
        } finally { $env:ATARAXIA_ERROR_LOG_PATH=$previousErrorLogPath }
    }
}
Test-Case 'Optional GUI integration: startup process failure writes a log and exits without a dialog' {
    if([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT){return}
    $ownerGuid=[guid]::NewGuid().ToString('N');$marker='ATARAXIA-STARTUP-FAILURE-PROBE-'+$ownerGuid
    $localRoot=[Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData);if([string]::IsNullOrWhiteSpace($localRoot)){$localRoot=[IO.Path]::GetTempPath()}
    $logRoot=[IO.Path]::GetFullPath((Join-Path $localRoot 'Ataraxia/logs'));[IO.Directory]::CreateDirectory($logRoot)|Out-Null
    $before=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($file in Get-ChildItem -LiteralPath $logRoot -Filter 'gui-startup-*.log' -File){$null=$before.Add([IO.Path]::GetFullPath($file.FullName))}
    $missingConfig=Join-Path ([IO.Path]::GetTempPath()) ($marker+'.json');$missingConfigPath=$missingConfig;$process=$null;$ownedLogs=[System.Collections.Generic.List[string]]::new()
    try{
        $process=Start-Process -FilePath (Join-Path $projectRoot 'Ataraxia.exe') -ArgumentList @('-NoSplash','-ConfigPath',$missingConfigPath) -WorkingDirectory $projectRoot -PassThru
        $exited=$process.WaitForExit(15000);$process.Refresh()
        Assert-True ($exited -and $process.HasExited -and $process.ExitCode -ne 0) ("Startup failure did not exit promptly with an error code; a modal dialog may be blocking. PID=$($process.Id); LogDirectory=$logRoot")
        $matches=[System.Collections.Generic.List[string]]::new()
        foreach($file in Get-ChildItem -LiteralPath $logRoot -Filter 'gui-startup-*.log' -File){$path=[IO.Path]::GetFullPath($file.FullName);if($before.Contains($path)){continue};$contents=[IO.File]::ReadAllText($path);if($contents.Contains($marker)){$matches.Add($path);$ownedLogs.Add($path)}}
        Assert-True ($matches.Count -ge 1) ("Startup failure did not produce a recoverable log under the logs directory. Marker=$marker; LogDirectory=$logRoot")
        $diagnostic=[IO.File]::ReadAllText($matches[0])
        Assert-True ($diagnostic.Contains('Launcher process ID:') -and $diagnostic.Contains('PowerShell process ID:') -and $diagnostic.Contains('Exit code:') -and $diagnostic.Contains('Standard Error') -and $diagnostic.Contains($missingConfigPath)) 'Startup failure log omitted its process IDs, exit status, captured stderr, or synthetic failure location.'
    }finally{
        if($null -ne $process){$process.Refresh();if(-not $process.HasExited){Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue;$process.WaitForExit(5000)}}
        foreach($file in Get-ChildItem -LiteralPath $logRoot -Filter 'gui-startup-*.log' -File -ErrorAction SilentlyContinue){$path=[IO.Path]::GetFullPath($file.FullName);if(-not $before.Contains($path) -and -not $ownedLogs.Contains($path) -and [IO.File]::ReadAllText($path).Contains($marker)){$ownedLogs.Add($path)}}
        foreach($path in $ownedLogs){$item=Get-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue;if($null -eq $item){continue};Assert-True ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($path)) -ieq $logRoot -and $item.Name -like 'gui-startup-*.log' -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0 -and [IO.File]::ReadAllText($path).Contains($marker)) ("Startup failure test cleanup could not prove log ownership; file was preserved: $path");Remove-Item -LiteralPath $path -Force}
    }
}

Test-Case 'Optional GUI integration: input text stays within visible text bounds' {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { return }
    Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
    Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
    . (Join-Path $projectRoot 'scripts/GuiInputLayout.ps1')
    [xml]$view=[IO.File]::ReadAllText((Join-Path $projectRoot 'scripts/presentation/AtaraxiaWindow.xaml'))
    $window=[Windows.Markup.XamlReader]::Load([System.Xml.XmlNodeReader]::new($view))
    try {
        $window.ShowInTaskbar=$false;$window.ShowActivated=$false;$window.Opacity=0
        $window.FindName('SettingsPanel').Visibility=[Windows.Visibility]::Visible
        $window.Show()
        foreach($buttonNode in $view.SelectNodes('//*[local-name()="Button"][.//*[local-name()="Path"]]')){$name=$buttonNode.GetAttribute('Name','http://schemas.microsoft.com/winfx/2006/xaml');if([string]::IsNullOrWhiteSpace($name) -or $name -eq 'NewProject'){continue};$button=$window.FindName($name);Assert-True ([Windows.Automation.AutomationProperties]::GetName($button) -eq [string]$button.ToolTip) "Icon button $name does not expose its tooltip as the UI Automation name."}
        foreach($name in @('RuntimeConfig','TaskName','Workspace','Goal')){
            $input=$window.FindName($name)
            Assert-True ($null -ne $input) "Input control '$name' was not found in the WPF view."
            $input.Text=if($name -eq 'Goal'){"Agjpqy 日本語入力`nAgjpqy 日本語入力"}else{'Agjpqy 日本語入力'}
            $input.UpdateLayout();$input.ApplyTemplate()
            Assert-True ($input.ActualWidth -gt 0 -and $input.ActualHeight -gt 0) "Input control '$name' has no rendered size."
            $contentHost=$input.Template.FindName('PART_ContentHost',$input)
            Assert-True ($null -ne $contentHost -and $contentHost.ViewportHeight -gt 0) "Input control '$name' has no visible text viewport."
            for($index=0;$index -lt $input.Text.Length;$index++){
                if($input.Text[$index] -eq "`r" -or $input.Text[$index] -eq "`n"){continue}
                $glyph=$input.GetRectFromCharacterIndex($index)
                $visibleBottom=$input.ActualHeight-$input.Padding.Bottom-$input.BorderThickness.Bottom
                Assert-True ($glyph.Height -gt 0 -and $glyph.Top -ge 0 -and $glyph.Bottom -le $visibleBottom) "Input control '$name' clips character at index $index (top=$($glyph.Top), bottom=$($glyph.Bottom), visibleBottom=$visibleBottom)."
            }
        }
    } finally { if($null -ne $window){$window.Close()} }
}
Test-Case 'Optional GUI integration: theme changes update input and control colors' {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { return }
    Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
    . (Join-Path $projectRoot 'scripts/GuiTheme.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfThemeAdapter.ps1')
    [xml]$view=[IO.File]::ReadAllText((Join-Path $projectRoot 'scripts/presentation/AtaraxiaWindow.xaml'))
    $window=[Windows.Markup.XamlReader]::Load([System.Xml.XmlNodeReader]::new($view))
    try {
        $window.ShowInTaskbar=$false;$window.ShowActivated=$false;$window.Opacity=0
        $window.FindName('SettingsPanel').Visibility=[Windows.Visibility]::Visible;$window.Show()
        $createBrush={param($Hex)([Windows.Media.BrushConverter]::new()).ConvertFromString($Hex)}
        Set-AtaraxiaWpfThemeResources $window.Resources (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark') $createBrush
        $window.UpdateLayout();$runtimeInput=$window.FindName('RuntimeConfig');$modelInput=$window.FindName('ModelFileSelector')
        $brushColor={param($Brush)'#'+$Brush.Color.ToString().Substring(3)}
        Assert-True ((& $brushColor $runtimeInput.Background) -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark').surface -and (& $brushColor $runtimeInput.Foreground) -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark').primary_text -and (& $brushColor $modelInput.Background) -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark').surface) 'Dark theme did not apply readable surface and text colors to the main text and selection controls.'
        $darkPalette=Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark';$darkBorder=& $brushColor $runtimeInput.BorderBrush;$darkTrack=& $brushColor $window.Resources['BorderBrush']
        $lightPalette=Get-AtaraxiaThemePalette $guiThemeDefinitions 'light';Set-AtaraxiaWpfThemeResources $window.Resources $lightPalette $createBrush;$window.UpdateLayout()
        $lightBorderResource=$window.Resources['BorderBrush']
        Assert-True ((& $brushColor $runtimeInput.Background) -eq $lightPalette.surface -and (& $brushColor $runtimeInput.Foreground) -eq $lightPalette.primary_text -and (& $brushColor $runtimeInput.BorderBrush) -eq $lightPalette.border -and (& $brushColor $lightBorderResource) -eq $lightPalette.border -and [object]::ReferenceEquals($runtimeInput.BorderBrush,$lightBorderResource) -and $darkBorder -eq $darkPalette.border -and $darkTrack -eq $darkPalette.border) 'Input controls or shared component resources retained stale colors after a theme change.'
    } finally { if($null -ne $window){$window.Close()} }
}
Test-Case 'Optional GUI integration: closing a preset name input cancels without closing the owner' {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { return }
    Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
    Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
    . (Join-Path $projectRoot 'scripts/GuiConversationModel.ps1');. (Join-Path $projectRoot 'scripts/GuiDialogContracts.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfDialogAdapter.ps1')
    $owner=[Windows.Window]::new();$owner.Width=320;$owner.Height=180;$owner.ShowInTaskbar=$false;$owner.ShowActivated=$false;$owner.Opacity=0
    foreach($entry in @(@{key='SurfaceBrush';color='#FFFFFF'},@{key='BorderBrush';color='#CCCCCC'},@{key='PrimaryTextBrush';color='#111111'},@{key='AccentBrush';color='#4059C7'},@{key='AccentTextBrush';color='#FFFFFF'},@{key='IconBrush';color='#333333'})){$owner.Resources[$entry.key]=[Windows.Media.SolidColorBrush]::new([Windows.Media.ColorConverter]::ConvertFromString($entry.color))}
    $definition=Read-Json (Join-Path $projectRoot 'configs/gui-dialog-contracts.json')
    $contract=New-AtaraxiaDialogContract $definition input 'Rename preset' 'Enter a preset name.' 'Original name' 'dialog-input' 'Confirm' 'Cancel'
    $timer=[Windows.Threading.DispatcherTimer]::new();$timer.Interval=[TimeSpan]::FromMilliseconds(300);$timerObserved=[pscustomobject]@{value=$false}
    $timer.Add_Tick({$timerObserved.value=$true;$timer.Stop();$modalHandle=[IntPtr]::Zero;foreach($handle in [AtaraxiaGuiWindowProbe]::GetVisibleWindows($PID)){$candidate=[Windows.Automation.AutomationElement]::FromHandle($handle);if($candidate.Current.Name -eq 'Rename preset'){$modalHandle=$handle;break}};if($modalHandle -eq [IntPtr]::Zero){throw 'Preset name dialog did not open.'};$modalElement=[Windows.Automation.AutomationElement]::FromHandle($modalHandle);$buttonCondition=[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::Button);$buttons=$modalElement.FindAll([Windows.Automation.TreeScope]::Descendants,$buttonCondition);if($buttons.Count -eq 0 -or $buttons[0].Current.Name -ne 'Close'){throw 'Preset name dialog close icon has no accessible name.'};$invoke=$buttons[0].GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern);$invoke.Invoke()}.GetNewClosure())
    try{$owner.Show();$timer.Start();try{$result=Render-AtaraxiaWpfDialog $contract $owner}catch{throw ('TimerObserved='+$timerObserved.value+[Environment]::NewLine+$_.Exception.ToString()+[Environment]::NewLine+[string]$_.ScriptStackTrace)};Assert-True ($null -eq $result -and $owner.IsVisible) 'Closing a preset name dialog did not cancel cleanly or also closed its owner.'}
    finally{$timer.Stop();if($owner.IsVisible){$owner.Close()}}
}
Test-Case 'Optional GUI integration: model parameter spinner updates numeric inputs' {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { return }
    Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
    . (Join-Path $projectRoot 'scripts/adapters/WpfSharedPresentationAdapter.ps1');Initialize-AtaraxiaWpfTooltipDefaults
    . (Join-Path $projectRoot 'scripts/GuiPresentationPort.ps1');. (Join-Path $projectRoot 'scripts/GuiNavigationState.ps1');. (Join-Path $projectRoot 'scripts/GuiInputLayout.ps1');. (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1');. (Join-Path $projectRoot 'scripts/GuiModelParameterEditorState.ps1');. (Join-Path $projectRoot 'scripts/GuiConversationModel.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfGuiViewAdapter.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfModelParameterAdapter.ps1');. (Join-Path $projectRoot 'scripts/GuiTheme.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfThemeAdapter.ps1')
    [xml]$view=[IO.File]::ReadAllText((Join-Path $projectRoot 'scripts/presentation/AtaraxiaWindow.xaml'))
    $window=[Windows.Markup.XamlReader]::Load([System.Xml.XmlNodeReader]::new($view))
    try {
        $window.ShowInTaskbar=$false;$window.ShowActivated=$false;$window.Opacity=0
        $window.FindName('SettingsPanel').Visibility=[Windows.Visibility]::Visible;$window.Show()
        $panel=$window.FindName('ParameterPanel');$state=New-AtaraxiaModelParameterEditorState;$saveCalls=[pscustomobject]@{count=0};$save={$saveCalls.count++}.GetNewClosure();$handlers=New-AtaraxiaModelParameterEditorHandlers $state $save
        $port=New-AtaraxiaWpfGuiViewPort @{parameter_panel=$panel;dispatcher=$window.Dispatcher} @{} {param($Text)} ${function:Get-AtaraxiaGuiInputHeight}
        $values=[pscustomobject]@{max_tokens=1024;temperature=0.70;top_p=0.90;top_k=40;presence_penalty=0.0;frequency_penalty=0.0;repetition_penalty=1.0;seed=-1;stop=@()}
        $controls=New-AtaraxiaWpfModelParameterControls $panel @(Get-AtaraxiaModelParameterDefinitions) $values $port $window {param($Key)$Key} $handlers.on_dirty $handlers.on_save ${function:Get-AtaraxiaModelParameterInputResult} ${function:Get-AtaraxiaModelParameterStepValue}
        $panel.UpdateLayout()
        $createBrush={param($Hex)([Windows.Media.BrushConverter]::new()).ConvertFromString($Hex)}
        Set-AtaraxiaWpfThemeResources $window.Resources (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark') $createBrush;$panel.UpdateLayout()
        $stopInput=$controls.stop;$darkPalette=Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark'
        $brushColor={param($Brush)'#'+$Brush.Color.ToString().Substring(3)}
        Assert-True ((& $brushColor $stopInput.Background) -eq $darkPalette.surface -and (& $brushColor $stopInput.Foreground) -eq $darkPalette.primary_text -and (& $brushColor $stopInput.BorderBrush) -eq $darkPalette.border) 'Stop parameter input colors do not match the active dark palette.'
        Set-AtaraxiaWpfThemeResources $window.Resources (Get-AtaraxiaThemePalette $guiThemeDefinitions 'light') $createBrush;$panel.UpdateLayout();$lightPalette=Get-AtaraxiaThemePalette $guiThemeDefinitions 'light'
        Assert-True ((& $brushColor $stopInput.Background) -eq $lightPalette.surface -and (& $brushColor $stopInput.Foreground) -eq $lightPalette.primary_text -and (& $brushColor $stopInput.BorderBrush) -eq $lightPalette.border) 'Stop parameter input did not follow a later theme switch.'
        $temperature=$controls.temperature;$temperatureSlider=$temperature.Tag;$temperatureUp=$temperatureSlider.Tag.increase_button;$temperatureDown=$temperatureSlider.Tag.decrease_button
        Assert-True ([Windows.Automation.AutomationProperties]::GetName($temperatureUp) -eq [string]$temperatureUp.ToolTip -and [Windows.Automation.AutomationProperties]::GetName($temperatureDown) -eq [string]$temperatureDown.ToolTip) 'Model parameter spinner icons do not expose their localized tooltip as the UI Automation name.'
        $numericPanel=$panel.Children[0];$stopBlock=$panel.Children[1]
        Assert-True ($panel.Children.Count -eq 2 -and $numericPanel.Children.Count -eq 9 -and $stopBlock.Children.Count -eq 2 -and $stopBlock.Children[0].Children[0] -is [Windows.Controls.TextBlock]) 'Numeric controls and stop strings do not use separate groups with labels.'
        foreach($definition in Get-AtaraxiaModelParameterDefinitions){$label=if($definition.key -eq 'stop'){$stopBlock.Children[0].Children[0]}else{$row=@($numericPanel.Children|Where-Object{$_.Children[0].Children[0].Text -eq $definition.label_key})[0];$row.Children[0].Children[0]};Assert-True ($label.ToolTip -eq $definition.help_key -and [Windows.Controls.ToolTipService]::GetPlacement($label) -eq [Windows.Controls.Primitives.PlacementMode]::Right -and [Windows.Controls.ToolTipService]::GetHorizontalOffset($label) -eq 10 -and [Windows.Controls.ToolTipService]::GetInitialShowDelay($label) -eq 0 -and [Windows.Controls.ToolTipService]::GetBetweenShowDelay($label) -eq 0) "Parameter $($definition.key) tooltip does not appear immediately beside its label without overlapping it."}
        Assert-True ($temperatureUp -is [Windows.Controls.Button] -and $temperatureDown -is [Windows.Controls.Button]) 'Numeric parameter input does not expose up and down buttons.'
        Assert-True ($temperatureSlider.SmallChange -eq 0.1 -and $temperatureSlider.LargeChange -eq 0.1 -and $temperatureSlider.IsSnapToTickEnabled) 'Temperature slider is not configured for coarse 0.1 steps.'
        $contextSlider=$controls.context_size.Tag;Assert-True ($contextSlider.SmallChange -eq 256 -and $contextSlider.LargeChange -eq 256 -and $contextSlider.IsSnapToTickEnabled) 'Context-size slider is not configured for 256-token steps.'
        $seedInput=$controls.seed;Assert-True ($seedInput.Tag.definition.key -eq 'seed' -and $null -eq $seedInput.Tag.increase_button.Tag.slider -and $seedInput.MinWidth -ge 100 -and $seedInput.Width -ge 100) 'Seed should have no slider and its input must fit the full signed 32-bit value.'
        foreach($key in @('max_tokens','temperature','top_p','top_k','presence_penalty','frequency_penalty','repetition_penalty','seed')){$parameterInput=$controls[$key];$numericHost=$parameterInput.Parent;$controlHost=$numericHost.Parent;if($key -eq 'seed'){$row=$numericHost.Parent;Assert-True ($numericHost -is [Windows.Controls.Grid] -and $numericHost.HorizontalAlignment -eq [Windows.HorizontalAlignment]::Right -and $row -is [Windows.Controls.Grid] -and $row.Children -contains $numericHost) "Seed input is not placed directly in its row without the unused slider/numeric split."}else{Assert-True ($numericHost -is [Windows.Controls.Grid] -and $numericHost.HorizontalAlignment -eq [Windows.HorizontalAlignment]::Right -and [Windows.Controls.Grid]::GetColumn($numericHost) -eq 1 -and $controlHost -is [Windows.Controls.Grid] -and $controlHost.ColumnDefinitions[1].Width.IsAbsolute) "Numeric input '$key' is not positioned by the shared right-aligned grid region."}}
        $seedInput.Text='2147483647';Assert-True ($seedInput.Text -eq '2147483647') 'Seed input did not retain its maximum value.'
        $seedInput.Tag.increase_button.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent));Assert-True ($seedInput.Text -eq '2147483647') 'Seed increment exceeded its maximum.'
        $temperatureUp.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent))
        Assert-True ($temperature.Text -eq '0.71' -and [math]::Abs($temperatureSlider.Value-0.71) -lt 0.000001 -and $state.dirty) 'Temperature spinner did not increase by 0.01 and synchronize the slider.'
        $temperatureDown.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent))
        Assert-True ($temperature.Text -eq '0.70' -and [math]::Abs($temperatureSlider.Value-0.70) -lt 0.000001) 'Temperature spinner did not decrease by 0.01.'
        $temperature.Text='0.73';Assert-True ([math]::Abs($temperatureSlider.Value-0.73) -lt 0.000001) 'Direct numeric entry was rounded to the coarse slider step.'
        $topK=$controls.top_k;$topK.Tag.Tag.increase_button.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent))
        Assert-True ($topK.Text -eq '41') 'Integer parameter spinner did not increase by one.'
        $temperatureSlider.Value=$temperatureSlider.Maximum;$temperatureSlider.Tag.input.Text=([double]$temperatureSlider.Value).ToString('0.00',[Globalization.CultureInfo]::InvariantCulture)
        $temperatureUp.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent))
        Assert-True ($temperatureSlider.Value -eq $temperatureSlider.Maximum -and $temperature.Text -eq '2.00') 'Spinner crossed the configured maximum or failed to normalize the displayed value.'
    } finally { if($null -ne $window){$window.Close()} }
}

