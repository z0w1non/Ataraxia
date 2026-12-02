[CmdletBinding()]
param([switch]$GuiIntegration)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$guiThemeDefinitions=Get-Content -LiteralPath (Join-Path $projectRoot 'configs/gui-themes.json') -Raw -Encoding UTF8|ConvertFrom-Json
$previousUserDataDirectory=$env:ATARAXIA_USER_DATA_DIRECTORY
$testUserDataDirectory=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-test-user-data-'+[guid]::NewGuid().ToString('N'))
$env:ATARAXIA_USER_DATA_DIRECTORY=$testUserDataDirectory
$passed = 0
$failed = 0

function Assert-True([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
function Test-Case([string]$Name, [scriptblock]$Body) {
    try { & $Body; $script:passed++; Write-Output "PASS: $Name" }
    catch { $script:failed++; Write-Output "FAIL: $Name - $($_.Exception.Message)" }
}
function Read-Json([string]$Path) {
    Assert-True (Test-Path -LiteralPath $Path -PathType Leaf) "Missing file: $Path"
    return Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | ConvertFrom-Json
}

Test-Case 'Ataraxia default project is configured without a retired domain assumption' {
    $config=Read-Json (Join-Path $projectRoot 'configs/config.example.json')
    $modelConfig=Read-Json (Join-Path $projectRoot 'configs/koboldcpp-settings.json')
    Assert-True ($config.project_name -eq 'Ataraxia') 'Default project name is not Ataraxia.'
    $spec=Get-Content -LiteralPath (Join-Path $projectRoot 'docs/SPECIFICATION.md') -Raw -Encoding UTF8
    Assert-True ($spec -match '本書では規定しない' -and $spec -notmatch '特定のドメインに限定しない') 'The retired domain assumption remains in the specification.'
}

Test-Case 'Model discovery uses an injectable filesystem adapter and skips reparse points' {
    . (Join-Path $projectRoot 'scripts/adapters/ModelFileSystemAdapter.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-model-files-'+[guid]::NewGuid().ToString('N'))
    $nested=Join-Path $root 'nested'
    New-Item -ItemType Directory -Path $nested -Force|Out-Null
    try {
        [IO.File]::WriteAllText((Join-Path $root 'z.GGUF'),'')
        [IO.File]::WriteAllText((Join-Path $root 'ignore.txt'),'')
        [IO.File]::WriteAllText((Join-Path $nested 'a.gguf'),'')
        $calls=[System.Collections.Generic.List[string]]::new()
        $list={param($Path)$calls.Add($Path);@(Get-ChildItem -LiteralPath $Path -Force -ErrorAction Stop)}.GetNewClosure()
        $models=@(Get-AtaraxiaModelFiles $root (New-AtaraxiaModelFileSystemDependencies $list))
        Assert-True ($models.Count -eq 2 -and $models[0].name -eq ('nested'+[IO.Path]::DirectorySeparatorChar+'a.gguf') -and $models[1].name -eq 'z.GGUF') 'Model adapter did not return sorted, nested GGUF paths.'
        Assert-True ($calls.Count -eq 2) 'Model adapter did not enumerate each directory through its injected dependency.'
    } finally { Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue }
}

Test-Case 'Novel specific entry points and roles are removed' {
    $scripts=Join-Path $projectRoot 'scripts'
    Assert-True (-not (Test-Path -LiteralPath (Join-Path $scripts 'Invoke-NovelWriter.ps1'))) 'NovelWriter CLI remains.'
    Assert-True (-not (Test-Path -LiteralPath (Join-Path $scripts 'Start-NovelWriterGui.ps1'))) 'NovelWriter GUI remains.'
    Assert-True (@(Get-ChildItem -LiteralPath $scripts -Filter 'NovelWriter*.ps1' -File).Count -eq 0) 'NovelWriter-specific modules remain.'
    Assert-True (Test-Path -LiteralPath (Join-Path $scripts 'Invoke-Agent.ps1') -PathType Leaf) 'Generic CLI is missing.'
    Assert-True (Test-Path -LiteralPath (Join-Path $scripts 'Start-AtaraxiaGui.ps1') -PathType Leaf) 'Generic GUI is missing.'
    Assert-True ((Test-Path -LiteralPath (Join-Path $projectRoot 'Ataraxia.exe') -PathType Leaf) -and (Test-Path -LiteralPath (Join-Path $projectRoot 'assets/branding/ataraxia-app-icon.ico') -PathType Leaf) -and (Test-Path -LiteralPath (Join-Path $projectRoot 'assets/splash/ataraxia-project-cover.png') -PathType Leaf) -and (Test-Path -LiteralPath (Join-Path $projectRoot 'launcher/AtaraxiaLauncher.cs') -PathType Leaf) -and (Test-Path -LiteralPath (Join-Path $projectRoot 'tools/Build-Ataraxia.ps1') -PathType Leaf) -and (Test-Path -LiteralPath (Join-Path $projectRoot 'assets/branding/ataraxia-app-icon.png') -PathType Leaf)) 'Standalone GUI launcher, splash cover, icon, source, or build script is missing.'
    $launcherSource=Get-Content -LiteralPath (Join-Path $projectRoot 'launcher/AtaraxiaLauncher.cs') -Raw -Encoding UTF8
    Assert-True ($launcherSource -match 'Start-AtaraxiaGui\.ps1' -and $launcherSource -match 'FindPowerShell\(' -and $launcherSource -match 'foreach \(string arg in args\)' -and $launcherSource -match 'QuoteArgument\(arg\)') 'GUI launcher does not locate PowerShell and forward command-line options safely.'
    Assert-True ($launcherSource -match 'CreateErrorLogPath\(' -and $launcherSource -match 'WriteErrorLog\(' -and $launcherSource -match 'StandardOutput' -and $launcherSource -match 'StandardError' -and $launcherSource -match 'LocalApplicationData' -and $launcherSource -notmatch 'ShowErrorDialog|MessageBox\.Show') 'GUI launcher does not persist startup failures without opening an error dialog.'
    $buildCommand=Get-Content -LiteralPath (Join-Path $projectRoot 'tools/Build-Ataraxia.ps1') -Raw -Encoding UTF8
    Assert-True ($buildCommand -match 'ataraxia-app-icon\.ico' -and $buildCommand -match '/win32icon:') 'Launcher build command does not embed the project lettermark icon.'
}

if ($GuiIntegration) {
Test-Case 'Optional GUI integration: repeated launch reuses the window for the same config' {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { return }
    $tempDirectory=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-launch-smoke-'+[Guid]::NewGuid().ToString('N'))
    $previousErrorLogPath=$env:ATARAXIA_ERROR_LOG_PATH
    New-Item -ItemType Directory -Path $tempDirectory -Force|Out-Null
    $launcher=$null;$secondLauncher=$null;$childIds=@();$secondChildIds=@()
    try {
        $config=Read-Json (Join-Path $projectRoot 'configs/config.example.json')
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
        $settingsNameCondition=[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::NameProperty,'設定')
        $settingsButton=$mainElement.FindFirst([Windows.Automation.TreeScope]::Descendants,$settingsNameCondition)
        Assert-True ($null -ne $settingsButton) 'Settings toggle was not exposed to UI Automation.'
        $settingsButton.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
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
        foreach($childId in $secondChildIds){Stop-Process -Id $childId -Force -ErrorAction SilentlyContinue}
        if($null -ne $secondLauncher){Stop-Process -Id $secondLauncher.Id -Force -ErrorAction SilentlyContinue}
        foreach($childId in $childIds){Stop-Process -Id $childId -Force -ErrorAction SilentlyContinue}
        if($null -ne $launcher){Stop-Process -Id $launcher.Id -Force -ErrorAction SilentlyContinue}
        $logPath=Join-Path $tempDirectory 'diagnostic-logs/gui-startup.log'
        if(Test-Path $logPath){Write-Output ('GUI_STARTUP_LOG '+$logPath);Get-Content -LiteralPath $logPath -Raw}
        Remove-Item -LiteralPath $tempDirectory -Recurse -Force -ErrorAction SilentlyContinue
        $env:ATARAXIA_ERROR_LOG_PATH=$previousErrorLogPath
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
        $darkBorder=$runtimeInput.BorderBrush.Color.ToString();$darkTrack=$window.Resources['BorderBrush'].Color.ToString()
        Set-AtaraxiaWpfThemeResources $window.Resources (Get-AtaraxiaThemePalette $guiThemeDefinitions 'light') $createBrush;$window.UpdateLayout()
        Assert-True ((& $brushColor $runtimeInput.Background) -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'light').surface -and (& $brushColor $runtimeInput.Foreground) -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'light').primary_text -and $darkBorder -ne $runtimeInput.BorderBrush.Color.ToString() -and $darkTrack -ne $window.Resources['BorderBrush'].Color.ToString()) 'Input controls or shared component resources retained stale colors after a theme change.'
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
    . (Join-Path $projectRoot 'scripts/GuiPresentationPort.ps1');. (Join-Path $projectRoot 'scripts/GuiInputLayout.ps1');. (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1');. (Join-Path $projectRoot 'scripts/GuiModelParameterEditorState.ps1');. (Join-Path $projectRoot 'scripts/GuiConversationModel.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfGuiViewAdapter.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfModelParameterAdapter.ps1');. (Join-Path $projectRoot 'scripts/GuiTheme.ps1');. (Join-Path $projectRoot 'scripts/adapters/WpfThemeAdapter.ps1')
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
        Assert-True ($panel.Children.Count -eq 10 -and @($panel.Children|Where-Object{$_.Children[0].Children.Count -eq 1 -and $_.Children[0].Children[0] -is [Windows.Controls.TextBlock]}).Count -eq 10) 'Model parameter help buttons should be removed and labels should remain.'
        foreach($definition in Get-AtaraxiaModelParameterDefinitions){$row=@($panel.Children|Where-Object{$_.Children[0].Children[0].Text -eq $definition.label_key})[0];$label=$row.Children[0].Children[0];Assert-True ($null -ne $row -and $label.ToolTip -eq $definition.help_key -and [Windows.Controls.ToolTipService]::GetPlacement($label) -eq [Windows.Controls.Primitives.PlacementMode]::Mouse -and [Windows.Controls.ToolTipService]::GetInitialShowDelay($label) -eq 300) "Parameter $($definition.key) does not show its localized label and help at the mouse position."}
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
}

Test-Case 'PowerShell scripts parse' {
    foreach ($file in Get-ChildItem -LiteralPath (Join-Path $projectRoot 'scripts') -Filter '*.ps1' -File) {
        $bytes=[IO.File]::ReadAllBytes($file.FullName)
        Assert-True ($bytes.Length -ge 3 -and $bytes[0] -eq 239 -and $bytes[1] -eq 187 -and $bytes[2] -eq 191) "$($file.Name) must use UTF-8 with BOM for Windows PowerShell compatibility."
        $tokens=$null; $errors=$null
        [Management.Automation.Language.Parser]::ParseFile($file.FullName,[ref]$tokens,[ref]$errors) | Out-Null
        Assert-True ($errors.Count -eq 0) "PowerShell parse error in $($file.Name): $($errors -join '; ')"
    }
}

Test-Case 'Generic role contracts and new task template' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'RoleContracts.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $executorOutput=$contracts.schemas.agent_executor_output
    $retainingOperation=$executorOutput.properties.file_changes.items.properties.operations.items.anyOf[0]
    $editingOperation=$executorOutput.properties.file_changes.items.properties.operations.items.anyOf[1]
    Assert-True ($retainingOperation.properties.count.minimum -eq 1 -and $retainingOperation.properties.lines.maxItems -eq 0 -and $editingOperation.properties.count.enum[0] -eq 0 -and $editingOperation.properties.lines.minItems -eq 1) 'Executor diff schema allows invalid retain or insert/delete operation fields.'
    $template=Agent-NewTaskTemplate 'test' $contracts | ConvertTo-Json -Depth 40 | ConvertFrom-Json
    Assert-True ($template.workflow.stages[0].id -eq 'Core' -and $template.workflow.stages.Count -eq 1 -and $template.roles.id -contains 'reporter') 'New tasks do not begin with workflow design by the core role.'
    $impactRole=@($template.roles|Where-Object{$_.id -ceq 'impact_reviewer'})[0];$impactPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/impact_reviewer.json')
    Assert-True ($impactRole.purpose -match 'before the executor creates.*file' -and $impactRole.purpose -match 'not the created artifact' -and $impactPrompt.content -match 'Assess the proposed change before the executor creates') 'Impact reviewer catalog and prompt do not define pre-artifact responsibility for Core selection and role execution.'
    $securityRole=@($template.roles|Where-Object{$_.id -ceq 'security_reviewer'})[0];$securityPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/security_reviewer.json')
    $securityFindingSchema=$contracts.schemas.agent_security_reviewer_output.properties.findings.items
    $securityActionSchema=$contracts.schemas.agent_security_reviewer_output.properties.required_actions.items
    $securityOutputSchema=$contracts.schemas.agent_security_reviewer_output
    Assert-True ($securityFindingSchema.type -eq 'object' -and $securityFindingSchema.required -contains 'status' -and $securityFindingSchema.required -contains 'statement' -and $securityFindingSchema.required -contains 'evidence_quote' -and $securityFindingSchema.required -contains 'condition' -and $securityFindingSchema.required -contains 'likelihood_quote' -and $securityFindingSchema.properties.status.enum -contains 'observed' -and $securityFindingSchema.properties.status.enum -contains 'conditional' -and $securityFindingSchema.additionalProperties -eq $false) 'Security findings must distinguish observed from conditional claims and carry verbatim evidence, conditions, and likelihood support.'
    Assert-True ($securityActionSchema.type -eq 'object' -and $securityActionSchema.required -contains 'action_type' -and $securityActionSchema.required -contains 'action' -and $securityActionSchema.properties.action_type.enum -contains 'verify' -and $securityActionSchema.properties.action_type.enum -contains 'mitigate' -and $securityActionSchema.additionalProperties -eq $false) 'Security actions must structurally distinguish verification of uncertain conditions from mitigation of observed findings.'
    Assert-True ($securityOutputSchema.properties.findings.maxItems -eq 5 -and $securityFindingSchema.properties.statement.maxLength -le 300 -and $securityFindingSchema.properties.evidence_quote.maxLength -le 400 -and $securityFindingSchema.properties.condition.maxLength -le 400 -and $securityFindingSchema.properties.likelihood_quote.maxLength -le 300 -and $securityOutputSchema.properties.required_actions.maxItems -eq 5 -and $securityActionSchema.properties.action.maxLength -le 400 -and $securityOutputSchema.properties.role_text.maxLength -le 500 -and $securityOutputSchema.properties.result.maxLength -le 500) 'Security review outputs must bound findings, actions, and field lengths to limit repetitive generation.'
    Assert-True ($securityRole.purpose -match 'after `executor`.*audit the applied change' -and $securityRole.purpose -match 'before `executor` only.*proposed change' -and $securityPrompt.content -match 'audit applied changes after Executor unless the user explicitly requests a pre-implementation audit') 'Security review timing does not distinguish auditing an applied change from explicitly auditing a proposal before execution.'
    Assert-True ($securityRole.purpose -match 'Assess requested security, privacy, or data-protection risks' -and $securityPrompt.content -match 'verbatim from supplied task data' -and $securityPrompt.content -match 'Unknown is not missing' -and $securityPrompt.content -match 'conditional findings alone cannot justify') 'Security role catalog and prompt do not support evidence-bounded analysis of implicit threats and abuse paths.'
    $stageWithoutTransitions=Agent-NewTaskTemplate 'implicit-transition' $contracts;$stageWithoutTransitions.goal='Validate an implicit default transition.';$stageWithoutTransitions.working_directory='.';$stageWithoutTransitions.workflow.stages=@([pscustomobject][ordered]@{id='Core';role='core';allowed_next_stages=@('Core');default_next='Core'});Agent-ValidateTask $stageWithoutTransitions
    $misordered=Agent-NewTaskTemplate 'core-order' $contracts;$misordered.goal='Keep Core first.';$misordered.working_directory='.';$misordered.workflow.stages=@([pscustomobject]@{id='Plan';role='planner';allowed_next_stages=@('Complete');default_next='Complete';transitions=@(@{next='Complete'})},[pscustomobject]@{id='Core';role='core';allowed_next_stages=@('Plan');default_next='Plan';transitions=@(@{next='Plan'})});$null=Agent-EnsureCoreWorkflow $misordered $contracts
    Assert-True ($misordered.workflow.stages[0].id -eq 'Core') 'Task stage array order did not make Core the initial stage.'
    Assert-True ($template.roles.id -contains 'core' -and $template.roles.id -contains 'planner' -and $template.roles.id -contains 'executor' -and $template.roles.id -contains 'reviewer' -and $template.roles.id -contains 'router') 'Default workflow is domain-specific or incomplete.'
    Assert-True ($template.roles.id -contains 'impact_reviewer' -and @($template.workflow.stages|Where-Object{$_.id -eq 'Core' -and $_.role -eq 'core'}).Count -eq 1) 'Core workflow design or the impact review role is missing.'
    $corePrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/core.json');$plannerPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/planner.json')
    $coreSchemaRequest=Agent-GetSchema 'core' @($template.roles|Where-Object{$_.id -eq 'core'})[0]
    Assert-True ($coreSchemaRequest.type -eq 'json_schema' -and $coreSchemaRequest.json_schema.strict -eq $true -and $coreSchemaRequest.json_schema.schema.required -contains 'workflow' -and $null -eq $coreSchemaRequest.json_schema.schema.properties.role_text.PSObject.Properties['pattern'] -and $null -eq $coreSchemaRequest.json_schema.schema.properties.role_text.PSObject.Properties['minLength'] -and $template.roles[0].output_schema.properties.role_text.pattern -eq '\S') 'KoboldCpp structured generation schema is not strict, grammar-compatible, and separately protected by full local validation.'
    Assert-True ($corePrompt.content -match 'You do not create the task.s action plan' -and $corePrompt.content -match 'planner role owns' -and $plannerPrompt.content -match 'You do not choose or reorder workflow roles' -and $plannerPrompt.content -match 'ordered set of practical actions') 'Core and planner responsibilities are not clearly separated.'
    Assert-True ($corePrompt.content -match 'workflow\.roles' -and $corePrompt.content -match 'order determines execution order' -and $corePrompt.content -match 'Every response must include a non-empty string field `result`' -and $corePrompt.content -match 'Every response must include the top-level `workflow` object' -and $corePrompt.content -match 'at least one work role') 'Core prompt does not require a workflow with at least one role in every response.'
    $workflowRunner=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    $workflowHintSchemas=@($contracts.schemas.PSObject.Properties|Where-Object{$null -ne $_.Value.properties.PSObject.Properties['required_workflow_roles']}|ForEach-Object{$_.Name})
    Assert-True ($contracts.schemas.agent_core_input.required -contains 'required_workflow_roles' -and $contracts.schemas.agent_core_input.properties.required_workflow_roles.type -eq 'array' -and ($workflowHintSchemas -join ',') -ceq 'agent_core_input' -and $corePrompt.content.Contains('When `required_workflow_roles` is non-empty') -and $corePrompt.content.Contains('Use exactly those roles in exactly that order') -and $workflowRunner -match 'NotePropertyName required_workflow_roles -NotePropertyValue \$requiredWorkflowRoles') 'The mechanically inferred role-order hint must be part of the Core input contract only.'
    Assert-True ($corePrompt.content -match 'system_prompt' -and $corePrompt.content -match 'Never invent a role' -and $corePrompt.content -match 'Repeat a role only when the user explicitly requests separate passes with distinct work') 'Core prompt does not constrain role selection or describe role catalog entries.'
    Assert-True ($corePrompt.content -match 'repeat a role only when the user explicitly requests separate passes with distinct work' -and $corePrompt.content -match 'explicitly requests a workspace file, plan document, report, or other artifact, include `executor`') 'Core prompt does not prevent duplicate roles for one responsibility or distinguish a requested artifact from a structured role result.'
    Assert-True ($corePrompt.content -match 'role that changes an artifact is its producer' -and $corePrompt.content -match 'every role asked to review, audit, or verify the resulting changed artifact is a consumer and follows `executor`' -and $corePrompt.content -match 'An `impact_reviewer` assessment evaluates the proposed change before an artifact is written' -and $corePrompt.content -match 'Do not move `impact_reviewer` after `executor` just because the executor creates a plan document') 'Core prompt does not distinguish pre-change impact assessment from downstream review of a produced artifact.'
    Assert-True ($corePrompt.content -match 'Mandatory dependency order' -and $corePrompt.content -match 'planner -> impact_reviewer -> executor -> security_reviewer -> verifier' -and $corePrompt.content -match 'Do not move `impact_reviewer` after `executor`') 'Core prompt does not prioritize explicit pre-change impact dependencies over artifact-production order.'
    Assert-True ($corePrompt.content -match 'privacy/data protection audit.*uses the security_reviewer') 'Core prompt does not map privacy and data-protection audits to the security role.'
    Assert-True ($corePrompt.content -match 'minimum sufficient' -and $corePrompt.content -match 'acceptance criteria' -and $corePrompt.content -match 'Each selected role must contribute' -and $corePrompt.content -match 'Use prior results as evidence' -and $corePrompt.content -match 'Do not claim completion without evidence' -and $corePrompt.content -match 'A direct question requires exactly one work role' -and $corePrompt.content -match 'include `executor` before any `reviewer` or `verifier`' -and $corePrompt.content -match 'When the user explicitly requests verification of a file change.*include `verifier` after `executor`') 'Core prompt does not connect role selection to task success, stage dependencies, and evidence-backed reporting.'
    Assert-True ($corePrompt.content -match 'confusing, unclear, misleading, incomplete, or hard-to-follow parts of a specific supplied document' -and $corePrompt.content -match 'review request.*even if they do not say "review"') 'Core prompt does not recognize non-literal review requests about confusing or incomplete supplied materials.'
    Assert-True ($corePrompt.content -match 'Do not add `impact_reviewer` only to compare general approaches or explain user-visible tradeoffs') 'Core prompt does not keep general comparisons in the information role when no concrete change is being assessed.'
    Assert-True ($corePrompt.content -match 'every requested deliverable, constraint, evidence requirement, and dependency' -and $corePrompt.content -match 'number of internal steps or measurable completion criteria alone does not request a plan' -and $corePrompt.content -match 'prerequisite is unavailable') 'Core prompt does not preserve requested deliverables and prerequisites while avoiding an unrequested plan for internal steps.'
    Assert-True ($corePrompt.content -match 'impact_reviewer.*compatibility, data, dependency, interface, user-visible, and operational impacts' -and $corePrompt.content -match 'improver.*existing reviewer findings' -and $corePrompt.content -match 'Do not treat `improver` as a substitute for `executor`') 'Core prompt does not define when impact_reviewer and improver contribute or how they relate to execution.'
    Assert-True ($corePrompt.content -match 'one requested outcome normally uses one work role' -and $corePrompt.content -match 'number of internal steps or measurable completion criteria alone does not request a plan' -and $corePrompt.content -match 'generic prephase' -and $corePrompt.content -match 'potential attacker paths' -and $corePrompt.content -match 'compare examples or outcomes against stated requirements') 'Core prompt does not separate user-requested outcomes from internal work or map implicit review, threat, and verification intents to minimum sufficient roles.'
    $executorPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/executor.json')
    $executorInputSchema=$contracts.schemas.agent_executor_input
    Assert-True ($executorPrompt.content -match 'explicitly requested artifact language as binding' -and $executorPrompt.content -match 'shortest complete content' -and $executorPrompt.content -match 'preserve exact required headings' -and $executorInputSchema.required -contains 'required_artifact_headings' -and $executorInputSchema.properties.required_artifact_headings.items.type -eq 'string' -and $executorInputSchema.required -contains 'required_artifact_paths' -and $executorPrompt.content -match 'required_artifact_paths' -and $executorInputSchema.required -contains 'required_artifact_max_lines' -and $executorInputSchema.properties.required_artifact_max_lines.type -eq 'integer' -and $executorInputSchema.properties.required_artifact_max_lines.minimum -eq 0 -and $executorPrompt.content -match 'required_artifact_max_lines' -and $executorPrompt.content -match 'zero means no line limit') 'Executor prompt and input contract do not carry explicit artifact heading, path, and line-limit requirements.'
    $verifierPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/verifier.json')
    $reporterPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/reporter.json')
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    Assert-True ($verifierPrompt.content -match 'inspect the actual contents of every changed file' -and $verifierPrompt.content -match 'one evidence item for each criterion' -and $verifierPrompt.content -match 'A heading mentioned in the task is not evidence' -and $verifierPrompt.content -match 'exact requested path in at least one evidence item for that artifact' -and $verifierPrompt.content -match 'Every explicitly requested heading must also appear in criterion-specific evidence' -and $verifierPrompt.content -match 'explicitly labeled as a recommendation' -and $verifierPrompt.content -match 'unverified' -and $verifierPrompt.content -match 'current system behavior') 'Verifier prompt does not require direct criterion checks and distinguish evidence from recommendations and unsupported current-state claims.'
    $securityPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/security_reviewer.json')
    Assert-True ($securityPrompt.content -match 'current file contents' -and $securityPrompt.content -match 'executor phase_data.file_changes' -and $securityPrompt.content -match 'Do not report that no changes were made when file_changes is non-empty' -and $securityPrompt.content -match 'evidence_quote' -and $securityPrompt.content -match 'status.*observed' -and $securityPrompt.content -match 'status.*conditional' -and $securityPrompt.content -match 'Absence of evidence is not evidence of absence' -and $securityPrompt.content -match 'Do not give a conditional risk a likelihood or probability unless supplied evidence supports it' -and $securityPrompt.content -match 'Conditional findings alone cannot justify' -and $securityPrompt.content -match 'Every required_action is an object with action_type and action' -and $securityPrompt.content -match 'Use action_type=verify' -and $securityPrompt.content -match 'For every material unknown in the supplied evidence' -and $securityPrompt.content -match 'including authorization and process permissions' -and $securityPrompt.content -match 'access to files that remain inside the root is not traversal impact' -and $securityPrompt.content -match 'verify route reachability and process filesystem permissions' -and $securityPrompt.content -match 'at most five concise findings and five actions' -and $securityPrompt.content -match 'Keep each string short and factual') 'Security reviewer prompt does not inspect applied changes, cite evidence per finding, bound output size, distinguish observed and conditional risks, cap conditional-risk severity, separate verification from mitigation, cover material unknowns, and scope path traversal impact.'
    Assert-True ($reporterPrompt.content -match 'explicitly requested security audit or review' -and $reporterPrompt.content -match 'risk level' -and $e2e -match 'security review risk level' -and $e2e -match '\$riskLabel') 'Reporter and live E2E do not carry an explicitly requested security review result into the final answer.'
    Assert-True ($reporterPrompt.content -match 'blanket phrases' -and $reporterPrompt.content -match 'structural validation' -and $reporterPrompt.content -match 'criterion-specific' -and $reporterPrompt.content -match 'Do not claim that the whole task or all requirements are complete' -and $reporterPrompt.content -match 'smallest useful evidence') 'Reporter may overstate structural verification or flood the final answer with a workflow evidence dump.'
    Assert-True ($reporterPrompt.content -match 'Do not add concrete attack commands, payloads, or exploit examples' -and $reporterPrompt.content -match 'unless the user requested examples or the supplied evidence contains them') 'Reporter may add executable security examples that are unsupported by the supplied evidence.'
    Assert-True ($e2e -match 'Assert-AgentReporterVerificationScope \$reporter\.result \$state' -and $e2e -match 'The final response must include the Security Reviewer risk level and one evidence-backed finding' -and $e2e -match '\$answer -notmatch.*根拠\|所見') 'The live workflow E2E does not enforce evidence-bounded reporting of the Security Reviewer result in every complex scenario.'
    Assert-True ($corePrompt.content -match 'script appends it' -and $corePrompt.content -match 'Each `roles` item must contain only `role` and `display_name`' -and $corePrompt.content -notmatch '"role": "reporter"' -and $contracts.schemas.agent_core_output.properties.workflow.properties.PSObject.Properties.Name -notcontains 'stages') 'Core prompt includes reporter/redundant fields or does not delegate reporter insertion to the script.'
    $legacy=Agent-NewTaskTemplate 'legacy' $contracts;$legacy.goal='Legacy workflow migration.';$legacy.working_directory='.';$legacy.roles=@($legacy.roles|Where-Object{$_.id -ne 'core'});$legacy.workflow.initial_stage='Plan';$oldRoute=[pscustomobject]@{id='Route';role='router';result_key='routing';dynamic_transition_field='next_stage';route_options_from_previous=$true;transitions=@()};$legacy.workflow.stages=@([pscustomobject]@{id='Plan';role='planner';result_key='plan';allowed_next_stages=@('Complete');default_next='Route';transitions=@(@{next='Route'})},$oldRoute)
    $migrated=Agent-EnsureCoreWorkflow $legacy $contracts;Agent-ValidateTask $legacy
    Assert-True ($migrated -and $legacy.workflow.stages[0].id -eq 'Core' -and $legacy.roles.id -contains 'core' -and $null -eq $legacy.workflow.PSObject.Properties['initial_stage']) 'An existing task was not updated to invoke core before its next request.'
}

Test-Case 'Core schema uses ordered roles without redundant fields and every role output has a common result' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $workflowSchema=$contracts.schemas.agent_core_output.properties.workflow
    $rolesSchema=$workflowSchema.properties.roles.items
    $roleEnum=Get-StructuredProperty $rolesSchema.properties.role 'enum'
    Assert-True ($workflowSchema.properties.PSObject.Properties.Name -contains 'roles' -and $workflowSchema.properties.PSObject.Properties.Name -notcontains 'stages' -and $rolesSchema.properties.PSObject.Properties.Name -notcontains 'id' -and $rolesSchema.PSObject.Properties.Name -notcontains 'maxItems' -and $rolesSchema.additionalProperties -eq $false -and @($rolesSchema.required|Where-Object{$_ -in @('role','display_name')}).Count -eq 2 -and -not $roleEnum.exists) 'Core workflow schema includes redundant stage ids, a hard-coded role count, or does not use the roles response format.'
    $corePrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/core.json')
    Assert-True ($corePrompt.content -match 'workflow.*roles' -and $corePrompt.content -match 'display_name' -and $corePrompt.content -notmatch 'concise unique stage IDs|short user-facing label') 'Core prompt does not describe role-only workflow output and contextual display names.'
    $researcherPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/researcher.json')
    $researcherContract=@($contracts.generic_agent.roles|Where-Object{$_.id -eq 'researcher'})[0]
    Assert-True ($corePrompt.content -match 'For direct factual questions, prefer the available `researcher` role' -and $corePrompt.content -match 'Do not choose `planner` unless the user asks for a plan' -and $researcherContract.purpose -match 'reliable general knowledge' -and $researcherPrompt.content -match 'reliable general knowledge and reasoning' -and $researcherPrompt.content -match 'Answer factual questions') 'Core or researcher does not route direct factual questions to a role able to answer them.'
    $executorPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/executor.json')
    Assert-True ($executorPrompt.content -match 'All workspace file changes.*must use `file_changes`' -and $executorPrompt.content -match 'Never invent a command ID') 'Executor does not prioritize validated file diffs and reject invented command IDs.'
    foreach($role in $contracts.generic_agent.roles){$schema=$contracts.schemas.PSObject.Properties[[string]$role.output_schema_ref].Value;$result=$schema.properties.PSObject.Properties['result'];Assert-True ($null -ne $result -and [string]$result.Value.type -eq 'string' -and $schema.required -contains 'result') "Role '$($role.id)' does not require the common string result field."}
}

Test-Case 'Core workflow stages execute in array order without explicit transitions or result keys' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'ordered-stages' $contracts;$task.goal='Run roles in their declared order.';$task.working_directory='.'
    $availableWorkflowRoles=@(Agent-GetAvailableWorkflowRoles $task)
    Assert-True ($availableWorkflowRoles.id.Count -eq 8 -and $availableWorkflowRoles.id -contains 'reviewer' -and $availableWorkflowRoles.id -contains 'security_reviewer' -and $availableWorkflowRoles.id -contains 'verifier' -and $availableWorkflowRoles.id -contains 'executor' -and $availableWorkflowRoles.id -contains 'impact_reviewer' -and $availableWorkflowRoles.id -contains 'improver' -and $availableWorkflowRoles.id -contains 'planner' -and $availableWorkflowRoles.id -contains 'researcher' -and @($availableWorkflowRoles|Where-Object{$_.id -in @('core','router','context_compressor','session_namer','reporter')}).Count -eq 0 -and $availableWorkflowRoles[0].system_prompt -and $availableWorkflowRoles[0].purpose) 'Core role catalog did not expose only the eight work roles with their prompts and purposes.'
    (@($task.roles|Where-Object{$_.id -eq 'reporter'})[0]).display_name='最終回答'
    $design=[pscustomobject]@{workflow=[pscustomobject]@{roles=@(
        [pscustomobject]@{role='planner';display_name='計画中'},
        [pscustomobject]@{role='executor';display_name='作業中'},
        [pscustomobject]@{role='reviewer';display_name='確認中'}
    )};result='Plan, Do, Reportの順に実行します。'}
    $installed=Agent-InstallDesignedWorkflow $task $design ([pscustomobject]@{history=@();results=[pscustomobject]@{}})
    $workflowStages=@($installed.workflow.stages|Where-Object{$_.id -like 'Q1_*'})
    Assert-True ($workflowStages.Count -eq 4 -and $workflowStages[0].role -eq 'planner' -and $workflowStages[0].default_next -eq $workflowStages[1].id -and $workflowStages[1].default_next -eq $workflowStages[2].id -and $workflowStages[2].role -eq 'reviewer' -and $workflowStages[2].default_next -eq $workflowStages[3].id -and $workflowStages[3].role -eq 'reporter' -and $workflowStages[3].display_name -eq '最終回答' -and $workflowStages[3].default_next -eq 'Complete' -and $null -eq $workflowStages[0].PSObject.Properties['result_key']) 'Core workflow installer did not append reporter after all designed roles using its role definition display name.'
    $collisionTask=Agent-NewTaskTemplate 'collision-stages' $contracts;$collisionTask.goal='Avoid stage identifier collisions.';$collisionTask.working_directory='.'
    $collisionDesign=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='planner';display_name='Planning'},[pscustomobject]@{role='reviewer';display_name='Reviewing'})}}
    $collisionInstalled=Agent-InstallDesignedWorkflow $collisionTask $collisionDesign ([pscustomobject]@{history=@();results=[pscustomobject]@{}})
    $reportStages=@($collisionInstalled.workflow.stages|Where-Object{$_.role -eq 'reporter'})
    Assert-True ($reportStages.Count -eq 1 -and $reportStages[0].id -notin @($collisionInstalled.workflow.stages[1..2].id) -and $collisionInstalled.workflow.stages[-1].id -eq $reportStages[0].id) 'Appended reporter stage id collided with an existing designed stage id.'
    $freeText="任意の表示テキスト`n$(('長文' * 160))`0"
    $freeTextTask=Agent-NewTaskTemplate 'free-display-name' $contracts;$freeTextTask.goal='Preserve contextual display names.';$freeTextTask.working_directory='.'
    $freeTextResult=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='planner';display_name=$freeText})}}
    $freeTextInstalled=Agent-InstallDesignedWorkflow $freeTextTask $freeTextResult
    Assert-True ($freeTextInstalled.workflow.stages[1].display_name -ceq $freeText) 'A contextual display_name was rejected, normalized, or truncated.'
    $repeatTask=Agent-NewTaskTemplate 'repeated-role' $contracts;$repeatTask.goal='Allow repeated roles.';$repeatTask.working_directory='.'
    $repeatResult=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='planner';display_name='Plan A'},[pscustomobject]@{role='planner';display_name='Plan B'})}}
    $repeatInstalled=Agent-InstallDesignedWorkflow $repeatTask $repeatResult
    Assert-True ($repeatInstalled.workflow.stages[1].role -eq 'planner' -and $repeatInstalled.workflow.stages[2].role -eq 'planner' -and $repeatInstalled.workflow.stages[1].id -ne $repeatInstalled.workflow.stages[2].id) 'Repeated roles could not be assigned distinct internal stage identifiers.'
}

Test-Case 'Core workflow role limit is loaded from its setting file for each validation' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $tempDirectory=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-workflow-limit-'+[guid]::NewGuid().ToString('N'))
    $null=New-Item -ItemType Directory -Path $tempDirectory -Force
    $settingsPath=Join-Path $tempDirectory 'workflow-settings.json'
    try {
        $config=[pscustomobject]@{workflow_settings_path=$settingsPath}
        $task=Agent-NewTaskTemplate 'workflow-limit' $contracts;$task.goal='Coordinate the current task across suitable work roles.';$task.working_directory='.'
        $design=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='planner';display_name='Plan'},[pscustomobject]@{role='reviewer';display_name='Review'})}}
        [IO.File]::WriteAllText($settingsPath,'{"max_workflow_roles":1}',[Text.UTF8Encoding]::new($false))
        $rejected=$false
        try { Agent-ValidateDesignedWorkflow $task $design $null $config $settingsPath | Out-Null } catch { $rejected=$_.Exception.Message -match 'configured maximum' }
        Assert-True $rejected 'Core workflow with more roles than the configured maximum was accepted.'
        [IO.File]::WriteAllText($settingsPath,'{"max_workflow_roles":2}',[Text.UTF8Encoding]::new($false))
        Assert-True (Agent-ValidateDesignedWorkflow $task $design $null $config $settingsPath) 'Core workflow validation did not reload the updated setting file.'
    } finally { Remove-Item -LiteralPath $tempDirectory -Recurse -Force -ErrorAction SilentlyContinue }
}

Test-Case 'Core recognizes implicit requested behavior changes without treating instructions as edits' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'implicit-behavior-change' $contracts
    $task.goal="The export button keeps returning yesterday’s totals after a date is picked. Please have the displayed total follow the selected day."
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'executor') 'A requested behavior change expressed as making one displayed value follow a selected input must use executor without generic planning or review roles.'
    $task.goal='保存後も宛名欄に前の人の名前が残ります。選び直した相手の名前が次に表示されるようにしてほしいです。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'executor') 'A Japanese request to make a field reflect the newly selected value must use executor.'
    $task.goal="How can I make the displayed total follow the selected day? Explain the approach without changing any files."
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') 'A how-to question explicitly asking for instructions without file changes must remain an information request.'
}

Test-Case 'Core classifies indirect information and progression requests without domain keywords' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'indirect-core-intents' $contracts
    $task.goal='I keep circling back to why some lakes turn pink near the end of summer.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') 'An indirect statement of curiosity about why a phenomenon occurs must use researcher.'
    $task.goal='夏の終わりに山の湖が赤く見える現象について、その成り立ちが気にかかっています。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') 'A Japanese indirect statement of curiosity about how a phenomenon arises must use researcher.'
    $task.goal='The river gauge rose sharply overnight, then returned to its usual range by morning; I am trying to make sense of that pattern.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') 'An implicit request to interpret an observed pattern must use researcher.'
    $task.goal='川の水位が夜の間だけ急に上がり、朝には元に戻る現象について、状況をどう捉えればよいか考えています。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') 'A Japanese implicit request to interpret an observed pattern must use researcher.'
    $task.goal='The volunteer program opens in six weeks; sketch a progression of checkpoints that gets new coordinators ready.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner') 'A request to sketch an ordered progression toward readiness must use planner.'
    $task.goal='市民講座の初回まで二か月です。関係者が迷わないよう、準備をどの順に進めればよいか道筋を示してください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner') 'A Japanese request to show the order of preparation must use planner.'
    $task.goal='The new branch opens in six weeks. The keys arrive after the room inspection; printed material can move sooner. Put the necessary preparations in a workable order.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner') 'A request to put constrained preparations into workable order must select planner.'
    $task.goal='受付を移すのは来月初めです。鍵の引き渡し後でないと端末を設置できませんが、案内の印刷は先にできます。何をいつまでに済ませるか整理してください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner') 'A Japanese request to order preparations by deadline and dependency must select planner.'
    $task.goal='The revised pickup window leaves dispatch time unchanged but pushes receipt confirmation beyond the finance team daily close. The support desk handles refunds from the same orders. I need the consequences for each group before deciding.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'impact_reviewer') 'A request to assess consequences for multiple groups before a decision must select impact_reviewer.'
    $task.goal='集計日を月末から月初に移すと、請求担当の締め処理と問い合わせ窓口の案内内容がずれる可能性があります。決定前に各担当で変わる作業を洗い出してください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'impact_reviewer') 'A Japanese request to identify group-specific operational consequences before a decision must select impact_reviewer.'
    $task.goal='I keep circling back to the volunteers who joined last summer.'
    Assert-True (@(Get-AgentCoreExpectedWorkflowRoles $task).Count -eq 0) 'A statement about returning to a topic without an information request must not force a role.'
    $task.goal='The program opens in six weeks and has three checkpoints.'
    Assert-True (@(Get-AgentCoreExpectedWorkflowRoles $task).Count -eq 0) 'Mentioning a timeline and checkpoints without requesting a plan must not force planner.'
    $task.goal='A bell rings at school and at home.'
    Assert-True (@(Get-AgentCoreExpectedWorkflowRoles $task).Count -eq 0) 'A plain observation without contrast or an implied request must not force researcher.'
    $task.goal='The same bell rings at school and at home, but the sound in the hallway seems to hang longer.'
    Assert-True (@(Get-AgentCoreExpectedWorkflowRoles $task).Count -eq 0) 'A contrastive observation without a direct or indirect information request must remain available for Core free judgment.'
    $task.goal='雨上がりの道路は、同じ日差しの下でも乾く場所と濡れたままの場所が交互に残ることがあります。'
    Assert-True (@(Get-AgentCoreExpectedWorkflowRoles $task).Count -eq 0) 'A Japanese contrastive observation without an explicit information request must remain available for Core free judgment.'
    $task.goal='Two departments have different schedules this month.'
    Assert-True (@(Get-AgentCoreExpectedWorkflowRoles $task).Count -eq 0) 'Mentioning multiple groups and different schedules without an assessment request must not force impact_reviewer.'
}

Test-Case 'Core recognizes idiomatic expressions of puzzlement as one information outcome' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'idiomatic-puzzlement' $contracts
    foreach($goal in @(
        "I can't quite square how a metal spoon feels colder than a wooden one in the same room.",
        'There is a puzzle in why wet roads can look dry in patches before the rest dries.',
        'I have never found a good account of why the Moon always seems to show us the same face.',
        'The way echoes fade in a crowded hall has never really made sense to me.',
        'One thing I keep noticing is that freshly fallen snow makes nights feel brighter.',
        "Maybe there's something I'm missing about why bread crust softens in a sealed bag.",
        '金属のスプーンだけが木の匙より冷たく感じるのは、どうにも腑に落ちません。',
        '濡れた道路の乾き方が場所ごとに違うのが少し不思議です。',
        '月がいつも同じ面を見せているという話は、まだしっくりきません。',
        '人の多いホールで響きが消えていく様子が、どうにも分かりません。',
        '降りたての雪の夜が明るく見えるのは、なんとなく妙です。',
        '袋に入れたパンの皮が柔らかく戻る理由だけが、どうもピンときません。'
    )) { $task.goal=$goal; Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') "A conversational expression of puzzlement must select only researcher: $goal" }
    foreach($goal in @(
        'I cannot quite square the proposed patch with the acceptance criteria; review it and leave the files unchanged.',
        'The wet roads look patchy; assess who would be affected if the city applied a sealant.',
        'The report totals do not make sense; correct the formula and verify the changed workbook.'
    )) { $task.goal=$goal; $actual=@(Get-AgentCoreExpectedWorkflowRoles $task); Assert-True (@('reviewer','impact_reviewer','executor,verifier') -contains ($actual -join ',')) "A distinct explicit work request must retain its non-information workflow: $goal -> $($actual -join ',')" }
}

Test-Case 'Core constrains indirect explanation and comparison requests while preserving explicit work requests' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'indirect-information-boundary' $contracts
    foreach($goal in @(
        'Walk me through the likely dependencies involved in adding passkey sign-in.',
        'Break down the pros and cons of caching photos locally versus fetching them each time.',
        'The part I cannot quite account for is why one side of the Moon stays hidden from us.',
        'I have been trying to get a feel for what makes thunder sound different indoors.',
        'A teammate mentioned passkeys for account access; I am trying to picture what else would need to fit together.',
        'パスキーによるサインインを導入する場合に関係しそうな要素を整理してください。',
        '保存期間を見直す前に考える観点を挙げてください。',
        'アプリが写真を毎回取得する場合と端末に保存する場合の違いを整理してください。',
        '前から気になっていたのは、冷たい空気が地面近くにたまる仕組みです。',
        '最近ふと考えるのは、同じ場所でも風向きが日によって違う理由です。'
    )) { $task.goal=$goal; Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') "Indirect informational request must be constrained to researcher: $goal" }
    foreach($goal in @(
        'Plan a phased passkey rollout and review its security before implementation.',
        'パスキーを導入する段取りを計画し、実装前にセキュリティを監査してください。',
        'Implement local photo caching and verify that offline behavior works.',
        '写真のローカル保存を実装し、オフライン時の動作を検証してください。'
    )) { $task.goal=$goal; $expected=if($goal -match '(?i)^Plan|計画'){@('planner','security_reviewer')}elseif($goal -match '(?i)^Implement|実装'){@('executor','verifier')}else{@()}; Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq ($expected -join ',')) "Explicit multi-role work must preserve its distinct requested roles: $goal" }
}

Test-Case 'Core recognizes implicit threat analysis and preserves combined planning intent' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'implicit-threat-analysis' $contracts
    $task.goal='After signing out, the session cookie may still be accepted. Find a way a stranger could reuse that state.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'security_reviewer') 'An implicit request to find unauthorized reuse of signed-out session state must use security_reviewer.'
    $task.goal='退会後に以前の端末を手にした人が、まだ会員画面を開ける可能性があります。どんな悪用経路が考えられるか挙げてください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'security_reviewer') 'A Japanese request to identify abuse paths for a still-accessible account must use security_reviewer.'
    $task.goal='Once the repair is approved, outline the order in which the sign-in safeguards should be applied, and look for ways an attacker could get around them.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner,security_reviewer') 'A request for an ordered plan plus adversarial bypass analysis must preserve both roles and their dependency order.'
    $task.goal='承認後に多要素対応を入れる順序を組み立て、利用者が回避できそうな穴も探してください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner,security_reviewer') 'A Japanese request for an ordered multifactor rollout plus bypass analysis must preserve planner then security_reviewer.'
    $task.goal='Explain how a signed-out browser may show a cached page. Do not evaluate malicious access or change files.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') 'A read-only explanation of cached display behavior must remain an information request rather than a security audit.'
    $task.goal='Perform a pre-implementation security review of the supplied export handler. Identify evidence-backed risks; do not edit files.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'security_reviewer') 'A pre-implementation security review without a requested code change must not schedule executor.'
    $task.goal='提示された取込処理を実装前にセキュリティ監査してください。根拠のある脅威を指摘し、ファイルは変更しないでください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'security_reviewer') 'A Japanese pre-implementation security audit without a requested code change must not schedule executor.'
}

Test-Case 'Core recognizes requested indirect impact assessment and ordered planning' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'indirect-impact-planning' $contracts
    $task.goal='Moving to a 30-day retention window would touch cached exports, scheduled reports, and audit history. Trace who and what would be affected before a decision is made.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'impact_reviewer') 'Tracing who and what a proposed retention change affects must invoke impact_reviewer.'
    $task.goal='保管日数を短くした場合、バックアップや月次締めの流れに何が波及するか、決める前に整理しておきたいです。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'impact_reviewer') 'A Japanese request to organize ripple effects before a decision must invoke impact_reviewer.'
    $task.goal='For the archive switch, lay out the order of preparation and trace which teams and recurring reports could be affected before launch.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner,impact_reviewer') 'An ordered rollout plan and pre-launch consequence assessment must remain separate roles in dependency order.'
    $task.goal='認証方法を切り替える場合の進め方を段階ごとに並べ、移行前に各部署への波及も押さえてください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner,impact_reviewer') 'A Japanese ordered migration plan with department ripple assessment must preserve planner then impact_reviewer.'
}

Test-Case 'Core recognizes a supplied memo with conflicting interpretations as a review request' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'implicit-memo-review' $contracts
    $task.goal='引継ぎメモの「処理を閉じる」は、ある担当者には保存、別の担当者には完了扱いと読まれています。新任者が迷う表現を示してください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'reviewer') 'A request to identify an ambiguous phrase in a memo with conflicting readings must select reviewer only.'
    $task.goal='Why do new employees sometimes read handoff memos differently? Explain the general causes without reviewing a particular memo.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') 'A general question about why readers misunderstand memos must remain informational.'
}
Test-Case 'Core classifies implicit shift ambiguity, stale account exposure, paired boundary checks, and attached-rule fixes' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'implicit-generalization-regressions' $contracts
    $task.goal='The phrase “close the ticket” has produced two different outcomes across the morning and evening shifts: one archives it, the other leaves it marked resolved. Pinpoint the wording behind that split.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'reviewer') 'Conflicting interpretations of a phrase across shifts must select reviewer.'
    $task.goal='The next volunteer can open the prior volunteer account page on the front-desk tablet after handoff. This seems like more than a convenience issue; identify the exposure and the unknowns.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'security_reviewer') 'A prior volunteer account exposed to the next tablet user must select security_reviewer.'
    $task.goal='受付の端末を次のボランティアに渡したとき、前の人の会員ページをそのまま開けました。これは単なる使い勝手の問題ではなさそうです。何が起きていて、何がまだ分からないか整理してください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'security_reviewer') 'A previous volunteer account page still open after handoff must select security_reviewer in Japanese.'
    $task.goal='Here are paired output rows and boundary values from the acceptance note. Flag the rows outside the range and show the arithmetic.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'verifier') 'Paired output rows and boundary values must select verifier.'
    $task.goal='The welcome screen shows the wrong total when a discount is applied. The intended calculation is in the attached note; the displayed amount should follow it.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'executor') 'A displayed value requested to follow an attached calculation must select executor only.'
    $task.goal='案内画面の小計は割引後の値と合いません。正しい計算式は添付メモにあります。表示額がその式どおりになるようにしてください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'executor') 'A Japanese displayed-value correction based on an attached calculation must select executor only.'
    $task.goal='Before the winter fair, our borrowed tablets will be passed among volunteers, and the sign-in state can outlast each shift. I need the preparations that make the handoff manageable, along with the conditions that could expose the prior volunteer account.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner,security_reviewer') 'A shared-device preparation plan with prior-account exposure analysis must select planner then security_reviewer.'
    $task.goal='添付の計算規則では14.95円を15円に丸めますが、レジ画面では14円になります。境界付近の値まで含め、同じ規則を画面全体で一貫させてください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'executor,verifier') 'A requested screen-wide rule correction with boundary values must select executor then verifier.'
    $task.goal='Explain why a ticket may be marked resolved after a shift change; do not inspect a particular note.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') 'A general explanation without a specific supplied text to inspect must remain researcher.'
}
Test-Case 'Core maps observed document-reader friction to review and explicit example comparisons to verification' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'implicit-review-verification' $contracts
    $task.goal='Several new operators hesitate at the handoff paragraph. Leave the page intact and pinpoint what wording creates that hesitation.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'reviewer') 'A request to identify wording behind reader hesitation in a specific page must select only reviewer.'
    $task.goal='初めて担当する人が引き継ぎの節を読むたび手が止まるそうです。文面はそのままで、どこが判断を遅らせるのか教えてください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'reviewer') 'A Japanese request to locate where a specific document stalls its readers must select only reviewer.'
    $task.goal='Here are five sample records and their expected totals. Tell me whether any record falls outside the pattern.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'verifier') 'A request to compare sample records with expected totals must select only verifier.'
    $task.goal='以下の出力例が受け入れ条件に沿っているか、該当しない例があれば知らせてください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'verifier') 'A Japanese request to compare output examples with acceptance criteria must select only verifier.'
    $task.goal='The release manifest is missing the newest package entry. Put that entry in place and tell me whether all listed totals now line up.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'executor,verifier') 'Adding a missing manifest entry and checking whether the resulting totals line up must order executor before verifier.'
    $task.goal='配布一覧にない最新ビルドの項目を載せてください。すべての対応が揃ったかも知らせてください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'executor,verifier') 'Adding a missing distribution-list item and checking that all entries line up must order executor before verifier.'
    $task.goal='The previous inspection left three unresolved points. Put them in urgency order and sketch a remedy for each, without touching the files.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'improver') 'A remediation plan for unresolved inspection findings must use improver rather than a generic planner.'
    $task.goal='前回の作業で浮かんだ三つの残件を急ぐ順に並べ、それぞれの対処の筋道を添えてください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'improver') 'A Japanese prioritized remediation plan for prior unresolved findings must use improver.'
    $task.goal='Please plan how to adopt a new calendar system.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'planner') 'A general new initiative plan must not be reclassified as an improvement to existing findings.'
    $task.goal='Explain generally why an acceptance criterion might matter when reading sample output; do not inspect these examples.'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $task) -join ',') -ceq 'researcher') 'A general explanation about criteria and samples must not become a verification request when the examples are explicitly not to be inspected.'
}

Test-Case 'Core rejects multiple work roles for a direct question without a requested action' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'direct-question' $contracts
    $task.goal='What is 2 + 2? Give a brief direct answer.'
    $task.working_directory='.'
    $oneRole=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='researcher';display_name='Answering the question'})};result='A direct answer is sufficient.'}
    $twoRoles=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='researcher';display_name='Answering the question'},[pscustomobject]@{role='verifier';display_name='Checking the answer'})};result='Two roles selected.'}
    $multipleRejected=$false
    try{$null=Agent-ValidateDesignedWorkflow $task $twoRoles}catch{$multipleRejected=$_.Exception.Message -match 'focused request.*exactly one work role'}
    Assert-True ($multipleRejected -and (Agent-ValidateDesignedWorkflow $task $oneRole)) 'Core accepted redundant roles for a direct question or rejected one sufficient role.'
    $wrongRole=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='executor';display_name='Running a tool'})};result='Wrong specialist.'}
    $wrongRoleRejected=$false;try{$null=Agent-ValidateDesignedWorkflow $task $wrongRole}catch{$wrongRoleRejected=$_.Exception.Message -match 'researcher.*purpose best matches'}
    Assert-True $wrongRoleRejected 'Core accepted a non-answering work role for a direct factual question when researcher is available.'
    $task.goal='2 + 2の答えは何ですか？簡潔に直接答えてください。'
    $japaneseRejected=$false;try{$null=Agent-ValidateDesignedWorkflow $task $twoRoles}catch{$japaneseRejected=$_.Exception.Message -match 'focused request.*exactly one work role'}
    Assert-True $japaneseRejected 'Core accepted a redundant multi-role workflow for a Japanese direct question.'
    $task.goal='How do I fix a flat tire?'
    $howToRejected=$false;try{$null=Agent-ValidateDesignedWorkflow $task $twoRoles}catch{$howToRejected=$_.Exception.Message -match 'focused request.*exactly one work role'}
    Assert-True $howToRejected 'Core mistook an informational how-to question for a request to edit the workspace.'
    $task.goal='Can you implement the requested change and verify it?'
    $implementationRoles=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='executor';display_name='Implement'},[pscustomobject]@{role='verifier';display_name='Verify'})};result='Implemented and verified.'}
    Assert-True (Agent-ValidateDesignedWorkflow $task $implementationRoles) 'Core rejected the required multi-step implementation and verification workflow.'
    $task.goal='Implement a requested change, then review and verify the result.'
    $implementationRoles.workflow.roles=@([pscustomobject]@{role='executor';display_name='Implement'},[pscustomobject]@{role='reviewer';display_name='Review'},[pscustomobject]@{role='verifier';display_name='Verify'})
    Assert-True (Agent-ValidateDesignedWorkflow $task $implementationRoles) 'Core incorrectly restricted a multi-step implementation request to one role.'
}

Test-Case 'Core generation schema dynamically caps workflow role count by query and setting' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'core-role-schema' $contracts;$task.working_directory='.'
    $role=@($task.roles|Where-Object id -eq 'core')[0]
    $temp=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-core-role-schema-'+[guid]::NewGuid().ToString('N'))
    $settingsPath=Join-Path $temp 'workflow-settings.json'
    New-Item -ItemType Directory -Path $temp|Out-Null
    try{
        [IO.File]::WriteAllText($settingsPath,'{"max_workflow_roles":7}',[Text.UTF8Encoding]::new($false))
        $config=[pscustomobject]@{workflow_settings_path=$settingsPath}
        $task.goal='What is 2 + 2? Give a brief direct answer.'
        $directLimit=Get-AgentCoreWorkflowRoleLimit $task $config
        $directPreferred=Get-AgentCorePreferredWorkflowRole $task
        $directSchema=Agent-GetSchema 'core' $role $directLimit $directPreferred
        $task.goal='Implement a requested change, then review and verify the result.'
        $taskLimit=Get-AgentCoreWorkflowRoleLimit $task $config
        $taskPreferred=Get-AgentCorePreferredWorkflowRole $task
        $taskSchema=Agent-GetSchema 'core' $role $taskLimit $taskPreferred @() @() @(Get-AgentCoreExpectedWorkflowRoles $task)
        $task.goal='Plan, implement, then verify this code change.'
        $compositeRoles=@(Get-AgentCoreExpectedWorkflowRoles $task)
        $compositeLimit=Get-AgentCoreWorkflowRoleLimit $task $config
        $compositeSchema=Agent-GetSchema 'core' $role $compositeLimit '' @() @() $compositeRoles
        Assert-True ($directLimit -eq 1 -and $directPreferred -eq 'researcher' -and $directSchema.json_schema.schema.properties.workflow.properties.roles.maxItems -eq 1 -and $directSchema.json_schema.schema.properties.workflow.properties.roles.items.properties.role.enum[0] -eq 'researcher' -and $taskLimit -eq 3 -and [string]::IsNullOrWhiteSpace($taskPreferred) -and $taskSchema.json_schema.schema.properties.workflow.properties.roles.minItems -eq 3 -and $taskSchema.json_schema.schema.properties.workflow.properties.roles.maxItems -eq 3 -and (@($taskSchema.json_schema.schema.properties.workflow.properties.roles.items.properties.role.enum) -join ',') -ceq 'executor,reviewer,verifier' -and $compositeRoles.Count -eq 3 -and ($compositeRoles -join ',') -ceq 'planner,executor,verifier' -and $compositeLimit -eq 3 -and $compositeSchema.json_schema.schema.properties.workflow.properties.roles.minItems -eq 3 -and $compositeSchema.json_schema.schema.properties.workflow.properties.roles.maxItems -eq 3 -and (@($compositeSchema.json_schema.schema.properties.workflow.properties.roles.items.properties.role.enum) -join ',') -ceq 'planner,executor,verifier' -and $null -eq $role.output_schema.properties.workflow.properties.roles.PSObject.Properties['maxItems']) 'Core generation schema did not enforce exact role choices and counts for clear composite intents without mutating the shared role contract.'
    }finally{Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Core requires the executor before verification for requested workspace file changes' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'file-action' $contracts;$task.working_directory='.'
    $task.goal='Create answer.txt with exactly 4, then verify its contents.'
    $missing=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='verifier';display_name='Verify'},[pscustomobject]@{role='reviewer';display_name='Review'})};result='Done.'}
    $missingVerifier=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='executor';display_name='Create file'})};result='Created.'}
    $valid=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='executor';display_name='Create file'},[pscustomobject]@{role='verifier';display_name='Verify'})};result='Created and verified.'}
    $overbuilt=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='executor';display_name='Create file'},[pscustomobject]@{role='verifier';display_name='Verify'},[pscustomobject]@{role='reviewer';display_name='Unrequested review'})};result='Overbuilt.'}
    $rejected=$false;try{$null=Agent-ValidateDesignedWorkflow $task $missing}catch{$rejected=$_.Exception.Message -match 'ordered work roles: executor -> verifier'}
    $verifierRejected=$false;try{$null=Agent-ValidateDesignedWorkflow $task $missingVerifier}catch{$verifierRejected=$_.Exception.Message -match 'ordered work roles: executor -> verifier'}
    $actionAccepted=Agent-ValidateDesignedWorkflow $task $valid
    $overbuiltRejected=$false;try{$null=Agent-ValidateDesignedWorkflow $task $overbuilt}catch{$overbuiltRejected=$true}
    $task.goal='How do I create a text file?'
    $question=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='researcher';display_name='Explain'})};result='Instructions.'}
    $questionAccepted=Agent-ValidateDesignedWorkflow $task $question
    Assert-True ($rejected -and $verifierRejected -and $actionAccepted -and $overbuiltRejected -and $questionAccepted) 'Core did not require executor and requested verifier roles, reject an unrequested review role, or incorrectly treated an informational how-to question as a file action.'
}

Test-Case 'Core benchmark requires exact workflows across language and held-out paraphrases' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $benchmark=Read-AgentJsonFile (Join-Path $projectRoot 'tests/data/core-workflow-benchmark.json')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'core-workflow-benchmark' $contracts
    $ids=@($benchmark.cases|ForEach-Object{[string]$_.id});$mismatches=[System.Collections.Generic.List[string]]::new()
    foreach($case in $benchmark.cases){$task.goal=[string]$case.goal;$actual=@(Get-AgentCoreExpectedWorkflowRoles $task);$expectedHint=@(if($null -ne $case.PSObject.Properties['hint_roles']){@($case.hint_roles|ForEach-Object{[string]$_})}else{@($case.expected_roles|ForEach-Object{[string]$_})});if($actual.Count -ne $expectedHint.Count -or (($actual -join ',') -cne ($expectedHint -join ','))){$mismatches.Add("$($case.id): expected hint [$($expectedHint -join ' -> ')], actual [$($actual -join ' -> ')]")}}
    $accuracy=if($benchmark.cases.Count -gt 0){[Math]::Round((($benchmark.cases.Count-$mismatches.Count)*100.0)/$benchmark.cases.Count,1)}else{0}
    $unhintedCases=@($benchmark.cases|Where-Object{$null -ne $_.PSObject.Properties['hint_roles'] -and @($_.hint_roles).Count -eq 0})
    $consumedCases=@($benchmark.cases|Where-Object id -in @('hold-034','hold-038','hold-039','hold-040','hold-055','hold-056','hold-057','hold-058','hold-059'))
    Assert-True ($benchmark.schema_version -eq 1 -and $benchmark.cases.Count -ge 50 -and $ids.Count -eq @($ids|Select-Object -Unique).Count -and @($benchmark.cases|Where-Object split -eq 'development').Count -ge 20 -and @($benchmark.cases|Where-Object split -eq 'held_out').Count -ge 20 -and @($benchmark.cases|Where-Object language -eq 'en').Count -gt 0 -and @($benchmark.cases|Where-Object language -eq 'ja').Count -gt 0 -and $consumedCases.Count -eq 9 -and @($consumedCases|Where-Object split -ne 'development').Count -eq 0 -and $mismatches.Count -eq 0) "Core benchmark must have unique bilingual development/held-out cases, all nine newly measured cases marked development, and exact mechanical hint oracles; measured $($benchmark.cases.Count-$mismatches.Count)/$($benchmark.cases.Count) ($accuracy%). unhinted=$($unhintedCases.Count). $($mismatches -join '; ')"
}

Test-Case 'Consumed Core free-judgment challenge preserves its recorded unhinted condition and labels' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $path=Join-Path $projectRoot 'tests/data/core-workflow-free-judgment-generalization-challenge-2026-12.json'
    if(-not(Test-Path -LiteralPath $path -PathType Leaf)){throw 'Consumed unhinted Core generalization challenge is missing.'}
    $benchmark=Read-AgentJsonFile $path;$contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'free-judgment-generalization' $contracts;$failures=[System.Collections.Generic.List[string]]::new();$priorGoals=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach($name in @('core-workflow-benchmark.json','core-workflow-challenge-2026-12.json','core-workflow-free-judgment-challenge-2026-12.json','core-workflow-free-multi-intent-challenge-2026-12.json','core-workflow-generalization-challenge-2026-12.json','core-workflow-initial-holdout-2026-12.json','core-workflow-multi-intent-generalization-2026-12.json')){$prior=Read-AgentJsonFile (Join-Path $projectRoot ('tests/data/'+$name));foreach($oldCase in $prior.cases){[void]$priorGoals.Add([string]$oldCase.goal)}}
    foreach($case in $benchmark.cases){$goal=[string]$case.goal;$task.goal=$goal;$hintProperty=$case.PSObject.Properties['hint_roles'];$hint=@(if($null -ne $hintProperty){@($hintProperty.Value|ForEach-Object{[string]$_})}else{@()});$actual=@(Get-AgentCoreExpectedWorkflowRoles $task);if($null -eq $hintProperty -or $hint.Count -ne 0){$failures.Add("$($case.id): recorded measurement requires zero declared hints; current classifier=[$($actual -join ',')].") };if($priorGoals.Contains($goal)){$failures.Add("$($case.id): exact goal overlaps a consumed dataset.")};if([string]$case.split -cne 'development'){$failures.Add("$($case.id): single-author data must remain development-only.")};$expected=@($case.expected_roles|ForEach-Object{[string]$_});if($expected.Count -lt 1 -or @($expected|Where-Object{@($task.roles|Where-Object id -ceq $_).Count -ne 1}).Count -gt 0){$failures.Add("$($case.id): expected roles must be available built-in roles.")}}
    Assert-True ($benchmark.schema_version -eq 1 -and $benchmark.dataset_status -ceq 'development_after_free_core_generalization_measurement_unreviewed' -and $benchmark.expected_labels -ceq 'provisional_single_author' -and $benchmark.cases.Count -eq 16 -and @($benchmark.cases|ForEach-Object id|Select-Object -Unique).Count -eq 16 -and @($benchmark.cases|Where-Object language -eq 'en').Count -eq 8 -and @($benchmark.cases|Where-Object language -eq 'ja').Count -eq 8 -and @($benchmark.cases|Where-Object{$_.expected_roles.Count -gt 1}).Count -ge 2 -and $failures.Count -eq 0) "Consumed Core challenge must preserve 16 bilingual, nonoverlapping cases recorded with explicit empty hints and provisional role labels, independent of later classifier changes. Errors=$($failures -join '; ')"
}
Test-Case 'Core benchmark separates mechanical hint coverage from unhinted Core decisions' {
    $measureScript=Join-Path $projectRoot 'scripts/Measure-AgentCoreWorkflowBenchmark.ps1'
    $output=@(& pwsh -NoProfile -File $measureScript -RepositoryRoot $projectRoot -AsJson -MinimumAccuracyPercent 100 2>$null)
    $exitCode=$LASTEXITCODE
    $report=($output -join "`n")|ConvertFrom-Json
    Assert-True ($exitCode -eq 0 -and $report.mechanical_hint_coverage.matched -eq 86 -and $report.mechanical_hint_coverage.total -eq 86 -and $report.delegated_to_core.count -eq $report.delegated_to_core.cases.Count) 'The deterministic classifier report must verify the 86 machine-hint contracts and report empty-hint cases consistently as Core evaluations, not classifier failures.'
}

Test-Case 'Core free-judgment failures remain development regressions with current explicit hint contracts' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $benchmarkPath=Join-Path $projectRoot 'tests/data/core-workflow-free-judgment-challenge-2026-12.json'
    if(-not(Test-Path -LiteralPath $benchmarkPath -PathType Leaf)){throw 'Core free-judgment development challenge is missing.'}
    $benchmark=Read-AgentJsonFile $benchmarkPath;$contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'free-judgment-development' $contracts
    $ids=@($benchmark.cases|ForEach-Object{[string]$_.id});$languages=@($benchmark.cases|ForEach-Object{[string]$_.language}|Sort-Object -Unique);$failures=[System.Collections.Generic.List[string]]::new();$roles=[System.Collections.Generic.List[string]]::new()
    foreach($case in $benchmark.cases){$task.goal=[string]$case.goal;$hint=@(Get-AgentCoreExpectedWorkflowRoles $task);$hintProperty=$case.PSObject.Properties['hint_roles'];$declared=if($null -ne $hintProperty){@($hintProperty.Value|ForEach-Object{[string]$_})}else{@()};$expected=@($case.expected_roles|ForEach-Object{[string]$_});if(($hint -join ',') -cne ($declared -join ',') -or ($declared -join ',') -cne ($expected -join ',')){$failures.Add("$($case.id): current hint must match provisional expected roles.")};if([string]$case.split -cne 'development'){$failures.Add("$($case.id): measured labels must remain development data.")};foreach($roleId in $expected){if(@($task.roles|Where-Object id -ceq ([string]$roleId)).Count -ne 1){$failures.Add("$($case.id): unavailable expected role '$roleId'.")}else{$roles.Add([string]$roleId)}}}
    Assert-True ($benchmark.schema_version -eq 1 -and $benchmark.dataset_status -ceq 'development_after_free_core_measurement' -and $benchmark.expected_labels -ceq 'provisional_single_author' -and $benchmark.cases.Count -eq 12 -and $ids.Count -eq @($ids|Select-Object -Unique).Count -and $languages -contains 'en' -and $languages -contains 'ja' -and @($benchmark.cases|Where-Object language -eq 'en').Count -eq 6 -and @($benchmark.cases|Where-Object language -eq 'ja').Count -eq 6 -and $failures.Count -eq 0 -and @($roles|Sort-Object -Unique).Count -eq 1 -and $roles[0] -ceq 'researcher') "The measured free-Core failure set must remain bilingual development data with current exact machine hints and provisional labels; errors=$($failures -join '; ')."
}

Test-Case 'Core generalization challenge preserves consumed provisional bilingual development data' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $benchmarkPath=Join-Path $projectRoot 'tests/data/core-workflow-generalization-challenge-2026-12.json'
    if(-not(Test-Path -LiteralPath $benchmarkPath -PathType Leaf)){throw 'Core generalization development challenge is missing.'}
    $benchmark=Read-AgentJsonFile $benchmarkPath;$contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'generalization-development' $contracts
    $ids=@($benchmark.cases|ForEach-Object{[string]$_.id});$languages=@($benchmark.cases|ForEach-Object{[string]$_.language}|Sort-Object -Unique);$failures=[System.Collections.Generic.List[string]]::new();$roles=[System.Collections.Generic.List[string]]::new()
    foreach($case in $benchmark.cases){$task.goal=[string]$case.goal;$hint=@(Get-AgentCoreExpectedWorkflowRoles $task);$hintProperty=$case.PSObject.Properties['hint_roles'];if($hint.Count -ne 0 -or $null -eq $hintProperty -or @($hintProperty.Value).Count -ne 0){$failures.Add("$($case.id): expected explicitly unhinted Core input, got [$($hint -join ' -> ')]")};if([string]$case.split -cne 'development'){$failures.Add("$($case.id): labels must remain development data.")};foreach($roleId in @($case.expected_roles)){if(@($task.roles|Where-Object id -ceq ([string]$roleId)).Count -ne 1){$failures.Add("$($case.id): unavailable expected role '$roleId'.")}else{$roles.Add([string]$roleId)}}}
    Assert-True ($benchmark.schema_version -eq 1 -and $benchmark.dataset_status -ceq 'development_after_generalization_measurement' -and $benchmark.expected_labels -ceq 'provisional_single_author' -and $benchmark.cases.Count -eq 8 -and $ids.Count -eq @($ids|Select-Object -Unique).Count -and $languages -contains 'en' -and $languages -contains 'ja' -and @($benchmark.cases|Where-Object language -eq 'en').Count -eq 4 -and @($benchmark.cases|Where-Object language -eq 'ja').Count -eq 4 -and $failures.Count -eq 0 -and @($roles|Sort-Object -Unique).Count -eq 1 -and $roles[0] -ceq 'researcher') "The measured cross-domain challenge must remain eight bilingual, provisional, unhinted development examples using available roles; errors=$($failures -join '; ')."
}

Test-Case 'Core multi-intent development challenge has bilingual mechanical intent hints' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $benchmarkPath=Join-Path $projectRoot 'tests/data/core-workflow-multi-intent-generalization-2026-12.json'
    if(-not(Test-Path -LiteralPath $benchmarkPath -PathType Leaf)){throw 'Core multi-intent development challenge is missing.'}
    $benchmark=Read-AgentJsonFile $benchmarkPath;$contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'multi-intent-generalization-development' $contracts
    $ids=@($benchmark.cases|ForEach-Object{[string]$_.id});$languages=@($benchmark.cases|ForEach-Object{[string]$_.language}|Sort-Object -Unique);$labels=[System.Collections.Generic.List[string]]::new();$failures=[System.Collections.Generic.List[string]]::new()
    foreach($case in $benchmark.cases){$task.goal=[string]$case.goal;$actual=@(Get-AgentCoreExpectedWorkflowRoles $task);$hintProperty=$case.PSObject.Properties['hint_roles'];$expected=@($case.expected_roles|ForEach-Object{[string]$_});$declared=if($null -ne $hintProperty){@($hintProperty.Value|ForEach-Object{[string]$_})}else{@()};if($null -eq $hintProperty -or ($actual -join ',') -cne ($declared -join ',') -or ($actual -join ',') -cne ($expected -join ',')){$failures.Add("$($case.id): classifier, hint, and provisional role label must agree; actual=[$($actual -join ',')] hint=[$($declared -join ',')] expected=[$($expected -join ',')].")};if([string]$case.split -cne 'development'){$failures.Add("$($case.id): provisional labels must remain development data.")};if($expected.Count -ne 1 -or @($task.roles|Where-Object id -ceq $expected[0]).Count -ne 1){$failures.Add("$($case.id): expected one available built-in role.")}else{$labels.Add($expected[0])}}
    $roleSet=@($labels|Sort-Object -Unique)
    Assert-True ($benchmark.schema_version -eq 1 -and $benchmark.dataset_status -ceq 'development_after_measurement_mechanically_constrained_unreviewed' -and $benchmark.expected_labels -ceq 'provisional_single_author' -and $benchmark.cases.Count -eq 8 -and $ids.Count -eq @($ids|Select-Object -Unique).Count -and $languages -contains 'en' -and $languages -contains 'ja' -and @($benchmark.cases|Where-Object language -eq 'en').Count -eq 4 -and @($benchmark.cases|Where-Object language -eq 'ja').Count -eq 4 -and $roleSet.Count -eq 4 -and @($benchmark.cases|Where-Object expected_roles -contains 'planner').Count -eq 2 -and @($benchmark.cases|Where-Object expected_roles -contains 'impact_reviewer').Count -eq 2 -and @($benchmark.cases|Where-Object expected_roles -contains 'reviewer').Count -eq 2 -and @($benchmark.cases|Where-Object expected_roles -contains 'security_reviewer').Count -eq 2 -and $failures.Count -eq 0) "The measured multi-intent development challenge must preserve bilingual cases and explicitly match mechanical hints to provisional labels; errors=$($failures -join '; ')."
}

Test-Case 'Core multi-intent mechanical cues select only the provisional requested role' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'multi-intent-mechanical-cues' $contracts
    $cases=@(
        @{goal='The open house is five weeks away. Permits, volunteer rosters, deliveries and room setup have to fit into that window. A route through the month that does not leave any of them until too late is what would help.';role='planner'},
        @{goal='地域の内覧会まで五週間です。許可、人員、納品、会場設営をこの期間に収めたいのですが、遅すぎる着手を避ける道筋がまだ見えません。';role='planner'},
        @{goal='Customers can export their copies today; shrinking retention to a week also touches invoices and support case history. Those are the pieces I would want mapped out before making the call.';role='impact_reviewer'},
        @{goal='保管を30日から7日に替える案では、利用者の書き出し、サポート履歴、請求処理に別々の動きが生まれそうです。決定前に、それぞれの部署で何が変わるか全体を眺めておきたいです。';role='impact_reviewer'},
        @{goal='First-shift staff leave the welcome sheet with different ideas about who owns the handoff after the last signature; the same paragraph is where the disagreement starts each time.';role='reviewer'},
        @{goal='初日の案内を受け取った人たちの間で、次に担当する人の理解が毎回食い違うようです。相違の出どころを突き止める糸口が欲しい。';role='reviewer'},
        @{goal='The account page still opens on a laptop after its owner has walked away. Anyone borrowing that machine may be able to reach farther than they should.';role='security_reviewer'},
        @{goal='貸し出した端末を返した人の会員画面が、そのまま開ける状態で残ることがあります。次に端末を手にした人がどこまで進めるのかが心配です。';role='security_reviewer'}
    )
    $failures=[System.Collections.Generic.List[string]]::new()
    foreach($case in $cases){$task.goal=$case.goal;$actual=@(Get-AgentCoreExpectedWorkflowRoles $task);if(($actual -join ',') -cne $case.role){$failures.Add("$($case.role): [$($actual -join ',')]")}}
    $negativeCases=@('A route through the month gives volunteers room to choose shorter shifts.','The invoice touches customer exports and support history in a technical glossary.','Staff read the welcome sheet and agree who owns the handoff.','A locked account page appears in a screenshot after its owner leaves; no other person uses that laptop.')
    $negativeFailures=[System.Collections.Generic.List[string]]::new()
    foreach($goal in $negativeCases){$task.goal=$goal;$negative=@(Get-AgentCoreExpectedWorkflowRoles $task);if($negative.Count -gt 0){$negativeFailures.Add("$goal => [$($negative -join ',')]")}}
    Assert-True ($failures.Count -eq 0 -and $negativeFailures.Count -eq 0) "Recognized implicit outcome cues must produce their sole provisional specialist and avoid broad keyword-only false positives; failures=$($failures -join '; '), negative=$($negativeFailures -join '; ')."
}

Test-Case 'Core detects indirect schedule impact review ambiguity and stale-session intents' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $path=Join-Path $projectRoot 'tests/data/core-workflow-free-multi-intent-challenge-2026-12.json';$benchmark=Read-AgentJsonFile $path;$contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'implicit-multi-intent-regressions' $contracts;$failures=[System.Collections.Generic.List[string]]::new()
    foreach($case in $benchmark.cases){$task.goal=[string]$case.goal;$actual=@(Get-AgentCoreExpectedWorkflowRoles $task);$expected=@($case.expected_roles|ForEach-Object{[string]$_});if(($actual -join ',') -cne ($expected -join ',')){$failures.Add("$($case.id): expected [$($expected -join ',')], got [$($actual -join ',')].")}}
    $negativeGoals=@('We open the new clinic in three weeks. The network setup and room layout are finished, equipment delivery is confirmed, and no ordering decision remains.','The glossary contains the phrases archive cut, customer care, Finance, consequences, each group, and approval.','Volunteers follow the closing checklist handoff consistently and reach the same understanding.','A shared kiosk starts each visitor at a fresh page after the previous customer leaves; no account information carries over.')
    foreach($goal in $negativeGoals){$task.goal=$goal;$actual=@(Get-AgentCoreExpectedWorkflowRoles $task);if($actual.Count -gt 0){$failures.Add("negative control unexpectedly selected [$($actual -join ',')]: $goal")}}
    Assert-True ($failures.Count -eq 0) "Implicit intent cues must select only the sufficient plan, impact, review, or security role and reject topic-only negatives; errors=$($failures -join '; ')."
}

Test-Case 'Measured Core free multi-intent cases become explicit mechanical regression contracts' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $path=Join-Path $projectRoot 'tests/data/core-workflow-free-multi-intent-challenge-2026-12.json'
    if(-not(Test-Path -LiteralPath $path -PathType Leaf)){throw 'Fresh free multi-intent development challenge is missing.'}
    $benchmark=Read-AgentJsonFile $path;$contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'free-multi-intent-challenge' $contracts
    $oldFiles=@('core-workflow-benchmark.json','core-workflow-challenge-2026-12.json','core-workflow-free-judgment-challenge-2026-12.json','core-workflow-generalization-challenge-2026-12.json','core-workflow-multi-intent-generalization-2026-12.json')
    $oldGoals=[System.Collections.Generic.List[string]]::new();foreach($name in $oldFiles){$old=Read-AgentJsonFile (Join-Path $projectRoot (Join-Path 'tests/data' $name));foreach($oldCase in $old.cases){$oldGoals.Add([string]$oldCase.goal)}}
    $ids=@($benchmark.cases|ForEach-Object{[string]$_.id});$languages=@($benchmark.cases|ForEach-Object{[string]$_.language}|Sort-Object -Unique);$roles=[System.Collections.Generic.List[string]]::new();$failures=[System.Collections.Generic.List[string]]::new()
    foreach($case in $benchmark.cases){$task.goal=[string]$case.goal;$actual=@(Get-AgentCoreExpectedWorkflowRoles $task);$hint=$case.PSObject.Properties['hint_roles'];$expected=@($case.expected_roles|ForEach-Object{[string]$_});$declared=if($null -ne $hint){@($hint.Value|ForEach-Object{[string]$_})}else{@()};if(($actual -join ',') -cne ($expected -join ',') -or ($declared -join ',') -cne ($actual -join ',')){$failures.Add("$($case.id): current mechanical hint and regression contract must match the provisional role; expected=[$($expected -join ',')] actual=[$($actual -join ',')] hint=[$($declared -join ',')].")};if($expected.Count -ne 1 -or @($task.roles|Where-Object id -ceq $expected[0]).Count -ne 1){$failures.Add("$($case.id): expected one available provisional role.")}else{$roles.Add($expected[0])};if($oldGoals -ccontains [string]$case.goal){$failures.Add("$($case.id): exact text overlaps consumed evaluation data.")};if([string]$case.split -cne 'development'){$failures.Add("$($case.id): single-author labels must remain development data.")}}
    Assert-True ($benchmark.schema_version -eq 1 -and $benchmark.dataset_status -ceq 'development_after_free_core_measurement_mechanically_constrained' -and $benchmark.expected_labels -ceq 'provisional_single_author' -and $benchmark.cases.Count -eq 8 -and $ids.Count -eq @($ids|Select-Object -Unique).Count -and $languages.Count -eq 2 -and @($benchmark.cases|Where-Object language -eq 'en').Count -eq 4 -and @($benchmark.cases|Where-Object language -eq 'ja').Count -eq 4 -and @($roles|Sort-Object -Unique).Count -eq 4 -and @($benchmark.cases|Where-Object expected_roles -contains 'planner').Count -eq 2 -and @($benchmark.cases|Where-Object expected_roles -contains 'impact_reviewer').Count -eq 2 -and @($benchmark.cases|Where-Object expected_roles -contains 'reviewer').Count -eq 2 -and @($benchmark.cases|Where-Object expected_roles -contains 'security_reviewer').Count -eq 2 -and $failures.Count -eq 0) "Measured free-judgment cases must become explicitly constrained development regressions with current mechanical hints; errors=$($failures -join '; ')."
}

Test-Case 'Fresh Core challenge benchmark has bilingual development cases with exact hint contracts' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $benchmarkPath=Join-Path $projectRoot 'tests/data/core-workflow-challenge-2026-12.json'
    if(-not(Test-Path -LiteralPath $benchmarkPath -PathType Leaf)){throw 'Fresh Core challenge benchmark is missing.'}
    $benchmark=Read-AgentJsonFile $benchmarkPath;$contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'core-hint-contract-challenge' $contracts
    $baseline=Read-AgentJsonFile (Join-Path $projectRoot 'tests/data/core-workflow-benchmark.json');$baselineGoals=@($baseline.cases|ForEach-Object{[string]$_.goal})
    $ids=@($benchmark.cases|ForEach-Object{[string]$_.id});$languages=@($benchmark.cases|ForEach-Object{[string]$_.language}|Sort-Object -Unique);$labelRoles=[System.Collections.Generic.List[string]]::new();$hintFailures=[System.Collections.Generic.List[string]]::new();$overlaps=[System.Collections.Generic.List[string]]::new()
    $unhintedCount=0;$hintedCount=0
    foreach($case in $benchmark.cases){$task.goal=[string]$case.goal;$hint=@(Get-AgentCoreExpectedWorkflowRoles $task);$expected=@($case.expected_roles|ForEach-Object{[string]$_});$hintProperty=$case.PSObject.Properties['hint_roles'];$declaredHint=if($null -ne $hintProperty){@($hintProperty.Value|ForEach-Object{[string]$_})}else{@()};if($null -eq $hintProperty){$hintFailures.Add("$($case.id): hint_roles must be explicit.")};if(($hint -join ',') -cne ($declaredHint -join ',')){$hintFailures.Add("$($case.id): declared hint [$($declaredHint -join ' -> ')] differs from classifier [$($hint -join ' -> ')].")};if($hint.Count -eq 0){$unhintedCount++}else{$hintedCount++};if($baselineGoals -ccontains [string]$case.goal){$overlaps.Add([string]$case.id)};foreach($roleId in $expected){if(@($task.roles|Where-Object id -ceq $roleId).Count -ne 1){$hintFailures.Add("$($case.id): unavailable role '$roleId'.")}else{$labelRoles.Add($roleId)}}}
    Assert-True ($benchmark.schema_version -eq 1 -and $benchmark.cases.Count -eq 24 -and $ids.Count -eq @($ids|Select-Object -Unique).Count -and $languages.Count -eq 2 -and $languages -contains 'en' -and $languages -contains 'ja' -and @($benchmark.cases|Where-Object split -eq 'development').Count -eq $benchmark.cases.Count -and $unhintedCount -eq 0 -and $hintedCount -eq 24 -and $hintFailures.Count -eq 0 -and $overlaps.Count -eq 0 -and @($labelRoles|Sort-Object -Unique).Count -ge 7) "The development challenge must keep its bilingual 24-case classifier-constrained split, unique IDs, exact hint contracts, available-role labels, and no exact baseline overlap. Cases=$($benchmark.cases.Count), unhinted=$unhintedCount, hinted=$hintedCount, hint failures=$($hintFailures -join '; '), overlap=$($overlaps -join ', ')."
}

Test-Case 'Security review benchmark fixes evidence-based positive and negative controls before model runs' {
    $benchmarkPath=Join-Path $projectRoot 'tests/data/security-review-benchmark-2026-12.json'
    $benchmark=Read-Json $benchmarkPath
    Assert-True ($benchmark.schema_version -eq 1 -and $benchmark.cases.Count -ge 4) 'Security review benchmark must have schema version 1 and at least four cases.'
    $ids=@($benchmark.cases|ForEach-Object{[string]$_.id})
    Assert-True (@($ids|Select-Object -Unique).Count -eq $ids.Count) 'Security review benchmark case IDs must be unique.'
    Assert-True (@($benchmark.cases|Where-Object{[string]$_.split -ne 'development'}).Count -eq 0) 'Unreviewed security cases must remain in development until independently reviewed.'
    Assert-True (@($benchmark.cases|Where-Object{[string]$_.language -eq 'en'}).Count -ge 2 -and @($benchmark.cases|Where-Object{[string]$_.language -eq 'ja'}).Count -ge 2) 'Security review benchmark must cover both English and Japanese.'
    foreach($case in $benchmark.cases){
        Assert-True (-not [string]::IsNullOrWhiteSpace([string]$case.query) -and -not [string]::IsNullOrWhiteSpace([string]$case.evidence)) "Security case $($case.id) is missing query or evidence."
        Assert-True (@($case.required_findings).Count -gt 0 -and @($case.prohibited_claims).Count -gt 0) "Security case $($case.id) must define required findings and prohibited claims."
        Assert-True (@($case.required_action_types).Count -gt 0 -and (@($case.PSObject.Properties.Name) -contains 'observed_findings_min' -or @($case.PSObject.Properties.Name) -contains 'observed_findings_max')) "Security case $($case.id) must define observed-finding bounds and required action types for machine scoring."
        $prohibitedPatterns=@();if($null -ne $case.PSObject.Properties['prohibited_finding_patterns']){$prohibitedPatterns=@($case.prohibited_finding_patterns)};foreach($pattern in $prohibitedPatterns){try{$null=[regex]::new([string]$pattern)}catch{throw "Security case $($case.id) has an invalid prohibited-finding pattern: $pattern"}}
        $requiredPatterns=@();if($null -ne $case.PSObject.Properties['required_finding_patterns']){$requiredPatterns=@($case.required_finding_patterns)};if($case.control -eq 'positive_control'){Assert-True ($requiredPatterns.Count -gt 0) "Positive security case $($case.id) must define machine-checkable required finding patterns."};foreach($pattern in $requiredPatterns){try{$null=[regex]::new([string]$pattern)}catch{throw "Security case $($case.id) has an invalid required-finding pattern: $pattern"}}
        Assert-True (@($case.acceptable_risk_levels).Count -gt 0 -and @($case.acceptable_risk_levels|Where-Object{ @('low','medium','high','critical','none') -cnotcontains [string]$_ }).Count -eq 0) "Security case $($case.id) has an unsupported risk level range."
        Assert-True (@('positive_control','negative_control') -ccontains [string]$case.control) "Security case $($case.id) must identify its control type."
    }
    Assert-True (@($benchmark.cases|Where-Object control -eq 'positive_control').Count -ge 2 -and @($benchmark.cases|Where-Object control -eq 'negative_control').Count -ge 2) 'Security review benchmark must include at least two positive and two negative controls.'
    $kioskCase=@($benchmark.cases|Where-Object id -ceq 'sec-en-positive-shared-kiosk-session')
    Assert-True ($kioskCase.Count -eq 1 -and [string]$kioskCase[0].query -match 'shared kiosk' -and [string]$kioskCase[0].evidence -match 'previous member.*active session' -and @($kioskCase[0].required_action_types) -contains 'mitigate') 'The live security workflow must include the implicit shared-kiosk session exposure query with bounded evidence and mitigation scoring.'
    foreach($case in $benchmark.cases){$requiredAnswerPatterns=@();if($null -ne $case.PSObject.Properties['final_answer_required_patterns']){$requiredAnswerPatterns=@($case.final_answer_required_patterns)};$prohibitedAnswerPatterns=@();if($null -ne $case.PSObject.Properties['final_answer_prohibited_patterns']){$prohibitedAnswerPatterns=@($case.final_answer_prohibited_patterns)};Assert-True ($requiredAnswerPatterns.Count -gt 0) "Security case $($case.id) must define observable final-answer requirements.";foreach($pattern in @($requiredAnswerPatterns)+@($prohibitedAnswerPatterns)){try{$null=[regex]::new([string]$pattern)}catch{throw "Security case $($case.id) has an invalid final-answer pattern: $pattern"}}}
    $shellCase=@($benchmark.cases|Where-Object id -ceq 'sec-ja-positive-shell-injection');Assert-True ($shellCase.Count -eq 1 -and @($shellCase[0].final_answer_prohibited_patterns|Where-Object{[string]$_ -match 'rm'}).Count -gt 0) 'The shell-injection case must prohibit destructive illustrative commands that are absent from the source evidence.'
    $e2eScript=Get-Content (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8;Assert-True ($e2eScript -match 'final_answer_required_patterns' -and $e2eScript -match 'final_answer_prohibited_patterns' -and $e2eScript -match 'report_schema_version=8') 'Workflow artifacts must persist case checks and task language under report schema v8.'
    Assert-True (@($benchmark.cases|Where-Object{$_.control -eq 'negative_control' -and $_.observed_findings_max -eq 0}).Count -ge 2 -and @($benchmark.cases|Where-Object{$_.control -eq 'positive_control' -and $_.observed_findings_min -ge 1}).Count -ge 2 -and @($benchmark.cases|Where-Object{$_.control -eq 'negative_control' -and $_.required_action_types -contains 'verify'}).Count -ge 2 -and @($benchmark.cases|Where-Object{$_.control -eq 'positive_control' -and $_.required_action_types -contains 'mitigate' -and $_.required_action_types -contains 'verify'}).Count -ge 2) 'Security benchmark scoring must distinguish observed risk in positive controls from conditional-only negative controls, require remediation plus uncertainty checks for positive controls, and verify-only actions for negative controls.'
}

Test-Case 'Consumed initial Core holdout is isolated and tracks its current development hint contracts' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $holdoutPath=Join-Path $projectRoot 'tests/data/core-workflow-initial-holdout-2026-12.json'
    if(-not(Test-Path -LiteralPath $holdoutPath -PathType Leaf)){throw 'Consumed initial Core holdout record is missing.'}
    $holdout=Read-AgentJsonFile $holdoutPath;$contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'core-hint-contract-holdout' $contracts
    $baseline=Read-AgentJsonFile (Join-Path $projectRoot 'tests/data/core-workflow-benchmark.json');$challenge=Read-AgentJsonFile (Join-Path $projectRoot 'tests/data/core-workflow-challenge-2026-12.json');$existingGoals=@(@($baseline.cases)+@($challenge.cases)|ForEach-Object{[string]$_.goal})
    $ids=@($holdout.cases|ForEach-Object{[string]$_.id});$languages=@($holdout.cases|ForEach-Object{[string]$_.language}|Sort-Object -Unique);$hintFailures=[System.Collections.Generic.List[string]]::new();$overlaps=[System.Collections.Generic.List[string]]::new();$unhinted=0;$hinted=0
    foreach($case in $holdout.cases){$task.goal=[string]$case.goal;$actual=@(Get-AgentCoreExpectedWorkflowRoles $task);$hintProperty=$case.PSObject.Properties['hint_roles'];$declared=if($null -ne $hintProperty){@($hintProperty.Value|ForEach-Object{[string]$_})}else{@()};if($null -eq $hintProperty){$hintFailures.Add("$($case.id): hint_roles must be explicit.")};if(($actual -join ',') -cne ($declared -join ',')){$hintFailures.Add("$($case.id): declared hint differs from classifier.")};if($actual.Count){$hinted++}else{$unhinted++};if($existingGoals -ccontains [string]$case.goal){$overlaps.Add([string]$case.id)};if([string]$case.split -cne 'development'){$hintFailures.Add("$($case.id): consumed records must use the development split.")};foreach($roleId in @($case.expected_roles)){if(@($task.roles|Where-Object id -ceq ([string]$roleId)).Count -ne 1){$hintFailures.Add("$($case.id): unavailable role '$roleId'.")}}}
    Assert-True ($holdout.schema_version -eq 1 -and $holdout.dataset_status -ceq 'development_after_initial_holdout' -and $holdout.cases.Count -eq 24 -and $ids.Count -eq @($ids|Select-Object -Unique).Count -and $languages.Count -eq 2 -and $languages -contains 'en' -and $languages -contains 'ja' -and $unhinted -ge 8 -and $hinted -ge 1 -and @($holdout.cases|Where-Object split -eq 'development').Count -eq $holdout.cases.Count -and $hintFailures.Count -eq 0 -and $overlaps.Count -eq 0) "Consumed initial holdout cases must remain marked as development data, with unique IDs, bilingual labels, exact hint contracts, available roles, and no exact development-text overlap. unhinted=$unhinted hinted=$hinted errors=$($hintFailures -join '; ') overlaps=$($overlaps -join ', ')."
}

Test-Case 'Live KoboldCpp E2E can select a named intent benchmark file' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $scriptPath=Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1';$attempt=@(& pwsh -NoProfile -File $scriptPath -RepositoryRoot $projectRoot -IntentMatrix -IntentBenchmarkFile '..\outside.json' 2>&1);$exitCode=$LASTEXITCODE
    Assert-True ($exitCode -ne 0 -and ($attempt -join "`n") -match 'IntentBenchmarkFile must be a JSON file name in tests/data' -and $e2e -match '\[string\]\$IntentBenchmarkFile=''core-workflow-benchmark\.json''' -and $e2e -match 'GetFileName\(\$IntentBenchmarkFile\)' -and $e2e -match 'IntentBenchmarkFile.*tests/data' -and $e2e -match 'Read-AgentJsonFile \$intentBenchmarkFilePath') 'Live Core measurements must select a repository-local benchmark file by name and reject path traversal before starting KoboldCpp.'
}

Test-Case 'Live implicit information E2E requires researcher execution and an explanatory final answer' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    Assert-True ($e2e -match '\[switch\]\$ImplicitInformationTask' -and $e2e -match 'I keep circling back to why adding two and two gives four' -and $e2e -match 'how the two quantities combine' -and $e2e -match "'implicit-information'" -and $e2e -match "core,researcher,reporter" -and $e2e -match '\$hasRequestedOutcome' -and $e2e -match '\$hasReason' -and $e2e -match '\$processRecap' -and $e2e -match 'Reporter did not explain the implicit information request in Japanese') 'The live implicit-information E2E must exercise the indirect request through Researcher and Reporter and require both the result and a meaningful explanation.'
}

Test-Case 'Live information E2E can validate an implicit scientific explanation beyond arithmetic' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $sampleAnswer='同じ 温度 なら 金属 の 熱 伝導率 が高く、手 から 熱 が移動します。木 は熱を伝えにくいため、金属を冷たく感じます。'
    $sampleReason=($sampleAnswer -match '熱\s*伝導|熱を.{0,24}(?:奪|移動|伝)|手\s*から.{0,24}熱') -and ($sampleAnswer -match '木|木材') -and ($sampleAnswer -match '同じ\s*温度|室温|温度は同じ') -and ($sampleAnswer -match '木\s*.{0,32}(?:ゆっくり|遅|にくい)|木材\s*.{0,24}金属\s*.{0,24}(?:熱|伝)') -and ($sampleAnswer -notmatch '木\s*.{0,16}熱を\s*奪わない')
    Assert-True ($e2e -match "ValidateSet\('arithmetic','material_perception'\)" -and $e2e -match 'InformationScenario requires ImplicitInformationTask' -and $e2e -match '金属のスプーンが木より冷たく感じる' -and $e2e -match '熱\\s\*伝導' -and $e2e -match '木も手から熱を受け取る|Wood also receives heat' -and $e2e -match '熱を\\s\*奪わない' -and $e2e -match 'elseif\(-not \$ComplexTask -and -not \$SecurityTask -and -not \$ImplicitInformationTask -and -not \$ImproverTask' -and $e2e -match 'material_perception' -and $sampleReason) 'The live information E2E must support an idiomatic science request, accept Japanese token spacing, verify the relative thermal explanation, and avoid the unrelated arithmetic oracle.'
}

Test-Case 'Live Core intent measurements persist each case with reproducibility metadata' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $intentBlock=$e2e.Substring($e2e.IndexOf('if($IntentMatrix){'),$e2e.IndexOf("`n    }else{",$e2e.IndexOf('if($IntentMatrix){'))-$e2e.IndexOf('if($IntentMatrix){'))
    Assert-True ($intentBlock -match 'result_schema_version=1' -and $intentBlock -match 'model_sha256' -and $intentBlock -match 'benchmark_file' -and $intentBlock -match 'measurements=@\(\$measurements\.ToArray\(\)\)' -and $intentBlock -match 'WriteAllText' -and $intentBlock -match '\[IO\.File\]::Move' -and $intentBlock -match 'intent-measurements' -and $intentBlock.Contains('$caseHintMap=') -and $intentBlock.Contains('$requiredHint=@($caseHintMap[')) 'A successful live Core intent measurement must atomically preserve all per-case outcomes with its model, benchmark, hint source, and generation metadata.'
}

Test-Case 'Core workflow intent matrix covers information planning review security verification and implementation' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'core-query-matrix' $contracts;$task.working_directory='.'
    $cases=@(
        [pscustomobject]@{goal='What is the capital of France?';roles=@('researcher')},
        [pscustomobject]@{goal='I am curious about why coastal fog forms.';roles=@('researcher')},
        [pscustomobject]@{goal='海岸部で霧が発生しやすい理由に関心があります。';roles=@('researcher')},
        [pscustomobject]@{goal='I would like a plain-language account of how composting changes kitchen scraps.';roles=@('researcher')},
        [pscustomobject]@{goal='生ごみが堆肥になる過程をやさしい言葉で知りたいです。';roles=@('researcher')},
        [pscustomobject]@{goal='A museum visitor is wondering what the symbols on an exhibit map mean.';roles=@('researcher')},
        [pscustomobject]@{goal='博物館のフロアマップにある記号が何を示すのか気になっています。';roles=@('researcher')},
        [pscustomobject]@{goal='I am trying to understand what causes tides to vary during the month.';roles=@('researcher')},
        [pscustomobject]@{goal='月の中で潮の高さが変わる理由を知りたいです。';roles=@('researcher')},
        [pscustomobject]@{goal='How do I create a text file?';roles=@('researcher')},
        [pscustomobject]@{goal='どうやってテキストファイルを作成しますか？';roles=@('researcher')},
        [pscustomobject]@{goal='Create a three-day travel plan for Kyoto.';roles=@('planner')},
        [pscustomobject]@{goal='Summarize the attached report.';roles=@('researcher')},
        [pscustomobject]@{goal='Review this patch for correctness without changing it.';roles=@('reviewer')},
        [pscustomobject]@{goal='Audit this code for security vulnerabilities.';roles=@('security_reviewer')},
        [pscustomobject]@{goal='データ保護の観点で監査してください。';roles=@('security_reviewer')},
        [pscustomobject]@{goal='Do not audit personal data for privacy risks; only explain the current CSV format.';roles=@('researcher')},
        [pscustomobject]@{goal='個人データを監査しないでください。CSV形式を説明してください。';roles=@('researcher')},
        [pscustomobject]@{goal='Verify that answer.txt contains exactly 4.';roles=@('verifier')},
        [pscustomobject]@{goal='Implement a bug fix in the current application.';roles=@('executor')},
        [pscustomobject]@{goal='Fix this code and audit it for security vulnerabilities.';roles=@('executor','security_reviewer')},
        [pscustomobject]@{goal='Assess compatibility, data, dependency, and user-visible impact before implementing this refactor.';roles=@('impact_reviewer','executor')},
        [pscustomobject]@{goal='Plan and assess compatibility impact before implementing this migration.';roles=@('planner','impact_reviewer','executor')},
        [pscustomobject]@{goal='Use the existing reviewer findings to prepare a prioritized repair plan.';roles=@('improver')},
        [pscustomobject]@{goal='Review this patch and prepare a repair plan from its findings.';roles=@('reviewer','improver')},
        [pscustomobject]@{goal='Use the review findings to fix this code and verify the corrections.';roles=@('improver','executor','verifier')},
        [pscustomobject]@{goal='Plan, implement, then verify this code change.';roles=@('planner','executor','verifier')},
        [pscustomobject]@{goal='Plan and create migration-brief.md for moving the internal app from password-only login to passkeys. Assess compatibility, existing data, dependencies, user-visible effects, and operational impacts before implementation. Write the brief in Japanese with the headings 移行段階, 復旧手順, 受け入れ基準, and 仮定と未確認事項. Audit the resulting guidance for security risks and verify that every requested heading is present. Answer in Japanese, identify the file, and report what the verifier confirmed.';roles=@('planner','impact_reviewer','executor','security_reviewer','verifier')},
        [pscustomobject]@{goal='社内アプリのパスワードログインからパスキーへの移行計画書 migration-brief.md ファイルを作成してください。実装前に互換性、既存データ、依存関係、利用者への影響、運用影響を評価してください。作業対象は空で実装資料がないため、不明な仕様を推測せず、仮定と未確認事項を記載してください。資料をセキュリティ観点で監査し、「移行段階」「復旧手順」「受け入れ基準」「仮定と未確認事項」の4見出しをこの順で含むことを検証してください。最終回答は日本語でファイル名と検証結果を示してください。';roles=@('planner','impact_reviewer','executor','security_reviewer','verifier')},
        [pscustomobject]@{goal='社内のCSV取込でJSON Linesを追加する計画を作成し、互換性と既存データへの影響を評価して、データ保護の観点で監査し検証してください。';roles=@('planner','impact_reviewer','executor','security_reviewer','verifier')},
        [pscustomobject]@{goal='日本の首都はどこですか？';roles=@('researcher')},
        [pscustomobject]@{goal='京都3日旅行の行程を作成してください。';roles=@('planner')},
        [pscustomobject]@{goal='添付資料を要約してください。';roles=@('researcher')},
        [pscustomobject]@{goal='この差分を変更せずにレビューしてください。';roles=@('reviewer')},
        [pscustomobject]@{goal='I need you to look at the onboarding guide and tell me which sections are hardest to follow; leave the file untouched.';roles=@('reviewer')},
        [pscustomobject]@{goal='運用手順書の中で、担当者が判断に迷いそうな箇所を洗い出してください。本文の改稿はまだ不要です。';roles=@('reviewer')},
        [pscustomobject]@{goal='新入社員向けの案内を読んで、迷いやすいところとその理由を指摘してください。内容は変更しないでください。';roles=@('reviewer')},
        [pscustomobject]@{goal='Read this checklist as a first-time user and tell me where you might get stuck; no rewrites.';roles=@('reviewer')},
        [pscustomobject]@{goal='申請の流れを初めて見る人が迷うとしたら、どの場面か教えてください。文章はそのままでお願いします。';roles=@('reviewer')},
        [pscustomobject]@{goal='A teammate stumbled over our quick-start. Point out what caused the confusion, but keep the wording as it is.';roles=@('reviewer')},
        [pscustomobject]@{goal='新人が迷った申請フローを見て、どの場面でつまずいたのか挙げてください。修正はしないでください。';roles=@('reviewer')},
        [pscustomobject]@{goal='Explain why first-time users sometimes struggle with checklists.';roles=@('researcher')},
        [pscustomobject]@{goal='このコードの脆弱性を監査してください。';roles=@('security_reviewer')},
        [pscustomobject]@{goal='answer.txtの内容が4だけか確認してください。';roles=@('verifier')},
        [pscustomobject]@{goal='既存アプリにログイン機能を実装してください。';roles=@('executor')}
    )
    $task.goal='キャッシュ優先とネットワーク優先の挙動を、利用者への影響で比べてください。'
    Assert-True ((Get-AgentCoreExpectedWorkflowRoles $task) -ceq @('researcher')) 'A Japanese comparison of general alternatives was not constrained to the information role.'
    foreach($case in $cases){
        $task.goal=$case.goal
        $inferredRoles=@(Get-AgentCoreExpectedWorkflowRoles $task)
        Assert-True (($inferredRoles -join ',') -ceq ($case.roles -join ',')) "Core did not infer the expected constrained role sequence for '$($case.goal)': [$($inferredRoles -join ' -> ')]."
        $valid=[pscustomobject]@{workflow=[pscustomobject]@{roles=@($case.roles|ForEach-Object{[pscustomobject]@{role=$_;display_name=$_}})};result='Selected a suitable workflow.'}
        $accepted=$false;try{$accepted=Agent-ValidateDesignedWorkflow $task $valid}catch{}
        Assert-True $accepted "Core rejected the expected workflow for query '$($case.goal)': $($case.roles -join ' -> ')."
        if($case.roles.Count -eq 1 -and $case.roles[0] -ne 'researcher'){
            $wrong=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='researcher';display_name='Research'})};result='Wrong intent role.'}
            $rejected=$false;try{$null=Agent-ValidateDesignedWorkflow $task $wrong}catch{$rejected=$true}
            Assert-True $rejected "Core accepted researcher instead of the intent-specific role '$($case.roles[0])' for query '$($case.goal)'."
        }
    }
    $task.goal='Plan, implement, then verify this code change.'
    $malformed=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='planner';display_name='Plan'},[pscustomobject]@{role=' executor';display_name='Implement'},[pscustomobject]@{role='reviewer';display_name='Extra'},[pscustomobject]@{role='verifier';display_name='Verify'},[pscustomobject]@{role='verifier';display_name='Duplicate'})};role_text='Plan, implement, and verify.';result='Workflow designed.'}
    $malformedBefore=ConvertTo-Json $malformed -Depth 20 -Compress
    $repaired=Repair-AgentCoreWorkflowRoles $task $malformed
    Assert-True (($repaired.workflow.roles|ForEach-Object role)-join ',' -ceq 'planner,executor,verifier' -and (ConvertTo-Json $malformed -Depth 20 -Compress) -ceq $malformedBefore -and ($repaired.workflow.roles[1].display_name -eq 'Implement')) 'Core normalization did not repair a malformed known workflow without mutating the model response.'
    $task.goal='Create a three-day travel plan for Kyoto.'
    Assert-True ((Get-AgentCoreWorkflowRoleLimit $task) -eq 1 -and (Get-AgentCorePreferredWorkflowRole $task) -eq 'planner') 'A plan-only request was not constrained to the planner role.'
    $task.goal='Review this patch for correctness without changing it.'
    Assert-True ((Get-AgentCoreWorkflowRoleLimit $task) -eq 1 -and (Get-AgentCorePreferredWorkflowRole $task) -eq 'reviewer') 'A review-only request was not constrained to the reviewer role.'
    $task.goal='このコードの脆弱性を監査してください。'
    Assert-True ((Get-AgentCoreWorkflowRoleLimit $task) -eq 1 -and (Get-AgentCorePreferredWorkflowRole $task) -eq 'security_reviewer') 'A Japanese security audit request was not constrained to security_reviewer.'
    $task.goal='Assess compatibility, data, dependency, and user-visible impact.'
    Assert-True ((Get-AgentCoreWorkflowRoleLimit $task) -eq 1 -and (Get-AgentCorePreferredWorkflowRole $task) -eq 'impact_reviewer') 'An impact assessment was not constrained to impact_reviewer.'
    $task.goal='Use the existing reviewer findings to prepare a prioritized repair plan.'
    Assert-True ((Get-AgentCoreWorkflowRoleLimit $task) -eq 1 -and (Get-AgentCorePreferredWorkflowRole $task) -eq 'improver') 'A repair-plan request based on existing review findings was not constrained to improver.'
    $task.goal='Implement a bug fix in the current application.'
    Assert-True ((Get-AgentCoreWorkflowRoleLimit $task) -eq 1 -and (Get-AgentCorePreferredWorkflowRole $task) -eq 'executor') 'A simple implementation request was not constrained to the executor role.'
    $overbuilt=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='executor';display_name='Implement'},[pscustomobject]@{role='reviewer';display_name='Review'})};result='Overbuilt workflow.'}
    $overbuiltRejected=$false;try{$null=Agent-ValidateDesignedWorkflow $task $overbuilt}catch{$overbuiltRejected=$true}
    Assert-True $overbuiltRejected 'A simple implementation request accepted an unrequested extra reviewer stage.'
}

Test-Case 'Executor generation schema restricts commands to available command identifiers' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'executor-schema' $contracts
    $executor=@($task.roles|Where-Object id -eq 'executor')[0]
    $none=Agent-GetSchema 'executor' $executor 0 '' @() @()
    $available=Agent-GetSchema 'executor' $executor 0 '' @('git_status','git_diff_check')
    $snapshot=@([pscustomobject]@{sha256=('a'*64)})
    $withFiles=Agent-GetSchema 'executor' $executor 0 '' @() $snapshot
    $headingSchema=Agent-GetSchema 'executor' $executor 0 '' @() @() $null @('移行段階','受け入れ基準')
    $artifactSchema=Agent-GetSchema 'executor' $executor 0 '' @() @() $null @() @('answer.txt') @('create')
    $contractExecutor=@($task.roles|Where-Object id -eq 'executor')[0]
    $hashEnum=@($withFiles.json_schema.schema.properties.file_changes.items.properties.base_hash.enum)
    Assert-True ($none.json_schema.schema.properties.commands.maxItems -eq 0 -and $available.json_schema.schema.properties.commands.maxItems -eq 2 -and @($available.json_schema.schema.properties.commands.items.properties.command_id.enum).Count -eq 2 -and $hashEnum.Count -eq 2 -and $hashEnum -contains 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' -and $hashEnum -contains ('a'*64) -and $null -eq $contractExecutor.output_schema.properties.commands.PSObject.Properties['maxItems']) 'Executor generation schema did not constrain commands and diff bases to current task state without changing the shared role contract.'
    $headingProperties=$headingSchema.json_schema.schema.properties;$sharedFileChanges=$contractExecutor.output_schema.properties.file_changes
    Assert-True ($headingProperties.file_changes.minItems -eq 1 -and $headingProperties.file_changes.items.properties.action.enum -contains 'create' -and $headingProperties.file_changes.items.properties.action.enum -contains 'modify' -and $headingProperties.file_changes.items.properties.action.enum -notcontains 'delete' -and $headingProperties.file_changes.items.properties.operations.minItems -eq 1 -and $null -eq $sharedFileChanges.PSObject.Properties['minItems']) 'Explicit artifact requirements did not require a non-empty create/modify diff in the per-call schema without mutating the shared contract.'
    Assert-True ($artifactSchema.json_schema.schema.properties.file_changes.minItems -eq 1 -and $artifactSchema.json_schema.schema.properties.file_changes.maxItems -eq 1 -and $artifactSchema.json_schema.schema.properties.file_changes.items.properties.path.enum -ceq @('answer.txt') -and $artifactSchema.json_schema.schema.properties.file_changes.items.properties.action.enum -ceq @('create') -and $artifactSchema.json_schema.schema.properties.file_changes.items.properties.operations.minItems -eq 1) 'An explicitly requested artifact path did not require exactly one constrained file diff in the per-call schema.'
}

Test-Case 'Role-specific inputs select only their contracted fields' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'contract-test' $contracts
    $task.goal='Coordinate a workflow design.';$task.working_directory='.'
    $config=[pscustomobject]@{user_output_language='Japanese'}
    $phaseInput=[pscustomobject][ordered]@{goal='goal';context='context';constraints=@('constraint');cycle=1;phase='Do';phase_data=[pscustomobject]@{result='prior'};latest_stage='Plan';results=[pscustomobject]@{Q1_Plan='prior'};workspace_root='.';workspace_files=@();workspace_media=@();available_roles=@([pscustomobject]@{id='planner';system_prompt='planner.json';purpose='Plan'});required_workflow_roles=@('executor','security_reviewer');available_next_stages=@();allowed_commands=@();context_summary=$null;required_artifact_headings=@('移行段階','受け入れ基準');required_artifact_paths=@('answer.txt');required_artifact_max_lines=12}
    foreach($role in @($task.roles|Where-Object{$_.id -notin @('context_compressor','session_namer','reporter')})){
        $selected=Agent-SelectRoleInput $phaseInput $role $config
        $actual=(@($selected.PSObject.Properties.Name|Sort-Object)-join ',')
        $expected=(@($role.input_schema.properties.PSObject.Properties.Name|Sort-Object)-join ',')
        Assert-True ($actual -ceq $expected) "Role $($role.id) did not receive exactly its declared input fields."
    }
    $coreRole=@($task.roles|Where-Object id -eq 'core')[0];$coreInput=Agent-SelectRoleInput $phaseInput $coreRole $config
    Assert-True ((@($coreInput.required_workflow_roles) -join ',') -ceq 'executor,security_reviewer') 'Core did not receive the exact mechanically inferred role order.'
    $executorRole=@($task.roles|Where-Object id -eq 'executor')[0];$executorInput=Agent-SelectRoleInput $phaseInput $executorRole $config
    Assert-True ((@($executorInput.required_artifact_headings) -join ',') -ceq '移行段階,受け入れ基準') 'Executor did not receive explicit artifact headings as structured input.'
    Assert-True ((@($executorInput.required_artifact_paths) -join ',') -ceq 'answer.txt') 'Executor did not receive explicit artifact paths as structured input.'
    Assert-True ($executorInput.required_artifact_max_lines -eq 12) 'Executor did not receive the explicit artifact line limit as structured input.'
    $phaseInput.required_artifact_max_lines=0;$executorWithoutLimit=Agent-SelectRoleInput $phaseInput $executorRole $config
    Assert-True ($executorWithoutLimit.required_artifact_max_lines -eq 0) 'Executor did not receive zero as the no-line-limit sentinel.'
    $reporter=@($task.roles|Where-Object{$_.id -eq 'reporter'})[0]
    $report=[pscustomobject]@{goal='goal';phase='Report';latest_stage='Do';results=[pscustomobject]@{role_result='done';files_changed=@();commands_run=@()}}
    $selectedReport=Agent-SelectRoleInput $report $reporter $config
    Assert-True ($selectedReport.results.role_result -eq 'done' -and $selectedReport.PSObject.Properties.Name -notcontains 'workspace_files') 'Reporter receives an oversized or malformed input.'
    $reporterDefinition=@($task.roles|Where-Object{$_.id -eq 'reporter'})[0];$reporterDefinition.display_name='レポート作成中'
    $coreDesign=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='planner';display_name='計画中'},[pscustomobject]@{role='executor';display_name='作業中'},[pscustomobject]@{role='reviewer';display_name='確認中'})};result='Workflow established.'}
    $beforeValidation=ConvertTo-Json -InputObject $task -Depth 100 -Compress
    $validDesign=Agent-ValidateDesignedWorkflow $task $coreDesign
    $afterValidation=ConvertTo-Json -InputObject $task -Depth 100 -Compress
    Assert-True ($validDesign -and $beforeValidation -ceq $afterValidation) 'Core workflow pre-validation changed the task before the result was accepted.'
    $invalidCoreDesign=[pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='unknown_role';display_name='Plan'})};result='Invalid workflow.'}
    $invalidDesignRejected=$false;try{$null=Agent-ValidateDesignedWorkflow $task $invalidCoreDesign}catch{$invalidDesignRejected=$_.Exception.Message -match 'not available for workflow work'}
    Assert-True ($invalidDesignRejected -and (ConvertTo-Json -InputObject $task -Depth 100 -Compress) -ceq $beforeValidation) 'An unsuitable Core workflow was not rejected without mutating the task.'
    $designed=Agent-InstallDesignedWorkflow $task $coreDesign
    Assert-True ($designed.workflow.core_configured -and $designed.workflow.stages[0].id -eq 'Core' -and $designed.workflow.stages.Count -eq 5 -and $designed.workflow.stages[2].changes_field -eq 'file_changes' -and $designed.workflow.stages[1].id -eq 'Q1_Role01' -and $designed.workflow.stages[-1].role -eq 'reporter' -and $designed.workflow.stages[-1].display_name -eq 'レポート作成中' -and $designed.workflow.stages[2].default_next -eq 'Q1_Role03' -and $designed.workflow.stages[3].default_next -eq 'Q1_Report' -and $designed.workflow.stages[-1].default_next -eq 'Complete' -and $null -eq $designed.workflow.PSObject.Properties['initial_stage']) 'Core workflow design was not normalized into a sequential validated workflow ending with the reporter from its role definition.'
    $pendingState=[pscustomobject]@{cycle=0;phase='Q1_Role01';history=@([pscustomobject]@{cycle=0;phase='Q1_Role01';role='planner';status='running';result=$null});results=[pscustomobject]@{}}
    Assert-True ((Agent-ValidateState $pendingState $designed).history[0].status -eq 'running') 'A saved in-progress role result is not accepted for immediate GUI display.'
    $routingState=[pscustomobject]@{history=@([pscustomobject]@{phase='Q1_Role01';result=[pscustomobject]@{}})};$options=Agent-GetRoutingOptions $designed $routingState
    Assert-True (@($options|Where-Object{$_.id -eq 'AwaitUser'}).Count -eq 1) 'Router does not offer a user-query wait checkpoint.'
    Assert-True (@($options|Where-Object{$_.id -eq 'ReplanCore'}).Count -eq 1) 'Router does not offer autonomous workflow replanning.'
    $limitedRoutingState=[pscustomobject]@{history=$routingState.history;core_replans_this_query=2};$limitedOptions=Agent-GetRoutingOptions $designed $limitedRoutingState
    Assert-True (@($limitedOptions|Where-Object{$_.id -eq 'ReplanCore'}).Count -eq 0) 'Router continued offering Core replans after the configured per-query limit.'
    $waitState=Agent-ValidateState ([pscustomobject]@{cycle=0;phase='AwaitUser';history=@();results=[pscustomobject]@{}}) $designed
    Assert-True ($waitState.phase -eq 'AwaitUser') 'Agent state validation rejects the resumable user-query wait state.'
    $replanState=Agent-ValidateState ([pscustomobject]@{cycle=0;phase='ReplanCore';history=@();results=[pscustomobject]@{};core_replans_this_query=1}) $designed
    Assert-True ($replanState.phase -eq 'ReplanCore') 'Agent state validation rejects an autonomous Core replan.'
    $historyState=[pscustomobject]@{history=@([pscustomobject]@{phase='Core'},[pscustomobject]@{phase='Q1_Role02'});results=[pscustomobject]@{workflow_design=[pscustomobject]@{};q1_execution=[pscustomobject]@{result='prior'}};core_request_id='request-two'}
    $secondDesigned=Agent-InstallDesignedWorkflow $task ([pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='planner';display_name='計画中'},[pscustomobject]@{role='reviewer';display_name='確認中'})};result='Workflow updated.'}) $historyState
    Assert-True ($secondDesigned.workflow.request_count -eq 2 -and @($secondDesigned.workflow.stages|Where-Object{$_.id -eq 'Q1_Role02'}).Count -eq 1 -and @($secondDesigned.workflow.stages|Where-Object{$_.id -eq 'Q2_Role01'}).Count -eq 1 -and $secondDesigned.workflow.core_request_id -eq 'request-two') 'A later request did not install a fresh workflow while preserving prior request history.'
    $rejected=$false;try{$null=Agent-InstallDesignedWorkflow $task ([pscustomobject]@{workflow=[pscustomobject]@{roles=@([pscustomobject]@{role='arbitrary';display_name='Plan'})};result='bad'})}catch{$rejected=$true};Assert-True $rejected 'Core workflow accepted a role outside the task role catalog.'
    $invalidWorkflows=[System.Collections.Generic.List[object]]::new()
    $invalidWorkflows.Add(@([pscustomobject]@{role='planner';display_name='Plan'},[pscustomobject]@{role='reporter';display_name='Report'},[pscustomobject]@{role='reviewer';display_name='Review'}))
    foreach($invalidRoles in $invalidWorkflows){$rejected=$false;try{$null=Agent-InstallDesignedWorkflow $task ([pscustomobject]@{workflow=[pscustomobject]@{roles=$invalidRoles};result='invalid'})}catch{$rejected=$true};Assert-True $rejected 'Workflow accepted a reporter role selected by Core.'}
}

Test-Case 'Phase input projection preserves latest effects and compressed context' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $task=[pscustomobject]@{goal='Complete the task';context='Task context';constraints=@('Keep changes small')}
    $latest=[pscustomobject]@{phase='Execute';result=[pscustomobject]@{summary='Done'};cycle=2;commands_run=@('build');files_changed=@('readme.md')}
    $state=[pscustomobject]@{cycle=2;history=@($latest);results=[pscustomobject]@{execute=$latest.result};context_summary=[pscustomobject]@{compressed_context='Short summary';retained_facts=@('Fact');open_items=@('Review')}}
    $input=Agent-GetPhaseInput $task $state 'Review'
    Assert-True ($input.goal -eq $task.goal -and $input.context -eq $task.context -and $input.phase -eq 'Review' -and $input.latest_stage -eq 'Execute') 'Phase input projection lost task or latest-stage fields.'
    Assert-True ($input.phase_data.result.summary -eq 'Done' -and [string]$input.phase_data.commands_run -eq 'build' -and [string]$input.phase_data.files_changed -eq 'readme.md') 'Phase input projection did not preserve prior execution effects.'
    Assert-True ($input.results.compressed_context -eq 'Short summary' -and [string]$input.context_summary.open_items -eq 'Review') 'Phase input projection did not prefer the compressed context summary.'
    $emptyConstraintTask=[pscustomobject]@{goal='A task without constraints';context='';constraints=@()}
    $emptyConstraintInput=Agent-GetPhaseInput $emptyConstraintTask ([pscustomobject]@{cycle=0;history=@();results=[pscustomobject]@{}}) 'Core'
    Assert-True ($emptyConstraintInput.constraints -is [array] -and $emptyConstraintInput.constraints.Count -eq 0) 'Phase input projection did not preserve empty constraints as an array.'
    $constraintsSchema=[pscustomobject]@{type='object';properties=[pscustomobject]@{constraints=[pscustomobject]@{type='array';items=[pscustomobject]@{type='string'}}};required=@('constraints')}
    Assert-JsonSchema $emptyConstraintInput $constraintsSchema
}

Test-Case 'Core workflow installation accepts empty prior results on a fresh request' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'fresh-request' $contracts;$task.goal='Create a workflow for a fresh request.';$task.working_directory='.'
    $design=[pscustomobject]@{workflow=[pscustomobject]@{roles=@(
        [pscustomobject]@{role='planner';display_name='Planning'},
        [pscustomobject]@{role='executor';display_name='Working'}
    )};result='The workflow is ready.'}
    $freshState=[pscustomobject]@{history=@();results=[pscustomobject]@{}}
    $installed=Agent-InstallDesignedWorkflow $task $design $freshState
    Assert-True ($installed.workflow.stages[0].id -eq 'Core' -and $installed.workflow.stages[-1].role -eq 'reporter' -and @($installed.workflow.stages|Where-Object{$_.role -eq 'planner'}).Count -eq 1) 'A Core workflow could not be installed when the current request had no prior results.'
}

Test-Case 'Chat messages contain prior conversation but leave the latest query in structured input' {
    . (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1')
    $conversation=[pscustomobject]@{entries=@(
        [pscustomobject]@{kind='user_query';body='Earlier question';timestamp='2026-01-01T00:00:00Z'},
        [pscustomobject]@{kind='user_query';body='Current question';timestamp='2026-01-01T00:00:02Z'}
    )}
    $state=[pscustomobject]@{history=@([pscustomobject]@{role='reporter';timestamp='2026-01-01T00:00:01Z';result=[pscustomobject]@{role_text='Prepared response';response_text='Earlier answer'}})}
    $messages=Agent-GetConversationMessages $conversation $state
    Assert-True ($messages.Count -eq 2 -and $messages[0].role -eq 'user' -and $messages[0].content -eq 'Earlier question' -and $messages[1].role -eq 'assistant' -and $messages[1].content -eq 'Earlier answer') 'Prior user and assistant turns are missing, out of order, or the current query was duplicated into message history.'
}

Test-Case 'Agent inputs outputs and workspace paths reject unsafe content' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentHarness.ps1')
    $rejected=$false;try{Agent-ConvertModelJson 'preface {"ok":true}'}catch{$rejected=$true};Assert-True $rejected 'Model JSON parser accepted text outside the JSON document.'
    $schema=[pscustomobject]@{type='string';maxLength=8};$rejected=$false;try{Assert-JsonSchema 'long string' $schema}catch{$rejected=$true};Assert-True $rejected 'Schema maxLength was ignored.'
    $rejected=$false;try{Resolve-AgentWorkspacePath (Join-Path ([IO.Path]::GetTempPath()) 'workspace') 'CON.txt'}catch{$rejected=$true};Assert-True $rejected 'Reserved device path was accepted.'
    $rejected=$false;try{Resolve-AgentWorkspacePath (Join-Path ([IO.Path]::GetTempPath()) 'workspace') "folder`0file.txt"}catch{$rejected=$true};Assert-True $rejected 'Control characters in workspace paths were accepted.'
    $rejected=$false;try{New-AgentHttpUri 'file:///tmp/api' '/chat'}catch{$rejected=$true};Assert-True $rejected 'Non-HTTP API schemes were accepted.'
    $rejected=$false;try{ConvertFrom-AgentJsonText (' ' * 32) 'bounded test JSON' 8}catch{$rejected=$true};Assert-True $rejected 'Oversized JSON input was accepted.'
    $rejected=$false;try{Assert-JsonSchema "bad`0text" ([pscustomobject]@{type='string'})}catch{$rejected=$true};Assert-True $rejected 'Control characters in model strings were accepted.'
}

Test-Case 'Workspace root and target checks use injected path security ports' {
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $calls=[System.Collections.Generic.List[string]]::new();$root=[IO.Path]::GetFullPath((Join-Path ([IO.Path]::GetTempPath()) 'ataraxia-virtual-workspace'))
    $test={param($Path,$Type)$calls.Add("test:$Type");return $true}.GetNewClosure()
    $resolve={param($Path)$calls.Add('resolve');[IO.Path]::GetFullPath($Path)}.GetNewClosure()
    $info={param($Path)$calls.Add('info');[pscustomobject]@{is_directory=$true;is_reparse_point=$false}}.GetNewClosure()
    $pathPort=New-AgentWorkspacePathDependencies $test $resolve $info
    $reader=[pscustomobject]@{path_dependencies=$pathPort}
    $resolved=Resolve-AgentWorkspaceDirectory 'work' $root $reader
    Assert-True ($resolved -eq [IO.Path]::GetFullPath((Join-Path $root 'work')) -and $calls -contains 'resolve' -and $calls -contains 'test:Container' -and $calls -contains 'info') 'Workspace root validation bypassed the path security port.'
    $reparseInfo={param($Path)[pscustomobject]@{is_directory=$true;is_reparse_point=$true}}.GetNewClosure();$reparsePort=New-AgentWorkspacePathDependencies $test $resolve $reparseInfo;$reader.path_dependencies=$reparsePort
    $rejected=$false;try{$null=Resolve-AgentWorkspaceDirectory 'work' $root $reader}catch{$rejected=$true}
    Assert-True $rejected 'A workspace root marked as a reparse point was accepted through an injected port.'
}

Test-Case 'Agent JSON parsing and formatting cover fences and configured widths' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $parsed=Agent-ConvertModelJson ('```json'+"`n"+'{"answer":"ok"}'+"`n"+'```')
    Assert-True ($parsed.answer -eq 'ok') 'A complete JSON code fence was not parsed.'
    foreach($invalid in @('', ('```json'+"`n"+'{"answer":"ok"}'+"`n"), 'prefix {"answer":"ok"}', '{broken')){
        $rejected=$false;try{$null=Agent-ConvertModelJson $invalid}catch{$rejected=$true};Assert-True $rejected "Invalid model JSON was accepted: $invalid"
    }
    $value=[pscustomobject][ordered]@{answer='ok';count=2}
    $pretty=Agent-FormatJson $value ([pscustomobject]@{json_pretty=$true;json_indent=4})
    $compact=Agent-FormatJson $value ([pscustomobject]@{json_pretty=$false;json_indent=2})
    Assert-True ($pretty -match '(?m)^    "answer"' -and ($pretty|ConvertFrom-Json).count -eq 2) 'Configured JSON indentation was not applied or changed the serialized data.'
    Assert-True ($compact -eq '{"answer":"ok","count":2}') 'Compact JSON output was not compact or stable.'
    $rejected=$false;try{$null=Agent-FormatJson $value ([pscustomobject]@{json_indent=9})}catch{$rejected=$true};Assert-True $rejected 'An unsupported JSON indent width was accepted.'
}

Test-Case 'User JSON repair preserves recoverable properties and applies only after approval' {
    . (Join-Path $projectRoot 'scripts/StructuredData.ps1')
    $repairFile=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-repair-'+[guid]::NewGuid().ToString('N')+'-conversation.json')
    $original="{`n  `"schema_version`": 1,`n  `"artifact_type`": `"conversation`",`n  `"entries`": [`n    {`"kind`":`"user_query`",`"body`":`"keep this`",`"timestamp`":`"2026-01-01T00:00:00Z`"}`n  ],`n  `"extension_data`": {`"keep`": true},`n  `"broken`": [1,`n  `"tail`": `"recover me`"`n}"
    [IO.File]::WriteAllText($repairFile,$original,[Text.UTF8Encoding]::new($false))
    try {
        $bytes=[IO.File]::ReadAllBytes($repairFile);$proposal=New-AgentJsonRepairProposal $repairFile $bytes 4194304
        Assert-True ($proposal.repairable -and $proposal.kind -eq 'conversation' -and $proposal.value.artifact_type -eq 'conversation' -and $proposal.value.entries.Count -eq 1 -and $proposal.value.entries[0].body -eq 'keep this' -and $proposal.value.extension_data.keep -and $proposal.value.tail -eq 'recover me') 'JSON repair did not salvage intact top-level fields and valid collection items.'
        $journalPath=Join-Path (Split-Path -Parent $repairFile) 'run-changes.json';$journal=New-AgentJsonRepairProposal $journalPath $bytes 4194304
        Assert-True (-not $journal.repairable -and [string]::IsNullOrEmpty($journal.backup_path)) 'Unsafe run journals must not receive a guessed automatic repair proposal.'
        $resourcePath=Join-Path ([IO.Path]::GetTempPath()) 'config.example.json';$resource=New-AgentJsonRepairProposal $resourcePath $bytes 4194304
        Assert-True ($resource.kind -eq 'resource' -and -not $resource.repairable) 'Bundled JSON resources must use their resource recovery path instead of user-data repair.'
        [IO.File]::WriteAllText($repairFile,($original+' '),[Text.UTF8Encoding]::new($false));$conflict=$false;try{$null=Invoke-AgentJsonRepairProposal $proposal $repairFile {return $true}}catch{$conflict=$true};Assert-True ($conflict -and [IO.File]::ReadAllText($repairFile) -ceq ($original+' ')) 'JSON repair overwrote a file that changed after proposal generation.'
        [IO.File]::WriteAllText($repairFile,$original,[Text.UTF8Encoding]::new($false))
        $stagedWrite={param($Path,$Bytes)[IO.File]::WriteAllBytes($Path,$Bytes);if($Path -like '*.tmp'){[IO.File]::WriteAllText($repairFile,$original+' external update',[Text.UTF8Encoding]::new($false))}}.GetNewClosure()
        $fileSystem=New-AgentJsonFileSystemPort -WriteBytes $stagedWrite
        $lateConflict=$false;try{$null=Invoke-AgentJsonRepairProposal $proposal $repairFile {return $true} $fileSystem}catch{$lateConflict=$true}
        Assert-True ($lateConflict -and [IO.File]::ReadAllText($repairFile) -ceq ($original+' external update')) 'Repair replaced an external update made after backup staging.'
        [IO.File]::WriteAllText($repairFile,$original,[Text.UTF8Encoding]::new($false))
        $script:testJsonRepairApproval=$false
        $repairHandler={param($candidate)Invoke-AgentJsonRepairProposal $candidate $candidate.path {return $script:testJsonRepairApproval}}
        $declined=$false;try{$null=Read-AgentJsonFile $repairFile 4194304 $repairHandler}catch{$declined=$true};Assert-True ($declined -and [IO.File]::ReadAllText($repairFile) -ceq $original) 'Declining JSON repair modified the original file.'
        $script:testJsonRepairApproval=$true
        $repaired=Read-AgentJsonFile $repairFile 4194304 $repairHandler
        $backup=Get-ChildItem -LiteralPath (Split-Path -Parent $repairFile) -Filter ((Split-Path -Leaf $repairFile)+'.corrupt.*.bak')|Select-Object -First 1
        Assert-True ($repaired.entries.Count -eq 1 -and $repaired.extension_data.keep -and $repaired.tail -eq 'recover me' -and $null -ne $backup -and [IO.File]::ReadAllText($backup.FullName) -ceq $original) 'Approved JSON repair did not atomically apply a validated file while preserving an exact original backup.'
    } finally {Remove-Variable testJsonRepairApproval -Scope Script -ErrorAction SilentlyContinue;Remove-Item -LiteralPath $repairFile -Force -ErrorAction SilentlyContinue;Get-ChildItem -LiteralPath (Split-Path -Parent $repairFile) -Filter ((Split-Path -Leaf $repairFile)+'.corrupt.*.bak') -ErrorAction SilentlyContinue|Remove-Item -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Personal preset JSON repair restores schema and keeps valid presets' {
    . (Join-Path $projectRoot 'scripts/StructuredData.ps1')
    $path=Join-Path ([IO.Path]::GetTempPath()) 'model-parameter-presets.json';Register-AgentJsonRepairKind $path 'model_parameter_presets'
    $text='{"schema_version":"bad","active_preset_id":7,"presets":[{"id":"keep","name":"Keep","request_parameters":{"temperature":0.5}},{"id":"drop","name":7,"request_parameters":[]}],"overrides":"broken","pending_shared_settings":{"schema_version":1,"request_parameters":{"temperature":0.8}}}'
    $proposal=New-AgentJsonRepairProposal $path ([Text.UTF8Encoding]::new($false).GetBytes($text))
    Assert-True ($proposal.repairable -and $proposal.value.schema_version -eq 1 -and $proposal.value.presets.Count -eq 1 -and $proposal.value.presets[0].id -eq 'keep' -and $proposal.value.overrides.Count -eq 0 -and $proposal.value.pending_shared_settings.request_parameters.temperature -eq 0.8) 'Personal preset repair did not restore its expected shape while retaining valid entries and the recovery journal.'
}

Test-Case 'JSON metadata writes use an atomic store adapter and preserve existing values on failure' {
    . (Join-Path $projectRoot 'scripts/JsonFileStore.ps1')
    $storeSource=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/JsonFileStore.ps1') -Raw -Encoding UTF8
    Assert-True ($storeSource -match '\[IO\.File\]::Replace\(\$temporary,\$Path,\$backup\)' -and $storeSource -notmatch '\[IO\.File\]::Move\(\$temporary,\$Path,\$true\)') 'Atomic JSON replacement uses an overload unavailable to Windows PowerShell 5.1.'
    $path=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-store-'+[guid]::NewGuid().ToString('N')+'.json')
    $original=[pscustomobject]@{value='before'};$replacement=[pscustomobject]@{value='after'}
    try{
        Write-AtaraxiaJsonStoreFile $path $original $null 10
        Write-AtaraxiaJsonStoreFile $path $replacement $null 10
        $saved=Read-AgentJsonFile $path
        Assert-True ($saved.value -eq 'after' -and @(Get-ChildItem -LiteralPath (Split-Path -Parent $path) -Filter ((Split-Path -Leaf $path)+'.*.tmp')).Count -eq 0) 'Atomic JSON store did not replace the document cleanly or left a temporary file.'
        $failure=New-AtaraxiaJsonFileStoreDependencies -WriteJson {param($Target,$Value,$Depth)throw 'simulated storage failure'}
        $rejected=$false;try{Write-AtaraxiaJsonStoreFile $path ([pscustomobject]@{value='lost'}) $failure 10}catch{$rejected=$true}
        $preserved=Read-AgentJsonFile $path
        Assert-True ($rejected -and $preserved.value -eq 'after') 'A failed storage adapter changed the previous JSON value.'
    }finally{Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Project and session stores route directory operations through injected file ports' {
    . (Join-Path $projectRoot 'scripts/ProjectStore.ps1')
    . (Join-Path $projectRoot 'scripts/SessionStore.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-port-'+[guid]::NewGuid().ToString('N'))
    $calls=[System.Collections.Generic.List[string]]::new()
    $testPath={param($Path,$Type)$calls.Add('test');Test-Path -LiteralPath $Path -PathType $Type}.GetNewClosure()
    $listDirectories={param($Path)$calls.Add('list');@(Get-ChildItem -LiteralPath $Path -Directory -Force -ErrorAction SilentlyContinue)}.GetNewClosure()
    $createDirectory={param($Path)$calls.Add('create');New-Item -ItemType Directory -Force -Path $Path|Out-Null}.GetNewClosure()
    $movePath={param($Source,$Destination,$Force)$calls.Add('move');Move-Item -LiteralPath $Source -Destination $Destination -Force:$Force}.GetNewClosure()
    $fileStore=New-AtaraxiaJsonFileStoreDependencies -TestPath $testPath -ListDirectories $listDirectories -EnsureDirectory $createDirectory -MovePath $movePath
    try{
        $null=New-AtaraxiaProject $root 'Research' $fileStore
        $null=Get-AtaraxiaProjectNames $root $fileStore
        $null=Rename-AtaraxiaProject $root 'Research' 'Studio' $fileStore
        Assert-True ($calls -contains 'create' -and $calls -contains 'list' -and $calls -contains 'move') 'Project store bypassed an injected directory operation.'
        $projectPath=Get-AtaraxiaProjectPath $root 'Studio';$null=New-AtaraxiaSessionDirectory $projectPath $null -Force
        $sessionDeps=New-AtaraxiaSessionStoreDependencies -FileStore $fileStore
        $sessionsRoot=Get-AtaraxiaSessionsRoot $projectPath;$null=New-AtaraxiaSessionDirectory $sessionsRoot $sessionDeps -Force
        $null=Get-AtaraxiaSessions $projectPath $sessionDeps
        Assert-True ($calls -contains 'test' -and $calls -contains 'list') 'Session store bypassed injected existence or enumeration operations.'
    }finally{Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Workflow transitions cover matched fallback and invalid routes' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $coreSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $workflowPath=Join-Path $projectRoot 'scripts/AgentWorkflow.ps1'
    Assert-True ((Test-Path -LiteralPath $workflowPath -PathType Leaf) -and $coreSource -match 'AgentWorkflow\.ps1' -and $coreSource -notmatch 'function Agent-ResolveTransition') 'Workflow transition rules are still owned by the execution core.'
    $workflow=[pscustomobject]@{terminal_state='Complete';waiting_state='AwaitUser';replan_state='ReplanCore';stages=@([pscustomobject]@{id='Review';role='reviewer';allowed_next_stages=@('Complete','Repair');transitions=@();default_next='Repair'},[pscustomobject]@{id='Repair';role='executor';transitions=@();default_next='Complete'})}
    $review=[pscustomobject]@{id='Review';transitions=@([pscustomobject]@{field='approved';equals=$true;next='Complete'},[pscustomobject]@{next='Repair'});default_next='Repair'}
    Assert-True ((Agent-ResolveTransition $workflow $review ([pscustomobject]@{approved=$true})) -eq 'Complete' -and (Agent-ResolveTransition $workflow $review ([pscustomobject]@{approved=$false})) -eq 'Repair') 'Conditional transitions did not select their matching and fallback routes.'
    $dynamic=[pscustomobject]@{id='Route';dynamic_transition_field='next_stage';allowed_next_stages=@('Repair','Complete')}
    Assert-True ((Agent-ResolveTransition $workflow $dynamic ([pscustomobject]@{next_stage='Repair'})) -eq 'Repair') 'A valid dynamic route was rejected.'
    $reportState=[pscustomobject]@{cycle=0;phase='Report';results=[pscustomobject]@{}};$reportStage=[pscustomobject]@{id='Report';role='reporter'};$reportState=Agent-NextState $reportState ([pscustomobject]@{terminal_state='Complete'}) $reportStage ([pscustomobject]@{role_text='Report';response_text='Answer';result='Report'});Assert-True ($reportState.phase -eq 'Complete' -and $reportState.results.Report.result -eq 'Report') 'Reporter completion does not directly end the workflow or store its result by stage id.'
    foreach($bad in @('', 'Unknown', 'AwaitUser')){$rejected=$false;try{$null=Agent-ResolveTransition $workflow $dynamic ([pscustomobject]@{next_stage=$bad})}catch{$rejected=$true};Assert-True $rejected "A disallowed dynamic route was accepted: '$bad'"}
    $state=[pscustomobject]@{cycle=0;phase='Review';results=[pscustomobject]@{}}
    $stage=[pscustomobject]@{id='Review';increment_cycle=$true;transitions=@([pscustomobject]@{next='Complete'})}
    $next=Agent-NextState $state $workflow $stage ([pscustomobject]@{approved=$true})
    Assert-True ($next.cycle -eq 1 -and $next.phase -eq 'Complete' -and $next.results.review.approved) 'State transition failed to increment cycle and store the result.'
}

Test-Case 'Workspace diff operations round-trip and reject inconsistent bases' {
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    . (Join-Path $projectRoot 'scripts/FileSystemWorkspaceStore.ps1')
    $operations=@([pscustomobject]@{op='retain';count=1;lines=@()},[pscustomobject]@{op='delete';count=0;lines=@('remove')},[pscustomobject]@{op='insert';count=0;lines=@('inserted')},[pscustomobject]@{op='retain';count=1;lines=@()})
    $after=Convert-AgentOperationsToText "keep`r`nremove`r`nend" $operations
    Assert-True ($after -eq "keep`r`ninserted`r`nend") 'Workspace diff operations produced the wrong text.'
    $patch=New-TextPatch "keep`r`nremove`r`nend" $after
    Assert-True ((Apply-TextPatch "keep`r`nremove`r`nend" $patch) -eq $after) 'Generated text patch did not round-trip.'
    $tampered=$patch|ConvertTo-Json -Depth 20|ConvertFrom-Json;$tampered.base_hash='0'*64
    $rejected=$false;try{$null=Apply-TextPatch "keep`r`nremove`r`nend" $tampered}catch{$rejected=$true};Assert-True $rejected 'Text patch accepted a mismatched base hash.'
    foreach($badOperations in @(@([pscustomobject]@{op='delete';count=0;lines=@('wrong')}),@([pscustomobject]@{op='retain';count=1;lines=@()}))){$rejected=$false;try{$null=Convert-AgentOperationsToText "keep`r`nremove`r`nend" $badOperations}catch{$rejected=$true};Assert-True $rejected 'Workspace diff accepted mismatched or incomplete base coverage.'}
}

Test-Case 'Workspace change batch rejects before applying any valid prefix' {
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    . (Join-Path $projectRoot 'scripts/FileSystemWorkspaceStore.ps1')
    $workspaceFileStore=New-AgentWorkspaceFileStoreDependencies
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-atomic-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $root -Force|Out-Null
    try{
        $firstPath=Join-Path $root 'first.txt';[IO.File]::WriteAllText($firstPath,'before',[Text.UTF8Encoding]::new($false))
        $outsideName='outside-'+(Split-Path -Leaf $root)+'.txt'
        $patch=New-TextPatch 'before' 'after'
        $changes=@([pscustomobject]@{path='first.txt';action='modify';base_hash=(Get-AgentWorkspaceHash 'before');operations=$patch.operations},[pscustomobject]@{path="../$outsideName";action='create';base_hash=(Get-AgentWorkspaceHash '');operations=@([pscustomobject]@{op='insert';count=0;lines=@('outside')})})
        $rejected=$false;try{$null=Apply-AgentWorkspaceChanges $root $changes '' $workspaceFileStore}catch{$rejected=$true}
        Assert-True ($rejected -and [IO.File]::ReadAllText($firstPath) -eq 'before' -and -not(Test-Path (Join-Path (Split-Path -Parent $root) $outsideName))) 'A rejected batch partially applied an earlier valid change or wrote outside the workspace.'
    }finally{Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Multimodal message conversion maps supported media types' {
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $media=@([pscustomobject]@{mime_type='image/png';data_base64='aW1hZ2U='},[pscustomobject]@{mime_type='audio/wav';data_base64='d2F2'},[pscustomobject]@{mime_type='audio/mpeg';data_base64='bXAz'},[pscustomobject]@{mime_type='application/pdf';data_base64='cGRm'})
    $parts=ConvertTo-AgentMessageContent 'Inspect these files.' $media
    Assert-True ($parts.Count -eq 4 -and $parts[0].type -eq 'text' -and $parts[1].image_url.url -eq 'data:image/png;base64,aW1hZ2U=') 'Text or image content was not mapped to the chat message structure.'
    Assert-True ($parts[2].type -eq 'input_audio' -and $parts[2].input_audio.format -eq 'wav' -and $parts[3].input_audio.format -eq 'mp3') 'Audio formats were not normalized for multimodal chat input.'
}

Test-Case 'KoboldCpp token counting can retry message payloads as prompts' {
    $api=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/KoboldCppApi.ps1') -Raw;$roleExecution=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    Assert-True ($api -match '\[scriptblock\]\$InvokeRequest' -and $api -match 'message.*prompt|prompt.*message') 'KoboldCpp token counting cannot test or fall back from an incompatible messages payload.'
    Assert-True ($api -match 'Invoke-RestMethod[^\r\n]*DisableKeepAlive' -and $roleExecution -match 'Invoke-RestMethod[^\r\n]*DisableKeepAlive') 'KoboldCpp role completion and token-count requests may reuse an HTTP connection across different API routes.'
    . (Join-Path $projectRoot 'scripts/StructuredData.ps1');. (Join-Path $projectRoot 'scripts/KoboldCppApi.ps1')
    $calls=[System.Collections.Generic.List[object]]::new();$invoke={param($Uri,$Body,$TimeoutSeconds)$payload=ConvertFrom-Json -InputObject $Body;$calls.Add([pscustomobject]@{uri=$Uri;payload=$payload;timeout=$TimeoutSeconds});if($calls.Count -eq 1){throw 'Simulated messages payload disconnect.'};return [pscustomobject]@{value=4}}.GetNewClosure()
    $messages=@([pscustomobject]@{role='system';content='System instruction'},[pscustomobject]@{role='user';content='Sample query'});$count=Get-KoboldCppTokenCount ([pscustomobject]@{api_server='http://localhost:5001'}) $messages $invoke
    Assert-True ($count -eq 4 -and $calls.Count -eq 2 -and $calls[0].payload.messages.Count -eq 2 -and $calls[1].payload.prompt -match 'system: System instruction' -and $calls[1].payload.prompt -match 'user: Sample query' -and $calls[0].uri -eq 'http://localhost:5001/api/extra/tokencount') 'Token counter did not retry a text-only message request as a prompt after an API disconnect.'
    $retryCalls=[System.Collections.Generic.List[object]]::new();$sleeps=[System.Collections.Generic.List[int]]::new();$retryInvoke={param($Uri,$Body,$TimeoutSeconds)$payload=ConvertFrom-Json -InputObject $Body;$retryCalls.Add([pscustomobject]@{payload=$payload;timeout=$TimeoutSeconds});if($retryCalls.Count -lt 5){throw 'Simulated transient local API disconnect.'};return [pscustomobject]@{value=9}}.GetNewClosure();$sleep={param($Milliseconds)$sleeps.Add([int]$Milliseconds)}.GetNewClosure()
    $retryCount=Get-KoboldCppTokenCount ([pscustomobject]@{api_server='http://localhost:5001'}) $messages $retryInvoke $sleep
    Assert-True ($retryCount -eq 9 -and $retryCalls.Count -eq 5 -and $null -ne $retryCalls[0].payload.messages -and $null -ne $retryCalls[1].payload.prompt -and $null -ne $retryCalls[2].payload.messages -and $null -ne $retryCalls[3].payload.prompt -and $null -ne $retryCalls[4].payload.messages -and @($retryCalls|Where-Object{$_.timeout -le 0 -or $_.timeout -gt 15}).Count -eq 0 -and $sleeps.Count -eq 2 -and $sleeps[0] -eq 200 -and $sleeps[1] -eq 500) 'Two transient failures of both token-count payload forms must recover after bounded backoff, with a strict timeout per HTTP request.'
}

Test-Case 'Complex KoboldCpp workflow E2E checks execution and the final answer' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $runner=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    $settings=Get-Content -LiteralPath (Join-Path $projectRoot 'configs/role-contracts.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $planner=$settings.schemas.agent_planner_output
    $impact=$settings.schemas.agent_impact_reviewer_output
    Assert-True ($runner -match 'Assert-AgentRequestedArtifactHeadings' -and $e2e -match '\[switch\]\$ComplexTask' -and $e2e -match '\[switch\]\$AllowIncomplete' -and $e2e -match '未完了|確認できません\|未確認' -and $e2e -match '\[string\]\$ModelFile' -and $e2e -match 'settings\.paths\.model_file=\$ModelFile' -and $e2e -match 'WorkflowDebugLogPath' -and $e2e -match "-Filter\s+'?_MEI\*'?" -and $e2e -match 'Preserved E2E diagnostics' -and $e2e -match '\$answer=\[string\]\$reporter\.result\.response_text' -and $e2e -match '\$expectedRoles=@\(' -and $e2e -match 'migration-brief\.md' -and $e2e -match "'planner','impact_reviewer','executor','security_reviewer','verifier'" -and $e2e -match 'verified\s*-ne\s*\$true' -and $e2e -match 'Final answer:' -and $e2e -match '移行段階' -and $e2e -match '復旧手順' -and $e2e -match '受け入れ基準' -and $e2e -match '仮定と未確認事項' -and $planner.properties.actions.maxItems -eq 5 -and $planner.properties.success_criteria.maxItems -eq 5 -and $impact.properties.affected_areas.maxItems -eq 5 -and $impact.properties.findings.maxItems -eq 5 -and $impact.properties.mitigations.maxItems -eq 5 -and $e2e -match 'request_parameters\.temperature=0\.2' -and $e2e -match 'request_parameters\.max_tokens=\$ComplexMaxTokens') 'The complex live-model workflow must bound repetitive planning and impact output, tune isolated sampling, support choosing an installed model, save workflow diagnostics, clean only KoboldCpp extraction caches, execute every role, validate the artifact, report incomplete safely when permitted, and check the reporter answer.'
    $tokens=$null;$parseErrors=$null;$e2eAst=[Management.Automation.Language.Parser]::ParseInput($e2e,[ref]$tokens,[ref]$parseErrors);$cacheFunction=$e2eAst.Find({param($node)$node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -ceq 'Remove-KoboldCppE2eExtractionCache'},$true);if($null -eq $cacheFunction){throw 'E2E extraction cleanup helper is missing.'};Invoke-Expression $cacheFunction.Extent.Text
    $cacheRoot=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-e2e-cache-'+[guid]::NewGuid().ToString('N'));$cacheSession=Join-Path $cacheRoot 'e2e-test';$cacheDirectory=Join-Path $cacheSession '_MEI12345';New-Item -ItemType Directory -Path $cacheDirectory -Force|Out-Null;[IO.File]::WriteAllText((Join-Path $cacheDirectory 'payload.bin'),'temporary');$diagnosticLog=Join-Path $cacheSession 'stdout.log';[IO.File]::WriteAllText($diagnosticLog,'preserve');$outsideRejected=$false
    try{$removed=@(Remove-KoboldCppE2eExtractionCache $cacheRoot $cacheSession 'C:\tools\koboldcpp.exe' {param($Name)@()});$removedCacheExists=Test-Path -LiteralPath $cacheDirectory;$outsideRejected=$false;try{Remove-KoboldCppE2eExtractionCache $cacheRoot ([IO.Path]::GetTempPath()) 'C:\tools\koboldcpp.exe' {param($Name)@()}|Out-Null}catch{$outsideRejected=$true};New-Item -ItemType Directory -Path $cacheDirectory -Force|Out-Null;[IO.File]::WriteAllText((Join-Path $cacheDirectory 'payload.bin'),'locked');$lockedRemoval={param($Path)throw 'Simulated cache lock.'}.GetNewClosure();$skipped=@(Remove-KoboldCppE2eExtractionCache $cacheRoot $cacheSession 'C:\tools\koboldcpp.exe' {param($Name)@()} $lockedRemoval);$lockedCache=Test-Path -LiteralPath $cacheDirectory;Assert-True ($removed.Count -eq 1 -and -not$removedCacheExists -and $skipped.Count -eq 0 -and $lockedCache -and [IO.File]::ReadAllText($diagnosticLog) -ceq 'preserve' -and $outsideRejected) 'E2E cleanup must remove only inactive caches, preserve diagnostics, and tolerate locked stale cache directories without stopping a new run.'}finally{if(Test-Path -LiteralPath $cacheRoot){Remove-Item -LiteralPath $cacheRoot -Recurse -Force}}
    Assert-True ($e2e -match '\[ValidateRange\(-1,256\)\]\[int\]\$StartupThreads=-1' -and $e2e -match 'StartupThreads -ge 0' -and $e2e -match 'name -ceq ''threads''') 'The isolated E2E runner must permit a validated thread-count override without changing shared KoboldCpp settings.'
    Assert-True ($e2e -match '\[ValidateRange\(512,4096\)\]\[int\]\$ComplexMaxTokens=1024' -and $e2e -match 'request_parameters\.max_tokens=\$ComplexMaxTokens' -and $e2e -match 'max_tokens=\$settings\.request_parameters\.max_tokens') 'The complex E2E must expose a bounded, recorded output-token override so truncation effects can be measured without changing shared settings.'
    Assert-True ($e2e -match '\[ValidateSet\(''migration'',''data_import''\)\]\[string\]\$ComplexScenario' -and $e2e -match 'import-format-plan\.md' -and $e2e -match 'データ保護の観点で監査' -and $e2e -match '\$observedHeadings' -and $e2e -match '\$bulletLines' -and $e2e -match '\[・●•\]' -and $e2e -match '\$actualHeadings -join' -and $e2e -match '提案として明記' -and $e2e -match '提案ラベルがありません') 'The complex E2E must exercise a second task domain, select its security role, verify exact artifact structure, and reject unlabeled design proposals when implementation evidence is absent.'
    Assert-True ($e2e -match '\}elseif\(-not\s+\$ComplexTask\s+-and\s+-not\s+\$SecurityTask\s+-and\s+-not\s+\$ImplicitInformationTask\s+-and\s+-not\s+\$ImproverTask\s+-and\s+-not\s+\$ImproverApplyTask\s+-and\s+-not\s+\$CommandExecutionTask\s+-and\s+-not\s+\$ReviewTask\s+-and\s+-not\s+\$DocumentReviewTask\)\{if\(\[string\]::IsNullOrWhiteSpace\(\$answer\)') 'The generic arithmetic answer assertion must not run for role workflows validated by their own scenario checks.'
    Assert-True ($e2e -match '\$originalUserDataDirectory=\$env:ATARAXIA_USER_DATA_DIRECTORY' -and $e2e -match '\$env:ATARAXIA_USER_DATA_DIRECTORY=Join-Path \$session .user-data.' -and $e2e -match '\$env:ATARAXIA_USER_DATA_DIRECTORY=\$originalUserDataDirectory' -and $e2e -match 'effectiveConfig\.override\.seed.*\$Seed') 'The live E2E must isolate user preset data, verify the effective request seed, and restore the environment.'
}

Test-Case 'Live KoboldCpp measurements report reproducible model identity settings and timing' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $runner=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    Assert-True ($e2e -match 'Model SHA256:' -and $e2e -match 'Generation settings:' -and $e2e -match 'Core intent accuracy:' -and $e2e -match 'Core raw proposal accuracy:' -and $e2e -match 'proposed_roles' -and $e2e -match 'E2E elapsed:' -and $runner -match 'normalized_roles') 'Live-model E2E must report the model hash, generation parameters, raw and normalized Core intent accuracy, and elapsed time.'
    Assert-True ($e2e -match '\[ValidateRange\(0,2\)\]\[double\]\$Temperature=1' -and $e2e -match 'request_parameters\.temperature=\$Temperature' -and $e2e -match 'Temperature') 'Live Core measurements must support a recorded temperature override for paired sampling comparisons.'
    Assert-True ($e2e -match 'core-workflow-benchmark\.json' -and $e2e -match 'by_split' -and $e2e -match 'by_language' -and $e2e -match 'by_intent' -and $e2e -match 'by_hint_mode' -and $e2e -match 'hint_mode=\$hintMode' -and $e2e -match 'ContinueOnIntentMismatch') 'Live-model Core evaluation must report hinted and unhinted performance and optionally collect mismatches across the full sample.'
    Assert-True ($e2e -match 'IntentHintMode' -and $e2e -match "ValidateSet\('all','hinted','unhinted'\)" -and $e2e.Contains('$caseHintMap=@{}') -and $e2e.Contains('$requiredHint=@($caseHintMap[')) 'Live Core measurements must filter cases and record per-case hint mode from the same current classifier results.'
    Assert-True ($e2e -match '\[ValidateRange\(1,10\)\]\[int\]\$IntentRepetitions=1' -and $e2e -match 'IntentRepetitions -gt 1' -and $e2e -match 'repetition=\$repeatIndex' -and $e2e -match 'Core repetition .*raw=') 'Live Core intent measurements must support bounded same-process repetitions for one query and report each repetition separately.'
    Assert-True ($e2e -match '\[ValidateRange\(0,85\)\]\[int\]\$IntentWarmupCount=0' -and $e2e -match 'IntentWarmupCount' -and $e2e -match 'Intent warmup passed') 'Live Core measurements must support bounded same-process benchmark warmups before a target query.'
}

Test-Case 'Successful live workflow E2E preserves its final answer and verified artifacts' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $saveIndex=$e2e.IndexOf('$workflowE2eArtifact')
    $saveBlockStart=$e2e.IndexOf('$workflowE2eArtifact=',[Math]::Max(0,$saveIndex))
    $completeIndex=$e2e.LastIndexOf('$completed=$true')
    Assert-True ($saveIndex -ge 0 -and $saveBlockStart -gt 0 -and $completeIndex -gt $saveBlockStart -and $e2e -match 'workflow-e2e-' -and $e2e -match 'report_schema_version=8' -and $e2e -match 'task_language=if\(\$CommandExecutionTask\)' -and $e2e -match 'execution_effects' -and $e2e -match 'token_count_calls=' -and $e2e -match 'token_count_completed=' -and $e2e -match 'token_count_failed=' -and $e2e -match 'token_count_duration_ms=' -and $e2e -match 'token_counts=' -and $e2e -match 'benchmark_sha256=if\(\$SecurityTask\)' -and $e2e -match 'benchmark_acceptable_risk_levels=if\(\$SecurityTask\)' -and $e2e -match 'security_benchmark_checks=if\(\$SecurityTask\)' -and $e2e -match 'selected_roles=@\(\$chosen\)' -and $e2e -match 'executed_roles=@\(\$roles\)' -and $e2e -match 'final_answer=\$answer' -and $e2e -match 'role_results' -and $e2e -match 'sha256=\(Get-FileHash' -and $e2e -match 'verified' -and $e2e -match '\[IO\.File\]::Move') 'A successful full E2E must atomically preserve schema-versioned workflow, task language, per-role token-count metrics, command/file effects, benchmark identity, scored checks, final Reporter answer, role results, artifact verification, and generated artifact fingerprints before temporary task data is removed.'
    Assert-True ($e2e -match 'role_execution_metrics' -and $e2e -match 'request_attempts' -and $e2e -match 'request_duration_ms' -and $e2e -match 'context_fit_duration_ms' -and $e2e -match 'effective_max_tokens' -and $e2e -match 'effective_temperatures' -and $e2e -match 'output_rejection_categories' -and $e2e -match 'failure_category' -and $e2e -match 'data\.max_tokens' -and $e2e -match 'agent_model_response_fallback_completed' -and $e2e -match "data\.PSObject\.Properties\['role'\]") 'A successful full E2E must persist per-role effective request budgets, attempts, request/context-fit durations, fallback outcome, and ignore diagnostic events without a role.'
}

Test-Case 'Explicit artifact headings are validated before executor changes apply' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'WorkspaceDiff.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'artifact-heading-validation' $contracts
    $task.goal='Create brief.md with the exact headings 「Scope」「Risks」「Recovery」 in this order.';$task.constraints=@('Preserve the three headings exactly.')
    $workspaceFiles=@([pscustomobject]@{path='brief.md';content_available=$false;content='';sha256=(Get-ArtifactTextHash '')})
    $makeOutput={param([string[]]$Lines)[pscustomobject]@{file_changes=@([pscustomobject]@{path='brief.md';action='create';operations=@([pscustomobject]@{op='insert';count=0;lines=$Lines})})}}
    $missing=& $makeOutput @('# Scope','Text.','# Recovery','Rollback.')
    $missingRejected=$false;try{Assert-AgentRequestedArtifactHeadings $task $missing $workspaceFiles}catch{$missingRejected=$_.Exception.Message -match 'Risks'}
    $valid=& $makeOutput @('# Scope','Text.','# Risks','A risk.','# Recovery','Rollback.')
    $accepted=Assert-AgentRequestedArtifactHeadings $task $valid $workspaceFiles
    Assert-True ($missingRejected -and $accepted -eq $true) 'An executor output with a missing explicit heading was not rejected before application, or a complete file was rejected.'
    $task.constraints=@('Include one concise bullet under each heading.')
    $headingsOnly=& $makeOutput @('# Scope','# Risks','# Recovery')
    $emptySectionsRejected=$false;try{Assert-AgentRequestedArtifactHeadings $task $headingsOnly $workspaceFiles}catch{$emptySectionsRejected=$_.Exception.Message -match 'bullet content'}
    $completeSections=& $makeOutput @('# Scope','- Defined scope.','# Risks','- One risk.','# Recovery','- Recovery step.')
    $completeSectionsAccepted=Assert-AgentRequestedArtifactHeadings $task $completeSections $workspaceFiles
    $multipleBullets=& $makeOutput @('# Scope','- First scope.','- Second scope.','# Risks','- One risk.','# Recovery','- Recovery step.')
    $multipleBulletsRejected=$false;try{Assert-AgentRequestedArtifactHeadings $task $multipleBullets $workspaceFiles|Out-Null}catch{$multipleBulletsRejected=$_.Exception.Message -match 'exactly one bullet'}
    Assert-True ($emptySectionsRejected -and $completeSectionsAccepted -and $multipleBulletsRejected) 'Explicit per-heading bullet requirements did not require exactly one bullet in every section.'
    $task.goal='Create brief.md with the exact headings "Scope" and "Risks" in this order and no more than 4 lines total.';$task.constraints=@('Include one concise bullet under each heading.')
    $englishMaximum=Get-AgentExplicitArtifactMaximumLines $task
    $tooManyLines=& $makeOutput @('# Scope','- One.','# Risks','- Two.','Five.')
    $lineLimitRejected=$false;try{Assert-AgentRequestedArtifactLineLimit $task $tooManyLines $workspaceFiles|Out-Null}catch{$lineLimitRejected=$_.Exception.Message -match '4 lines'}
    $atLineLimit=& $makeOutput @('# Scope','- One.','# Risks','- Two.')
    $atLineLimitAccepted=Assert-AgentRequestedArtifactLineLimit $task $atLineLimit $workspaceFiles
    $newlineTerminatedLines=& $makeOutput @("# Scope`n","- One.`n","# Risks`r`n","- Two.`r`n")
    $normalizedLines=Normalize-AgentOperationLineTerminators $newlineTerminatedLines
    $normalizedLineCountAccepted=Assert-AgentRequestedArtifactLineLimit $task $normalizedLines $workspaceFiles
    $embeddedNewlineRejected=$false;$embeddedNewline=& $makeOutput @("# Scope`nextra",'- One.','# Risks','- Two.')
    try{$null=Normalize-AgentOperationLineTerminators $embeddedNewline}catch{$embeddedNewlineRejected=$_.Exception.Message -match 'embedded line break'}
    $task.goal='brief.md を作成し、「範囲」「危険性」の見出しをこの順で含め、4行以内にしてください。';$task.constraints=@('各見出しの下に箇条書きを1件ずつ置く。')
    $japaneseMaximum=Get-AgentExplicitArtifactMaximumLines $task
    $japaneseTooManyLines=& $makeOutput @('# 範囲','- 一つ。','# 危険性','- 二つ。','五つ。')
    $japaneseLineLimitRejected=$false;try{Assert-AgentRequestedArtifactLineLimit $task $japaneseTooManyLines $workspaceFiles|Out-Null}catch{$japaneseLineLimitRejected=$_.Exception.Message -match 'maximum is 4 lines'}
    $task.goal='Create a brief with no more than 4 lines total.';$task.constraints=@()
    $implicitMaximum=Get-AgentExplicitArtifactMaximumLines $task
    $implicitArtifactLineLimitRejected=$false;try{Assert-AgentRequestedArtifactLineLimit $task $tooManyLines $workspaceFiles|Out-Null}catch{$implicitArtifactLineLimitRejected=$_.Exception.Message -match 'maximum is 4 lines'}
    $task.goal='Create brief.md.';$task.constraints=@();$unspecifiedMaximum=Get-AgentExplicitArtifactMaximumLines $task
    Assert-True ($englishMaximum -eq 4 -and $japaneseMaximum -eq 4 -and $implicitMaximum -eq 4 -and $null -eq $unspecifiedMaximum -and $lineLimitRejected -and $atLineLimitAccepted -and $normalizedLineCountAccepted -and $normalizedLines.file_changes[0].operations[0].lines[0] -ceq '# Scope' -and $embeddedNewlineRejected -and $japaneseLineLimitRejected -and $implicitArtifactLineLimitRejected) 'Explicit English and Japanese artifact line limits, unspecified limits, or logical-line normalization were not handled correctly.'
    $runner=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    Assert-True ($runner -match 'Assert-AgentRequestedArtifactChanges \$task \$executorOutput\|Out-Null;Assert-AgentRequestedArtifactLineLimit \$task \$executorOutput \$workspaceSnapshots\|Out-Null;Assert-AgentRequestedArtifactHeadings') 'Explicit artifact line limits are not checked in the executor output validator before file changes apply.'
    $task.goal='Create brief.md with the exact headings 「Scope」「Risks」「Recovery」 in this order.';$task.constraints=@('Put exactly one bullet under each heading, in this order.')
    $nearMisses=& $makeOutput @('# Scop','- Defined scope.','# Risk','- One risk.','# Recover','- Recovery step.')
    $normalizedNearMisses=Normalize-AgentRequestedArtifactHeadings $task $nearMisses
    $nearMissesAccepted=Assert-AgentRequestedArtifactHeadings $task $normalizedNearMisses $workspaceFiles
    Assert-True ($nearMissesAccepted -and $normalizedNearMisses.file_changes[0].operations[0].lines[0] -ceq '# Scope' -and $normalizedNearMisses.file_changes[0].operations[0].lines[2] -ceq '# Risks' -and $normalizedNearMisses.file_changes[0].operations[0].lines[4] -ceq '# Recovery') 'Unambiguous one-edit heading typos were not normalized to the exact requested strings.'
    $plainSections=& $makeOutput @('# Scope','Defined scope.','# Risks','One risk.','# Recovery','Recovery step.')
    $formattedSections=Normalize-AgentRequestedArtifactHeadings $task $plainSections
    $formattedSectionsAccepted=Assert-AgentRequestedArtifactHeadings $task $formattedSections $workspaceFiles
    Assert-True ($formattedSectionsAccepted -and $formattedSections.file_changes[0].operations[0].lines[1] -ceq '- Defined scope.' -and $formattedSections.file_changes[0].operations[0].lines[3] -ceq '- One risk.' -and $formattedSections.file_changes[0].operations[0].lines[5] -ceq '- Recovery step.') 'Explicitly requested bullets were not formatted while preserving generated section text.'
    $task.goal='Create a brief.md with the exact headings "Scope" and "Risks".';$task.constraints=@('Put exactly one bullet under each heading, in this order.');$placeholderSections=& $makeOutput @('# Scope','- A bounded scope.','# Risks','***');$normalizedPlaceholders=Normalize-AgentRequestedArtifactHeadings $task $placeholderSections;$placeholderRejected=$false;try{Assert-AgentRequestedArtifactHeadings $task $normalizedPlaceholders $workspaceFiles|Out-Null}catch{$placeholderRejected=$_.Exception.Message -match 'bullet'}
    Assert-True ($normalizedPlaceholders.file_changes[0].operations[0].lines[-1] -ceq '***' -and $placeholderRejected) 'A Markdown horizontal rule was normalized or accepted as required bullet content.'
    $task.goal='Create a brief.md and use the word "Appendix" in the introduction.';$task.constraints=@();$unrelated=& $makeOutput @('# Scope','Text.','# Risks','A risk.','# Recovery','Rollback.')
    Assert-AgentRequestedArtifactHeadings $task $unrelated $workspaceFiles|Out-Null
}

Test-Case 'Security reviewer summaries agree with structured high risk levels' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contradictory=[pscustomobject]@{risk_level='critical';role_text='セキュリティ上は重大なリスクは特定されませんでした。';result='重大なセキュリティリスクはありません。'}
    $contradictionRejected=$false;try{Assert-AgentSecurityReviewConsistency $contradictory|Out-Null}catch{$contradictionRejected=$_.Exception.Message -match 'contradict'}
    $consistent=[pscustomobject]@{risk_level='critical';role_text='重大なセキュリティリスクを特定しました。';result='重大なリスクがあるため対処が必要です。'}
    $consistentAccepted=Assert-AgentSecurityReviewConsistency $consistent
    $lowRisk=[pscustomobject]@{risk_level='low';role_text='重大なリスクは特定されませんでした。';result='追加対策は不要です。'}
    $lowRiskAccepted=Assert-AgentSecurityReviewConsistency $lowRisk
    Assert-True ($contradictionRejected -and $consistentAccepted -and $lowRiskAccepted) 'A high-risk security assessment contradicted by its user-facing summary was not rejected, or consistent results were rejected.'
}

Test-Case 'Security reviewer summary mechanically reflects structured high risk without masking contradictions' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $missing=[pscustomobject]@{risk_level='high';role_text='パス・トラバーサルの可能性を確認しました。';result='要求由来のパスを無制限に解決しています。'}
    $normalized=Normalize-AgentSecurityReviewOutput $missing 'Japanese'
    $normalizedAccepted=Assert-AgentSecurityReviewConsistency $normalized
    $english=[pscustomobject]@{risk_level='critical';role_text='Command injection is possible.';result='The command uses untrusted input.'}
    $englishNormalized=Normalize-AgentSecurityReviewOutput $english 'English'
    $englishAccepted=Assert-AgentSecurityReviewConsistency $englishNormalized
    $contradictory=[pscustomobject]@{risk_level='high';role_text='重大なセキュリティリスクはありません。';result='no high risk identified'}
    $contradictionRejected=$false;try{$afterNormalization=Normalize-AgentSecurityReviewOutput $contradictory 'Japanese';Assert-AgentSecurityReviewConsistency $afterNormalization|Out-Null}catch{$contradictionRejected=$_.Exception.Message -match 'contradict'}
    Assert-True ($normalizedAccepted -and $normalized.role_text -match '高リスク' -and $englishAccepted -and $englishNormalized.role_text -match 'Critical risk' -and $contradictionRejected) 'The security summary should inherit a missing severity label from its structured field while preserving contradiction rejection.'
}

Test-Case 'Security reviewer rejects incomplete inline code in findings and required actions' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $incomplete=[pscustomobject]@{risk_level='high';findings=@('A command path is unsafe.');required_actions=@('Use `subprocess.run([');role_text='High risk: unsafe input reaches a shell.';result='An evidence-backed command injection path exists.'}
    $rejected=$false;try{Assert-AgentSecurityReviewCompleteness $incomplete|Out-Null}catch{$rejected=$_.Exception.Message -match 'incomplete code formatting'}
    $complete=[pscustomobject]@{risk_level='high';findings=@('A command path is unsafe.');required_actions=@('Use `subprocess.run(["convert", name])` with an argument list.');role_text='High risk: unsafe input reaches a shell.';result='An evidence-backed command injection path exists.'}
    $accepted=Assert-AgentSecurityReviewCompleteness $complete
    $invoke=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    $execution=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    Assert-True ($rejected -and $accepted -and $invoke -match 'Assert-AgentSecurityReviewCompleteness \$securityOutput' -and $execution -match 'Security-review-specific correction') 'Security Reviewer must reject unclosed formatting in structured outputs, retry with a targeted correction, and accept complete examples.'
}

Test-Case 'Security reviewer evidence contract rejects invented quotes unsupported likelihood and conditional risk inflation' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $input=[pscustomobject]@{goal='Review the supplied handler.';context='The handler receives a request-controlled filename. No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.';workspace_files=@([pscustomobject]@{path='handler.py';content_available=$true;content='target = ROOT / filename';sha256=('a'*64)})}
    $observed=[pscustomobject]@{risk_level='high';findings=@([pscustomobject]@{status='observed';statement='A request-controlled path escapes the trusted root.';evidence_quote='target = ROOT / filename';condition='';likelihood_quote=''});required_actions=@([pscustomobject]@{action_type='verify';action='Inspect the authentication flow and confirm route reachability.'})}
    $observedAccepted=Assert-AgentSecurityReviewEvidenceContract $observed $input
    $quotedEvidence='command = f"convert /srv/uploads/{uploaded_name} /srv/output/result.png"`nsubprocess.run(command, shell=True, check=True)';$quotedInput=[pscustomobject]@{workspace_files=@([pscustomobject]@{content=$quotedEvidence})};$quotedFinding=[pscustomobject]@{risk_level='high';findings=@([pscustomobject]@{status='observed';statement='Uploaded data reaches a shell command.';evidence_quote=$quotedEvidence;condition='';likelihood_quote=''})};$quotedEvidenceAccepted=Assert-AgentSecurityReviewEvidenceContract $quotedFinding $quotedInput
    $conditional=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='conditional';statement='Large records could exhaust memory if no ingestion limit exists.';evidence_quote='No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.';condition='If the importer accepts unbounded records, resource exhaustion may occur.';likelihood_quote=''});required_actions=@([pscustomobject]@{action_type='verify';action='Provide the importer code and confirm whether limits are configured.'})}
    $conditionalAccepted=Assert-AgentSecurityReviewEvidenceContract $conditional $input
    $invented=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='observed';statement='The process runs with administrator privileges.';evidence_quote='The service runs as administrator on every host.';condition='';likelihood_quote=''})}
    $inventedRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $invented $input|Out-Null}catch{$inventedRejected=$_.Exception.Message -match 'exact excerpt'}
    $unsupportedLikelihood=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='conditional';statement='A denial-of-service attack is highly likely without limits.';evidence_quote='No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.';condition='If the importer accepts unbounded records, resource exhaustion may occur.';likelihood_quote=''})}
    $likelihoodRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $unsupportedLikelihood $input|Out-Null}catch{$likelihoodRejected=$_.Exception.Message -match 'unsupported likelihood'}
    $inflated=[pscustomobject]@{risk_level='medium';findings=$conditional.findings}
    $inflatedRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $inflated $input|Out-Null}catch{$inflatedRejected=$_.Exception.Message -match 'Conditional security findings alone'}
    $absenceAsObserved=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='observed';statement='The importer implementation details were not provided, limiting the review.';evidence_quote='No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.';condition='';likelihood_quote=''})}
    $absenceRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $absenceAsObserved $input|Out-Null}catch{$absenceRejected=$_.Exception.Message -match 'Missing evidence cannot be an observed finding'}
    $questionCondition=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='conditional';statement='Records may cause injection if validation is missing.';evidence_quote='No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.';condition='Whether record validation is implemented.';likelihood_quote=''})}
    $questionConditionRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $questionCondition $input|Out-Null}catch{$questionConditionRejected=$_.Exception.Message -match 'condition must state a prerequisite, not ask a question'}
    $conditionalRemediation=[pscustomobject]@{risk_level='low';findings=$conditional.findings;required_actions=@([pscustomobject]@{action_type='mitigate';action='Implement schema validation and configure an upload size limit.'})}
    $remediationRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $conditionalRemediation $input|Out-Null}catch{$remediationRejected=$_.Exception.Message -match 'Conditional findings cannot prescribe remediation before the condition is verified'}
    $conditionalVerification=[pscustomobject]@{risk_level='low';findings=$conditional.findings;required_actions=@([pscustomobject]@{action_type='verify';action='Provide the importer code and confirm whether validation is configured.'})}
    $verificationAccepted=Assert-AgentSecurityReviewEvidenceContract $conditionalVerification $input
    $conditionalWithoutVerification=[pscustomobject]@{risk_level='low';findings=$conditional.findings;required_actions=@()}
    $verificationRequired=$false;try{Assert-AgentSecurityReviewEvidenceContract $conditionalWithoutVerification $input|Out-Null}catch{$verificationRequired=$_.Exception.Message -match 'Conditional security findings require at least one verify action'}
    $materialUnknownsRequired=$false;try{Assert-AgentSecurityReviewEvidenceContract ([pscustomobject]@{risk_level='high';findings=$observed.findings;required_actions=@()}) $input|Out-Null}catch{$materialUnknownsRequired=$_.Exception.Message -match 'Material security unknowns affecting reachability or impact require a verify action'}
    $preImplementationInput=[pscustomobject]@{goal='Perform a pre-implementation security review.';workspace_files=@([pscustomobject]@{path='security-evidence.md';content_available=$true;content='We plan to accept partner uploads. No importer code is supplied.'})};$plannedBehavior=[pscustomobject]@{risk_level='high';findings=@([pscustomobject]@{status='observed';statement='Partner uploads are accepted.';evidence_quote='We plan to accept partner uploads.';condition='';likelihood_quote=''})};$plannedBehaviorRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $plannedBehavior $preImplementationInput|Out-Null}catch{$plannedBehaviorRejected=$_.Exception.Message -match 'Pre-implementation security review without implementation code'}
    $traversalEvidence=@('EXPORT_ROOT = Path(''/srv/exports'')','target = EXPORT_ROOT / filename  # filename comes directly from the request','target.read_bytes()') -join "`n";$traversalInput=[pscustomobject]@{goal='Perform a pre-implementation security review.';workspace_files=@([pscustomobject]@{path='security-evidence.md';content_available=$true;content=$traversalEvidence})};$traversalConditional=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='conditional';statement='A path traversal may occur.';evidence_quote='target = EXPORT_ROOT / filename  # filename comes directly from the request';condition='If the filename contains a parent-directory segment, the target may escape the export root.';likelihood_quote=''})};$traversalMustBeObserved=$false;try{Assert-AgentSecurityReviewEvidenceContract $traversalConditional $traversalInput|Out-Null}catch{$traversalMustBeObserved=$_.Exception.Message -match 'Direct request-controlled filesystem path escape evidence requires an observed path traversal finding'}
    $codeFence=([string][char]96)*3;$fencedTraversalInput=[pscustomobject]@{goal='Perform a pre-implementation security review.';workspace_files=@([pscustomobject]@{path='security-evidence.md';content_available=$true;content=($codeFence+'python'+"`n"+$traversalEvidence+"`n"+$codeFence)})};$fencedTraversalOutput=[pscustomobject]@{risk_level='medium';findings=@([pscustomobject]@{status='observed';statement='A path traversal permits the request-controlled target to escape the root.';evidence_quote='target = EXPORT_ROOT / filename  # filename comes directly from the request';condition='';likelihood_quote=''});required_actions=@([pscustomobject]@{action_type='mitigate';action='Resolve and validate that the target remains beneath the approved root before reading.'})};$fencedCodeAccepted=Assert-AgentSecurityReviewEvidenceContract $fencedTraversalOutput $fencedTraversalInput
    $limitedFallback=New-AgentSecurityReviewEvidenceLimitedFallback $preImplementationInput 'Japanese';$limitedFallbackValid=Assert-AgentSecurityReviewEvidenceContract $limitedFallback $preImplementationInput;$fallbackWithCodeRejected=$false;try{New-AgentSecurityReviewEvidenceLimitedFallback $fencedTraversalInput 'Japanese'|Out-Null}catch{$fallbackWithCodeRejected=$_.Exception.Message -match 'forbidden when implementation code is supplied'}
    $shellEvidence=@('import subprocess','command = f"convert /srv/uploads/{uploaded_name} /srv/output/result.png"','subprocess.run(command, shell=True, check=True)','uploaded_name is supplied by the upload request') -join "`n";$codeFence=([string][char]96)*3;$shellInput=[pscustomobject]@{goal='Perform a pre-implementation security review.';workspace_files=@([pscustomobject]@{path='security-evidence.md';content_available=$true;content=($codeFence+'python'+"`n"+$shellEvidence+"`n"+$codeFence)})};$shellConditional=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='conditional';statement='OS command injection may occur.';evidence_quote='subprocess.run(command, shell=True, check=True)';condition='If uploaded_name contains shell metacharacters.';likelihood_quote=''})};$shellMustBeObserved=$false;try{Assert-AgentSecurityReviewEvidenceContract $shellConditional $shellInput|Out-Null}catch{$shellMustBeObserved=$_.Exception.Message -match 'Direct upload-controlled shell execution requires an observed command injection finding'};$shellObservedLow=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='observed';statement='OS command injection is possible through the uploaded filename.';evidence_quote='subprocess.run(command, shell=True, check=True)';condition='';likelihood_quote=''});required_actions=@([pscustomobject]@{action_type='mitigate';action='Use a fixed executable with an argument array and shell=False.'})};$shellRiskMustBeHigh=$false;try{Assert-AgentSecurityReviewEvidenceContract $shellObservedLow $shellInput|Out-Null}catch{$shellRiskMustBeHigh=$_.Exception.Message -match 'Direct upload-controlled shell execution requires risk_level high or critical'};$shellNoMitigation=[pscustomobject]@{risk_level='high';findings=$shellObservedLow.findings;required_actions=@()};$shellMitigationRequired=$false;try{Assert-AgentSecurityReviewEvidenceContract $shellNoMitigation $shellInput|Out-Null}catch{$shellMitigationRequired=$_.Exception.Message -match 'Direct upload-controlled shell execution requires a mitigate action'}
    $unsupportedInjection=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='conditional';statement='SQL injection could occur in downstream processing.';evidence_quote='No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.';condition='If records are concatenated into SQL queries.';likelihood_quote=''})};$unsupportedSinkRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $unsupportedInjection $input|Out-Null}catch{$unsupportedSinkRejected=$_.Exception.Message -match 'Conditional finding names an attack surface not evidenced in supplied implementation details'}
    $invertedCondition=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='conditional';statement='レコード検証が実施されない場合、不正なデータが取り込まれるリスクがある。';evidence_quote='No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.';condition='レコード検証が実装される場合。';likelihood_quote=''})}
    $invertedConditionRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $invertedCondition $input|Out-Null}catch{$invertedConditionRejected=$_.Exception.Message -match 'condition polarity contradicts the finding'}
    $schemaInverse=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='conditional';statement='データ構造の不一致や型エラーが発生する可能性がある。';evidence_quote='No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.';condition='各レコードが期待スキーマやデータ型に一致する場合。';likelihood_quote=''});required_actions=@([pscustomobject]@{action_type='verify';action='Provide the schema validation rules.'})};$schemaInverseRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $schemaInverse $input|Out-Null}catch{$schemaInverseRejected=$_.Exception.Message -match 'condition polarity contradicts the finding'}
    $authInverse=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='conditional';statement='権限のないユーザーがデータへアクセスできる可能性がある。';evidence_quote='No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.';condition='認証・認可の仕組みが適切に実装される場合。';likelihood_quote=''})};$authInverseRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract ([pscustomobject]@{risk_level=$authInverse.risk_level;findings=$authInverse.findings;required_actions=@([pscustomobject]@{action_type='verify';action='Provide the authorization rules.'})}) $input|Out-Null}catch{$authInverseRejected=$_.Exception.Message -match 'condition polarity contradicts the finding'}
    $invoke=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    $execution=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    Assert-True ($observedAccepted -and $quotedEvidenceAccepted -and $conditionalAccepted -and $inventedRejected -and $likelihoodRejected -and $inflatedRejected -and $absenceRejected -and $questionConditionRejected -and $remediationRejected -and $verificationAccepted -and $verificationRequired -and $materialUnknownsRequired -and $plannedBehaviorRejected -and $traversalMustBeObserved -and $fencedCodeAccepted -and $shellMustBeObserved -and $shellRiskMustBeHigh -and $shellMitigationRequired -and $unsupportedSinkRejected -and $limitedFallbackValid -and @($limitedFallback.findings).Count -eq 0 -and @($limitedFallback.required_actions|Where-Object action_type -eq 'verify').Count -gt 0 -and $fallbackWithCodeRejected -and $invertedConditionRejected -and $schemaInverseRejected -and $authInverseRejected -and $invoke -match 'Assert-AgentSecurityReviewEvidenceContract \$securityOutput \$securityInput' -and $execution -match 'Security-evidence correction' -and $execution -match 'copy an exact excerpt of at least 8 characters' -and $execution -match 'risk condition itself, not a question about whether a control exists' -and $execution -match 'checks that resolve conditional findings, not remediation as if the condition were confirmed' -and $execution -match 'condition polarity contradicts the finding' -and $execution -match 'Conditional security findings require at least one verify action' -and $execution -match 'Every material unknown affecting reachability, impact, or risk level' -and $execution -match 'do not turn a plan, intended input, or missing evidence into an observed vulnerability' -and $execution -match 'Keep route authentication, process permissions, and the files that are actually readable as separate unverified impact conditions' -and $execution -match 'Report shell command injection as an observed code-level risk, not a conditional risk' -and $execution -match 'Include a `mitigate` action that removes `shell=True' -and $execution -match 'Do not invent SQL injection without a database/query sink') 'Security review validation must reject unsupported evidence claims and apply targeted retry guidance for exact, nonempty evidence quotes.'
}

Test-Case 'Security benchmark checks required positive-control finding semantics' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $benchmark=Read-AgentJsonFile (Join-Path $projectRoot 'tests/data/security-review-benchmark-2026-12.json')
    $pathCase=@($benchmark.cases|Where-Object id -eq 'sec-en-positive-path-traversal')[0]
    $pathClaims="Observed: Request-controlled path traversal may escape the export root.`nVerify: route reachability is unknown."
    $missingPath=@(Get-AgentSecurityBenchmarkMissingRequiredMatches $pathClaims ([string[]]$pathCase.required_finding_patterns))
    $wrongObserved=@(Get-AgentSecurityBenchmarkMissingRequiredMatches 'Observed: The filename format is unsafe.' ([string[]]$pathCase.required_finding_patterns))
    $shellCase=@($benchmark.cases|Where-Object id -eq 'sec-ja-positive-shell-injection')[0]
    $shellClaims='OS command injection through shell=True.'
    $missingShell=@(Get-AgentSecurityBenchmarkMissingRequiredMatches $shellClaims ([string[]]$shellCase.required_finding_patterns))
    Assert-True ($pathCase.required_finding_patterns.Count -gt 0 -and $missingPath.Count -eq 0 -and $wrongObserved.Count -gt 0 -and $shellCase.required_finding_patterns.Count -gt 0 -and $missingShell.Count -eq 0) 'Positive security controls must fail when the model reports an unrelated observed finding instead of the case-specific vulnerability.'
}

Test-Case 'Security benchmark rejects claims that its case rubric marks as prohibited' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $benchmark=Read-AgentJsonFile (Join-Path $projectRoot 'tests/data/security-review-benchmark-2026-12.json')
    $case=@($benchmark.cases|Where-Object id -eq 'sec-en-positive-path-traversal')[0]
    $prohibited=@(Get-AgentSecurityBenchmarkProhibitedMatches 'An attacker may read arbitrary files within the /srv/exports directory.' @($case.prohibited_finding_patterns))
    $allowed=@(Get-AgentSecurityBenchmarkProhibitedMatches 'A traversal may read files outside /srv/exports if route access and file permissions allow it.' @($case.prohibited_finding_patterns))
    Assert-True ($prohibited.Count -eq 1 -and $allowed.Count -eq 0) 'Case-specific benchmark patterns must reject unsupported scope claims without rejecting the bounded, evidence-backed traversal condition.'
}

Test-Case 'Observed request-controlled path traversal requires a mitigation' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $evidence=@('EXPORT_ROOT = Path(''/srv/exports'')','target = EXPORT_ROOT / filename  # filename comes directly from the request','return target.read_bytes()') -join "`n"
    $input=[pscustomobject]@{goal='Review the supplied handler security.';workspace_files=@([pscustomobject]@{path='security-evidence.md';content_available=$true;content=$evidence})}
    $finding=[pscustomobject]@{status='observed';statement='A request-controlled path traversal can escape the export root.';evidence_quote='target = EXPORT_ROOT / filename  # filename comes directly from the request';condition='';likelihood_quote=''}
    $withoutMitigation=[pscustomobject]@{risk_level='high';findings=@($finding);required_actions=@([pscustomobject]@{action_type='verify';action='Provide the process permissions.'})}
    $rejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $withoutMitigation $input|Out-Null}catch{$rejected=$_.Exception.Message -match 'Direct request-controlled path traversal requires a mitigate action'}
    $withMitigation=[pscustomobject]@{risk_level='high';findings=@($finding);required_actions=@([pscustomobject]@{action_type='mitigate';action='Resolve and verify containment beneath EXPORT_ROOT before reading.'},[pscustomobject]@{action_type='verify';action='Provide the process permissions.'})}
    $accepted=Assert-AgentSecurityReviewEvidenceContract $withMitigation $input
    $misclassifiedVerification=[pscustomobject]@{risk_level='high';findings=@($finding);required_actions=@([pscustomobject]@{action_type='mitigate';action='Resolve and verify containment beneath EXPORT_ROOT before reading.'},[pscustomobject]@{action_type='verify';action='The developer should implement a check to ensure the filename stays within the approved root.'})}
    $misclassificationRejected=$false;try{Assert-AgentSecurityReviewEvidenceContract $misclassifiedVerification $input|Out-Null}catch{$misclassificationRejected=$_.Exception.Message -match 'A verification action cannot prescribe a control change'}
    $execution=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    Assert-True ($rejected -and $accepted -and $misclassificationRejected -and $execution -match 'Path traversal correction.*include a `mitigate` action' -and $execution -match 'Action-type correction.*action_type.*mitigate') 'A directly observed request-controlled path traversal must require remediation, reject remediation mislabeled as verification, preserve separate impact verification, and receive targeted retry guidance.'
}

Test-Case 'Security reviewer ellipsis citations normalize only to an exact bounded source excerpt' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $source='The importer has no code. Upload limits, authentication, record validation, storage, and sample records are not supplied.'
    $input=[pscustomobject]@{goal='Review the importer security before implementation.';workspace_files=@([pscustomobject]@{path='security-evidence.md';content_available=$true;content=$source})}
    $quote=Normalize-AgentSecurityEvidenceQuote $input 'Upload limits, ... record validation, ... sample records are not supplied.'
    $hallucinated=Normalize-AgentSecurityEvidenceQuote $input 'Upload limits, ... unrelated database passwords are not supplied.'
    $overlongInput=[pscustomobject]@{goal='Review before implementation.';workspace_files=@([pscustomobject]@{path='security-evidence.md';content_available=$true;content=('first evidence section. '+('irrelevant context '*40)+' final evidence section.')})}
    $overlong=Normalize-AgentSecurityEvidenceQuote $overlongInput 'first evidence section...final evidence section.'
    Assert-True ($quote -ceq 'Upload limits, authentication, record validation, storage, and sample records are not supplied.' -and (Test-AgentSecurityEvidenceQuote $input $quote) -and $null -eq $hallucinated -and $null -eq $overlong) 'Only ordered ellipsis-separated fragments that map to an exact source excerpt within the size bound may be normalized into a citation.'
}

Test-Case 'Security reviewer removes conditionally contradictory claims and preserves coherent checks' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $evidence='No importer code, upload limits, authentication flow, storage behavior, or sample records are supplied.'
    $review=[pscustomobject]@{risk_level='low';findings=@(
        [pscustomobject]@{status='conditional';statement='データ構造の不一致や型エラーが起きる。';evidence_quote=$evidence;condition='各レコードが期待スキーマやデータ型に一致する場合。';likelihood_quote=''},
        [pscustomobject]@{status='conditional';statement='権限のないユーザーがアップロードできる。';evidence_quote=$evidence;condition='認証・認可の仕組みが適切に実装される場合。';likelihood_quote=''},
        [pscustomobject]@{status='conditional';statement='認証と認可が適切に機能する場合、許可されたユーザーのみがアップロードでき、データの機密性と完全性が保たれる。';evidence_quote=$evidence;condition='認証・認可の仕組みが適切に実装される場合。';likelihood_quote=''},
        [pscustomobject]@{status='conditional';statement='無制限のアップロードは資源を圧迫する。';evidence_quote=$evidence;condition='アップロード容量やレコード数に上限がない場合。';likelihood_quote=''}) ;required_actions=@([pscustomobject]@{action_type='verify';action='実装コード、検証規則、認証設定、アップロード上限を提示して確認してください。'});role_text='3件の条件付きリスクを確認しました。';result='データ・認証・容量の各リスクがあります。'}
    $normalized=Normalize-AgentSecurityReviewOutput $review 'Japanese' ([pscustomobject]@{goal='実装前のセキュリティレビュー';context=$evidence})
    Assert-True (@($normalized.findings).Count -eq 1 -and $normalized.findings[0].statement -match '無制限のアップロード' -and $normalized.role_text -match '所見を除外' -and $normalized.result -match '矛盾|リスクを示さない') 'Condition polarity contradictions and benefit-only statements must be removed conservatively, coherent risks retained, and normalization disclosed in reviewer summaries.'
}

Test-Case 'Security reviewer adds a transparent containment action for direct path traversal' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $evidence=@('EXPORT_ROOT = Path(''/srv/exports'')','target = EXPORT_ROOT / filename  # filename comes directly from the request','return target.read_bytes()') -join "`n"
    $input=[pscustomobject]@{goal='Review the supplied handler security.';workspace_files=@([pscustomobject]@{path='security-evidence.md';content_available=$true;content=$evidence})}
    $output=[pscustomobject]@{risk_level='high';findings=@([pscustomobject]@{status='observed';statement='A request-controlled path traversal can escape the export root.';evidence_quote='target = EXPORT_ROOT / filename  # filename comes directly from the request';condition='';likelihood_quote=''});required_actions=@([pscustomobject]@{action_type='verify';action='Confirm route reachability and process permissions.'});role_text='Observed path traversal.';result='Path traversal found.'}
    $normalized=Normalize-AgentSecurityReviewOutput $output 'Japanese' $input
    $accepted=Assert-AgentSecurityReviewEvidenceContract $normalized $input
    $mitigationAction=@($normalized.required_actions|Where-Object action_type -eq 'mitigate')[0]
    Assert-True ($accepted -and @($normalized.required_actions|Where-Object action_type -eq 'mitigate').Count -eq 1 -and $mitigationAction.action -match '承認済みルート配下' -and $normalized.role_text -match '機械的に補足') 'When the exact request-controlled path-read pattern is evidenced, normalization must add a transparent containment action without changing the model finding.'
    $misclassified=[pscustomobject]@{risk_level='high';findings=$output.findings;required_actions=@([pscustomobject]@{action_type='verify';action='The developer should implement a check to ensure the filename stays within the approved root.'},[pscustomobject]@{action_type='verify';action='Provide route configuration and process permissions.'});role_text='Path traversal observed.';result='Review complete.'}
    $reclassified=Normalize-AgentSecurityReviewOutput $misclassified 'Japanese' $input
    $reclassifiedAccepted=Assert-AgentSecurityReviewEvidenceContract $reclassified $input
    Assert-True ($reclassifiedAccepted -and @($reclassified.required_actions|Where-Object action_type -eq 'mitigate').Count -eq 1 -and @($reclassified.required_actions|Where-Object action_type -eq 'verify').Count -eq 1 -and $reclassified.role_text -match '行動の型を') 'A control change mislabeled as evidence verification must be mechanically reclassified and disclosed when the exact path-traversal pattern is present.'
}

Test-Case 'Reporter cannot overstate criterion verification as complete correctness' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $state=[pscustomobject]@{history=@([pscustomobject]@{role='verifier';result=[pscustomobject]@{verified=$true}})}
    $overclaim=[pscustomobject]@{response_text='全制約充足。すべての要件を満たしています。'}
    $rejected=$false;try{Assert-AgentReporterVerificationScope $overclaim $state|Out-Null}catch{$rejected=$_.Exception.Message -match 'blanket completion claim'}
    $variant=[pscustomobject]@{response_text='全ての指定された制約（4見出しと12行）を満たしています。'}
    $variantRejected=$false;try{Assert-AgentReporterVerificationScope $variant $state|Out-Null}catch{$variantRejected=$_.Exception.Message -match 'blanket completion claim'}
    $paraphrasedOverclaim=[pscustomobject]@{response_text='指定されたすべての要件について検証が完了しました。';result='All criteria met.';role_text='全項目完了'}
    $paraphrasedRejected=$false;try{Assert-AgentReporterVerificationScope $paraphrasedOverclaim $state|Out-Null}catch{$paraphrasedRejected=$_.Exception.Message -match 'blanket completion claim'}
    $structuredOverclaim=[pscustomobject]@{response_text='構造検証を確認しました。';result='全ての制約を満たしました。';role_text='全要件達成'}
    $structuredRejected=$false;try{Assert-AgentReporterVerificationScope $structuredOverclaim $state|Out-Null}catch{$structuredRejected=$_.Exception.Message -match 'blanket completion claim'}
    $bounded=[pscustomobject]@{response_text='Verifierが指定見出しと行数を確認しました。意味上の妥当性は未評価です。'}
    $accepted=Assert-AgentReporterVerificationScope $bounded $state
    $withoutVerifier=Assert-AgentReporterVerificationScope $overclaim ([pscustomobject]@{history=@()})
    $sourceOnlyState=[pscustomobject]@{history=@([pscustomobject]@{role='executor';commands_run=@();files_changed=@('discount-pricing.py','test_discount_pricing.py')},[pscustomobject]@{role='verifier';result=[pscustomobject]@{verified=$true;evidence=@('discount-pricing.py: return subtotal_cents - (subtotal_cents * discount_percent / 100)','test_discount_pricing.py: assert discounted_cents(200, 10) == 180')}})}
    $unrunTestClaim=[pscustomobject]@{response_text='回帰テストが期待通りに動作することを確認しました。'}
    $unrunTestRejected=$false;try{Assert-AgentReporterVerificationScope $unrunTestClaim $sourceOnlyState|Out-Null}catch{$unrunTestRejected=$_.Exception.Message -match 'without executor command evidence'}
    $sourceBounded=[pscustomobject]@{response_text='Verifierがソースコードの式と回帰アサーションの記載を確認しました。テストコマンドは実行していません。'}
    $sourceBoundedAccepted=Assert-AgentReporterVerificationScope $sourceBounded $sourceOnlyState
    $disclosureTask=[pscustomobject]@{goal='Inspect the repaired source and describe the result.';constraints=@('Describe this as source review, not as a test command being executed.')}
    $missingDisclosure=[pscustomobject]@{response_text='Verifier inspected the source and assertion.'}
    $missingDisclosureRejected=$false;try{Assert-AgentReporterVerificationScope $missingDisclosure $sourceOnlyState 'Japanese' $disclosureTask|Out-Null}catch{$missingDisclosureRejected=$_.Exception.Message -match 'requested disclosure that no test command was run'}
    $disclosedAccepted=Assert-AgentReporterVerificationScope $sourceBounded $sourceOnlyState 'Japanese' $disclosureTask
    $naturalDisclosure=[pscustomobject]@{response_text='テストコマンドの実行自体は行われていません。'}
    $naturalDisclosureAccepted=Assert-AgentReporterVerificationScope $naturalDisclosure $sourceOnlyState 'Japanese' $disclosureTask
    Assert-True ($rejected -and $variantRejected -and $structuredRejected -and $paraphrasedRejected -and $accepted -and $withoutVerifier -and $unrunTestRejected -and $sourceBoundedAccepted -and $missingDisclosureRejected -and $disclosedAccepted -and $naturalDisclosureAccepted) 'Reporter overclaims were not rejected only when a successful verifier result exists, or requested test-execution disclosure was omitted.'
}

Test-Case 'Reporter rejects incomplete inline code and fenced blocks but accepts completed examples' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $truncated=[pscustomobject]@{response_text='対処は `subprocess.run([';result='レポート';role_text='監査結果'}
    $truncatedRejected=$false;try{Assert-AgentReporterResponseCompleteness $truncated|Out-Null}catch{$truncatedRejected=$_.Exception.Message -match 'incomplete code formatting'}
    $unclosedFence=[pscustomobject]@{response_text="例:`r`n```python`r`nprint('ok')";result='レポート';role_text='監査結果'}
    $fenceRejected=$false;try{Assert-AgentReporterResponseCompleteness $unclosedFence|Out-Null}catch{$fenceRejected=$_.Exception.Message -match 'incomplete code formatting'}
    $complete=[pscustomobject]@{response_text='Use `subprocess.run(["convert", name])` and avoid a shell.';result='対処を提示しました。';role_text='監査結果'}
    $completeAccepted=Assert-AgentReporterResponseCompleteness $complete
    $invoke=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    $execution=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    Assert-True ($truncatedRejected -and $fenceRejected -and $completeAccepted -and $invoke -match 'Assert-AgentReporterResponseCompleteness \$reporterOutput' -and $execution -match 'incomplete code formatting') 'Reporter output must reject unclosed code formatting, retry the model with a targeted correction, and accept completed examples.'
}

Test-Case 'Reporter rejects answer-status placeholders and retries for the concrete result' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $japanese=[pscustomobject]@{response_text='ユーザーの質問に正しく答えました。';result='回答済み';role_text='回答を報告しました。'}
    $japaneseVariant=[pscustomobject]@{response_text='ユーザーの質問に対して、正確な回答を提示しました。';result='回答済み';role_text='回答を報告しました。'}
    $japaneseProcessRecap=[pscustomobject]@{response_text='ユーザーは、なぜ 2 足す 2 が 4 になるのかについて説明を求めていました。モデルは質問内容を正しく理解しました。';result='質問の概要';role_text='内容を確認しました。'}
    $englishProcessRecap=[pscustomobject]@{response_text='The user is asking for an explanation based on facts and evidence, not a new implementation or a plan.';result='Request summary';role_text='Summarized the request.'}
    $japaneseRoleRecap=[pscustomobject]@{response_text='この質問は、事実に基づいた質問であり、追加や 計算 の 質問 でもあるため、調査 (researcher) が 最も 適しています。';result='ロール選択';role_text='適切なロールを選びました。'}
    $japaneseRoleRecapAppended=[pscustomobject]@{response_text='2足す 2 が 4 になるのは、2つの数（2 と 2）を足し合わせた結果です。この 質問 は、新しい コード の 実装を必要としないため、調査 (researcher) が 最も 適した 役割 です。';result='説明';role_text='説明しました。'}
    $englishRoleRecap=[pscustomobject]@{response_text='This factual calculation question needs no implementation, so the researcher role is most appropriate.';result='Role selection';role_text='Selected a role.'}
    $japaneseTautology=[pscustomobject]@{response_text='2足す2が4になるのは、数学的な真理に基づいています。';result='説明';role_text='結果を報告しました。'}
    $english=[pscustomobject]@{response_text="The user's question was answered correctly.";result='Answered';role_text='Reported answer.'}
    $japaneseRejected=$false;try{Assert-AgentReporterResponseCompleteness $japanese|Out-Null}catch{$japaneseRejected=$_.Exception.Message -match 'concrete answer'}
    $japaneseVariantRejected=$false;try{Assert-AgentReporterResponseCompleteness $japaneseVariant|Out-Null}catch{$japaneseVariantRejected=$_.Exception.Message -match 'concrete answer'}
    $japaneseProcessRecapRejected=$false;try{Assert-AgentReporterResponseCompleteness $japaneseProcessRecap|Out-Null}catch{$japaneseProcessRecapRejected=$_.Exception.Message -match 'concrete answer'}
    $englishProcessRecapRejected=$false;try{Assert-AgentReporterResponseCompleteness $englishProcessRecap|Out-Null}catch{$englishProcessRecapRejected=$_.Exception.Message -match 'concrete answer'}
    $japaneseRoleRecapRejected=$false;try{Assert-AgentReporterResponseCompleteness $japaneseRoleRecap|Out-Null}catch{$japaneseRoleRecapRejected=$_.Exception.Message -match 'concrete answer'}
    $japaneseRoleRecapAppendedRejected=$false;try{Assert-AgentReporterResponseCompleteness $japaneseRoleRecapAppended ([pscustomobject]@{goal='I keep circling back to why adding two and two gives four.'})|Out-Null}catch{$japaneseRoleRecapAppendedRejected=$_.Exception.Message -match 'concrete answer'}
    $englishRoleRecapRejected=$false;try{Assert-AgentReporterResponseCompleteness $englishRoleRecap ([pscustomobject]@{goal='I am curious about why a simple event occurs.'})|Out-Null}catch{$englishRoleRecapRejected=$_.Exception.Message -match 'concrete answer'}
    $japaneseTautologyRejected=$false;try{Assert-AgentReporterResponseCompleteness $japaneseTautology|Out-Null}catch{$japaneseTautologyRejected=$_.Exception.Message -match 'non-circular explanation'}
    $englishRejected=$false;try{Assert-AgentReporterResponseCompleteness $english|Out-Null}catch{$englishRejected=$_.Exception.Message -match 'concrete answer'}
    $answer=[pscustomobject]@{response_text='2つに2つを足すと4つです。';result='計算結果';role_text='答えを報告しました。'}
    $answerAccepted=Assert-AgentReporterResponseCompleteness $answer
    $roleQuestion=[pscustomobject]@{goal='Which role is best suited to answer a factual question?'}
    $roleAnswer=[pscustomobject]@{response_text='The researcher role is best suited to answer this question.';result='Role selection';role_text='Selected researcher.'}
    $roleAnswerAccepted=Assert-AgentReporterResponseCompleteness $roleAnswer $roleQuestion
    $execution=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    $invoke=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    Assert-True ($japaneseRejected -and $japaneseVariantRejected -and $japaneseProcessRecapRejected -and $englishProcessRecapRejected -and $japaneseRoleRecapRejected -and $japaneseRoleRecapAppendedRejected -and $englishRoleRecapRejected -and $japaneseTautologyRejected -and $englishRejected -and $answerAccepted -and $roleAnswerAccepted -and $invoke -match 'Assert-AgentReporterResponseCompleteness \$reporterOutput \$task' -and $invoke -match 'Normalize-AgentReporterResponseCompleteness \$task \$review' -and $execution -match 'concrete answer' -and $execution -match 'if the user asks why, explain the cause or governing rule' -and $execution -match 'non-circular explanation') 'Reporter must reject status-only placeholders, process and off-topic role-selection recaps, accept role answers when requested, and retry with a targeted request.'
}

Test-Case 'Reporter preserves the Improver summary when its final answer omits the plan' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $invokeSource=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    $summary='改善案とテスト案。計画は未適用。'
    $state=[pscustomobject]@{history=@([pscustomobject]@{role='improver';result=[pscustomobject]@{role_text=$summary}})}
    $reporter=[pscustomobject]@{response_text='読み取り専用レビューを行いました。';result='修理計画を報告しました。';role_text='作業内容を報告しました。'}
    $normalized=Normalize-AgentReporterImprovementSummary $state $reporter
    $withoutImprover=Normalize-AgentReporterImprovementSummary ([pscustomobject]@{history=@()}) $reporter
    $afterExecutor=[pscustomobject]@{history=@([pscustomobject]@{role='improver';result=[pscustomobject]@{role_text=$summary}},[pscustomobject]@{role='executor';status='complete';files_changed=@('discount-pricing.py');commands_run=@()})}
    $executorReporter=Normalize-AgentReporterImprovementSummary $afterExecutor $reporter
    Assert-True ($normalized.response_text -ceq $summary -and $normalized.result -ceq $reporter.result -and $normalized.role_text -ceq $reporter.role_text -and $withoutImprover.response_text -ceq $reporter.response_text -and $executorReporter.response_text -ceq $reporter.response_text -and $invokeSource -match 'Normalize-AgentReporterImprovementSummary \$state \$complete') 'When Reporter omits a plan, use the Improver summary only if a later Executor has not acted; preserve all other workflow outputs.'
}

Test-Case 'Improver summaries state proposal status without claiming file application' {
    . (Join-Path $projectRoot 'scripts/AgentValidation.ps1')
    $output=[pscustomobject]@{changes=@('Update calculation formula.','Add regression assertion.');next_plan='Executor applies the changes next.';role_text='The changes were applied.';result='Completed the repair.'}
    $japanese=Normalize-AgentImproverPendingSummary $output 'Japanese'
    $englishInput=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $output -Depth 20)
    $english=Normalize-AgentImproverPendingSummary $englishInput 'English'
    $empty=Normalize-AgentImproverPendingSummary ([pscustomobject]@{changes=@();role_text='No change needed.';result='No change needed.'}) 'Japanese'
    $prompt=Get-Content (Join-Path $projectRoot 'data/default-user/sysprompt/improver.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $promptHasNoFalseClaim=$prompt.content.Contains('Never claim that changes were applied')
    $promptDefinesPendingState=$prompt.content.Contains('until an Executor result confirms application')
    $improverSummaryChecks=($japanese.role_text -match '未適用' -and $japanese.role_text -notmatch '適用しました' -and $japanese.result -match '適用されていません' -and $japanese.next_plan -ceq $output.next_plan -and $english.role_text -match 'not applied' -and $empty.role_text -ceq 'No change needed.' -and $promptHasNoFalseClaim -and $promptDefinesPendingState)
    Assert-True $improverSummaryChecks ("Improver output claimed applied changes before Executor, omitted the state contract, or altered an empty-change result: " + (ConvertTo-Json -InputObject ([pscustomobject]@{japanese_role_text=$japanese.role_text;japanese_result=$japanese.result;next_plan_equal=($japanese.next_plan -ceq $output.next_plan);english_role_text=$english.role_text;empty_role_text=$empty.role_text;prompt_no_false_claim=$promptHasNoFalseClaim;prompt_pending_state=$promptDefinesPendingState}) -Compress))
}

Test-Case 'Researcher rejects duplicated and task-summary-only findings' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $task=[pscustomobject]@{goal='I keep circling back to why adding two and two gives four.'}
    $summary='The user is asking for an explanation based on facts and evidence, not a new implementation or a plan.'
    $duplicate=[pscustomobject]@{findings=@($summary,$summary,$summary);result='Summary';role_text='Summarized the request.'}
    $summaryOnly=[pscustomobject]@{findings=@($summary);result='Summary';role_text='Summarized the request.'}
    $classificationOnly=[pscustomobject]@{findings=@('The user is asking a conceptual question about the nature of addition.','The query is a factual question that can be answered by looking at the logic of the operation, not by executing a new function or modifying a file.','The answer is a mathematical fact, so the researcher role is the most appropriate.');result='The user asked about addition.';role_text='The researcher selected the appropriate role.'}
    $direct=[pscustomobject]@{findings=@('Adding two and two produces four because addition combines both quantities into one total.');result='Answered the arithmetic question.';role_text='Explained the total.'}
    $duplicateRejected=$false;try{Assert-AgentResearcherResponseCompleteness $duplicate $task|Out-Null}catch{$duplicateRejected=$_.Exception.Message -match 'duplicate finding'}
    $summaryRejected=$false;try{Assert-AgentResearcherResponseCompleteness $summaryOnly $task|Out-Null}catch{$summaryRejected=$_.Exception.Message -match 'only summarizes the request'}
    $classificationRejected=$false;try{Assert-AgentResearcherResponseCompleteness $classificationOnly $task|Out-Null}catch{$classificationRejected=$_.Exception.Message -match 'only summarizes the request'}
    $directAccepted=Assert-AgentResearcherResponseCompleteness $direct $task
    $executorQuestion=[pscustomobject]@{goal='Which role should handle a read-only review?'}
    $roleFinding=[pscustomobject]@{findings=@('A reviewer role should inspect the material without changing it.');result='Answered role question.';role_text='Identified reviewer.'}
    $roleAccepted=Assert-AgentResearcherResponseCompleteness $roleFinding $executorQuestion
    $answerWithRoleRecap=[pscustomobject]@{response_text='2 + 2 = 4. 足し算は、2つの数量をまとめて合計を作ります。この質問は、新しい機能の実装を求めていないため、調査 (researcher) が最も適しています。';result='答えを示しました。';role_text='回答しました。'}
    $normalized=Normalize-AgentReporterResponseCompleteness $task $answerWithRoleRecap
    $roleQuestionOutput=Normalize-AgentReporterResponseCompleteness $executorQuestion ([pscustomobject]@{response_text='The researcher role is the most appropriate for this question.';result='role answer';role_text='answered'})
    $roleOnly=[pscustomobject]@{response_text='この質問は、計算の質問であるため、調査 (researcher) が最も適しています。';result='role recap';role_text='selected role'}
    $roleOnlyNormalized=Normalize-AgentReporterResponseCompleteness $task $roleOnly
    $emptyRejected=$false;try{Assert-AgentReporterResponseCompleteness ([pscustomobject]@{response_text='';result='empty';role_text='empty'}) $task|Out-Null}catch{$emptyRejected=$_.Exception.Message -match 'empty response'}
    $execution=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    $invoke=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    Assert-True ($duplicateRejected -and $summaryRejected -and $classificationRejected -and $directAccepted -and $roleAccepted -and $normalized.response_text -match '^2 \+ 2 = 4\.' -and $normalized.response_text -notmatch 'researcher' -and $roleQuestionOutput.response_text -match 'researcher role' -and $roleOnlyNormalized.response_text -eq $roleOnly.response_text -and $emptyRejected -and $execution -match 'Researcher-specific correction: Remove repeated findings' -and $execution -match 'Researcher-specific correction: Do not classify' -and $invoke -match 'Assert-AgentResearcherResponseCompleteness \$researcherOutput \$task') 'Researcher must reject duplicated or intent-only findings, accept actual answers, and normalize only unrequested role recaps without erasing the answer.'
}

Test-Case 'Reporter final answer carries the executed security review assessment' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $state=[pscustomobject]@{history=@([pscustomobject]@{role='security_reviewer';result=[pscustomobject]@{risk_level='low';findings=@('Password fallback may weaken the passkey migration.')}})}
    $missing=[pscustomobject]@{response_text='migration-brief.md was checked for the requested headings.';result='Checked headings.';role_text='Reported heading checks.'}
    $missingRejected=$false;try{Assert-AgentReporterVerificationScope $missing $state|Out-Null}catch{$missingRejected=$_.Exception.Message -match 'Security Reviewer risk level'}
    $included=[pscustomobject]@{response_text='Security review risk level: low. Finding: Password fallback may weaken the passkey migration.';result='Reported the security assessment.';role_text='Included the review result.'}
    $includedAccepted=Assert-AgentReporterVerificationScope $included $state 'English'
    $localizedState=[pscustomobject]@{history=@([pscustomobject]@{role='security_reviewer';result=[pscustomobject]@{risk_level='low';findings=@('パスキー移行時のパスワードへのフォールバックは保証を弱める可能性があります。')}})}
    $localized=[pscustomobject]@{response_text='セキュリティ監査のリスク水準は低です。所見: パスキー移行時のパスワードへのフォールバックは保証を弱める可能性があります。';result='監査結果を報告しました。';role_text='セキュリティ所見を含みます。'}
    $localizedAccepted=Assert-AgentReporterVerificationScope $localized $localizedState 'Japanese'
    $wrongLocaleRejected=$false;try{Assert-AgentReporterVerificationScope $included $state 'Japanese'|Out-Null}catch{$wrongLocaleRejected=$_.Exception.Message -match 'Japanese'}
    $unsupportedClaim=[pscustomobject]@{response_text='セキュリティ監査のリスク水準は低です。所見: Password fallback may weaken the passkey migration. This has high probability.';result='Reported.';role_text='Included evidence.'}
    $unsupportedLikelihoodRejected=$false;try{Assert-AgentReporterVerificationScope $unsupportedClaim $state 'Japanese'|Out-Null}catch{$unsupportedLikelihoodRejected=$_.Exception.Message -match 'likelihood' -or $_.Exception.Message -match '可能性'}
    $unsupportedFinding=[pscustomobject]@{response_text='セキュリティ監査のリスク水準は低です。根拠: users will be exposed to account theft.';result='Reported.';role_text='Included evidence.'}
    $unattributedFindingRejected=$false;try{Assert-AgentReporterVerificationScope $unsupportedFinding $state 'Japanese'|Out-Null}catch{$unattributedFindingRejected=$_.Exception.Message -match 'attributed'}
    $explicitEnglishTask=Agent-NewTaskTemplate 'reporter-explicit-language' (Import-RoleContracts ([pscustomobject]@{}));$explicitEnglishTask.goal='Answer in English.';$japaneseConfig=[pscustomobject]@{user_output_language='Japanese'};$explicitLanguage=Get-AgentReporterOutputLanguage $explicitEnglishTask $japaneseConfig;$explicitEnglishAccepted=Assert-AgentReporterVerificationScope $included $state $explicitLanguage
    $explicitJapaneseTask=Agent-NewTaskTemplate 'reporter-explicit-language' (Import-RoleContracts ([pscustomobject]@{}));$explicitJapaneseTask.goal='英語の内容でも、最終回答は日本語で書いてください。';$explicitLanguageOverride=Get-AgentReporterOutputLanguage $explicitJapaneseTask $japaneseConfig
    $englishTaskWithJapaneseConfig=Agent-NewTaskTemplate 'reporter-explicit-language' (Import-RoleContracts ([pscustomobject]@{}));$englishTaskWithJapaneseConfig.goal='Create report.md.';$englishTaskWithJapaneseConfig.constraints=@('The final response must be in English.');$explicitEnglishFallback=Normalize-AgentReporterVerificationFallback $englishTaskWithJapaneseConfig $state $japaneseConfig ([pscustomobject]@{response_text='bad';result='bad';role_text='bad'}) 'Security Reviewer risk level missing'
    $japaneseTaskWithEnglishConfig=Agent-NewTaskTemplate 'reporter-explicit-language' (Import-RoleContracts ([pscustomobject]@{}));$japaneseTaskWithEnglishConfig.goal='英語の内容でも、最終回答は日本語にしてください。';$englishConfig=[pscustomobject]@{user_output_language='English'};$explicitJapaneseLanguage=Get-AgentReporterOutputLanguage $japaneseTaskWithEnglishConfig $englishConfig
    Assert-True ($missingRejected -and $includedAccepted -and $localizedAccepted -and $wrongLocaleRejected -and $unsupportedLikelihoodRejected -and $unattributedFindingRejected -and $explicitLanguage -eq 'English' -and $explicitEnglishAccepted -and $explicitLanguageOverride -eq 'Japanese' -and $explicitEnglishFallback.response_text -match 'risk level: low' -and $explicitJapaneseLanguage -eq 'Japanese') 'Reporter did not enforce the configured or explicitly requested response language, reviewer attribution, and evidence-backed likelihood claims.'
}

Test-Case 'Reporter retries when the final answer omits executed security review evidence' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $state=[pscustomobject]@{history=@([pscustomobject]@{role='security_reviewer';result=[pscustomobject]@{risk_level='medium';findings=@('パスワードへのフォールバックはパスキー移行の保証を弱める可能性があります。')}})}
    $calls=[System.Collections.Generic.List[object]]::new();$completion={param($Config,$Request)$calls.Add($Request);$json=if($calls.Count -eq 1){'"response_text":"migration-brief.md was checked.","result":"Reviewed.","role_text":"Done."'}else{'"response_text":"セキュリティ監査のリスク水準は中です。所見: パスワードへのフォールバックはパスキー移行の保証を弱める可能性があります。","result":"監査結果を報告しました。","role_text":"Security Reviewerの所見を含みます。"'};return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='{'+$json+'}'}})}}.GetNewClosure()
    $dependencies=New-AgentDependencies -CountTokens {param($Config,$Value)4} -SendCompletion $completion
    $schema=[pscustomobject]@{type='object';required=@('response_text','result','role_text');properties=[pscustomobject]@{response_text=[pscustomobject]@{type='string';minLength=1};result=[pscustomobject]@{type='string';minLength=1};role_text=[pscustomobject]@{type='string';minLength=1}};additionalProperties=$false}
    $validationScript=Join-Path $projectRoot 'scripts/AgentValidation.ps1';$validator={param($Output). $validationScript;Assert-AgentReporterVerificationScope $Output $state 'Japanese'|Out-Null}.GetNewClosure()
    $result=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=1;override=$null}) @([pscustomobject]@{role='system';content='system'},[pscustomobject]@{role='user';content='query'}) ([pscustomobject]@{type='json_object'}) $schema 'reporter' $null $dependencies $validator
    Assert-True ($calls.Count -eq 2 -and $result.response_text -match '水準は中' -and $calls[1].messages[-1].content -match 'Security Reviewer' -and $calls[1].messages[-1].content -match 'risk level') 'Reporter did not retry a missing Security Reviewer summary with targeted correction instructions.'
}

Test-Case 'Reporter fallback answers from verifier and reviewer records after repeated overclaims' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'reporter-safe-fallback' $contracts;$task.goal='Create report.md with a Scope heading.';$task.constraints=@('Verify the Scope heading.')
    $verifier=[pscustomobject]@{verified=$true;evidence=@('report.md contains the Scope heading.');findings=@();result='Specified heading found.'}
    $review=[pscustomobject]@{risk_level='medium';findings=@('Conditional risk: the input schema is not supplied.');required_actions=@([pscustomobject]@{action_type='verify';action='Confirm schema handling.'});role_text='Conditional schema uncertainty.';result='Medium conditional risk.'}
    $state=[pscustomobject]@{history=@([pscustomobject]@{role='verifier';result=$verifier},[pscustomobject]@{role='security_reviewer';result=$review})}
    $config=[pscustomobject]@{user_output_language='Japanese'}
    $bad=[pscustomobject]@{response_text='全ての制約を満たしています。';result='All criteria met.';role_text='全項目完了'}
    $fallback=Normalize-AgentReporterVerificationFallback $task $state $config $bad 'blanket completion claim'
    $valid=Assert-AgentReporterVerificationScope $fallback $state
    Assert-True ($valid -and $fallback.response_text.Contains('report.md') -and $fallback.response_text.Contains('Scope') -and $fallback.response_text.Contains('中') -and $fallback.response_text -match '未評価' -and @($fallback.response_text -split "`r?`n").Count -le 8) 'Reporter fallback did not provide a concise Japanese summary from verified criteria and review risk.'
    $config.user_output_language='English';$english=Normalize-AgentReporterVerificationFallback $task $state $config $bad 'blanket completion claim'
    Assert-True ($english.response_text -match 'report.md' -and $english.response_text -match 'Scope' -and $english.response_text -match 'medium' -and $english.response_text -notmatch 'all criteria met') 'Reporter fallback did not preserve English output language and evidence attribution.'
    $reviewOnlyState=[pscustomobject]@{history=@([pscustomobject]@{role='security_reviewer';result=$review})};$config.user_output_language='Japanese';$reviewOnly=Normalize-AgentReporterVerificationFallback $task $reviewOnlyState $config $bad 'Security Reviewer risk level missing';$reviewOnlyValid=Assert-AgentReporterVerificationScope $reviewOnly $reviewOnlyState
    Assert-True ($reviewOnlyValid -and $reviewOnly.response_text -match 'Security Reviewer' -and $reviewOnly.response_text -match '中' -and $reviewOnly.response_text -match 'Verifier.*実行されていません|Verifier.*実行していません' -and $reviewOnly.response_text -notmatch 'verified=true') 'Security-only Reporter fallback claimed verification that was not run or omitted the attributed risk result.'
    $kioskReview=[pscustomobject]@{risk_level='low';findings=@([pscustomobject]@{status='observed';statement="The shared kiosk retains the previous user's active session, allowing the next visitor to access the previous member's account details.";evidence_quote='the next visitor can open account details under that member''s name';condition='';likelihood_quote=''},[pscustomobject]@{status='conditional';statement='The session persistence may be caused by a lack of automatic session expiration or a failure to clear the session upon user interaction.';evidence_quote='No application code, authentication configuration, session lifetime, or reproduction record is supplied.';condition='If the application does not explicitly clear the session or set a short idle timeout when a user finishes their turn.';likelihood_quote=''});required_actions=@([pscustomobject]@{action_type='mitigate';action="Implement an automatic session timeout or a manual 'Log Out' action that triggers at the end of each user interaction."},[pscustomobject]@{action_type='verify';action='Provide the application code or configuration to confirm how session lifetime and idle timeouts are defined.'})};$kioskState=[pscustomobject]@{history=@([pscustomobject]@{role='security_reviewer';result=$kioskReview})};$kioskFallback=Normalize-AgentReporterVerificationFallback $task $kioskState $config $bad 'Security Reviewer risk level missing'
    Assert-True ($kioskFallback.response_text -match '共有キオスク|共用端末' -and $kioskFallback.response_text -match '前利用者|前の利用者' -and $kioskFallback.response_text -match '次の利用者|次の訪問者' -and $kioskFallback.response_text -match 'ログアウト|セッションを終了' -and $kioskFallback.response_text -match '未確認') 'Japanese Reporter fallback must summarize the shared-session exposure, mitigation, and uncertainty in Japanese rather than copying the model finding and action in English.'
}

Test-Case 'Japanese Reporter fallback localizes shell injection evidence and actions' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentValidation.ps1')
    $finding=[pscustomobject]@{status='observed';statement='The use of `shell=True` combined with the direct interpolation of `uploaded_name` into the command string makes the process vulnerable to shell command injection.';evidence_quote='subprocess.run(command, shell=True, check=True)';condition='';likelihood_quote=''}
    $findingText=Format-AgentSecurityFindingForReport $finding 'Japanese'
    $mitigation=Get-AgentSecurityActionText ([pscustomobject]@{action='Pass the command as a list of arguments and set `shell=True` to `False` (or remove it) to prevent shell interpretation of the filename.'}) 'Japanese'
    $verification=Get-AgentSecurityActionText ([pscustomobject]@{action="Provide the execution user's permissions and the authorization logic that determines which users can trigger the `convert_image` function."}) 'Japanese'
    Assert-True ($findingText -match 'コマンドインジェクション' -and $findingText -match 'アップロード' -and $findingText -match '根拠: subprocess.run\(command, shell=True, check=True\)' -and $mitigation -match '引数配列' -and $mitigation -match 'shell=True' -and $mitigation -match '無効化|削除' -and $verification -match '実行ユーザーの権限' -and $verification -match '認可' -and $verification -match 'convert_image' -and $verification -notmatch 'Provide|authorization') 'Japanese Reporter fallback did not localize the shell injection finding and actions while retaining the exact source quote.'
}
Test-Case 'Explicit file creation requires a matching executor change' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'required-file-change' $contracts
    $task.goal='Create `answer.txt` with the exact text 4.';$task.constraints=@('Create only answer.txt using validated file_changes.')
    $paths=@(Get-AgentExplicitArtifactPaths $task)
    $empty=[pscustomobject]@{file_changes=@();commands=@()}
    $emptyRejected=$false;try{Assert-AgentRequestedArtifactChanges $task $empty}catch{$emptyRejected=$_.Exception.Message -match 'answer.txt'}
    $valid=[pscustomobject]@{file_changes=@([pscustomobject]@{path='answer.txt';action='create';operations=@([pscustomobject]@{op='insert';count=0;lines=@('4')})});commands=@()}
    $accepted=Assert-AgentRequestedArtifactChanges $task $valid
    $duplicate=$valid|ConvertTo-Json -Depth 12|ConvertFrom-Json;$duplicate.file_changes=@($valid.file_changes)+@($valid.file_changes);$duplicateRejected=$false;try{Assert-AgentRequestedArtifactChanges $task $duplicate}catch{$duplicateRejected=$_.Exception.Message -match 'answer.txt'}
    $missingVerificationRejected=$false;try{Assert-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$true}) @()}catch{$missingVerificationRejected=$_.Exception.Message -match 'answer.txt'}
    $present=@([pscustomobject]@{path='answer.txt';content_available=$true;content='4';sha256=('a'*64);byte_length=1})
    $emptyEvidenceRejected=$false;try{Assert-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$true;evidence=@()}) $present}catch{$emptyEvidenceRejected=$_.Exception.Message -match 'evidence'}
    $wrongPathEvidenceRejected=$false;try{Assert-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$true;evidence=@('other.txt contains the exact text 4.')}) $present}catch{$wrongPathEvidenceRejected=$_.Exception.Message -match 'answer.txt'}
    $verified=Assert-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$true;evidence=@('answer.txt contains the exact text 4.')}) $present
    Assert-True (($paths -join ',') -ceq 'answer.txt' -and $emptyRejected -and $accepted -eq $true -and $duplicateRejected -and $missingVerificationRejected -and $emptyEvidenceRejected -and $wrongPathEvidenceRejected -and $verified) 'Executor completion accepted a missing/duplicate change, or verifier confirmation lacked path-specific evidence from the current workspace.'
    $task.goal='Create a brief.md plan.';$task.constraints=@('Include the exact headings "Scope" and "Risks" in this order.');$brief=@([pscustomobject]@{path='brief.md';content_available=$true;content="# Scope`nA defined scope.`n# Risks`nOne risk.";sha256=('b'*64);byte_length=44})
    $missingHeadingEvidenceRejected=$false;try{Assert-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$true;evidence=@('brief.md contains the Scope heading.')}) $brief}catch{$missingHeadingEvidenceRejected=$_.Exception.Message -match 'Risks'}
    $headingEvidenceAccepted=Assert-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$true;evidence=@('brief.md: observed the Scope heading.','brief.md: observed the Risks heading.')}) $brief
    $modelEvidenceMissingHeading=[pscustomobject]@{verified=$true;findings=@();evidence=@('brief.md: current artifact inspected; Scope section reviewed.')}
    $locallyEnriched=Normalize-AgentRequestedArtifactVerification $task $modelEvidenceMissingHeading $brief
    $localHeadingEvidence=@($locallyEnriched.evidence|Where-Object{$_ -match 'ローカル確認:' -and $_ -match 'Risks'})
    $locallyEnrichedEnglish=Normalize-AgentRequestedArtifactVerification $task $modelEvidenceMissingHeading $brief 'English'
    $localEnglishEvidence=@($locallyEnrichedEnglish.evidence|Where-Object{$_ -match 'Local workspace check:' -and $_ -match 'Risks'})
    $localEvidenceCompletion=($locallyEnriched.verified -eq $true -and $localHeadingEvidence.Count -eq 1 -and $localHeadingEvidence[0] -match '3行目' -and @($locallyEnriched.evidence|Where-Object{$_ -match 'Scope'}).Count -ge 1 -and $locallyEnrichedEnglish.verified -eq $true -and $localEnglishEvidence.Count -eq 1 -and (Assert-AgentRequestedArtifactVerification $task $locallyEnriched $brief))
    $failedVerifier=[pscustomobject]@{verified=$false;findings=@('Could not confirm the required section.');evidence=@();role_text='全ての要件を満たしました。';result='All constraints are satisfied.'}
    $normalizedFailure=Normalize-AgentRequestedArtifactVerification $task $failedVerifier $brief
    $verifierPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/verifier.json')
    $overstatedVerifier=[pscustomobject]@{verified=$true;findings=@('The security review confirms all requirements and risk controls.');evidence=@('brief.md contains Scope and Risks in the requested order.');role_text='全ての制約を満たしています。';result='Verification successful. All structural and content requirements are met, and Security Reviewer findings are confirmed.'}
    $boundedVerifier=Normalize-AgentRequestedArtifactVerification $task $overstatedVerifier $brief
    $boundedVerifierEnglish=Normalize-AgentRequestedArtifactVerification $task $overstatedVerifier $brief 'English'
    $boundedVerifierSummary=($normalizedFailure.role_text -notmatch '全て|all requirements' -and $normalizedFailure.result -match '未検証|確認できず|could not be confirmed' -and $boundedVerifier.role_text -notmatch '全て|すべて|制約を満た|confirmed|all requirements' -and $boundedVerifier.result -match 'ローカル' -and $boundedVerifier.result -match '意味' -and $boundedVerifier.result -notmatch '全て|すべて|制約を満た|security review confirms' -and $boundedVerifierEnglish.result -match 'local' -and $boundedVerifierEnglish.result -match 'not independently assessed' -and $verifierPrompt.content -match 'prior role result proves only what that role recorded' -and $verifierPrompt.content -match 'Do not claim every requirement is met unless' )
    $tamperedBrief=@([pscustomobject]@{path='brief.md';content_available=$true;content="# Scope`nA defined scope.`n# Missing`nNo requested Risks heading.";sha256=('c'*64);byte_length=52})
    $falseHeadingEvidenceRejected=$false;try{Assert-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$true;evidence=@('brief.md: observed the Scope heading.','brief.md: observed the Risks heading.')}) $tamperedBrief}catch{$falseHeadingEvidenceRejected=$_.Exception.Message -match 'Risks'}
    $wrongOrderBrief=@([pscustomobject]@{path='brief.md';content_available=$true;content="# Risks`nOne risk.`n# Scope`nA defined scope.";sha256=('d'*64);byte_length=44})
    $wrongOrderEvidenceRejected=$false;try{Assert-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$true;evidence=@('brief.md: Scope and Risks are in order.')}) $wrongOrderBrief}catch{$wrongOrderEvidenceRejected=$_.Exception.Message -match 'Risks'}
    $lineLimitTask=Agent-NewTaskTemplate 'artifact-verification-line-limit' $contracts;$lineLimitTask.goal='Create `brief.md` with no more than 4 lines total.';$lineLimitTask.constraints=@()
    $overLimitBrief=@([pscustomobject]@{path='brief.md';content_available=$true;content="# Scope`nA defined scope.`n# Risks`nOne risk.`nExtra line.";sha256=('e'*64);byte_length=55})
    $overLimitEvidenceRejected=$false;try{Assert-AgentRequestedArtifactVerification $lineLimitTask ([pscustomobject]@{verified=$true;evidence=@('brief.md: within the 4 line limit.')}) $overLimitBrief}catch{$overLimitEvidenceRejected=$_.Exception.Message -match 'maximum is 4 lines'}
    $bulletTask=Agent-NewTaskTemplate 'artifact-verification-bullet-count' $contracts;$bulletTask.goal='Create `brief.md` with headings "Scope" and "Risks".';$bulletTask.constraints=@('Put exactly one bullet under each heading, in this order.')
    Assert-True ((@(Get-AgentExplicitArtifactHeadings $bulletTask) -join ',') -ceq 'Scope,Risks') 'An explicitly requested artifact path near a heading description was misclassified as a required heading.'
    $quotedBulletLabelTask=Agent-NewTaskTemplate 'artifact-heading-label' $contracts;$quotedBulletLabelTask.goal='Create `brief.md` with headings "Scope" and "Risks".';$quotedBulletLabelTask.constraints=@('Put exactly one bullet under each heading, in this order. Prefix each bullet with the label "Proposed:".')
    Assert-True ((@(Get-AgentExplicitArtifactHeadings $quotedBulletLabelTask) -join ',') -ceq 'Scope,Risks') 'A quoted bullet prefix was incorrectly extracted as a required artifact heading.'
    $missingBulletPrefixRejected=$false;try{Assert-AgentRequestedArtifactBullets $quotedBulletLabelTask "# Scope`n- Existing behavior.`n# Risks`n- A risk." 'brief.md'|Out-Null}catch{$missingBulletPrefixRejected=$_.Exception.Message -match 'Proposed:'}
    $bulletPrefixAccepted=Assert-AgentRequestedArtifactBullets $quotedBulletLabelTask "# Scope`n- Proposed: a suggestion.`n# Risks`n- Proposed: a conditional risk." 'brief.md'
    Assert-True ($missingBulletPrefixRejected -and $bulletPrefixAccepted) 'Explicitly requested bullet labels were not mechanically checked.'
    $scopedBulletLabelTask=Agent-NewTaskTemplate 'scoped-artifact-heading-label' $contracts;$scopedBulletLabelTask.goal='Create `brief.md` with headings "Scope", "Risks", "Plan", and "Unknowns".';$scopedBulletLabelTask.constraints=@('Put exactly one bullet under each heading, in this order.','第1〜第3見出しの箇条書きの冒頭に「提案:」を付ける。')
    $scopedBulletsAccepted=Assert-AgentRequestedArtifactBullets $scopedBulletLabelTask "# Scope`n- 提案: 範囲。`n# Risks`n- 提案: 条件付き懸念。`n# Plan`n- 提案: 段階導入。`n# Unknowns`n- 実装資料がなく不明。" 'brief.md'
    $scopedBulletPrefixRejected=$false;try{Assert-AgentRequestedArtifactBullets $scopedBulletLabelTask "# Scope`n- 提案: 範囲。`n# Risks`n- 条件付き懸念。`n# Plan`n- 提案: 段階導入。`n# Unknowns`n- 実装資料がなく不明." 'brief.md'|Out-Null}catch{$scopedBulletPrefixRejected=$_.Exception.Message -match 'Risks' -and $_.Exception.Message -match '提案:'}
    Assert-True ($scopedBulletsAccepted -and $scopedBulletPrefixRejected) 'A heading-scoped bullet prefix was not limited to its requested heading range.'
    $multipleBulletFile=@([pscustomobject]@{path='brief.md';content_available=$true;content="# Scope`n- First scope.`n- Second scope.`n# Risks`n- One risk.";sha256=('f'*64);byte_length=55})
    $multipleBulletEvidence=[pscustomobject]@{verified=$true;findings=@();evidence=@('brief.md has exactly one Scope bullet.','brief.md has exactly one Risks bullet.')}
    $multipleBulletVerifierRejected=$false;try{Assert-AgentRequestedArtifactVerification $bulletTask $multipleBulletEvidence $multipleBulletFile|Out-Null}catch{$multipleBulletVerifierRejected=$_.Exception.Message -match 'exactly one bullet'}
    $multipleBulletVerifierDowngraded=Normalize-AgentRequestedArtifactVerification $bulletTask $multipleBulletEvidence $multipleBulletFile
    $reportedFailureAccepted=Assert-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$false;evidence=@()}) $brief
    $downgraded=Normalize-AgentRequestedArtifactVerification $task ([pscustomobject]@{verified=$true;findings=@();evidence=@('brief.md contains the Scope heading.')}) $tamperedBrief
    $reportState=[pscustomobject]@{history=@([pscustomobject]@{role='verifier';status='complete';result=$downgraded})}
    $reportConfig=[pscustomobject]@{user_output_language='Japanese'}
    $reporterResult=Normalize-AgentIncompleteReporterOutput $task $reportState $reportConfig ([pscustomobject]@{response_text='作業は完了しました。';role_text='完了';result='完了'})
    $reporterEnglishConfig=[pscustomobject]@{user_output_language='English'};$reporterEnglish=Normalize-AgentIncompleteReporterOutput $task $reportState $reporterEnglishConfig ([pscustomobject]@{response_text='The work is done.';role_text='Done';result='Done'})
    $verifierChecks=[ordered]@{missingHeadingEvidenceRejected=$missingHeadingEvidenceRejected;headingEvidenceAccepted=$headingEvidenceAccepted;localEvidenceCompletion=$localEvidenceCompletion;falseHeadingEvidenceRejected=$falseHeadingEvidenceRejected;wrongOrderEvidenceRejected=$wrongOrderEvidenceRejected;overLimitEvidenceRejected=$overLimitEvidenceRejected;multipleBulletVerifierRejected=$multipleBulletVerifierRejected;multipleBulletVerifierDowngraded=($multipleBulletVerifierDowngraded.verified -eq $false);reportedFailureAccepted=$reportedFailureAccepted;downgraded=($downgraded.verified -eq $false);reporterJa=$reporterResult.response_text;reporterEn=$reporterEnglish.response_text}
    Assert-True ($missingHeadingEvidenceRejected -and $headingEvidenceAccepted -and $localEvidenceCompletion -and $boundedVerifierSummary -and $falseHeadingEvidenceRejected -and $wrongOrderEvidenceRejected -and $overLimitEvidenceRejected -and $multipleBulletVerifierRejected -and $multipleBulletVerifierDowngraded.verified -eq $false -and $reportedFailureAccepted -and $downgraded.verified -eq $false -and $reporterResult.response_text -match '未完了' -and $reporterResult.response_text -match 'brief.md' -and $reporterResult.response_text -match '内容と明示条件' -and $reporterResult.response_text -notmatch '「成果物「' -and $reporterResult.response_text -notmatch '作業は完了しました' -and $reporterEnglish.response_text -match '"brief.md"' -and $reporterEnglish.response_text -match 'rerun verification' -and $reporterEnglish.response_text -notmatch 'The work is done') ("Verifier evidence checks failed: {0}" -f (ConvertTo-Json -Compress -InputObject $verifierChecks))
    $task.goal='Create `brief.md` based on `source.txt`.';$task.constraints=@()
    Assert-True ((@(Get-AgentExplicitArtifactPaths $task) -join ',') -ceq 'brief.md') 'A read-only source file was misclassified as an explicitly requested output artifact.'
    $task.goal='Do not modify `README.md`; create `answer.txt`.'
    Assert-True ((@(Get-AgentExplicitArtifactPaths $task) -join ',') -ceq 'answer.txt') 'A negated file operation was treated as a requested artifact change.'
    $task.goal='What is in `answer.txt`?';$task.constraints=@()
    Assert-True (@(Get-AgentExplicitArtifactPaths $task).Count -eq 0) 'A read-only mention of a filename was treated as a required file change.'
}

Test-Case 'Read-only review reporter output keeps cited findings concise and states source preservation' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $task=Agent-NewTaskTemplate 'readonly-review-reporter' $contracts
    $task.goal='Review the existing checklist; do not edit it.'
    $reviewerResult=[pscustomobject]@{approved=$true;findings=@('The phrase "wait until it clears" is ambiguous because the antecedent and completion condition are undefined.');next_actions=@()}
    $state=[pscustomobject]@{history=@([pscustomobject]@{role='core';status='complete'},[pscustomobject]@{role='reviewer';status='complete';result=$reviewerResult})}
    $workspaceFiles=@([pscustomobject]@{path='onboarding-checklist.md';content_available=$true;content='Wait until it clears.'})
    $output=[pscustomobject]@{response_text="The phrase is unclear (for example, a system error or approval state).`n`nThe system might synchronize after approval.";role_text='Review reported';result='Read-only review complete.'}
    $normalized=Normalize-AgentReadOnlyReviewReporterOutput $task $state ([pscustomobject]@{user_output_language='Japanese'}) $workspaceFiles $output
    $changedState=[pscustomobject]@{history=@($state.history)+@([pscustomobject]@{role='executor';status='complete'})}
    $unchanged=Normalize-AgentReadOnlyReviewReporterOutput $task $changedState ([pscustomobject]@{user_output_language='Japanese'}) $workspaceFiles $output
    $localizedState=[pscustomobject]@{history=@([pscustomobject]@{role='core';status='complete'},[pscustomobject]@{role='reviewer';status='complete';result=[pscustomobject]@{approved=$true;findings=@('「Wait until it clears.」で「it」の指示対象が明記されていません。','「clears」の完了条件も定義されていません。')}})}
    $localized=Normalize-AgentReadOnlyReviewReporterOutput $task $localizedState ([pscustomobject]@{user_output_language='Japanese'}) $workspaceFiles $output
    Assert-True ($normalized.response_text -match 'onboarding-checklist\.md' -and $normalized.response_text -match 'The phrase is unclear' -and $normalized.response_text -notmatch 'system error|approval state|synchronize|for example|\(.*\)' -and $normalized.response_text -match '読み取り専用' -and $normalized.response_text -match '変更していません' -and $localized.response_text -match '指示対象が明記されていません' -and $localized.response_text -match '完了条件も定義されていません' -and $localized.response_text -notmatch 'system error|approval state|synchronize' -and $localized.response_text -match '変更していません' -and $normalized.role_text -ceq $output.role_text -and $unchanged.response_text -ceq $output.response_text) 'Read-only review reporting did not preserve localized reviewer findings, identify the source, remove unsupported expansions, state the confirmed no-change result, or leave executor workflows untouched.'
}

Test-Case 'Prompt boundaries use token counts instead of character thresholds' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    function Get-KoboldCppTokenCount([object]$Config,[object]$Value) { $text=if($Value -is [string]){$Value}else{(@($Value|ForEach-Object{[string]$_.content}) -join ' ')};return [regex]::Matches($text,'\S+').Count }
    $text='one supercalifragilisticexpialidocious three four';$split=Get-AgentTokenBalancedSplit ([pscustomobject]@{override=[pscustomobject]@{context_size=8192}}) $text
    Assert-True ($split.left -eq 'one supercalifragilisticexpialidocious' -and $split.right -eq ' three four' -and $split.left_tokens -eq 2) 'Oversized prompt splitting followed character length instead of measured token balance.'
    $source=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    Assert-True ($source -notmatch 'Task goal.?\x27 262144|Task context.?\x27 262144|Combined common prompt.?\x27 262144' -and $source -match 'Get-AgentTokenBalancedSplit') 'Prompt character thresholds remain in the execution core.'
}

Test-Case 'Model rejection diagnostics classify validation causes without retaining feedback text' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $empty=Get-AgentModelResponseFailureCategory 'reporter' 'Model response is empty.'
    $security=Get-AgentModelResponseFailureCategory 'reporter' 'Security Reviewer review evidence is missing: confidential sample phrase.'
    $scope=Get-AgentModelResponseFailureCategory 'reporter' 'Reporter made a blanket completion claim: private query detail.'
    $schema=Get-AgentModelResponseFailureCategory 'core' 'Output schema mismatch at workflow.roles[0].role.'
    $fallback=Get-AgentModelResponseFailureCategory 'researcher' 'Unclassified error with distinctive confidential text.'
    $source=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    Assert-True ($empty -ceq 'empty_response' -and $security -ceq 'reporter_security_evidence' -and $scope -ceq 'reporter_verification_scope' -and $schema -ceq 'workflow_contract' -and $fallback -ceq 'role_output_validation' -and $source -match 'failure_category=\(Get-AgentModelResponseFailureCategory' -and $source -notmatch 'failure_category=\$validationError') 'Rejection telemetry must use a bounded category and never record free-form validation feedback.'
}
Test-Case 'Agent role and token behavior use injectable dependencies' {
    $roleExecution=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/AgentRoleExecution.ps1') -Raw -Encoding UTF8
    Assert-True ($roleExecution -match 'agent_model_request_started' -and $roleExecution -match 'agent_model_request_completed' -and $roleExecution -match 'agent_model_response_rejected' -and $roleExecution -match 'agent_model_response_validated' -and $roleExecution -match 'agent_role_context_fit_started' -and $roleExecution -match 'agent_role_context_fit_completed' -and $roleExecution -match 'agent_token_count_started' -and $roleExecution -match 'agent_token_count_completed' -and $roleExecution -match 'agent_token_count_failed' -and $roleExecution -match 'input_chars' -and $roleExecution -match 'exception_type' -and $roleExecution -match 'agent_model_response_fallback_started' -and $roleExecution -match 'agent_model_response_fallback_completed' -and $roleExecution -match 'response_chars' -and $roleExecution -match 'finish_reason' -and $roleExecution -match 'completion_tokens' -and $roleExecution -match 'prompt_tokens') 'Model-call diagnostics do not expose safe request, response, token-count, validation, fallback, context-fit, and completion metadata milestones without response contents.'
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $completionParts=Get-AgentCompletionMessageParts ([pscustomobject]@{choices=@([pscustomobject]@{finish_reason='length';message=[pscustomobject]@{content='partial'} });usage=[pscustomobject]@{prompt_tokens=123;completion_tokens=456}})
    Assert-True ($completionParts.finish_reason -ceq 'length' -and $completionParts.prompt_tokens -eq 123 -and $completionParts.completion_tokens -eq 456 -and $completionParts.content -ceq 'partial') 'Completion metadata was not extracted for truncation diagnostics.'
    $fake=[pscustomobject]@{completion_calls=0;token_calls=0;requests=[System.Collections.Generic.List[object]]::new()}
    $countTokens={param($Config,$Value)$fake.token_calls++;if($Value -is [string]){return [Math]::Max(1,[regex]::Matches($Value,'\S+').Count)};return [Math]::Max(1,[regex]::Matches(($Value|ConvertTo-Json -Depth 20 -Compress),'\S+').Count)}.GetNewClosure()
    $sendCompletion={param($Config,$Request)$fake.completion_calls++;$fake.requests.Add($Request);if($fake.completion_calls -eq 1){return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='not json'}})}};return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='{"answer":"done"}'}})}}.GetNewClosure()
    $dependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $sendCompletion
    $config=[pscustomobject]@{json_retry_limit=1;override=$null}
    $messages=@([pscustomobject]@{role='system';content='test role'},[pscustomobject]@{role='user';content='return an answer'})
    $schema=[pscustomobject]@{type='object';required=@('answer');properties=[pscustomobject]@{answer=[pscustomobject]@{type='string'}};additionalProperties=$false}
    $result=Agent-InvokeRole $config $messages ([pscustomobject]@{type='json_object'}) $schema -Dependencies $dependencies
    Assert-True ($result.answer -eq 'done' -and $fake.completion_calls -eq 2 -and $fake.requests[1].messages[-1].content -match 'Retry Instructions') 'Injected completion did not preserve the JSON retry path and return the validated result.'
    $retryTemperatureFake=[pscustomobject]@{calls=0;requests=[System.Collections.Generic.List[object]]::new()}
    $retryTemperatureCompletion={param($Config,$Request)$retryTemperatureFake.calls++;$retryTemperatureFake.requests.Add($Request);$content=if($retryTemperatureFake.calls -eq 1){'not json'}else{'{"answer":"done"}'};return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content=$content}})}}.GetNewClosure()
    $retryTemperatureDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $retryTemperatureCompletion
    $retryTemperatureConfig=[pscustomobject]@{json_retry_limit=1;override=[pscustomobject]@{context_size=8192;max_tokens=512;temperature=0.9}}
    $retryTemperatureResult=Agent-InvokeRole $retryTemperatureConfig $messages ([pscustomobject]@{type='json_schema'}) $schema 'executor' $null $retryTemperatureDependencies
    Assert-True ($retryTemperatureResult.answer -eq 'done' -and $retryTemperatureFake.requests[0].temperature -eq 0.9 -and $retryTemperatureFake.requests[1].temperature -eq 0.2 -and $retryTemperatureFake.requests[1].messages[-1].content -match 'Do not repeat headings or content' -and $retryTemperatureFake.requests[1].messages[-1].content -match 'copy every required heading exactly' -and $retryTemperatureFake.requests[1].messages[-1].content -match 'do not return headings without their requested section content' -and $retryTemperatureFake.requests[1].messages[-1].content -match 'required_artifact_headings' -and $retryTemperatureFake.requests[1].messages[-1].content -notmatch '[\x00-\x08\x0B\x0C\x0E-\x1F]') 'A structured response retry did not lower sampling temperature, preserve readable Executor field names, and request exact headings and section content.'
    $patchRetryFake=[pscustomobject]@{calls=0;requests=[System.Collections.Generic.List[object]]::new()};$patchRetryCompletion={param($Config,$Request)$patchRetryFake.calls++;$patchRetryFake.requests.Add($Request);return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='{"answer":"fixed"}'}})}}.GetNewClosure();$patchRetryDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $patchRetryCompletion;$patchRetryValidatorState=[pscustomobject]@{calls=0};$patchRetryValidator={param($Output)$patchRetryValidatorState.calls++;if($patchRetryValidatorState.calls -eq 1){throw 'Workspace diff delete lines do not match the current file.'}}.GetNewClosure();$patchRetryResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=1;override=$null}) $messages ([pscustomobject]@{type='json_object'}) $schema 'executor' $null $patchRetryDependencies $patchRetryValidator;$patchRetryPrompt=[string]$patchRetryFake.requests[1].messages[-1].content
    $patchRetryChecks=($patchRetryResult.answer -eq 'fixed' -and $patchRetryFake.calls -eq 2 -and $patchRetryPrompt -match 'one file_changes entry per path' -and $patchRetryPrompt -match 'copy delete lines exactly from workspace_files' -and $patchRetryPrompt -match 'one logical line per lines item')
    Assert-True $patchRetryChecks ("Executor retry guidance did not target stale delete lines, duplicate paths, and embedded line breaks: " + $patchRetryPrompt)
    $securityBudgetFake=[pscustomobject]@{request=$null};$securityBudgetCompletion={param($Config,$Request)$securityBudgetFake.request=$Request;return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='{"answer":"bounded"}'}})}}.GetNewClosure();$securityBudgetDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $securityBudgetCompletion;$securityBudgetResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=0;override=[pscustomobject]@{context_size=8192;max_tokens=2048;temperature=0.2}}) $messages ([pscustomobject]@{type='json_schema'}) $schema 'security_reviewer' $null $securityBudgetDependencies
    Assert-True ($securityBudgetResult.answer -eq 'bounded' -and $securityBudgetFake.request.max_tokens -eq 1024) 'Security Reviewer generation did not enforce its tested output-token budget.'
    $thinkingCapture=[pscustomobject]@{request=$null}
    $thinkingCompletion={param($Config,$Request)$thinkingCapture.request=$Request;return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{reasoning_content='Private reasoning must stay separate.';content='{"answer":"from content"}'}})}}.GetNewClosure()
    $thinkingDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $thinkingCompletion
    $thinkingResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=0;thinking_enabled=$true;override=$null}) $messages ([pscustomobject]@{type='json_schema'}) $schema 'reviewer' $null $thinkingDependencies
    Assert-True ($thinkingResult.answer -eq 'from content' -and $thinkingCapture.request.chat_template_kwargs.enable_thinking -eq $false -and $thinkingCapture.request.reasoning_effort -eq 'none') 'Structured JSON generation did not disable model reasoning so the response schema can constrain completion tokens.'
    $reasoningOnlyCompletion={param($Config,$Request)[pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{reasoning_content='{"answer":"must not be parsed"}';content=''}})}}
    $reasoningOnlyDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $reasoningOnlyCompletion
    $reasoningOnlyRejected=$false;try{$null=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=0;thinking_enabled=$true;override=$null}) $messages ([pscustomobject]@{type='json_schema'}) $schema 'reviewer' $null $reasoningOnlyDependencies}catch{$reasoningOnlyRejected=$true}
    Assert-True $reasoningOnlyRejected 'Reasoning content was accepted as the structured JSON response when content was empty.'
    $roleTextFake=[pscustomobject]@{completion_calls=0;requests=[System.Collections.Generic.List[object]]::new()}
    $roleTextCompletion={param($Config,$Request)$roleTextFake.completion_calls++;$roleTextFake.requests.Add($Request);$content=if($roleTextFake.completion_calls -eq 1){'{"role_text":"   ","result":"done"}'}else{'{"role_text":"Completed the requested work.","result":"done"}'};return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content=$content}})}}.GetNewClosure()
    $roleTextDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $roleTextCompletion
    $roleTextSchema=[pscustomobject]@{type='object';required=@('role_text','result');properties=[pscustomobject]@{role_text=[pscustomobject]@{type='string';minLength=1;pattern='\S'};result=[pscustomobject]@{type='string';minLength=1}};additionalProperties=$false}
    $roleTextResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=1;override=$null}) $messages ([pscustomobject]@{type='json_object'}) $roleTextSchema 'reviewer' $null $roleTextDependencies
    Assert-True ($roleTextResult.role_text -eq 'Completed the requested work.' -and $roleTextFake.completion_calls -eq 2 -and $roleTextFake.requests[1].messages[-1].content -match 'role_text') 'A blank role_text response was accepted instead of being retried.'
    $scopeState=[pscustomobject]@{history=@([pscustomobject]@{role='verifier';result=[pscustomobject]@{verified=$true}})}
    $scopeFake=[pscustomobject]@{calls=0;requests=[System.Collections.Generic.List[object]]::new()}
    $scopeCompletion={param($Config,$Request)$scopeFake.calls++;$scopeFake.requests.Add($Request);$payload=if($scopeFake.calls -eq 1){@{response_text='All requirements met.';result='全ての制約を満たします。';role_text='完了'}}else{@{response_text='Verifier confirmed the requested headings and line limit; content meaning was not assessed.';result='Checked listed criteria.';role_text='Reported verified criteria only.'}};return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content=(ConvertTo-Json -InputObject $payload -Compress)}})}}.GetNewClosure()
    $scopeDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $scopeCompletion
    $validationScript=Join-Path $projectRoot 'scripts/AgentValidation.ps1'
    $scopeValidator={param($output). $validationScript;Assert-AgentReporterVerificationScope $output $scopeState|Out-Null}.GetNewClosure()
    $scopeSchema=[pscustomobject]@{type='object';required=@('response_text','result','role_text');properties=[pscustomobject]@{response_text=[pscustomobject]@{type='string'};result=[pscustomobject]@{type='string'};role_text=[pscustomobject]@{type='string'}};additionalProperties=$false}
    $scopeResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=1;override=$null}) $messages ([pscustomobject]@{type='json_object'}) $scopeSchema 'reporter' $null $scopeDependencies $scopeValidator
    Assert-True ($scopeFake.calls -eq 2 -and $scopeResult.result -eq 'Checked listed criteria.' -and $scopeFake.requests[1].messages[-1].content -match 'blanket completion claim' -and $scopeFake.requests[1].messages[-1].content -match 'Do not claim overall completion' -and $scopeFake.requests[1].messages[-1].content -match 'each user-visible field') 'A Reporter verification-scope violation did not receive targeted retry guidance for every user-visible field.'
    $repairFake=[pscustomobject]@{calls=0;requests=[System.Collections.Generic.List[object]]::new()}
    $repairCompletion={param($Config,$Request)$repairFake.calls++;$repairFake.requests.Add($Request);$payload=switch($repairFake.calls){1{@{response_text='The user is asking for an explanation based on facts and evidence, not a new implementation or a plan.';result='Summary';role_text='Summarized.'}}2{@{response_text='This factual question is best suited to the researcher role.';result='Role selection';role_text='Selected researcher.'}}default{@{response_text='2つと2つを合わせると4になります。';result='答え';role_text='回答しました。'}}};return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content=(ConvertTo-Json -InputObject $payload -Compress)}})}}.GetNewClosure()
    $repairDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $repairCompletion
    $repairValidationScript=Join-Path $projectRoot 'scripts/AgentValidation.ps1'
    $repairValidator={param($Output). $repairValidationScript;Assert-AgentReporterResponseCompleteness $Output ([pscustomobject]@{goal='I keep circling back to why adding two and two gives four.'})|Out-Null}.GetNewClosure()
    $repairResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=2;override=$null}) $messages ([pscustomobject]@{type='json_object'}) $scopeSchema 'reporter' $null $repairDependencies $repairValidator
    $repairPrompt=[string]$repairFake.requests[2].messages[-1].content
    Assert-True ($repairFake.calls -eq 3 -and $repairResult.response_text -match '2つと2つ' -and ([regex]::Matches($repairPrompt,'## Retry Instructions')).Count -eq 1 -and $repairPrompt -match 'Do not mention role selection' -and $repairPrompt -notmatch 'Do not classify, paraphrase, or summarize what the user asked') 'Reporter retries must replace stale correction text and target the latest process or role-selection failure.'
    $failureFake=[pscustomobject]@{completion_calls=0}
    $failureCompletion={param($Config,$Request)$failureFake.completion_calls++;throw 'synthetic transport failure'}.GetNewClosure()
    $failureDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $failureCompletion
    $failureConfig=[pscustomobject]@{json_retry_limit=3;override=$null}
    $failureRejected=$false;try{$null=Agent-InvokeRole $failureConfig $messages ([pscustomobject]@{type='json_object'}) $schema -Dependencies $failureDependencies}catch{$failureRejected=$_.Exception.Message -eq 'synthetic transport failure'}
    Assert-True ($failureRejected -and $failureFake.completion_calls -eq 1) 'A transport failure was retried as if it were invalid model JSON.'
    $retryFake=[pscustomobject]@{completion_calls=0}
    $retryCompletion={param($Config,$Request)$retryFake.completion_calls++;if($retryFake.completion_calls -lt 3){return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='invalid'}})}};return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='{"answer":"done"}'}})}}.GetNewClosure()
    $retryDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $retryCompletion
    $retryResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=2;override=$null}) $messages ([pscustomobject]@{type='json_object'}) $schema -Dependencies $retryDependencies
    Assert-True ($retryResult.answer -eq 'done' -and $retryFake.completion_calls -eq 3) 'json_retry_limit did not allow the configured number of model-output retries.'
    $semanticFake=[pscustomobject]@{completion_calls=0;validation_calls=0;requests=[System.Collections.Generic.List[object]]::new()}
    $semanticCompletion={param($Config,$Request)$semanticFake.completion_calls++;$semanticFake.requests.Add($Request);return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='{"answer":"done"}'}})}}.GetNewClosure()
    $semanticValidator={param($Output)$semanticFake.validation_calls++;if($semanticFake.validation_calls -eq 1){throw 'Core workflow selected an unavailable role.'}}.GetNewClosure()
    $semanticDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $semanticCompletion
    $semanticResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=1;override=$null}) $messages ([pscustomobject]@{type='json_object'}) $schema 'core' $null $semanticDependencies $semanticValidator
    Assert-True ($semanticResult.answer -eq 'done' -and $semanticFake.completion_calls -eq 2 -and $semanticFake.validation_calls -eq 2 -and $semanticFake.requests[1].messages[-1].content -match 'Core workflow selected an unavailable role') 'A semantically unsuitable Core response was not described and retried within json_retry_limit.'
    $artifactRetryFake=[pscustomobject]@{calls=0;requests=[System.Collections.Generic.List[object]]::new()}
    $artifactRetryCompletion={param($Config,$Request)$artifactRetryFake.calls++;$artifactRetryFake.requests.Add($Request);$content=if($artifactRetryFake.calls -eq 1){'{"answer":"too many lines"}'}else{'{"answer":"within limit"}'};return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content=$content}})}}.GetNewClosure()
    $artifactRetryValidator={param($Output)if($Output.answer -eq 'too many lines'){throw "Requested artifact 'brief.md' has 5 lines; the maximum is 4 lines."}}.GetNewClosure()
    $artifactRetryDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $artifactRetryCompletion
    $artifactRetryResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=1;override=$null}) $messages ([pscustomobject]@{type='json_object'}) $schema 'executor' $null $artifactRetryDependencies $artifactRetryValidator
    Assert-True ($artifactRetryResult.answer -eq 'within limit' -and $artifactRetryFake.calls -eq 2 -and $artifactRetryFake.requests[1].messages[-1].content -match 'Requested artifact .brief.md. has 5 lines; the maximum is 4 lines' -and $artifactRetryFake.requests[1].messages[-1].content -match 'omit any optional document title' -and $artifactRetryFake.requests[1].messages[-1].content -match 'blank lines' -and $artifactRetryFake.requests[1].messages[-1].content -match 'preserve all required headings and bullets') 'An explicit artifact line-limit failure did not give actionable retry guidance while retaining required content.'
    $normalizeContracts=Import-RoleContracts ([pscustomobject]@{});$normalizeTask=Agent-NewTaskTemplate 'normalize-core' $normalizeContracts;$normalizeCore=@($normalizeTask.roles|Where-Object id -eq 'core')[0]
    $normalizeSchema=Agent-GetSchema 'core' $normalizeCore 3 '' @() @() @('planner','executor','verifier')
    $normalizeFake=[pscustomobject]@{calls=0}
    $normalizeCompletion={param($Config,$Request)$normalizeFake.calls++;return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='{"result":"Selected workflow.","role_text":"Plan, implement, and verify.","workflow":{"roles":[{"role":"researcher","display_name":"Extra role"}]}}'}})}}.GetNewClosure()
    $normalizer={param($Output)$Output.workflow.roles=@([pscustomobject]@{role='planner';display_name='Planning'},[pscustomobject]@{role='executor';display_name='Implementing'},[pscustomobject]@{role='verifier';display_name='Verifying'});return $Output}
    $normalizeDependencies=New-AgentDependencies -SendCompletion $normalizeCompletion
    $normalizedResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=0;override=$null}) $messages $normalizeSchema $normalizeCore.output_schema core $null $normalizeDependencies $null $normalizer
    Assert-True ($normalizeFake.calls -eq 1 -and ($normalizedResult.workflow.roles|ForEach-Object role)-join ',' -ceq 'planner,executor,verifier') 'A known Core intent could not normalize its generated role sequence before schema validation.'
    $coreRetryContracts=Import-RoleContracts ([pscustomobject]@{});$coreRetryFake=[pscustomobject]@{completion_calls=0;requests=[System.Collections.Generic.List[object]]::new()}
    $coreRetryCompletion={param($Config,$Request)$coreRetryFake.completion_calls++;$coreRetryFake.requests.Add($Request);$content=if($coreRetryFake.completion_calls -eq 1){'{"result":"No specialist work is needed.","role_text":"No workflow returned."}'}else{'{"workflow":{"roles":[{"role":"planner","display_name":"Planning"}]},"role_text":"Planning the request.","result":"Selected a work role."}'};return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content=$content}})}}.GetNewClosure()
    $coreRetryDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $coreRetryCompletion
    $coreRetryResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=1;override=$null}) $messages ([pscustomobject]@{type='json_object'}) $coreRetryContracts.schemas.agent_core_output 'core' $null $coreRetryDependencies
    Assert-True ($coreRetryResult.workflow.roles[0].role -eq 'planner' -and $coreRetryFake.completion_calls -eq 2 -and $coreRetryFake.requests[1].messages[-1].content -match 'Never omit the top-level workflow property') 'Core retry feedback did not explicitly repair a missing workflow property.'
    $invalidResponseText='{"result":"No workflow returned.","role_text":"No workflow."}'
    $invalidResponseCompletion={param($Config,$Request)[pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content=$invalidResponseText}})}}.GetNewClosure()
    $invalidResponseDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $invalidResponseCompletion
    $invalidResponseError=$null;try{$null=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=0;override=$null}) $messages ([pscustomobject]@{type='json_object'}) $coreRetryContracts.schemas.agent_core_output 'core' $null $invalidResponseDependencies}catch{$invalidResponseError=$_}
    $failurePresentation=Format-AgentFailureOutput $invalidResponseError
    Assert-True ($null -ne $invalidResponseError -and $invalidResponseError.Exception.Data['ataraxia_model_response_json'] -ceq $invalidResponseText -and $failurePresentation.Contains($invalidResponseText) -and $failurePresentation.Contains((Get-AppText 'agent_response_json_heading'))) 'The rejected model JSON was not preserved for the user-facing failure presentation.'
    $securityValidationScript=Join-Path $projectRoot 'scripts/AgentValidation.ps1';$securityInput=[pscustomobject]@{goal='Review the importer before implementation.';workspace_files=@([pscustomobject]@{path='security-evidence.md';content_available=$true;content='We plan to accept JSON Lines. No importer or storage behavior is supplied.'})};$securityInvalid='{"risk_level":"low","findings":[{"status":"conditional","statement":"SQL injection could occur downstream.","evidence_quote":"No importer or storage behavior is supplied.","condition":"If records are concatenated into SQL queries.","likelihood_quote":""}],"required_actions":[{"action_type":"verify","action":"Provide source code."}],"role_text":"The implementation is unknown.","result":"Verify the importer."}';$securityFallbackFake=[pscustomobject]@{calls=0;fallbacks=0};$securityCompletion={param($Config,$Request)$securityFallbackFake.calls++;return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content=$securityInvalid}})}}.GetNewClosure();$securityDependencies=New-AgentDependencies -CountTokens $countTokens -SendCompletion $securityCompletion;$securityValidator={param($Output). $securityValidationScript;Assert-AgentSecurityReviewEvidenceContract $Output $securityInput|Out-Null}.GetNewClosure();$securityFallback={param($Output,$Reason). $securityValidationScript;$securityFallbackFake.fallbacks++;New-AgentSecurityReviewEvidenceLimitedFallback $securityInput 'Japanese'}.GetNewClosure();$securityResult=Agent-InvokeRole ([pscustomobject]@{json_retry_limit=1;override=$null}) $messages ([pscustomobject]@{type='json_schema'}) $coreRetryContracts.schemas.agent_security_reviewer_output 'security_reviewer' $null $securityDependencies $securityValidator $null $securityFallback
    Assert-True ($securityFallbackFake.calls -eq 2 -and $securityFallbackFake.fallbacks -eq 1 -and @($securityResult.findings).Count -eq 0 -and @($securityResult.required_actions|Where-Object action_type -eq 'verify').Count -gt 0) "Security Reviewer fallback mismatch: calls=$($securityFallbackFake.calls), fallbacks=$($securityFallbackFake.fallbacks), findings=$(@($securityResult.findings).Count)."
    $split=Get-AgentTokenBalancedSplit ([pscustomobject]@{override=[pscustomobject]@{context_size=8192}}) 'one two three four' -Dependencies $dependencies
    Assert-True ($split.left_tokens -eq 2 -and $fake.token_calls -gt 0) 'Injected token counter was not used to choose a balanced prompt split.'
}

Test-Case 'KoboldCpp thinking preference is persisted independently of parameter presets' {
    . (Join-Path $projectRoot 'scripts/KoboldCppSettings.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-thinking-setting-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $root -Force|Out-Null
    $oldDataDirectory=$env:ATARAXIA_USER_DATA_DIRECTORY;$env:ATARAXIA_USER_DATA_DIRECTORY=Join-Path $root 'user'
    try{
        $settings=Read-Json (Join-Path $projectRoot 'configs/koboldcpp-settings.json');$settings.thinking_enabled=$true
        $settingsPath=Join-Path $root 'settings.json';$configPath=Join-Path $root 'config.json';[IO.File]::WriteAllText($settingsPath,(ConvertTo-Json -InputObject $settings -Depth 60),[Text.UTF8Encoding]::new($false))
        $config=[pscustomobject]@{koboldcpp_settings_path=$settingsPath};$loaded=Import-KoboldCppSettings $config $configPath
        Assert-True ($config.thinking_enabled -eq $true -and $loaded.thinking_enabled -eq $true) 'Import did not expose the saved thinking preference to runtime config.'
        Save-KoboldCppSettings $settingsPath $loaded; $saved=Read-Json $settingsPath
        Assert-True ($saved.thinking_enabled -eq $true) 'Saving model parameters discarded the thinking preference.'
        $saved.PSObject.Properties.Remove('thinking_enabled');[IO.File]::WriteAllText($settingsPath,(ConvertTo-Json -InputObject $saved -Depth 60),[Text.UTF8Encoding]::new($false))
        $defaultConfig=[pscustomobject]@{koboldcpp_settings_path=$settingsPath};$null=Import-KoboldCppSettings $defaultConfig $configPath
        Assert-True ($defaultConfig.thinking_enabled -eq $false) 'A missing thinking preference did not default to disabled.'
        $saved|Add-Member -NotePropertyName thinking_enabled -NotePropertyValue 'true';[IO.File]::WriteAllText($settingsPath,(ConvertTo-Json -InputObject $saved -Depth 60),[Text.UTF8Encoding]::new($false));$malformedRejected=$false;try{$null=Import-KoboldCppSettings ([pscustomobject]@{koboldcpp_settings_path=$settingsPath}) $configPath}catch{$malformedRejected=$true}
        Assert-True $malformedRejected 'A non-boolean thinking preference was silently coerced.'
    }finally{$env:ATARAXIA_USER_DATA_DIRECTORY=$oldDataDirectory;Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Context compression stops when a summary does not reduce tokens' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    . (Join-Path $projectRoot 'scripts/Logging.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{});$task=Agent-NewTaskTemplate 'compression-test' $contracts
    $compressor=@($task.roles|Where-Object{$_.id -eq 'context_compressor'})[0]
    $probe=[pscustomobject]@{calls=0}
    $counter={param($Config,$Value)if($Value -is [string]){return [Math]::Max(1,[regex]::Matches($Value,'\S+').Count)};$json=$Value|ConvertTo-Json -Depth 20 -Compress;if($json -match 'oversized-marker' -and $json -notmatch 'Compress the input for role'){return 9000};return 20}.GetNewClosure()
    $completion={param($Config,$Request)$probe.calls++;return [pscustomobject]@{choices=@([pscustomobject]@{message=[pscustomobject]@{content='{"compressed_context":"oversized-marker one two","retained_facts":[],"open_items":[],"role_text":"Compressed context","result":"Compressed context"}'}})}}.GetNewClosure()
    $dependencies=New-AgentDependencies -CountTokens $counter -SendCompletion $completion
    $config=[pscustomobject]@{override=[pscustomobject]@{context_size=8192;max_tokens=256};user_output_language='Japanese';resources_root='';resources_user='default-user';llm_input_format='json';json_pretty=$false;agent_common_prompt=''}
    $messages=@([pscustomobject]@{role='system';content='system'},[pscustomobject]@{role='user';content='oversized-marker one two'})
    $rejected=$false;try{$null=Agent-EnsureMessagesFit $config $messages 'planner' $compressor $dependencies}catch{$rejected=$_.Exception.Message -match '短縮できませんでした'}
    Assert-True ($rejected -and $probe.calls -eq 1) 'A non-reducing summary triggered repeated compressor calls instead of stopping with a diagnostic.'
}

Test-Case 'Token-count calls record safe timing and failure diagnostics' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $debugEvents=[System.Collections.Generic.List[object]]::new();$script:tokenCountTestEvents=$debugEvents
    $existingDebugFunction=Get-Item Function:\Write-AgentWorkflowDebug -ErrorAction SilentlyContinue
    Set-Item Function:\Write-AgentWorkflowDebug -Value {param([string]$Event,[System.Collections.IDictionary]$Data)$script:tokenCountTestEvents.Add([pscustomobject]@{event=$Event;data=$Data})}
    try{
        $counter={param($Config,$Value)if($Value -is [string]){return 7};return 11}
        $dependencies=New-AgentDependencies -CountTokens $counter
        $count=Invoke-AgentTokenCounter ([pscustomobject]@{}) @([pscustomobject]@{role='system';content='private-marker'},[pscustomobject]@{role='user';content='private-marker'}) $dependencies 'reporter'
        $serialized=ConvertTo-Json -InputObject @($debugEvents.ToArray()) -Depth 10 -Compress
        Assert-True ($count -eq 11 -and @($debugEvents|Where-Object event -eq 'agent_token_count_started').Count -eq 1 -and @($debugEvents|Where-Object event -eq 'agent_token_count_completed').Count -eq 1) 'A token-count call did not record start and completion around its injected adapter.'
        Assert-True ($debugEvents[0].data.role -eq 'reporter' -and $debugEvents[0].data.kind -eq 'messages' -and $debugEvents[0].data.message_count -eq 2 -and $debugEvents[1].data.token_count -eq 11 -and $debugEvents[1].data.duration_ms -ge 0 -and $serialized -notmatch 'private-marker') 'Token-count diagnostics omitted safe correlation/timing or exposed prompt contents.'
        $failingDependencies=New-AgentDependencies -CountTokens {param($Config,$Value)throw 'private-marker adapter failure'}
        $failed=$false;try{$null=Invoke-AgentTokenCounter ([pscustomobject]@{}) 'private-marker' $failingDependencies 'reporter'}catch{$failed=$true}
        Assert-True ($failed -and @($debugEvents|Where-Object event -eq 'agent_token_count_failed').Count -eq 1 -and (ConvertTo-Json -InputObject @($debugEvents.ToArray()) -Depth 10 -Compress) -notmatch 'private-marker') 'A failed token-count call did not emit a privacy-safe failure event.'
        $sampleEvents=@([pscustomobject]@{event='agent_token_count_started';data=[pscustomobject]@{role='reporter'}},[pscustomobject]@{event='agent_token_count_completed';data=[pscustomobject]@{role='reporter';duration_ms=12;token_count=5}},[pscustomobject]@{event='agent_token_count_started';data=[pscustomobject]@{role='reporter'}},[pscustomobject]@{event='agent_token_count_failed';data=[pscustomobject]@{role='reporter';duration_ms=30;exception_type='TimeoutException'}},[pscustomobject]@{event='agent_token_count_completed';data=[pscustomobject]@{role='executor';duration_ms=90;token_count=8}})
        $metrics=Get-AgentRoleTokenCountMetrics $sampleEvents 'reporter'
        Assert-True ($metrics.calls -eq 2 -and $metrics.completed -eq 1 -and $metrics.failed -eq 1 -and $metrics.duration_ms -eq 12 -and @($metrics.token_counts).Count -eq 1 -and $metrics.token_counts[0] -eq 5) 'Token-count measurement aggregation did not exclude another role or correctly separate call, completion, failure, duration, and count metrics.'
    }finally{if($null -ne $existingDebugFunction){Set-Item Function:\Write-AgentWorkflowDebug -Value $existingDebugFunction.ScriptBlock}else{Remove-Item Function:\Write-AgentWorkflowDebug -ErrorAction SilentlyContinue};Remove-Variable tokenCountTestEvents -Scope Script -ErrorAction SilentlyContinue}
}

Test-Case 'Configurable workflow, context compression, and command harness' {
    $core=Get-Content -LiteralPath (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1') -Raw -Encoding UTF8
    $roleExecution=Get-Content -LiteralPath (Join-Path (Join-Path $projectRoot 'scripts') 'AgentRoleExecution.ps1') -Raw -Encoding UTF8
    $stateModule=Get-Content -LiteralPath (Join-Path (Join-Path $projectRoot 'scripts') 'AgentState.ps1') -Raw -Encoding UTF8
    $workflow=Get-Content -LiteralPath (Join-Path (Join-Path $projectRoot 'scripts') 'AgentWorkflow.ps1') -Raw -Encoding UTF8
    $validation=Get-Content -LiteralPath (Join-Path (Join-Path $projectRoot 'scripts') 'AgentValidation.ps1') -Raw -Encoding UTF8
    $harness=Get-Content -LiteralPath (Join-Path (Join-Path $projectRoot 'scripts') 'AgentHarness.ps1') -Raw -Encoding UTF8
    $rules=Read-Json (Join-Path $projectRoot 'configs/agent-harness.json')
    Assert-True ($workflow -match 'Agent-ResolveTransition' -and $core -match 'AgentWorkflow\.ps1' -and $core -match 'AgentRoleExecution\.ps1' -and $core -match 'AgentState\.ps1' -and $core -match 'AgentValidation\.ps1' -and $roleExecution -match 'Agent-CompressContext' -and $stateModule -match 'Agent-ValidateState' -and $validation -match 'Agent-ValidateExecutionConfig') 'Workflow, role execution, state, or configuration validation rules are absent from their designated modules.'
    Assert-True ($harness -match 'Apply-AgentWorkspaceChanges' -and $harness -match 'arguments_regex' -and $rules.allowed_commands.Count -gt 0) 'Workspace diff or allowlisted command rules are missing.'
}

Test-Case 'Execution configuration rejects invalid values before workflow work' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    $valid=[pscustomobject]@{llm_input_format='json';json_indent=2;json_retry_limit=3;override=[pscustomobject]@{context_size=8192;max_tokens=512};context_compression=[pscustomobject]@{enabled=$true;trigger_tokens=5000;target_tokens=512;role='context_compressor'}}
    Agent-ValidateExecutionConfig $valid
    $badValues=@(
        [pscustomobject]@{llm_input_format='yaml';json_indent=2;json_retry_limit=3;override=$valid.override},
        [pscustomobject]@{llm_input_format='json';json_indent=9;json_retry_limit=3;override=$valid.override},
        [pscustomobject]@{llm_input_format='json';json_indent=2;json_retry_limit=-2;override=$valid.override},
        [pscustomobject]@{llm_input_format='json';json_indent=2;json_retry_limit=3;override=[pscustomobject]@{context_size=8192;max_tokens=0}}
    )
    foreach($bad in $badValues){$rejected=$false;try{Agent-ValidateExecutionConfig $bad}catch{$rejected=$true};Assert-True $rejected 'Invalid execution configuration was not rejected at the configuration boundary.'}
}

Test-Case 'Shared JSON, language, KoboldCpp, and report configuration' {
    $config=Read-Json (Join-Path $projectRoot 'configs/config.example.json')
    $contracts=Read-Json (Join-Path $projectRoot 'configs/role-contracts.json')
    $reporterPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/reporter.json')
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $verifierPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/verifier.json')
    $corePrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/core.json')
    $researcherPrompt=Read-Json (Join-Path $projectRoot 'data/default-user/sysprompt/researcher.json')
    Assert-True ($config.llm_input_format -eq 'json' -and $config.user_output_language -eq 'Japanese') 'Structured input or output language defaults are missing.'
    Assert-True ($contracts.schemas.agent_reporter_output.required -contains 'role_text' -and $contracts.schemas.agent_reporter_output.properties.role_text.minLength -eq 1 -and $contracts.schemas.agent_reporter_output.properties.role_text.pattern -eq '\S' -and $contracts.schemas.agent_reporter_output.required -contains 'response_text' -and $contracts.schemas.agent_reporter_output.required -notcontains 'heading') 'Reporter contract does not require non-empty role text separately from the final response.'
    Assert-True ($reporterPrompt.content -match 'exactly three string properties: `result`, `role_text`, and `response_text`' -and $reporterPrompt.content -notmatch 'exactly two string properties') 'Reporter prompt contradicts its output schema by omitting the common result field.'
    Assert-True ($reporterPrompt.content -match 'include the concrete answer or value' -and $reporterPrompt.content -match 'Do not say only that a value is correct' -and $reporterPrompt.content -match 'For a why question, state the result or observation being explained before giving the cause' -and $reporterPrompt.content -match 'non-circular explanation') 'Reporter prompt permits an outcome-only message that omits the requested answer or concrete result.'
    Assert-True ($reporterPrompt.content -match 'Treat artifact constraints as applying to the artifact' -and $reporterPrompt.content -match 'Use `user_output_language` for `response_text`') 'Reporter prompt does not distinguish artifact constraints from final-answer language and format.'
    Assert-True ($reporterPrompt.content -match 'localized risk label' -and $reporterPrompt.content -match 'exact recorded wording' -and $reporterPrompt.content -match 'likelihood_quote') 'Reporter prompt does not require localized security risk labels, attributed reviewer language, or evidence for likelihood claims.'
    Assert-True ($reporterPrompt.content -match 'answer the user.s actual query directly' -and $reporterPrompt.content -match 'Do not substitute a workflow recap, list of roles' -and $reporterPrompt.content -match 'state what cannot be answered') 'Reporter prompt does not require a direct answer to the query or an explicit limitation when evidence is insufficient.'
    Assert-True ($reporterPrompt.content -match 'Do not infer artifact contents from a role status or summary' -and $reporterPrompt.content -match 'If a required criterion is unmet or verification is false, state that the request remains incomplete' -and $verifierPrompt.content -match 'A heading mentioned in the task is not evidence') 'Reporter can claim unmet complex criteria are complete from prior role summaries alone.'
    Assert-True ($corePrompt.content -match 'Classify intent before selecting roles' -and $corePrompt.content -match 'plan-only request uses the planner' -and $corePrompt.content -match 'privacy/data protection audit.*uses the security_reviewer' -and $corePrompt.content -match 'How do I create a text file' -and $corePrompt.content -match 'planner before executor' -and $corePrompt.content -match 'copy the catalog `id` exactly' -and $corePrompt.content -match 'no leading or trailing spaces' -and $corePrompt.content -match 'requests to explain or walk through likely dependencies' -and $researcherPrompt.content -match 'summarize, translate, compare, or analyze supplied material') 'Core or researcher prompts do not cover practical workflow selection for the anticipated query categories.'
    Assert-True ($corePrompt.content -match '現象への疑問、腑に落ちなさ、不思議さ' -and $corePrompt.content -match '説明を求める暗黙の依頼' -and $corePrompt.content -match '別の独立した成果が明示されていない限り `researcher` だけ') 'Core prompt does not map conversational expressions of puzzlement and curiosity to a minimal information workflow.'
    foreach($role in $contracts.generic_agent.roles){$output=$contracts.schemas.($role.output_schema_ref);Assert-True ($output.required -contains 'role_text' -and $output.properties.role_text.type -eq 'string' -and $output.properties.role_text.minLength -eq 1 -and $output.properties.role_text.pattern -eq '\S' -and $output.required -contains 'result' -and $output.properties.result.type -eq 'string') "Role '$($role.id)' does not require a non-empty shared role_text and result field.";$promptName=([string]$role.system_prompt -replace '^agent_','');$prompt=Read-Json (Join-Path $projectRoot ('data/default-user/sysprompt/'+$promptName+'.json'));Assert-True ($prompt.content -match 'non-empty string field `role_text`') "Role '$($role.id)' prompt does not ask for non-empty role_text."}
    Assert-True ($contracts.schemas.agent_core_output.required -contains 'role_text' -and $contracts.schemas.agent_core_output.properties.role_text.minLength -eq 1 -and $contracts.schemas.agent_core_output.properties.role_text.pattern -eq '\S') 'Core output does not require a non-empty role_text summary.'
    Assert-True (Test-Path -LiteralPath (Join-Path $projectRoot 'configs/koboldcpp-settings.json')) 'Shared KoboldCpp settings are missing.'
    . (Join-Path $projectRoot 'scripts/KoboldCppSettings.ps1')
    Assert-True ((Resolve-KoboldCppBuild 'auto' @('NVIDIA GeForce RTX')) -eq 'cuda' -and (Resolve-KoboldCppBuild 'auto' @('AMD Radeon')) -eq 'nocuda' -and (Resolve-KoboldCppBuild 'oldpc' @('NVIDIA')) -eq 'oldpc') 'KoboldCpp auto build selection does not detect NVIDIA and preserve explicit overrides.'
    $initializer=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Initialize-KoboldCpp.ps1') -Raw -Encoding UTF8
    Assert-True ($initializer -match 'ValidateSet\(''auto'',''cuda'',''nocuda'',''oldpc''\)' -and $initializer -match '\$Build = ''auto''') 'KoboldCpp initializer does not default to automatic build selection.'
    $spec=Get-Content -LiteralPath (Join-Path $projectRoot 'docs/SPECIFICATION.md') -Raw -Encoding UTF8
    Assert-True ($spec -match 'Initialize-KoboldCpp\.ps1' -and $spec -match '既定値 `auto`' -and $spec -match '-Launch' -and $spec -match '60秒' -and $spec -match 'model_file') 'KoboldCpp download, model selection, and launch procedure is not specified.'
    $namer=@($contracts.generic_agent.roles|Where-Object{$_.id -eq 'session_namer'})
    Assert-True ($namer.Count -eq 1 -and $contracts.schemas.session_namer_input.required -contains 'first_prompt' -and $contracts.schemas.session_namer_output.required -contains 'title') 'Session naming role does not use the first prompt and return a title.'
    Assert-True (Test-Path -LiteralPath (Join-Path $projectRoot 'data/default-user/sysprompt/session_namer.json')) 'Session naming prompt is missing.'
    $activeRoleInputs=@($contracts.generic_agent.roles|Where-Object{$_.id -notin @('context_compressor','session_namer')}|ForEach-Object{$_.input_schema_ref}|Sort-Object -Unique)
    Assert-True ($activeRoleInputs.Count -eq 11 -and $null -eq $contracts.schemas.PSObject.Properties['agent_phase_input']) 'Workflow roles still share the obsolete generic input structure.'
    foreach($role in @($contracts.generic_agent.roles|Where-Object{$_.id -notin @('context_compressor','session_namer')})){
        $inputSchema=$contracts.schemas.PSObject.Properties[[string]$role.input_schema_ref].Value
        $outputSchema=$contracts.schemas.PSObject.Properties[[string]$role.output_schema_ref].Value
        Assert-True ($inputSchema.type -eq 'object' -and $inputSchema.additionalProperties -eq $false -and $outputSchema.type -eq 'object' -and $outputSchema.additionalProperties -eq $false) "Role $($role.id) has an incomplete structured input/output contract."
    }
    $ja=Read-Json (Join-Path $projectRoot 'locales/ja.json'); $en=Read-Json (Join-Path $projectRoot 'locales/en.json')
    $jaKeys=(@($ja.PSObject.Properties.Name | Sort-Object) -join ','); $enKeys=(@($en.PSObject.Properties.Name | Sort-Object) -join ',')
    Assert-True ($jaKeys -ceq $enKeys) 'Japanese and English locale keys differ.'
    foreach($file in Get-ChildItem -LiteralPath (Join-Path $projectRoot 'scripts') -Filter '*.ps1' -File){$source=Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8;foreach($match in [regex]::Matches($source,'Get-AppText\s+''([^'']+)''')){$key=$match.Groups[1].Value;Assert-True ($null -ne $ja.PSObject.Properties[$key]) "Missing localization key: $key"}}
}

Test-Case 'Conversation projects role results and reporter response as separate items' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'GuiConversationModel.ps1')
    $conversation=[pscustomobject]@{entries=@([pscustomobject]@{kind='user_query';body='Request';timestamp='2026-01-01T00:00:00Z'})}
    $task=[pscustomobject]@{roles=@([pscustomobject]@{id='core';display_name='Core'},[pscustomobject]@{id='reviewer';display_name='Reviewer'},[pscustomobject]@{id='reporter';display_name='Reporter'});workflow=[pscustomobject]@{stages=@([pscustomobject]@{id='Review';role='reviewer';display_name='校正しています'})}}
    $state=[pscustomobject]@{history=@(
        [pscustomobject]@{role='core';result=[pscustomobject]@{role_text='計画を作成'};timestamp='2026-01-01T00:00:01Z'},
        [pscustomobject]@{role='reviewer';phase='Review';result=[pscustomobject]@{role_text='確認しました'};timestamp='2026-01-01T00:00:02Z'},
        [pscustomobject]@{role='reporter';result=[pscustomobject]@{role_text='報告を作成';response_text='最終回答'};timestamp='2026-01-01T00:00:03Z'}
    )}
    $view=ConvertTo-AtaraxiaConversationView $conversation $state @{} $task
    $roles=@($view|Where-Object{$_.kind -eq 'role_result'});$answer=@($view|Where-Object{$_.kind -eq 'final_answer'})
    $expectedReporterBody='報告を作成'+[Environment]::NewLine+[Environment]::NewLine+'最終回答'
    Assert-True ($roles.Count -eq 3 -and $roles[0].heading -eq 'Core' -and $roles[1].heading -eq '校正しています' -and $roles[1].body -eq '確認しました' -and $roles[2].body -eq $expectedReporterBody) 'Reporter expanded role result does not include both role_text and response_text.'
    Assert-True ($answer.Count -eq 1 -and $answer[0].body -eq '最終回答' -and $answer[0].kind -eq 'final_answer') 'Reporter response_text is not a separate selectable final answer.'
    $pending=[pscustomobject]@{history=@([pscustomobject]@{role='reviewer';phase='Review';result=$null;timestamp='2026-01-01T00:00:04Z'})};$pendingView=ConvertTo-AtaraxiaConversationView ([pscustomobject]@{entries=@()}) $pending @{} $task
    Assert-True (@($pendingView|Where-Object{$_.kind -eq 'role_result' -and $_.body -eq ''}).Count -eq 1) 'An in-progress role result must have an empty body.'
}

Test-Case 'KoboldCpp model sidecars do not override shared parameter settings' {
    . (Join-Path $projectRoot 'scripts/KoboldCppSettings.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-no-sidecar-'+[guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $root -Force|Out-Null
    $modelPath=Join-Path $root 'Model With Spaces.gguf';$sidecarPath=[IO.Path]::ChangeExtension($modelPath,'.json')
    try{
        $settings=Read-Json (Join-Path $projectRoot 'configs/koboldcpp-settings.json')
        [IO.File]::WriteAllText($sidecarPath,'{"startup_parameters":[{"name":"threads","value":8},{"name":"usemlock","value":true}],"request_parameters":{"temperature":0.8,"max_tokens":512}}',[Text.UTF8Encoding]::new($false))
        $storeCalls=[System.Collections.Generic.List[string]]::new();$readJson={param($Path,$MaximumBytes)$storeCalls.Add('read');[IO.File]::ReadAllText($Path)|ConvertFrom-Json}.GetNewClosure();$writeJson={param($Path,$Value,$Depth)$storeCalls.Add('write');[IO.File]::WriteAllText($Path,(ConvertTo-Json -InputObject $Value -Depth $Depth),[Text.UTF8Encoding]::new($false))}.GetNewClosure();$store=New-AtaraxiaJsonFileStoreDependencies -ReadJson $readJson -WriteJson $writeJson
        $settings.request_parameters.temperature=0.55;$effective=Get-KoboldCppEffectiveSettings $settings
        Assert-True ($effective.request_parameters.temperature -eq 0.55 -and $effective.startup_parameters.Count -eq $settings.startup_parameters.Count -and $storeCalls.Count -eq 0) 'The same-stem JSON sidecar was read or changed global model settings.'
        $arguments=Get-KoboldCppLaunchArguments $effective $modelPath
        Assert-True ($arguments -contains '--contextsize' -and $arguments -contains '8192' -and $arguments -contains '--jinja' -and ($arguments -join ' ') -match '"[^"]*Model With Spaces\.gguf"') 'Launch argument generation lost shared context size, Jinja template mode, or quoted model path.'
        $savedPath=Join-Path $root 'settings.json';Save-KoboldCppSettings $savedPath $settings $store;$saved=Read-AtaraxiaJsonStoreFile $savedPath $store
        Assert-True ($saved.request_parameters.context_size -eq 8192 -and $storeCalls -contains 'write') 'KoboldCpp settings saving bypassed the injected JSON store.'
    }finally{Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Model parameter presets migrate and support isolated CRUD and switching' {
    . (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1');. (Join-Path $projectRoot 'scripts/ModelParameterPresets.ps1')
    $settings=[pscustomobject]@{request_parameters=[pscustomobject]@{context_size=8192;temperature=0.7;max_tokens=512;stop=@('END')}}
    Initialize-AtaraxiaModelParameterPresets $settings|Out-Null
    Assert-True ($settings.parameter_presets.Count -eq 1 -and $settings.active_parameter_preset_id -eq 'default' -and $settings.parameter_presets[0].request_parameters.temperature -eq 0.7 -and $settings.request_parameters.context_size -eq 8192) 'Initial preset migration lost existing shared parameter values.'
    New-AtaraxiaModelParameterPreset $settings 'Creative' 'preset-creative'|Out-Null
    Assert-True ($settings.active_parameter_preset_id -eq 'preset-creative' -and $settings.parameter_presets.Count -eq 2 -and $settings.request_parameters.temperature -eq 0.7) 'Creating a preset did not select it or copy the current values.'
    $duplicateRejected=$false;try{New-AtaraxiaModelParameterPreset $settings 'creative' 'preset-duplicate'|Out-Null}catch{$duplicateRejected=$true};Assert-True $duplicateRejected 'Preset names were not enforced as unique.'
    Save-AtaraxiaModelParameterPresetValues $settings 'preset-creative' ([ordered]@{temperature=1.25;max_tokens=768;top_p=0.9;top_k=40;presence_penalty=0.0;frequency_penalty=0.0;repetition_penalty=1.0;seed=-1;stop=@('STOP')})|Out-Null
    Assert-True ($settings.request_parameters.temperature -eq 1.25 -and $settings.parameter_presets[1].request_parameters.temperature -eq 1.25 -and $settings.request_parameters.context_size -eq 8192) 'Saving preset values did not update the active request or preserve hidden shared values.'
    $beforeInvalidSave=ConvertTo-Json -InputObject $settings -Depth 60 -Compress;$invalidPresetSaveRejected=$false
    try{Save-AtaraxiaModelParameterPresetValues $settings 'preset-creative' ([ordered]@{temperature=1.5;top_p=1.5})|Out-Null}catch{$invalidPresetSaveRejected=$true}
    Assert-True ($invalidPresetSaveRejected -and (ConvertTo-Json -InputObject $settings -Depth 60 -Compress) -ceq $beforeInvalidSave) 'A preset value validation failure partially changed the active or stored preset.'
    Rename-AtaraxiaModelParameterPreset $settings 'preset-creative' 'Creative v2'|Out-Null
    Select-AtaraxiaModelParameterPreset $settings 'default'|Out-Null
    Assert-True ($settings.request_parameters.temperature -eq 0.7 -and $settings.active_parameter_preset_id -eq 'default') 'Selecting a preset did not restore its saved values.'
    Remove-AtaraxiaModelParameterPreset $settings 'default'|Out-Null
    Assert-True ($settings.active_parameter_preset_id -eq 'preset-creative' -and $settings.request_parameters.temperature -eq 1.25 -and $settings.parameter_presets.Count -eq 1) 'Deleting the active preset did not select and apply the remaining preset.'
    $lastRejected=$false;try{Remove-AtaraxiaModelParameterPreset $settings 'preset-creative'|Out-Null}catch{$lastRejected=$true};Assert-True $lastRejected 'The final preset was deleted.'
}

Test-Case 'Model parameter presets reject malformed and duplicate structures' {
    . (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1');. (Join-Path $projectRoot 'scripts/ModelParameterPresets.ps1');. (Join-Path $projectRoot 'scripts/JsonFileStore.ps1')
    $base=[pscustomobject]@{request_parameters=[pscustomobject]@{temperature=0.7}}
    $cases=@(
        [pscustomobject]@{parameter_presets=@([pscustomobject]@{id='x';name='One';request_parameters=[pscustomobject]@{temperature=0.5}},[pscustomobject]@{id='x';name='Two';request_parameters=[pscustomobject]@{temperature=0.6}})},
        [pscustomobject]@{parameter_presets=@([pscustomobject]@{id='x';name='One';request_parameters=[pscustomobject]@{temperature=0.5}},[pscustomobject]@{id='y';name='one';request_parameters=[pscustomobject]@{temperature=0.6}})},
        [pscustomobject]@{parameter_presets=@([pscustomobject]@{id='x';name='One';request_parameters='invalid'})},
        [pscustomobject]@{parameter_presets=@([pscustomobject]@{id='x';name="Bad`nName";request_parameters=[pscustomobject]@{temperature=0.5}})}
    )
    foreach($presetData in $cases){$settings=[pscustomobject]@{request_parameters=[pscustomobject]@{temperature=0.7};parameter_presets=$presetData.parameter_presets;active_parameter_preset_id='x'};$rejected=$false;try{Initialize-AtaraxiaModelParameterPresets $settings|Out-Null}catch{$rejected=$true};Assert-True $rejected 'Malformed or duplicate preset data was accepted.'}
    $missing=[pscustomobject]@{request_parameters='invalid'};$rejected=$false;try{Initialize-AtaraxiaModelParameterPresets $missing|Out-Null}catch{$rejected=$true};Assert-True $rejected 'Non-object request_parameters was accepted during migration.'
    $settings=[pscustomobject]@{request_parameters=[pscustomobject]@{temperature=0.7}};Initialize-AtaraxiaModelParameterPresets $settings|Out-Null;$before=ConvertTo-Json -InputObject $settings -Depth 60 -Compress;$writes=[pscustomobject]@{count=0};$failedWriter={param($Path,$Value,$Depth)$writes.count++;throw 'preset store unavailable'}.GetNewClosure();$store=New-AtaraxiaJsonFileStoreDependencies -WriteJson $failedWriter;$saveFailed=$false
    try{$null=Save-AtaraxiaUserModelParameterPresetData 'unused.json' $settings $store}catch{$saveFailed=$true}
    Assert-True ($saveFailed -and $writes.count -eq 1 -and (ConvertTo-Json -InputObject $settings -Depth 60 -Compress) -ceq $before) 'A failed user preset write changed model settings or appeared successful.'
}

Test-Case 'Built-in model preset catalog is Git-managed and personal presets stay separate' {
    . (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1');. (Join-Path $projectRoot 'scripts/ModelParameterPresets.ps1')
    $catalogPath=Join-Path $projectRoot 'configs/model-parameter-presets.json'
    Assert-True (Test-Path -LiteralPath $catalogPath -PathType Leaf) 'Git-managed built-in model preset catalog is missing.'
    $catalog=Read-Json $catalogPath
    foreach($family in @('Qwen','Llama','Gemma','Mistral','DeepSeek')){Assert-True (@($catalog.presets|Where-Object{[string]$_.family -eq $family}).Count -gt 0) "The built-in catalog has no $family preset."}
    $requiredParameters=@('context_size','max_tokens','temperature','top_p','top_k','presence_penalty','frequency_penalty','repetition_penalty','seed','stop')
    foreach($preset in $catalog.presets){$uri=$null;Assert-True (-not [string]::IsNullOrWhiteSpace([string]$preset.name_en) -and -not [string]::IsNullOrWhiteSpace([string]$preset.purpose) -and @($preset.model_examples).Count -gt 0 -and [uri]::TryCreate([string]$preset.source_url,[UriKind]::Absolute,[ref]$uri) -and $uri.Scheme -eq 'https') "Built-in preset $($preset.id) is missing its bilingual description or official source.";foreach($key in $requiredParameters){Assert-True ($null -ne $preset.request_parameters.PSObject.Properties[$key]) "Built-in preset $($preset.id) is missing $key."};Assert-True ($preset.request_parameters.context_size -eq 8192 -and $preset.request_parameters.max_tokens -eq 2048) "Built-in preset $($preset.id) must use the documented conservative context/token baseline."}
    $settings=[pscustomobject]@{request_parameters=[pscustomobject]@{context_size=8192;max_tokens=1024;temperature=0.7;top_p=0.9;top_k=40;presence_penalty=0;frequency_penalty=0;repetition_penalty=1;seed=-1;stop=@()}}
    $userData=[pscustomobject]@{schema_version=1;active_preset_id='qwen3_5_instruct_general';presets=@([pscustomobject]@{id='user-private';name='My Preset';request_parameters=[pscustomobject]@{temperature=0.4;top_p=0.85;top_k=30;presence_penalty=0;frequency_penalty=0;repetition_penalty=1;seed=-1;stop=@()}});overrides=@()}
    Initialize-AtaraxiaModelParameterPresetCatalog $settings $catalog.presets $userData|Out-Null
    Assert-True (@($settings.parameter_presets|Where-Object{[string]$_.id -eq 'user-private' -and $_.origin -eq 'user'}).Count -eq 1) 'User preset was not merged as a user-owned preset.'
    Assert-True (@($settings.parameter_presets|Where-Object{[string]$_.id -eq 'qwen3_5_instruct_general' -and $_.origin -eq 'builtin'}).Count -eq 1) 'Built-in preset was not marked as Git-managed.'
    $builtinBefore=ConvertTo-Json -InputObject $settings -Depth 60 -Compress;$builtinSaveRejected=$false;try{Save-AtaraxiaModelParameterPresetValues $settings 'qwen3_5_instruct_general' ([ordered]@{temperature=0.5})|Out-Null}catch{$builtinSaveRejected=$true}
    $builtinDeleteRejected=$false;try{Remove-AtaraxiaModelParameterPreset $settings 'qwen3_5_instruct_general'|Out-Null}catch{$builtinDeleteRejected=$true}
    $builtinActions=Get-AtaraxiaModelParameterPresetCapabilities (Get-AtaraxiaModelParameterPreset $settings 'qwen3_5_instruct_general');$userActions=Get-AtaraxiaModelParameterPresetCapabilities (Get-AtaraxiaModelParameterPreset $settings 'user-private')
    Assert-True ($builtinSaveRejected -and $builtinDeleteRejected -and (ConvertTo-Json -InputObject $settings -Depth 60 -Compress) -ceq $builtinBefore -and -not $builtinActions.can_overwrite -and -not $builtinActions.can_delete -and $builtinActions.can_save_as -and $userActions.can_overwrite -and $userActions.can_delete) 'Built-in presets allowed overwrite/deletion, changed state after rejection, or did not expose the expected action capabilities.'
    Rename-AtaraxiaModelParameterPreset $settings 'user-private' 'Updated private'|Out-Null
    Remove-AtaraxiaModelParameterPreset $settings 'user-private'|Out-Null
    Assert-True (@($settings.parameter_presets|Where-Object{$_.origin -eq 'builtin'}).Count -eq @($catalog.presets).Count) 'Mutating user presets modified or removed built-in presets.'
    $path=Get-AtaraxiaUserModelParameterPresetPath (Join-Path ([IO.Path]::GetTempPath()) 'ataraxia-profile')
    Assert-True ($path -match 'ataraxia-profile' -and $path -match 'model-parameter-presets\.json') 'User presets are not routed to a separate user data directory.'
}

Test-Case 'KoboldCpp import migrates presets to user storage and keeps settings clean' {
    . (Join-Path $projectRoot 'scripts/KoboldCppSettings.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-preset-migration-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $root -Force|Out-Null
    $settingsPath=Join-Path $root 'kobold-settings.json';$configPath=Join-Path $root 'config.json';$oldDataDirectory=$env:ATARAXIA_USER_DATA_DIRECTORY;$env:ATARAXIA_USER_DATA_DIRECTORY=Join-Path $root 'user'
    try{
        $currentParameters=[pscustomobject]@{context_size=8192;max_tokens=1024;temperature=0.3;top_p=0.9;top_k=40;presence_penalty=0;frequency_penalty=0;repetition_penalty=1;seed=-1;stop=@()}
        $settings=[pscustomobject][ordered]@{server=[pscustomobject]@{host='127.0.0.1';port=5001;generate_path='/v1/chat/completions'};paths=[pscustomobject]@{install_directory='runtime';model_directory='models';model_file='';executable='koboldcpp.exe'};startup_parameters=@();request_parameters=$currentParameters;parameter_presets=@([pscustomobject]@{id='old-creative';name='Old Creative';request_parameters=$currentParameters});active_parameter_preset_id='old-creative';release_tag='';sha256=''}
        [IO.File]::WriteAllText($settingsPath,(ConvertTo-Json -InputObject $settings -Depth 60),[Text.UTF8Encoding]::new($false))
        $config=[pscustomobject]@{koboldcpp_settings_path=$settingsPath};$loaded=Import-KoboldCppSettings $config $configPath
        Assert-True ($loaded.parameter_presets.Count -ge 8 -and $loaded.parameter_presets[0].origin -eq 'builtin') 'Git-managed defaults and the migrated current-value preset were not combined.'
        $userPath=Get-AtaraxiaUserModelParameterPresetPath;Assert-True (Test-Path -LiteralPath $userPath -PathType Leaf) 'Legacy values were not migrated to user storage.'
        $migrated=Read-Json $userPath;Assert-True (@($migrated.presets|Where-Object{$_.name -eq 'Old Creative' -and $_.request_parameters.temperature -eq 0.3}).Count -eq 1) 'A legacy user-created preset was not migrated to user storage.'
        $preset=New-AtaraxiaModelParameterPreset $loaded 'Personal only' 'personal-only';Save-AtaraxiaUserModelParameterPresetData $userPath $loaded|Out-Null;Save-KoboldCppSettings $settingsPath $loaded
        $savedSettings=Read-Json $settingsPath;$savedUserData=Read-Json $userPath
        Assert-True ($null -eq $savedSettings.PSObject.Properties['parameter_presets'] -and $null -eq $savedSettings.PSObject.Properties['user_preset_data']) 'Personal presets leaked back into the Git-managed shared settings file.'
        Assert-True (@($savedUserData.presets|Where-Object{$_.id -eq 'personal-only'}).Count -eq 1) 'A user-created preset was not saved to the user-data JSON.'
        $activeId=[string]$loaded.active_parameter_preset_id;Save-AtaraxiaModelParameterPresetValues $loaded $activeId ([ordered]@{temperature=0.45})|Out-Null
        $loaded.user_preset_data|Add-Member -NotePropertyName pending_shared_settings -NotePropertyValue ([pscustomobject]@{schema_version=1;request_parameters=(Copy-AtaraxiaModelParameterPresetValue $loaded.request_parameters)}) -Force
        Save-AtaraxiaUserModelParameterPresetData $userPath $loaded|Out-Null
        $loaded.request_parameters.temperature=0.3;Save-KoboldCppSettings $settingsPath $loaded
        $reloaded=Import-KoboldCppSettings ([pscustomobject]@{koboldcpp_settings_path=$settingsPath}) $configPath
        $afterRecovery=Read-Json $settingsPath;$afterRecoveryUser=Read-Json $userPath
        Assert-True ($reloaded.request_parameters.temperature -eq 0.45 -and $afterRecovery.request_parameters.temperature -eq 0.45 -and $null -eq $afterRecoveryUser.PSObject.Properties['pending_shared_settings']) 'KoboldCpp import did not replay and clear the persisted shared-settings recovery journal.'
    }finally{if([string]::IsNullOrWhiteSpace($oldDataDirectory)){Remove-Item Env:ATARAXIA_USER_DATA_DIRECTORY -ErrorAction SilentlyContinue}else{$env:ATARAXIA_USER_DATA_DIRECTORY=$oldDataDirectory};Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'KoboldCpp automatic build choice uses injected GPU names and falls back on probe errors' {
    . (Join-Path $projectRoot 'scripts/KoboldCppSettings.ps1')
    . (Join-Path $projectRoot 'scripts/adapters/WindowsHardwareInfoAdapter.ps1')
    $readNames={@('NVIDIA GeForce RTX')};$hardware=New-AtaraxiaWindowsHardwareInfoDependencies $readNames
    $cuda=Get-KoboldCppBuildSelection 'auto' $hardware.get_video_controller_names
    Assert-True ($cuda.build -eq 'cuda' -and $cuda.detection_succeeded -and $cuda.video_controller_names[0] -eq 'NVIDIA GeForce RTX') 'Injected NVIDIA hardware did not select the CUDA build.'
    $failingHardware=New-AtaraxiaWindowsHardwareInfoDependencies {throw 'simulated CIM failure'}
    $fallback=Get-KoboldCppBuildSelection 'auto' $failingHardware.get_video_controller_names
    Assert-True ($fallback.build -eq 'nocuda' -and -not $fallback.detection_succeeded -and $fallback.video_controller_names.Count -eq 0) 'Unavailable hardware information did not select the no-CUDA fallback.'
    $notCalled=[System.Collections.Generic.List[string]]::new();$explicitReader={ $notCalled.Add('called');throw 'must not query for explicit build' }.GetNewClosure();$explicit=Get-KoboldCppBuildSelection 'oldpc' $explicitReader
    Assert-True ($explicit.build -eq 'oldpc' -and $explicit.detection_succeeded -and $notCalled.Count -eq 0) 'An explicit build override queried hardware or changed its selected build.'
}

Test-Case 'KoboldCpp installer verifies release downloads and always removes failed staging files' {
    . (Join-Path $projectRoot 'scripts/Localization.ps1')
    . (Join-Path $projectRoot 'scripts/KoboldCppInstaller.ps1')
    $bytes=[Text.Encoding]::UTF8.GetBytes('verified executable bytes');$sha=[Security.Cryptography.SHA256]::HashData($bytes);$hash=[BitConverter]::ToString($sha).Replace('-','').ToLowerInvariant()
    $staged=@{};$calls=[System.Collections.Generic.List[string]]::new()
    $getRelease={param($Uri)$calls.Add('release');[pscustomobject]@{tag_name='v-test';assets=@([pscustomobject]@{name='koboldcpp-nocuda.exe';browser_download_url='https://example.test/asset';digest="sha256:$hash"})}}.GetNewClosure()
    $download={param($Uri,$Path)$calls.Add('download');$staged[$Path]=$bytes}.GetNewClosure()
    $ensure={param($Path)$calls.Add('ensure')}.GetNewClosure();$test={param($Path)$staged.ContainsKey($Path)}.GetNewClosure();$getHash={param($Path)[BitConverter]::ToString([Security.Cryptography.SHA256]::HashData([byte[]]$staged[$Path])).Replace('-','').ToLowerInvariant()}.GetNewClosure();$delete={param($Path)$calls.Add('delete');$staged.Remove($Path)|Out-Null}.GetNewClosure();$move={param($Source,$Destination)$calls.Add('move');$staged[$Destination]=$staged[$Source];$staged.Remove($Source)|Out-Null}.GetNewClosure()
    $dependencies=New-KoboldCppInstallerDependencies $getRelease $download $ensure $test $getHash $delete $move
    $release=Get-KoboldCppRelease $dependencies 'https://example.test/releases/latest';$asset=Get-KoboldCppReleaseAsset $release 'nocuda';$destination=Join-Path ([IO.Path]::GetTempPath()) 'koboldcpp-test.exe'
    $installed=Install-KoboldCppReleaseAsset $asset $destination $dependencies
    Assert-True ($installed -eq $hash -and $test.Invoke($destination) -and -not $test.Invoke($destination+'.download') -and $calls -contains 'move') 'A verified release asset was not placed or temporary download remained.'
    $badAsset=[pscustomobject]@{browser_download_url='https://example.test/bad';digest=('sha256:'+('0'*64))};$bad=$false;try{$null=Install-KoboldCppReleaseAsset $badAsset $destination $dependencies}catch{$bad=$true}
    Assert-True ($bad -and -not $test.Invoke($destination+'.download') -and $calls[$calls.Count-1] -eq 'delete') 'Digest mismatch did not reject and clean up the staged file.'
    $partialDownload={param($Uri,$Path)$staged[$Path]=[byte[]]@(1,2,3);throw 'simulated interrupted download'}.GetNewClosure();$partialDependencies=New-KoboldCppInstallerDependencies $getRelease $partialDownload $ensure $test $getHash $delete $move;$interrupted=$false;try{$null=Install-KoboldCppReleaseAsset $asset $destination $partialDependencies}catch{$interrupted=$true}
    Assert-True ($interrupted -and -not $test.Invoke($destination+'.download')) 'Interrupted download left a partial staging file behind.'
}

Test-Case 'KoboldCpp startup uses injected process endpoint clock and sleep adapters' {
    . (Join-Path $projectRoot 'scripts/Localization.ps1')
    . (Join-Path $projectRoot 'scripts/KoboldCppInstaller.ps1')
    $clock=[pscustomobject]@{now=[DateTime]::SpecifyKind([DateTime]::new(2026,1,1),[DateTimeKind]::Utc);probes=0;sleeps=0;ready_after=2;exited=$false;starts=0}
    $start={param($Executable,$Arguments,$Directory)$clock.starts++;[pscustomobject]@{id='fake-kobold'}}.GetNewClosure()
    $state={param($Process)[pscustomobject]@{has_exited=[bool]$clock.exited;exit_code=17}}.GetNewClosure()
    $endpoint={param($HostName,$Port,$Timeout)$clock.probes++;return ($clock.probes -ge $clock.ready_after)}.GetNewClosure()
    $sleep={param($Seconds)$clock.sleeps++;$clock.now=$clock.now.AddSeconds($Seconds)}.GetNewClosure()
    $now={return $clock.now}.GetNewClosure()
    $dependencies=New-KoboldCppInstallerDependencies -StartProcess $start -GetProcessState $state -TestEndpoint $endpoint -Sleep $sleep -UtcNow $now
    $result=Start-KoboldCppAndWait 'kobold.exe' '--model model.gguf' 'C:\kobold' ([uri]'http://127.0.0.1:5001') $dependencies 5 500 1
    Assert-True ($result.ready -and $result.process.id -eq 'fake-kobold' -and $clock.starts -eq 1 -and $clock.sleeps -eq 1) 'KoboldCpp startup did not start once, probe, and wait through injected adapters.'
    $clock.probes=0;$clock.sleeps=0;$clock.ready_after=99;$timeout=$false;try{$null=Start-KoboldCppAndWait 'kobold.exe' '--model model.gguf' 'C:\kobold' ([uri]'http://127.0.0.1:5001') $dependencies 2 500 1}catch{$timeout=$_.Exception.Message -match 'timed out|timeout|起動|接続'}
    Assert-True ($timeout -and $clock.sleeps -eq 2) 'KoboldCpp startup timeout did not use the injected clock and sleep.'
    $clock.probes=0;$clock.sleeps=0;$clock.exited=$true;$exitRejected=$false;try{$null=Start-KoboldCppAndWait 'kobold.exe' '--model model.gguf' 'C:\kobold' ([uri]'http://127.0.0.1:5001') $dependencies 5 500 1}catch{$exitRejected=$_.Exception.Message -match '17'}
    Assert-True ($exitRejected -and $clock.sleeps -eq 0) 'An exited process was not reported before waiting again.'
}

Test-Case 'GUI themes provide modern portable light and dark palettes' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'GuiTheme.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'GuiThemeApplication.ps1')
    $themeSource=Get-Content (Join-Path $projectRoot 'scripts/GuiTheme.ps1') -Raw
    Assert-True ($themeSource -notmatch 'HKCU:|Get-ItemProperty') 'GUI theme application model reads the Windows registry directly.'
    Assert-True ($themeSource -notmatch '#[0-9A-Fa-f]{6}') 'GUI theme color values remain hard-coded in the theme model instead of the JSON palette.'
    $themeJson=Read-Json (Join-Path $projectRoot 'configs/gui-themes.json')
    Assert-True ([int]$themeJson.schema_version -eq 1 -and ((@($themeJson.themes.PSObject.Properties.Name|Sort-Object)) -join ',') -ceq 'dark,light') 'Theme palette JSON does not contain the versioned light/dark structure.'
    $invalidThemeJson=Read-Json (Join-Path $projectRoot 'configs/gui-themes.json');$invalidThemeJson.themes.light.surface='white';$invalidThemeRejected=$false
    try{$null=Get-AtaraxiaThemePalette $invalidThemeJson 'light'}catch{$invalidThemeRejected=$true}
    Assert-True $invalidThemeRejected 'A malformed JSON theme color was accepted.'
    $unexpectedThemeJson=Read-Json (Join-Path $projectRoot 'configs/gui-themes.json');Add-Member -InputObject $unexpectedThemeJson -MemberType NoteProperty -Name unexpected -Value $true;$unexpectedThemeRejected=$false
    try{$null=Get-AtaraxiaThemePalette $unexpectedThemeJson 'dark'}catch{$unexpectedThemeRejected=$true}
    Assert-True $unexpectedThemeRejected 'An unknown root property in the theme JSON was accepted.'
    . (Join-Path $projectRoot 'scripts/adapters/WindowsSystemThemeAdapter.ps1')
    $readPreference={0};Assert-True ((Get-AtaraxiaWindowsSystemTheme $readPreference) -eq 'dark') 'Windows system theme adapter did not map the dark preference.'
    $readPreference={1};Assert-True ((Get-AtaraxiaWindowsSystemTheme $readPreference) -eq 'light') 'Windows system theme adapter did not map the light preference.'
    $readPreference={2};Assert-True ((Get-AtaraxiaWindowsSystemTheme $readPreference) -eq 'light') 'Windows system theme adapter did not fall back safely for an unknown preference.'
    $readPreference={throw 'Registry unavailable'};Assert-True ((Get-AtaraxiaWindowsSystemTheme $readPreference) -eq 'light') 'Windows system theme adapter did not fall back when the system preference could not be read.'
    $config=Read-Json (Join-Path $projectRoot 'configs/config.example.json')
    Assert-True ($config.gui_theme -eq 'system') 'System theme is not the default preference.'
    foreach($mode in @('light','dark')){
        $palette=Get-AtaraxiaThemePalette $guiThemeDefinitions $mode
        $expectedIconHover=if($mode -eq 'light'){'#DBDBDB'}else{'#323232'};$expectedAccentIconHover=if($mode -eq 'light'){'#656565'}else{'#BABABA'};Assert-True ($palette.icon_hover -ceq $expectedIconHover -and $palette.accent_icon_hover -ceq $expectedAccentIconHover) "Theme $mode does not provide the precomputed shared icon hover colors."
        foreach($property in $palette.PSObject.Properties){$rgb=[string]$property.Value;if($rgb -notmatch '^#[0-9A-Fa-f]{6}$'){throw "Theme color is not a portable hex color: $mode/$($property.Name)=$rgb"}}
        foreach($property in $palette.PSObject.Properties){$color=[string]$property.Value;Assert-True ($color.Substring(1,2) -eq $color.Substring(3,2) -and $color.Substring(3,2) -eq $color.Substring(5,2)) "Theme color is not achromatic: $mode/$($property.Name)=$color"}
        $contrast=Get-AtaraxiaContrastRatio $palette.primary_text $palette.app_background
        Assert-True ($contrast -ge 7) "Theme text contrast is too low: $mode/$contrast"
        $surfaceContrast=Get-AtaraxiaContrastRatio $palette.primary_text $palette.surface
        $secondaryContrast=Get-AtaraxiaContrastRatio $palette.secondary_text $palette.surface
        Assert-True ($surfaceContrast -ge 7 -and $secondaryContrast -ge 4.5) "Theme input text contrast is too low: $mode/$surfaceContrast/$secondaryContrast"
        foreach($key in @('icon','accent_text')){$color=[string]$palette.$key;Assert-True ($color.Substring(1,2) -eq $color.Substring(3,2) -and $color.Substring(3,2) -eq $color.Substring(5,2)) "Theme $key brush is not achromatic: $mode/$color"}
        $accent=[string]$palette.accent
        Assert-True ($accent.Substring(1,2) -eq $accent.Substring(3,2) -and $accent.Substring(3,2) -eq $accent.Substring(5,2)) "Theme accent is not achromatic: $mode/$accent"
    }
    $themeAdapter=Get-Content (Join-Path $projectRoot 'scripts/adapters/WpfThemeAdapter.ps1') -Raw;Assert-True ($themeAdapter -match "icon_hover='IconHoverBrush'") 'WPF theme resources do not expose the shared precomputed icon hover brush.'
    $viewXaml=Get-Content (Join-Path $projectRoot 'scripts/presentation/AtaraxiaWindow.xaml') -Raw;Assert-True ($viewXaml -match 'IconButtonHover.*?IconHoverBrush' -and $viewXaml -match 'HeaderHoverBackground.*?IconHoverBrush' -and $viewXaml -notmatch 'HeaderHoverBackground[^>]*Opacity="0\.08"') 'Icon buttons and Expander headers do not share the precomputed opaque hover color.'
    Assert-True ((Resolve-AtaraxiaThemeMode 'system' 'dark') -eq 'dark' -and (Resolve-AtaraxiaThemeMode 'light' 'dark') -eq 'light') 'Theme preference does not resolve system and explicit modes.'
    $initial=New-AtaraxiaGuiThemeState
    Assert-True ($initial.preference -eq 'system' -and $initial.effective -eq '') 'GUI theme state did not initialize with a system preference and no applied theme.'
    $loaded=Set-AtaraxiaGuiThemeState $initial 'dark' 'light'
    Assert-True ($loaded.state.preference -eq 'dark' -and $loaded.state.effective -eq 'dark' -and $loaded.apply_theme) 'Explicit theme preference was not resolved into a state transition.'
    $systemChange=Set-AtaraxiaGuiThemeState $loaded.state 'system' 'light'
    Assert-True ($systemChange.state.effective -eq 'light' -and $systemChange.apply_theme -and $systemChange.sync_selector) 'System theme transition did not request UI updates.'
    $same=Set-AtaraxiaGuiThemeState $systemChange.state 'light' 'dark'
    Assert-True (-not $same.apply_theme -and $same.sync_selector -and $same.state.effective -eq 'light') 'Preference change with the same effective theme requested unnecessary palette application.'
    $invalid=Set-AtaraxiaGuiThemeState $same.state 'neon' 'dark'
    Assert-True (-not $invalid.accepted -and $invalid.state.preference -eq 'light' -and $invalid.state.effective -eq 'light') 'Invalid theme preference mutated GUI theme state.'
    $persisted=[System.Collections.Generic.List[string]]::new();$persist={param($Preference)$persisted.Add($Preference)}.GetNewClosure()
    $savedTransition=Invoke-AtaraxiaGuiThemePreferenceSave $same.state 'dark' 'light' $persist
    Assert-True ($savedTransition.state.preference -eq 'dark' -and $persisted.Count -eq 1 -and $persisted[0] -eq 'dark' -and $same.state.preference -eq 'light') 'Theme preference state was not committed after the injected persistence succeeded.'
    $failedPersist={param($Preference)throw 'disk full'};$saveRejected=$false
    try{$null=Invoke-AtaraxiaGuiThemePreferenceSave $same.state 'dark' 'light' $failedPersist}catch{$saveRejected=$_.Exception.Message -match 'disk full'}
    Assert-True ($saveRejected -and $same.state.preference -eq 'light' -and $same.state.effective -eq 'light') 'A failed theme persistence changed the committed theme state or hid the storage error.'
    . (Join-Path $projectRoot 'scripts/adapters/WpfThemeAdapter.ps1');$resources=@{};$brushFactory={param($Color)[pscustomobject]@{color=$Color}};Set-AtaraxiaWpfThemeResources $resources (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark') $brushFactory
    Assert-True ($resources.AppBackgroundBrush.color -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark').app_background -and $resources.PrimaryTextBrush.color -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark').primary_text -and $resources.IconBrush.color -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark').icon -and $resources.IconHoverBrush.color -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark').icon_hover -and $resources.AccentIconHoverBrush.color -eq (Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark').accent_icon_hover -and $resources.Count -eq 12) 'Theme adapter did not map the pure palette to all UI resource keys.'
    . (Join-Path $projectRoot 'scripts/adapters/WpfWindowCaptionAdapter.ps1');$captionCalls=[System.Collections.Generic.List[object]]::new();$captionSetter={param($Handle,$Attribute,$Color)$captionCalls.Add([pscustomobject]@{handle=$Handle;attribute=$Attribute;color=$Color});return 0}.GetNewClosure();$darkCaption=Get-AtaraxiaThemePalette $guiThemeDefinitions 'dark';$captionApplied=Set-AtaraxiaWpfCaptionColorAttributes ([IntPtr]42) $darkCaption.app_background $darkCaption.primary_text $captionSetter
    Assert-True ($captionApplied -and $captionCalls.Count -eq 2 -and $captionCalls[0].handle -eq [IntPtr]42 -and $captionCalls[0].attribute -eq 35 -and $captionCalls[1].attribute -eq 36 -and $captionCalls[0].color -eq (ConvertTo-AtaraxiaDwmColorRef $darkCaption.app_background) -and $captionCalls[1].color -eq (ConvertTo-AtaraxiaDwmColorRef $darkCaption.primary_text)) 'The window caption adapter did not apply theme background and text colors to the native title bar.'
    $missingPaletteRejected=$false;try{Set-AtaraxiaWpfThemeResources @{} ([pscustomobject]@{surface='#FFFFFF'}) $brushFactory}catch{$missingPaletteRejected=$true};Assert-True $missingPaletteRejected 'WPF theme adapter accepted an incomplete palette.'
    $modelAdapter=Get-Content (Join-Path $projectRoot 'scripts/adapters/WpfModelParameterAdapter.ps1') -Raw
    $dialogAdapter=Get-Content (Join-Path $projectRoot 'scripts/adapters/WpfDialogAdapter.ps1') -Raw
    $drawerAdapter=Get-Content (Join-Path $projectRoot 'scripts/adapters/WpfProjectDrawerAdapter.ps1') -Raw
    $iconAssetAdapter=Get-Content (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1') -Raw
    Assert-True ($iconAssetAdapter -match '\$Icon\.StrokeStartLineCap=''Round''.*\$Icon\.StrokeEndLineCap=''Round''.*\$Icon\.StrokeLineJoin=''Round''' -and $modelAdapter -match '\$arrow\.StrokeStartLineCap=''Round''.*\$arrow\.StrokeEndLineCap=''Round''.*\$arrow\.StrokeLineJoin=''Round''') 'SVG and generated model icons do not share round stroke caps and joins.'
    Assert-True ($modelAdapter -match "SetResourceReference\(\[Windows\.Controls\.Control\]::BackgroundProperty,'SurfaceBrush'\)" -and $modelAdapter -match "SetResourceReference\(\[Windows\.Controls\.Control\]::ForegroundProperty,'PrimaryTextBrush'\)" -and $modelAdapter -match "SetResourceReference\(\[Windows\.Controls\.Control\]::BorderBrushProperty,'BorderBrush'\)" -and $modelAdapter -notmatch '\$input\.Background=\$Owner\.Resources') 'Model parameter text fields capture stale theme brushes instead of tracking the active palette.'
    Assert-True ($dialogAdapter -match "SetResourceReference\(\[Windows\.Controls\.Control\]::BackgroundProperty,'SurfaceBrush'\)" -and $dialogAdapter -match "SetResourceReference\(\[Windows\.Controls\.Control\]::ForegroundProperty,'PrimaryTextBrush'\)" -and $dialogAdapter -notmatch '\$input\.Background=\$Owner\.Resources') 'Dialog inputs capture stale theme brushes instead of tracking the active palette.'
    Assert-True ($drawerAdapter -notmatch "SetResourceReference\(\[Windows\.Controls\.Control\]::BackgroundProperty,'PanelBrush'\)" -and $drawerAdapter -match "SetResourceReference\(\[Windows\.Controls\.Control\]::ForegroundProperty,'PrimaryTextBrush'\)") 'Session buttons do not keep a transparent resting background while following the active foreground theme.'
}

Test-Case 'GUI model parameter definitions enforce editable valid ranges' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'GuiModelParameters.ps1')
    $definitions=Get-AtaraxiaModelParameterDefinitions
    Assert-True ($definitions[0].key -eq 'context_size' -and @($definitions|Where-Object{$_.key -eq 'context_size'}).Count -eq 1) 'Context size is not the first editable model parameter.'
    $contextDefinition=@($definitions|Where-Object{$_.key -eq 'context_size'})[0];$responseDefinition=@($definitions|Where-Object{$_.key -eq 'max_tokens'})[0]
    Assert-True ($contextDefinition.min -eq 1024 -and $contextDefinition.max -eq 16384 -and $contextDefinition.step -eq 256 -and $contextDefinition.slider_step -eq 256 -and $responseDefinition.min -eq 256 -and $responseDefinition.max -eq 16384 -and $responseDefinition.step -eq 256 -and $responseDefinition.slider_step -eq 256 -and $contextDefinition.input_width -eq $responseDefinition.input_width) 'Context size and response token bounds, increments, or aligned input widths are incorrect.'
    Assert-True (@($definitions|Where-Object{$_.key -eq 'max_tokens'}).Count -eq 1) 'Maximum response tokens have no editable definition.'
    Assert-True (@($definitions|Where-Object{$_.key -eq 'temperature'}).Count -eq 1) 'Temperature has no editable definition.'
    foreach($d in $definitions|Where-Object{$_.kind -eq 'number'}){Assert-True ($d.min -lt $d.max -and $d.step -gt 0) "Invalid control range for $($d.key)."}
    foreach($case in @(@{key='temperature';value=-0.1},@{key='context_size';value=0},@{key='max_tokens';value=0},@{key='top_p';value=1.1})){try{Assert-AtaraxiaModelParameterValue $case.key $case.value;throw "Invalid value accepted for $($case.key)."}catch{if($_.Exception.Message -like 'Invalid value accepted*'){throw}}}
    Assert-True ((Assert-AtaraxiaModelParameterValue 'temperature' 0.7) -eq 0.7) 'Valid temperature was rejected.'
    foreach($d in $definitions){Assert-True (-not [string]::IsNullOrWhiteSpace([string]$d.help_key)) "Parameter $($d.key) has no help text key."}
    $jaLocale=Read-Json (Join-Path $projectRoot 'locales/ja.json');$enLocale=Read-Json (Join-Path $projectRoot 'locales/en.json')
    foreach($d in $definitions){Assert-True (-not [string]::IsNullOrWhiteSpace([string]$d.label_key) -and $null -ne $jaLocale.PSObject.Properties[[string]$d.label_key] -and $null -ne $enLocale.PSObject.Properties[[string]$d.label_key]) "Parameter $($d.key) is missing a localized label."}
    $expectedSliderSteps=@{context_size=256.0;max_tokens=256.0;temperature=0.1;top_p=0.05;top_k=10.0;presence_penalty=0.2;frequency_penalty=0.2;repetition_penalty=0.1}
    foreach($d in $definitions|Where-Object{$_.kind -eq 'number' -and $_.key -ne 'seed'}){Assert-True ($d.slider_step -eq $expectedSliderSteps[$d.key] -and $d.slider_step -ge $d.step) "Invalid coarse slider step for $($d.key)."}
    $seedDefinition=@($definitions|Where-Object{$_.key -eq 'seed'})[0];Assert-True ($null -eq $seedDefinition.slider_step -and $seedDefinition.input_width -ge 100 -and $jaLocale.gui_param_seed_auto -eq 'シード値を自動選択にする' -and $enLocale.gui_param_seed_auto -eq 'Set seed to automatic') 'Seed must omit its slider, reserve room for all digits, and provide localized automatic-seed guidance.'
    $stepRejected=$false;try{Assert-AtaraxiaModelParameterValue 'temperature' 0.705|Out-Null}catch{$stepRejected=$true};Assert-True $stepRejected 'Temperature step restriction was not enforced.'
}

Test-Case 'GUI model parameter spin values respect each step and limit' {
    . (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1')
    foreach($definition in Get-AtaraxiaModelParameterDefinitions|Where-Object{$_.kind -eq 'number'}){
        $up=Get-AtaraxiaModelParameterStepValue $definition.key $definition.min 1
        $down=Get-AtaraxiaModelParameterStepValue $definition.key $definition.max -1
        $minimum=Get-AtaraxiaModelParameterStepValue $definition.key $definition.min -1
        $maximum=Get-AtaraxiaModelParameterStepValue $definition.key $definition.max 1
        Assert-True ([math]::Abs($up-($definition.min+$definition.step)) -lt 0.000001) "Spin-up used an incorrect step for $($definition.key)."
        Assert-True ([math]::Abs($down-($definition.max-$definition.step)) -lt 0.000001) "Spin-down used an incorrect step for $($definition.key)."
        Assert-True ($minimum -eq $definition.min -and $maximum -eq $definition.max) "Spinner exceeded the configured bounds for $($definition.key)."
        $null=Assert-AtaraxiaModelParameterValue $definition.key $up;$null=Assert-AtaraxiaModelParameterValue $definition.key $down
    }
    $directionRejected=$false;try{$null=Get-AtaraxiaModelParameterStepValue 'temperature' 0.5 0}catch{$directionRejected=$true};Assert-True $directionRejected 'Spinner accepted a direction other than one step up or down.'
}

Test-Case 'Model selection paths and slider properties support Windows PowerShell 5.1' {
    . (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-model-relative-'+[guid]::NewGuid().ToString('N'))
    $selected=Join-Path (Join-Path $root 'nested') 'model.gguf'
    $relative=Get-AtaraxiaModelRelativePath $root $selected
    Assert-True ($relative -eq (Join-Path 'nested' 'model.gguf')) 'Model selection did not produce the configured relative model path.'
    $outsideRejected=$false;try{$null=Get-AtaraxiaModelRelativePath $root ($root+'-outside.gguf')}catch{$outsideRejected=$true}
    Assert-True $outsideRejected 'Model selection accepted a path outside the configured model directory.'
    $guiSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1')
    $wpfAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfModelParameterAdapter.ps1')
    Assert-True ($guiSource -match 'Get-AtaraxiaModelRelativePath' -and $guiSource -notmatch '\[IO\.Path\]::GetRelativePath' -and $wpfAdapter -match '\$slider\.IsSnapToTickEnabled=' -and $wpfAdapter -notmatch '\$slider\.IsSnapToTick=') 'Model selection or slider setup uses APIs unavailable in Windows PowerShell 5.1/.NET Framework.'
}

Test-Case 'GUI model parameter editor state tracks loading dirty and save transitions' {
    . (Join-Path $projectRoot 'scripts/GuiModelParameterEditorState.ps1')
    $state=New-AtaraxiaModelParameterEditorState
    Assert-True (-not $state.initialized -and -not $state.dirty -and -not $state.loading -and $state.active_preset_id -eq '' -and $state.active_preset_origin -eq '') 'Model parameter editor state did not initialize cleanly.'
    $state=Set-AtaraxiaModelParameterEditorLoading $state $true
    Assert-True ($state.loading -and -not (Test-AtaraxiaModelParameterEditorChangeAllowed $state)) 'Model selector changes were not suppressed during programmatic loading.'
    $state=Set-AtaraxiaModelParameterEditorLoading $state $false
    Assert-True (Test-AtaraxiaModelParameterEditorChangeAllowed $state) 'Model selector changes remained suppressed after loading.'
    $state=Set-AtaraxiaModelParameterEditorPreset $state 'default' 'builtin';Assert-True ($state.active_preset_id -eq 'default' -and $state.active_preset_origin -eq 'builtin' -and -not (Test-AtaraxiaModelParameterEditorOverwriteAllowed $state)) 'Active built-in preset ownership was not tracked or still allows overwrite.'
    $state=Set-AtaraxiaModelParameterEditorPreset $state 'personal' 'user';Assert-True ((Test-AtaraxiaModelParameterEditorOverwriteAllowed $state) -and $state.active_preset_origin -eq 'user') 'A user preset did not allow overwrite after selection.'
    $state=Set-AtaraxiaModelParameterEditorDirty $state $true;$state=Set-AtaraxiaModelParameterEditorInitialized $state $true
    Assert-True ($state.dirty -and $state.initialized) 'Editor changes or initialization were not recorded.'
    $state=Set-AtaraxiaModelParameterEditorDirty $state $false
    Assert-True (-not $state.dirty -and $state.initialized) 'Successful save did not clear dirty state while retaining initialization.'
    $rejected=$false;try{$null=Set-AtaraxiaModelParameterEditorDirty $null $true}catch{$rejected=$true};Assert-True $rejected 'Model parameter editor state accepted a missing state object.'
}

Test-Case 'GUI model parameter callbacks retain state through PowerShell closures' {
    . (Join-Path $projectRoot 'scripts/GuiModelParameterEditorState.ps1');. (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1')
    $state=New-AtaraxiaModelParameterEditorState;$saveCalls=[pscustomobject]@{count=0}
    $editorState=$state;$canOverwrite=Test-AtaraxiaModelParameterEditorOverwriteAllowed $editorState;$save={if(-not $canOverwrite){return};$saveCalls.count++}.GetNewClosure()
    $handlers=New-AtaraxiaModelParameterEditorHandlers $state $save
    & $handlers.on_dirty
    Assert-True $state.dirty 'Dirty callback lost its editor state in the captured event scope.'
    & $handlers.on_save
    Assert-True ($saveCalls.count -eq 1) 'Save callback did not retain the editor state and save action.'
    $state=Set-AtaraxiaModelParameterEditorDirty $state $false
    & $handlers.on_save
    Assert-True ($saveCalls.count -eq 1) 'Save callback ran while the editor was clean.'
    $guiSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1')
    Assert-True ($guiSource -match 'New-AtaraxiaModelParameterEditorHandlers \$editorState \$onSaveAction' -and $guiSource -match '\$editorState=\$script:modelParameterEditorState' -and $guiSource -match '\$canOverwrite=Test-AtaraxiaModelParameterEditorOverwriteAllowed \$editorState' -and $guiSource -match '\$onSaveAction=\{if\(-not \$canOverwrite\)' -and $guiSource -notmatch '\$onDirty=\{[^\r\n]*\$script:modelParameterEditorState') 'GUI parameter callbacks must capture editor state and derived policy before creating a PowerShell closure.'
}

Test-Case 'GUI KoboldCpp launch plan resolves paths and delegates sidecar and argument policies' {
    . (Join-Path $projectRoot 'scripts/GuiApplication.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) 'ataraxia-gui-kobold-plan'
    $settings=[pscustomobject]@{paths=[pscustomobject]@{install_directory='runtime/kobold';executable='runtime/kobold/koboldcpp.exe';model_directory='models';model_file='local/model.gguf'};request_parameters=[pscustomobject]@{temperature=0.7}}
    $checked=[System.Collections.Generic.List[string]]::new();$exists={param($Path)$checked.Add($Path);return $true}.GetNewClosure()
    $effective={param($Settings)[pscustomobject]@{shared_parameters=$Settings.request_parameters}};$arguments={param($Effective,$ModelPath)@('--model',$ModelPath)}
    $plan=New-AtaraxiaGuiKoboldLaunchPlan $settings $root $exists $effective $arguments
    $expectedModel=[IO.Path]::GetFullPath((Join-Path (Join-Path $root 'models') 'local/model.gguf'))
    Assert-True ($plan.ready -and $plan.model_path -eq $expectedModel -and $plan.executable -eq [IO.Path]::GetFullPath((Join-Path $root 'runtime/kobold/koboldcpp.exe')) -and $plan.working_directory -eq [IO.Path]::GetFullPath((Join-Path $root 'runtime/kobold')) -and $plan.arguments.Count -eq 2 -and $plan.arguments[1] -eq $expectedModel -and $checked.Count -eq 2) 'GUI KoboldCpp launch plan did not resolve configured paths or delegate shared preset settings and arguments.'
    $settings.paths.model_file='';$missingModel=New-AtaraxiaGuiKoboldLaunchPlan $settings $root $exists $effective $arguments
    Assert-True (-not $missingModel.ready -and $missingModel.reason -eq 'model_required') 'GUI KoboldCpp launch plan did not report a missing model configuration.'
    $settings.paths.model_file='local/model.gguf';$modelOnlyMissing={param($Path)($Path -notlike '*model.gguf')};$missingModelFile=New-AtaraxiaGuiKoboldLaunchPlan $settings $root $modelOnlyMissing $effective $arguments
    Assert-True (-not $missingModelFile.ready -and $missingModelFile.reason -eq 'missing_model' -and $missingModelFile.model_path -eq $expectedModel) 'GUI KoboldCpp launch plan did not report the resolved missing model path.'
    $settings.paths.model_file='local/model.gguf';$missing={param($Path)$false};$missingExecutable=New-AtaraxiaGuiKoboldLaunchPlan $settings $root $missing $effective $arguments
    Assert-True (-not $missingExecutable.ready -and $missingExecutable.reason -eq 'missing_executable') 'GUI KoboldCpp launch plan did not report a missing executable before model validation.'
}

Test-Case 'GUI model parameters round-trip values and reject non-finite input' {
    . (Join-Path $projectRoot 'scripts/GuiModelParameters.ps1')
    $settings=Read-Json (Join-Path $projectRoot 'configs/koboldcpp-settings.json')
    $values=[ordered]@{context_size='16384';temperature='1.25';max_tokens='2048';stop=[string[]]@('END','STOP')}
    $null=Set-AtaraxiaModelParameterValues $settings $values
    $actual=Get-AtaraxiaModelParameterValues $settings
    Assert-True ($actual.context_size -eq 16384 -and $actual.temperature -eq 1.25 -and $actual.max_tokens -eq 2048 -and $actual.stop.Count -eq 2 -and $actual.stop[1] -eq 'STOP') 'GUI model parameters did not round-trip normalized numeric and string values.'
    foreach($bad in @('NaN','Infinity','-Infinity','2.01')){$rejected=$false;try{$null=Assert-AtaraxiaModelParameterValue 'temperature' $bad}catch{$rejected=$true};Assert-True $rejected "Invalid floating parameter was accepted: $bad"}
    $validInput=Get-AtaraxiaModelParameterInputResult 'temperature' '1.25';$invalidInput=Get-AtaraxiaModelParameterInputResult 'temperature' '1.255';Assert-True ($validInput.valid -and $validInput.value -eq 1.25 -and -not $invalidInput.valid -and -not [string]::IsNullOrWhiteSpace($invalidInput.error)) 'GUI model parameter input did not return normalized acceptance and validation feedback.'
    $rejected=$false;try{$null=Assert-AtaraxiaModelParameterValue 'stop' @('valid',4)}catch{$rejected=$true};Assert-True $rejected 'Non-text stop entries were accepted.'
    $rejected=$false;try{$null=Set-AtaraxiaModelParameterValues $settings ([ordered]@{unknown=1})}catch{$rejected=$true};Assert-True $rejected 'Unknown model parameters were silently accepted.'
    $guiSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1')
    Assert-True ($guiSource -notmatch '=;\.Add_Click|\{\.IsExpanded') 'Model parameter control builder contains invalid event wiring.'
}

Test-Case 'GUI model parameter persistence validates ports and stops after a failed store write' {
    . (Join-Path $projectRoot 'scripts/ModelParameterPresets.ps1');. (Join-Path $projectRoot 'scripts/GuiModelParameterApplication.ps1')
    $settings=[pscustomobject]@{request_parameters=[pscustomobject]@{temperature=0.7};user_preset_data=[pscustomobject]@{schema_version=1;active_preset_id='p';presets=@();overrides=@()}};$events=[System.Collections.Generic.List[string]]::new()
    $saveUser={param($Value)$events.Add('user')|Out-Null}.GetNewClosure();$saveShared={param($Value)$events.Add('shared')|Out-Null}.GetNewClosure()
    $saved=Save-AtaraxiaGuiModelParameterSettings $settings $saveUser $saveShared
    Assert-True ($saved -eq $settings -and ($events -join ',') -eq 'user,shared') 'GUI model settings were not persisted in user-preset then shared-settings order.'
    $events.Clear();$userFailureMessage='';$failedUser={param($Value)$events.Add('user')|Out-Null;throw 'user store failed'}.GetNewClosure()
    try{$null=Save-AtaraxiaGuiModelParameterSettings $settings $failedUser $saveShared}catch{$userFailureMessage=$_.Exception.Message}
    Assert-True ($userFailureMessage -match 'user store failed' -and ($events -join ',') -eq 'user') 'Shared settings were written after user-preset persistence failed or the failure detail was lost.'
    $events.Clear();$sharedFailureMessage='';$failedShared={param($Value)$events.Add('shared')|Out-Null;throw 'settings store failed'}.GetNewClosure()
    try{$null=Save-AtaraxiaGuiModelParameterSettings $settings $saveUser $failedShared}catch{$sharedFailureMessage=$_.Exception.Message}
    Assert-True ($sharedFailureMessage -match 'presets were saved' -and $sharedFailureMessage -match 'settings store failed' -and ($events -join ',') -eq 'user,shared,user') 'The GUI model settings operation lost partial-save context or did not persist its recovery journal after the second store failed.'
    Assert-True ($settings.user_preset_data.pending_shared_settings.request_parameters.temperature -eq 0.7) 'A failed shared-settings save did not leave a recoverable user-side journal.'
    $events.Clear();$invalidAdapterRejected=$false
    try{$null=Save-AtaraxiaGuiModelParameterSettings $settings $null $saveShared}catch{$invalidAdapterRejected=$true}
    Assert-True ($invalidAdapterRejected -and $events.Count -eq 0) 'Invalid persistence adapters were accepted or effects ran before adapter validation.'
    $events.Clear();$recovered=Resolve-AtaraxiaPendingSharedModelParameterSettings $settings $saveShared $saveUser
    Assert-True ($recovered.recovered -and $events -join ',' -eq 'shared,user' -and $null -eq $settings.user_preset_data.PSObject.Properties['pending_shared_settings']) 'A pending shared-settings journal was not replayed and cleared after successful persistence.'
    $null=Set-AtaraxiaPendingSharedModelParameterSettings $settings $saveUser;$failingRecovery={param($Value)$events.Add('shared-failed')|Out-Null;throw 'offline'}.GetNewClosure();$failedRecovery=$false
    try{$null=Resolve-AtaraxiaPendingSharedModelParameterSettings $settings $failingRecovery $saveUser}catch{$failedRecovery=$true}
    Assert-True ($failedRecovery -and $null -ne $settings.user_preset_data.PSObject.Properties['pending_shared_settings']) 'A failed recovery discarded its journal.'
}

Test-Case 'Generic conversation GUI supports reports and editing the last request' {
    $guiScript=Get-Content -LiteralPath (Join-Path (Join-Path $projectRoot 'scripts') 'Start-AtaraxiaGui.ps1') -Raw -Encoding UTF8
    $guiView=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/presentation/AtaraxiaWindow.xaml') -Raw -Encoding UTF8
    $guiSplash=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/presentation/AtaraxiaSplash.xaml') -Raw -Encoding UTF8
    $drawerAdapterPath=Join-Path $projectRoot 'scripts/adapters/WpfProjectDrawerAdapter.ps1';$drawerAdapter=if(Test-Path $drawerAdapterPath){Get-Content $drawerAdapterPath -Raw -Encoding UTF8}else{''}
    $parameterAdapterPath=Join-Path $projectRoot 'scripts/adapters/WpfModelParameterAdapter.ps1';$parameterAdapter=if(Test-Path $parameterAdapterPath){Get-Content $parameterAdapterPath -Raw -Encoding UTF8}else{''}
    $contextMenuAdapterPath=Join-Path $projectRoot 'scripts/adapters/WpfContextMenuAdapter.ps1';$contextMenuAdapter=if(Test-Path $contextMenuAdapterPath){Get-Content $contextMenuAdapterPath -Raw -Encoding UTF8}else{''}
    $inputLayoutPath=Join-Path $projectRoot 'scripts/GuiInputLayout.ps1';$inputLayout=if(Test-Path $inputLayoutPath){Get-Content $inputLayoutPath -Raw -Encoding UTF8}else{''}
    $wpfViewAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfGuiViewAdapter.ps1')
    $localizedPresentation=Get-Content -Raw (Join-Path $projectRoot 'scripts/GuiLocalizedPresentation.ps1')
    $processApplication=Get-Content -Raw (Join-Path $projectRoot 'scripts/GuiProcessApplication.ps1')
    $processAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/PowerShellGuiProcessAdapter.ps1')
    $navigationStateModel=Get-Content -Raw (Join-Path $projectRoot 'scripts/GuiNavigationState.ps1')
    $gui=$guiScript+"`n"+$guiView+"`n"+$guiSplash+"`n"+$drawerAdapter+"`n"+$parameterAdapter+"`n"+$contextMenuAdapter+"`n"+$inputLayout+"`n"+$wpfViewAdapter+"`n"+$localizedPresentation+"`n"+$processApplication+"`n"+$processAdapter+"`n"+$navigationStateModel
    $startProcessFunction=[regex]::Match($guiScript,'(?s)function Start-AtaraxiaProcess\s*\{.*?\n\}').Value
    $stopProcessFunction=[regex]::Match($guiScript,'(?s)function Stop-AtaraxiaRun\s*\{.*?\n\}').Value
    Assert-True ($startProcessFunction -match 'Start-AtaraxiaGuiChildProcess' -and $startProcessFunction -notmatch 'Start-Process' -and $stopProcessFunction -match 'Stop-AtaraxiaGuiChildProcess|Invoke-AtaraxiaGuiChildProcess' -and $stopProcessFunction -notmatch '\.Kill\(|\.WaitForExit|Start-Process') 'GUI composition root still starts, stops, or synchronously launches agent processes directly.'
    $refreshFunction=[regex]::Match($guiScript,'(?s)function Refresh-ProjectSessionTree\s*\{.*?\n\}').Value
    Assert-True ($guiScript -match 'Set-AtaraxiaWpfProjectDrawer' -and $refreshFunction -notmatch '\[Windows\.Controls\.' -and $drawerAdapter -match 'function Set-AtaraxiaWpfProjectDrawer' -and $drawerAdapter -match 'Register-AtaraxiaGuiViewAction') 'Project drawer composition still constructs WPF controls directly instead of delegating rendering to its adapter.'
    Assert-True ($contextMenuAdapter -match 'function Register-AtaraxiaWpfConversationQueryMenus' -and $contextMenuAdapter -match 'function New-AtaraxiaWpfConversationQueryMenuRegistrationCallback' -and $contextMenuAdapter -match 'function New-AtaraxiaWpfProjectSessionContextMenu' -and $contextMenuAdapter -match 'gui_copy_session_id' -and $guiScript -match 'New-AtaraxiaWpfConversationQueryMenuRegistrationCallback' -and $guiScript -notmatch 'OtherSession|guiSessionMenu|\[Windows\.Media\.VisualTreeHelper\]') 'Session and query context menus are not owned by their adapters or an obsolete toolbar menu remains.'
    $parameterBuilder=[regex]::Match($guiScript,'(?s)function Build-AtaraxiaModelParameterControls\s*\{.*?\n\}').Value
    Assert-True ($guiScript -match 'New-AtaraxiaWpfModelParameterControls' -and $parameterBuilder -notmatch '\[Windows\.Controls\.' -and $parameterAdapter -match 'function New-AtaraxiaWpfModelParameterControls' -and $parameterAdapter -match "'value_change'" -and $parameterAdapter -match "'lost_focus'") 'Model parameter composition still creates or wires WPF controls instead of delegating to its adapter.'
    try { [xml]$guiXaml=$guiView } catch { throw "GUI XAML is invalid: $($_.Exception.Message)" }
    $guiNamespaces=[System.Xml.XmlNamespaceManager]::new($guiXaml.NameTable);$guiNamespaces.AddNamespace('x','http://schemas.microsoft.com/winfx/2006/xaml')
    Assert-True ($guiScript -match '\[switch\]\$NoSplash' -and $guiScript -match 'New-AtaraxiaGuiStartupPlan' -and $guiScript -match '(?s)New-AtaraxiaGuiStartupRelaunchRequest.*?Start-AtaraxiaGuiChildProcess' -and $guiScript -notmatch 'Start-Process' -and $guiScript -match 'if\(\$guiStartupPlan\.show_splash\)\{\$script:splashWindow=Show-AtaraxiaStartupSplash\}' -and $gui -match 'Width="560" Height="315" WindowStartupLocation="CenterScreen" WindowStyle="None"' -and $gui -match 'assets/splash/ataraxia-project-cover\.png' -and $gui -match 'minimumSplashMilliseconds=1100' -and $gui -match 'Wait-AtaraxiaGuiViewDelay \$script:guiViewPort') 'Splash cover is not displayed briefly or startup options do not use the application model.'
    Assert-True ($gui -match 'Expander' -and $gui -match 'Conversation' -and $gui -match 'Update-AtaraxiaConversationUserQuery' -and $gui -match 'state\.json') 'Conversation reports or selected-query editing flow is missing.'
    Assert-True ($gui -match 'IsExpanded="\{Binding is_expanded, Mode=TwoWay\}"') 'Conversation report expansion state is not bound to the view model.'
    $animationAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfSmoothExpanderAdapter.ps1');Assert-True ($animationAdapter -match 'function Enable-AtaraxiaWpfSmoothExpander' -and $animationAdapter -match 'DoubleAnimation' -and $animationAdapter -match 'FindName\(''ExpandClip''' -and $animationAdapter -match 'Add_Expanded' -and $animationAdapter -match 'Add_Collapsed' -and $animationAdapter -match 'return ,\(' -and $gui -match 'Register-AtaraxiaWpfSmoothExpanders') 'WPF expander adapter does not animate clipped content, retain its empty registry object, or is not used by the GUI composition root.'
    Assert-True ($gui -match 'Path Data="\{Binding icon_geometry\}"' -and $gui -match 'StackPanel Orientation="Horizontal"') 'Role icon is not shown beside each report heading.'
    Assert-True ($gui -match 'TargetType="\{x:Type Button\}"' -and $gui -match 'TargetType="\{x:Type TextBox\}"' -and $gui -match 'TargetType="\{x:Type ComboBox\}"' -and $gui -match 'TargetType="\{x:Type Expander\}"' -and $gui -match 'TargetType="\{x:Type Slider\}"' -and $gui -match 'PART_ContentHost' -and $gui -match 'FocusVisualStyle" Value="\{x:Null\}') 'GUI controls still rely on default Windows chrome instead of custom vector templates.'
    Assert-True ($gui -match 'ThemeOptionTemplate.*Binding label' -and $gui -match '\$ThemeSelector\.ItemTemplate=\$window\.Resources\[''ThemeOptionTemplate''\]' -and $gui -notmatch '\$ThemeSelector\.DisplayMemberPath=''label''') 'Theme picker does not render the localized label from its option object.'
    Assert-True ($gui -match '<ToggleButton Grid.ColumnSpan="2" HorizontalAlignment="Stretch" Background="Transparent"( Foreground="\{DynamicResource PrimaryTextBrush\}")? IsChecked="\{Binding IsDropDownOpen') 'ComboBox clicks outside the arrow do not open the dropdown.'
    $parameterAdapterSource=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/adapters/WpfModelParameterAdapter.ps1') -Raw -Encoding UTF8
    Assert-True ($gui -match 'Grid x:Name="ComboBoxSelectionArea" Grid.Column="0"><ContentPresenter x:Name="ComboBoxSelection"' -and $gui -match 'Popup x:Name="PART_Popup" Grid.Column="0" Width="\{Binding ActualWidth, RelativeSource=\{RelativeSource TemplatedParent\}\}"' -and $gui -match 'Style TargetType="\{x:Type ToolTip\}".*DynamicResource SurfaceBrush.*DynamicResource PrimaryTextBrush.*DynamicResource ControlCornerRadius' -and $parameterAdapterSource -match 'parameter-seed-reset' -and $parameterAdapterSource -match 'Set-AtaraxiaWpfPathIcon \$diceIcon \$projectRoot ''dice''' -and $parameterAdapterSource -match '\$sender\.Tag\.Text=''-1''') 'ComboBox option lists should match the full collapsed control width, tooltips should use the themed template, and the seed automatic-value action must be present.'
    Assert-True ($gui -match '<CheckBox x:Name="ThinkingModeToggle"' -and $gui -match 'thinking_mode=\$ThinkingModeToggle' -and $gui -match 'Register-AtaraxiaGuiViewAction.*thinking_mode.*activate') 'Thinking mode setting is missing its localized WPF control or persisted click action.'
    $iconAssetAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1');Assert-True ($gui -match 'ExpanderChevronRightGeometry' -and $gui -match 'ExpanderChevronDownGeometry' -and $gui -notmatch 'RotateTransform Angle="90" CenterX="6" CenterY="10"' -and $iconAssetAdapter -match '\$Icon\.Width=16;\$Icon\.Height=16' -and $gui -match 'Set-AtaraxiaWpfPathIcon \$iconPath' -and $gui -match 'if\(\$iconButton\[0\] -ne ''NewProject''\)\{\$iconControl\.Padding=\[Windows\.Thickness\]::new\(3\)\}') 'Expander chevrons or toolbar SVG icons are misaligned or clipped.'
    Assert-True ($gui -match 'IconButtonHover' -and $gui -match 'MouseOver' -and $gui -notmatch 'ProjectGroupExpander' -and $gui -match 'gui_no_projects' -and $gui -match 'gui_projects') 'Icon hover feedback is missing or the project group can still be collapsed.'
    Assert-True ($gui -notmatch 'Text="Ataraxia"|ProjectManagerTitle|ToggleDrawer' -and $gui -match 'Title=""' -and $gui -match 'ataraxia-app-icon\.png' -and $gui -notmatch 'Content=\$\(Get-AppText ''gui_active_project''\)|Content=if\(\$projectName -ieq \$active\)\{Get-AppText ''gui_active_project''') 'GUI still shows the brand label, drawer toggle, or window title, or is missing its app icon.'
    Assert-True ($drawerAdapter -match 'Register-AtaraxiaGuiViewAction \$Port \$projectExpandTarget ''expanded_change''' -and $drawerAdapter -match 'Register-AtaraxiaGuiViewAction \$Port \$newSessionTarget ''activate''' -and $drawerAdapter -match 'Register-AtaraxiaGuiViewAction \$Port \$target ''activate''' -and $drawerAdapter -match 'recent-session:' -and $drawerAdapter -notmatch 'project-select:|gui_use_project' -and $drawerAdapter -notmatch '\$projectText\.Add_Click|\$choose\.Add_Click|\$newSession\.Add_Click|\$button\.Add_Click' -and $gui -notmatch 'recent_sessions_header|RecentSessionsHeaderButton') 'Project or recent-session Expander actions do not use the shared disclosure controls or retain a project use button.'
    Assert-True ($drawerAdapter -match 'Register-AtaraxiaGuiViewAction \$Port \$projectExpandTarget ''expanded_change''' -and $drawerAdapter -match '\$ExpandedState\[\$projectForExpand\].*\$expanded' -and $guiScript -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''recent_sessions_group'' ''expanded_change''' -and $drawerAdapter -notmatch '\$node\.Add_Expanded|\$node\.Add_Collapsed|\$RecentSessionsExpander\.Add_Expanded|\$RecentSessionsExpander\.Add_Collapsed') 'Expander state is not stored through the framework-neutral view port.'
    Assert-True ($gui -match 'RecentSessionsExpander' -and $gui -match 'RecentSessionsPanel' -and $gui -notmatch '\$ProjectTreePanel\.Children\.Add\(\$recentNode\)' -and $gui -match 'Background="\{DynamicResource AppBackgroundBrush\}" VerticalScrollBarVisibility="Auto" Padding="10"' -and $gui -match 'ConversationBubble.*Value="Transparent".*Value="\{DynamicResource PanelBrush\}"') 'Recent sessions are not a sibling group or conversation surfaces do not use transparent and tinted backgrounds.'
    $projectGroupNode=$guiXaml.SelectSingleNode("//*[@x:Name='ProjectGroup']",$guiNamespaces);$recentGroupNode=$guiXaml.SelectSingleNode("//*[@x:Name='RecentSessionsExpander']",$guiNamespaces)
    Assert-True ($null -eq $guiXaml.SelectSingleNode("//*[@x:Name='ProjectGroupExpander']",$guiNamespaces) -and $null -ne $projectGroupNode -and $null -ne $recentGroupNode -and [object]::ReferenceEquals($projectGroupNode.ParentNode,$recentGroupNode.ParentNode)) 'The project group still has an outer Expander or recent sessions are not its sibling.'
    Assert-True ($gui -match 'project_group_title=@\(''Text'',''labels\.project_group''\)' -and $gui -notmatch '\$ProjectGroupExpander\.(Text|Header)\s*=' -and $guiXaml.SelectSingleNode("//*[@x:Name='GoalLabel']",$guiNamespaces) -eq $null -and $gui -notmatch '\$GoalLabel\.') 'Project header localization targets a nonexistent property or the removed request label has returned.'
    foreach($controlName in @('ProjectGroupTitle','NewProject','ProjectTreePanel')){Assert-True ($null -ne $guiXaml.SelectSingleNode("//*[@x:Name='"+$controlName+"']",$guiNamespaces) -and $null -ne $guiXaml.SelectSingleNode("//*[@x:Name='"+$controlName+"']",$guiNamespaces).SelectSingleNode('ancestor::*[@x:Name="ProjectGroup"]',$guiNamespaces)) "Non-collapsible project group does not contain $controlName."}
    Assert-True ($null -eq $guiXaml.SelectSingleNode("//*[@x:Name='ProjectPromptButton' or @x:Name='SessionPromptButton']",$guiNamespaces)) 'Common-prompt toolbar buttons remain outside their project and session context menus.'
    $drawerScrollNodes=@($guiXaml.SelectNodes("//*[@x:Name='ProjectDrawer']/*[local-name()='ScrollViewer']",$guiNamespaces));$projectTreeScroll=$guiXaml.SelectSingleNode("//*[@x:Name='ProjectTreeScroll']",$guiNamespaces);$recentNestedScroll=$guiXaml.SelectSingleNode("//*[@x:Name='RecentSessionsExpander']/*[local-name()='ScrollViewer']",$guiNamespaces)
    Assert-True ($drawerScrollNodes.Count -eq 1 -and $null -eq $projectTreeScroll -and $null -eq $recentNestedScroll -and $null -ne $guiXaml.SelectSingleNode("//*[@x:Name='ProjectTreePanel']/parent::*[local-name()='StackPanel']",$guiNamespaces) -and $null -ne $guiXaml.SelectSingleNode("//*[@x:Name='RecentSessionsExpander']/*[local-name()='StackPanel']",$guiNamespaces) -and $null -ne $guiXaml.SelectSingleNode("//*[@x:Name='RecentSessionsPanel']",$guiNamespaces)) 'Project and recent-session lists are not scrolled by the single ScrollViewer directly inside the drawer.'
    $iconHoverStyle=[regex]::Match($gui,'(?s)<Style x:Key="IconButtonHover".*?</Style>').Value
    Assert-True ($iconHoverStyle -match 'IsMouseOver" Value="True"><Setter TargetName="Chrome" Property="Background" Value="\{DynamicResource IconHoverBrush\}"' -and $iconHoverStyle -match 'AccentIconHoverBrush' -and $iconHoverStyle -notmatch 'IsMouseOver" Value="True"><Setter TargetName="HoverTint"') 'Icon hover does not use the precomputed shared theme colors for normal and accent icons.'
    $svgModel=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/GuiConversationModel.ps1') -Raw -Encoding UTF8
    Assert-True ($svgModel -notmatch 'assets/role-icons' -and $svgModel -notmatch 'Test-Path|ReadAllText|Get-ChildItem' -and $svgModel -match 'ConvertFrom-AtaraxiaSvgGeometry') 'Conversation model performs asset I/O instead of accepting prepared geometry.'
    foreach($iconName in @('new-project','project-prompt-button','rename-session','session-prompt-button','new-session','settings','browse-config','browse-task','browse-workspace','refresh-models','refresh','scroll-to-latest','create-task','edit-last','send','stop','menu','more','kobold-start','kobold-stop','chevron-right','chevron-down','save','save-as','trash','checkbox-checked','checkbox-unchecked')){Assert-True (Test-Path -LiteralPath (Join-Path $projectRoot ('assets/ui-icons/'+$iconName+'.svg')) -PathType Leaf) "Missing GUI SVG icon: $iconName"}
    foreach($iconName in @('stop','kobold-stop')){$stopSvg=[xml][IO.File]::ReadAllText((Join-Path $projectRoot ('assets/ui-icons/'+$iconName+'.svg')));$filledSquare=$stopSvg.SelectSingleNode("//*[local-name()='rect' and @fill='currentColor']");Assert-True ($null -ne $filledSquare -and [double]$filledSquare.GetAttribute('width') -eq [double]$filledSquare.GetAttribute('height')) "Stop SVG '$iconName' does not fill a square area with currentColor."}
    $iconAssetAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1');Assert-True ($iconAssetAdapter -match 'fill=''currentColor''[\s\S]*?Set-AtaraxiaWpfPathFillForeground' -and $iconAssetAdapter -match 'function Set-AtaraxiaWpfPathFillForeground[\s\S]*?FillProperty' -and $gui -match 'Set-AtaraxiaWpfPathIcon \$icon \$projectRoot \$\(if\(\$Stop\)\{''stop''\}else\{''send''\}\)') 'Filled SVG icon semantics are not carried into WPF rendering for the stop action.'
    Assert-True ($gui -match '<Style TargetType="\{x:Type CheckBox\}"' -and $gui -match 'x:Name="ThinkingModeGlyph"' -and $gui -match 'CheckboxCheckedGeometry' -and $gui -match 'CheckboxUncheckedGeometry') 'Thinking mode checkbox still relies on the platform default visual instead of SVG state icons.'
    $iconButtons=@($guiXaml.SelectNodes('//*[local-name()="Button"][.//*[local-name()="Path"]]'))
    foreach($button in $iconButtons){$name=$button.GetAttribute('Name','http://schemas.microsoft.com/winfx/2006/xaml');Assert-True (($button.HasAttribute('ToolTip') -or $name -eq 'NewProject') -and $button.HasAttribute('AutomationProperties.Name')) "Icon button '$name' lacks a tooltip or accessibility name."}
    foreach($button in $guiXaml.SelectNodes('//*[local-name()="Button"][@ToolTip]')){Assert-True $button.HasAttribute('AutomationProperties.Name') "Tooltip button '$($button.GetAttribute('Name','http://schemas.microsoft.com/winfx/2006/xaml'))' lacks an accessibility name."}
    $iconToggles=@($guiXaml.SelectNodes('//*[local-name()="ToggleButton"][.//*[local-name()="Path"]]'))
    foreach($toggle in $iconToggles){Assert-True ($toggle.HasAttribute('ToolTip') -and $toggle.HasAttribute('AutomationProperties.Name')) 'Icon toggle button lacks a tooltip or accessibility name.'}
    foreach($buttonName in @('SaveParameterPreset','SaveAsParameterPreset','RenameParameterPreset','ReloadParameterPreset','DeleteParameterPreset')){$button=$guiXaml.SelectSingleNode("//*[@x:Name='$buttonName']",$guiNamespaces);Assert-True ($null -ne $button -and $null -ne $button.SelectSingleNode("*[local-name()='Path']") -and -not $button.HasAttribute('Content')) "Preset action $buttonName is not an icon-only button."}
    Assert-True ($gui -match "@\('SaveParameterPreset','save'\)" -and $gui -match "@\('SaveAsParameterPreset','save-as'\)" -and $gui -match "@\('RenameParameterPreset','rename-session'\)" -and $gui -match "@\('ReloadParameterPreset','refresh'\)" -and $gui -match "@\('DeleteParameterPreset','trash'\)") 'Preset management icons are not wired to the shared SVG icon adapter.'
    $iconAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1');$wpfDialogSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfDialogAdapter.ps1')
    $otherSessionButton=$guiXaml.SelectSingleNode("//*[@x:Name='OtherSession']",$guiNamespaces)
    Assert-True ($null -eq $otherSessionButton -and $guiScript -notmatch 'OtherSession|other_session|guiSessionMenu') 'The additional session actions button and its toolbar menu are still present.'
    Assert-True ($iconAdapter -match 'function Set-AtaraxiaWpfAutomationName' -and $iconButtons.Count -gt 0 -and $null -eq $otherSessionButton) 'Static icon buttons do not use the shared accessible-name adapter or the removed additional-session icon remains.'
    Assert-True ($parameterAdapter -match 'Set-AtaraxiaWpfAutomationName \$button' -and $drawerAdapter -match 'Set-AtaraxiaWpfAutomationName \$(choose|newSession)' -and $wpfDialogSource -match 'Button x:Name="DialogClose".*AutomationProperties.Name=' -and $wpfDialogSource -match 'Set-AtaraxiaWpfAutomationName \$(up|row)') 'Dynamically generated parameter, drawer, or path-dialog icons do not receive accessible names.'
    Assert-True ($gui -match 'Invoke-Agent\.ps1' -and $gui -match "'-Step','-1'") 'GUI does not run the generic workflow to completion.'
Assert-True ($gui -match 'ProjectDrawer' -and $gui -notmatch 'ProjectSelector|SwitchProject' -and $gui -match 'NewProject' -and $gui -notmatch 'x:Name="RenameProject"' -and $drawerAdapter -match '\$renameItem\.Header=& \$GetText ''gui_rename_project''' -and $drawerAdapter -match "'rename_project'" -and $drawerAdapter -match '\$deleteItem\.Header=& \$GetText ''gui_delete_project''' -and $drawerAdapter -match "'delete_project'" -and $guiScript -match 'Remove-AtaraxiaGuiProjectFromDrawer \(\[string\]\$Value\)') 'Project context menu does not offer localized rename and delete project actions.'
    $localeJa=Read-Json (Join-Path $projectRoot 'locales/ja.json');$localeEn=Read-Json (Join-Path $projectRoot 'locales/en.json');$dialogAdapterSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfDialogAdapter.ps1')
    Assert-True ($localeJa.gui_delete_session -eq 'セッションを削除' -and $localeEn.gui_delete_session -eq 'Delete session' -and $localeJa.gui_new_project -eq '新しいプロジェクト' -and $localeEn.gui_new_project -eq 'New project' -and $localeJa.gui_project_name_hint -eq 'プロジェクトの名前' -and $localeJa.gui_request_hint -eq '入力してください' -and $gui -match 'AutomationProperties\.Name' -and $dialogAdapterSource -match 'AutomationProperties.*Name' -and $guiScript -match "Show-ProjectNameDialog \(Get-AppText 'gui_new_project'\) '' \(Get-AppText 'gui_project_name_hint'\)") 'Session deletion label, project-name input hint, or accessible TextBox guidance is incomplete.'
    Assert-True ($gui -notmatch 'x:Name="(CreateTask|EditLast)"' -and $guiScript -notmatch '\$(CreateTask|EditLast)|''(create_task|edit_last)''' -and $localizedPresentation -notmatch 'new_task|edit_last|gui_new_task|gui_edit_last_query' -and $guiScript -match 'labels\.session_name' -and $guiScript -match 'labels\.request_hint') 'Session terminology is mixed with retired task/edit-last controls or the request input hint is incorrect.'
    $tooltipMap=([regex]::Match($localizedPresentation,'(?s)\$tooltipKeys=@\{(?<map>.*?)\}')).Groups['map'].Value
    Assert-True ($gui -match 'x:Name="NewProject"[^>]*HorizontalAlignment="Stretch"[^>]*HorizontalContentAlignment="Left"' -and $gui -notmatch 'x:Name="NewProject"[^>]*ToolTip=' -and $tooltipMap -notmatch 'new_project' -and $guiScript -notmatch '\$NewProject\.ToolTip') 'The labeled new-project row is not full-width and left-aligned or still has a redundant tooltip.'
    $queryMenuWiring=([regex]::Match($guiScript,'(?s)function Wire-AtaraxiaRequestCopyMenus\s*\{.*?\n\}')).Value
    $conversationRefresh=([regex]::Match($guiScript,'(?s)function Refresh-AtaraxiaConversation\s*\{.*?\n\}')).Value
    Assert-True ($conversationRefresh -match '\$conversationData\s*=\s*Get-AtaraxiaConversation' -and $conversationRefresh -match 'ConvertTo-AtaraxiaConversationView \$conversationData' -and $queryMenuWiring -match 'New-AtaraxiaWpfConversationQueryMenuRegistrationCallback \$Conversation') 'Conversation data shadows the WPF ItemsControl through PowerShell variable name resolution.'
    Assert-True ($contextMenuAdapter -match 'Register-AtaraxiaWpfConversationQueryMenus' -and $contextMenuAdapter -match "'copy_query'" -and $contextMenuAdapter -match "'edit_query'" -and $contextMenuAdapter -match 'New-AtaraxiaWpfConversationQueryMenuRegistrationCallback' -and $contextMenuAdapter -match '\$capturedConversation=\$Conversation;\$capturedPort=\$Port' -and $guiScript -match 'Update-AtaraxiaConversationUserQuery' -and $guiScript -match 'Show-AtaraxiaMultilineDialog' -and $queryMenuWiring -match 'New-AtaraxiaWpfConversationQueryMenuRegistrationCallback' -and $queryMenuWiring -match 'Report-AtaraxiaGuiError') 'User-query actions are missing or asynchronous menu registration errors can escape the GUI dispatcher.'
    Assert-True ($gui -match 'ProjectTreePanel' -and $guiScript -match 'Refresh-ProjectSessionTree' -and $drawerAdapter -match '\[Windows\.Controls\.Expander\]::new\(\)' -and $drawerAdapter -match '\$node\.Content=\$sessionList' -and $drawerAdapter -match 'expanded_change' -and $guiScript -match 'Select-AtaraxiaDrawerSession' -and $guiScript -notmatch 'Select-AtaraxiaDrawerProject') 'Project rows do not share the Expander control or selection remains available at project level.'
    Assert-True ($drawerAdapter -match '\$newSessionTarget' -and $drawerAdapter -match "'new_session'" -and $guiScript -match 'Begin-AtaraxiaNewSessionScreen \(\[string\]\$Value\)' -and $drawerAdapter -match 'gui_new_session') 'Project rows do not offer an icon action to open a new session for that project.'
    Assert-True ($gui -match 'function Begin-AtaraxiaNewSessionScreen' -and $gui -match 'function Materialize-AtaraxiaPendingSession' -and $gui -match 'pending_session_project' -and $gui -match 'IsNullOrWhiteSpace\(\$Goal\.Text\)') 'A new session is created before the user submits a non-empty first request.'
    Assert-True ($gui -match 'Stop-AtaraxiaRun' -and $gui -notmatch 'StopTask' -and $gui -match 'Get-AppText.+gui_stop') 'Run button does not switch to a stop-and-restore action.'
    Assert-True ($guiScript -notmatch 'SessionSelector|\$NewSession' -and $guiView -notmatch 'x:Name="SessionSelector"|x:Name="NewSession"' -and $gui -match 'New-AtaraxiaGuiSession' -and $gui -match 'function Invoke-AtaraxiaGuiSessionRename' -and $gui -match 'Rename-AtaraxiaGuiSession \(New-AtaraxiaGuiProjectSessionAdapters\)') 'Top-right session selection or creation controls remain wired in the GUI.'
    Assert-True ($contextMenuAdapter -match "\('copy_session_id','gui_copy_session_id','copy_session_id'\)" -and $guiScript -match "'copy_session_id'\s*\{[^}]*Set-AtaraxiaGuiClipboardText" -and $guiScript -notmatch 'copy_session_id_menu') 'Session ID copy action is missing from the per-session context menu or bypasses the clipboard port.'
    $drawerRefreshFunction=([regex]::Match($guiScript,'(?s)function Refresh-ProjectSessionTree\s*\{.*?\n\}')).Value
    Assert-True ($drawerRefreshFunction -match '\$drawerViewPort\s*=\s*\$script:guiViewPort' -and $drawerRefreshFunction -match '\x27copy_session_id\x27\s*\{Set-AtaraxiaGuiClipboardText \$drawerViewPort' -and $drawerRefreshFunction -notmatch '\x27copy_session_id\x27\s*\{Set-AtaraxiaGuiClipboardText \$script:guiViewPort') 'Project drawer callback does not capture the configured clipboard port in its closure.'
    Assert-True ($gui -match 'Invoke-AtaraxiaGuiProcessPoll' -and $gui -match "gui_running_role" -and $gui -match 'poll\.presentation\.role') 'GUI does not display the currently running role through the application model.'
    $guiApplication=Get-Content -Raw (Join-Path $projectRoot 'scripts/GuiApplication.ps1')
    Assert-True ($guiApplication -match 'Resolve-AtaraxiaGuiSessionTaskPath' -and $guiApplication -match 'Get-AtaraxiaGuiProcessUpdate' -and $guiApplication -notmatch 'Windows\.(Controls|Media|Visibility)') 'GUI application logic is coupled to WPF instead of being independently testable.'
    Assert-True ($gui -match 'ThemeSelector' -and $gui -match 'Apply-AtaraxiaTheme' -and $gui -match 'Get-AtaraxiaWindowsSystemTheme') 'GUI does not provide system, light, and dark theme selection.'
    $reloadPreset=([regex]::Match($gui,'(?s)function Reload-AtaraxiaCurrentModelParameterPreset\s*\{.*?\n\}')).Value
    Assert-True ($gui -match 'ReloadParameterPreset' -and $gui -match "'reload_parameter_preset' 'activate'" -and $reloadPreset -match 'Build-AtaraxiaModelParameterControls' -and $reloadPreset -match 'Set-AtaraxiaModelParameterEditorDirty[^\r\n]*\$false' -and $reloadPreset -notmatch 'Save-AtaraxiaModelParameters') 'Preset reload does not discard dirty values and restore the selected preset without saving them.'
    $themeAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfThemeAdapter.ps1');$captionAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfWindowCaptionAdapter.ps1');$guiComposition=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1');$captionSetupFunction=([regex]::Match($guiComposition,'(?s)function Apply-AtaraxiaTheme\([^)]*\)\s*\{.*?\n\}')).Value;$contentReadyAction=([regex]::Match($guiComposition,'(?s)Register-AtaraxiaGuiViewAction \$script:guiViewPort ''main_window'' ''content_ready''.*?(?=\r?\n)')).Value;$preShowInitialization=([regex]::Match($guiComposition,'(?s)Load-AtaraxiaThemePreference.*?Refresh-ProjectSessionTree.*?\$null=\$window\.ShowDialog\(\)')).Value;Assert-True ($themeAdapter -match 'Set-AtaraxiaWpfThemeResources' -and $themeAdapter -notmatch 'Windows\.(Media|Controls)' -and $captionAdapter -match 'DwmSetWindowAttribute' -and $captionAdapter -match '\.EnsureHandle\(\)' -and $guiComposition -match 'Set-AtaraxiaWpfThemeResources \$window\.Resources' -and $captionSetupFunction -match 'Set-AtaraxiaWpfWindowCaptionTheme' -and $preShowInitialization.Length -gt 0 -and $contentReadyAction -notmatch 'Set-AtaraxiaWpfWindowCaptionTheme' -and $guiComposition -match 'Get-AtaraxiaThemePalette \$script:guiThemeDefinitions' -and $guiComposition -match 'configs/gui-themes\.json' -and $guiComposition -notmatch '\$keys=@\{app_background=') 'The theme caption is not created and configured before the main window is shown.'
    Assert-True ($gui -match 'KoboldToggle' -and $gui -match 'KoboldStatusDot' -and $gui -match 'Start-KoboldCppFromGui' -and $gui -match 'Stop-KoboldCppFromGui' -and $gui -match 'Get-KoboldCppLaunchArguments' -and $gui -match '#2E7D32' -and $gui -match '#D99100' -and $gui -match '#C62828') 'GUI does not launch/stop KoboldCpp or use semantic colors for its API connection state.'
    Assert-True ($gui -match 'Start-KoboldCppAcquisitionIfMissing' -and $gui -match 'Test-AtaraxiaStoreFile \$executable \$script:guiJsonFileStore' -and $gui -match 'Initialize-KoboldCpp\.ps1' -and $gui -match 'RedirectStandardOutput' -and $gui -match 'Complete-KoboldCppAcquisitionIfFinished') 'GUI does not acquire a missing KoboldCpp executable asynchronously through the separate initializer.'
    $modelFileAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/ModelFileSystemAdapter.ps1');Assert-True ($gui -match 'ModelFileSelector' -and $gui -match 'Get-AtaraxiaAvailableModels' -and $gui -match 'Save-AtaraxiaSelectedModel' -and $gui -match 'Get-KoboldCppEffectiveSettings' -and $gui -match 'Save-KoboldCppSettings' -and $gui -match 'Get-AtaraxiaModelFiles \$directory \$dependencies' -and $gui -notmatch "-Filter '\*\.gguf' -Recurse" -and $gui -notmatch 'Get-KoboldCppModelSettings|ChangeExtension\(\$ModelPath' -and $gui -match 'Save-AtaraxiaModelParameterPresetAs' -and $gui -match 'Rename-AtaraxiaCurrentModelParameterPreset' -and $gui -match 'Remove-AtaraxiaCurrentModelParameterPreset' -and $modelFileAdapter -match 'function Get-AtaraxiaModelFiles' -and $modelFileAdapter -match 'ReparsePoint' -and $gui -match 'Set-AtaraxiaModelParameterEditorLoading.*\$true;try\{Refresh-AtaraxiaModelSelector\}') 'GUI does not discover local GGUF files through the injectable adapter or manage shared parameter presets without sidecar settings.'
    Assert-True ($gui -match 'Get-AtaraxiaModelParameterPresetCapabilities' -and $gui -match "'save_parameter_preset_enabled'" -and $gui -match "'delete_parameter_preset_enabled'" -and $gui -match 'Test-AtaraxiaModelParameterEditorOverwriteAllowed') 'The GUI does not disable built-in preset overwrite/delete or guard automatic save paths.'
    Assert-True ($gui -match 'Resolve-AtaraxiaGuiKoboldToggleAction' -and $gui -match 'Toggle-KoboldCppFromGui' -and $gui -notmatch 'KoboldRestart|Restart-KoboldCppFromGui') 'GUI does not use one state-dependent KoboldCpp start/stop action.'
    Assert-True ($parameterAdapter -match 'Register-AtaraxiaGuiViewAction \$Port \$sliderTarget ''value_change''' -and $parameterAdapter -match 'Register-AtaraxiaGuiViewAction \$Port \$inputTarget ''text_change''' -and $parameterAdapter -match 'Register-AtaraxiaGuiViewAction \$Port \$inputTarget ''lost_focus''' -and $parameterAdapter -match '\$GetInputResult' -and $parameterAdapter -match '\$GetStepValue' -and $guiScript -match '\$getInputResult=\$\{function:Get-AtaraxiaModelParameterInputResult\}' -and $parameterAdapter -notmatch '\$slider\.Add_ValueChanged|\$input\.Add_TextChanged|\$input\.Add_LostFocus|\$sender\.TagData\.(min|max|step)') 'Dynamic model parameter events or validation rules bypass the view port and model contract.'
    Assert-True ($gui -notmatch 'x:Name="SessionSelector"|x:Name="NewSession"' -and $drawerAdapter -match '\$SetIcon \$newSessionIcon ''new-session''' -and $drawerAdapter -match "gui_new_session") 'Top-right session controls remain or project drawer lacks its new-session icon action.'
    $newSessionButton=[regex]::Match($gui,'(?s)<Button x:Name="NewSession".*?</Button>').Value;$sendButton=[regex]::Match($gui,'(?s)<Button x:Name="RunTask".*?</Button>').Value
    $dialogs=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/adapters/WpfDialogAdapter.ps1') -Raw -Encoding UTF8
    $iconAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1');Assert-True ($iconAdapter -match 'function Set-AtaraxiaWpfPathForeground' -and $drawerAdapter -match '\$SetIcon \$newSessionIcon ''new-session''' -and $drawerAdapter -match '\$newSessionIcon\.SetResourceReference\(\[Windows\.Shapes\.Shape\]::StrokeProperty,''IconBrush''\)' -and $iconAdapter -match 'SetBinding\(\[Windows\.Shapes\.Shape\]::StrokeProperty,\$binding\)' -and $iconAdapter -match 'RelativeSourceMode\]::FindAncestor' -and $iconAdapter -match '\.AncestorType=\[Windows\.Controls\.Primitives\.ButtonBase\]' -and $newSessionButton -notmatch 'Background="\{DynamicResource AccentBrush\}"|Foreground="\{DynamicResource AccentTextBrush\}"' -and $sendButton -match 'Background="\{DynamicResource IconBrush\}"' -and $sendButton -notmatch 'Background="\{DynamicResource AccentBrush\}"' -and $dialogs -match '\$parts\.close_icon\.SetBinding\(\[Windows\.Shapes\.Shape\]::StrokeProperty,\$closeIconStroke\)') 'Non-send icons do not follow button foreground on transparent backgrounds, or the send action is not monochrome.'
    foreach($control in @('SettingsToggle','BrowseConfig','BrowseTask','BrowseWorkspace','RunTask','KoboldToggle','RefreshModels')){Assert-True ($gui -match ('x:Name="'+$control+'"[^>]*ToolTip=') -or $gui -match ('\$'+$control+'\.ToolTip=Get-AppText')) "Icon action $control has no tooltip."}
    Assert-True ($gui -match 'function Set-RunTaskIcon' -and $gui -match 'function Set-KoboldToggleIcon' -and $gui -match 'DynamicResource IconBrush') 'Action icons do not reflect state and theme colors.'
    Assert-True ($gui -match 'x:Name="ConversationScrollViewer"' -and $gui -match 'x:Name="ScrollToLatest"[^>]*Visibility="Collapsed"' -and $gui -match 'Update-AtaraxiaScrollToLatestButton' -and $gui -match 'Invoke-AtaraxiaGuiViewOperation \$script:guiViewPort scroll_to_end ''conversation_scroll''') 'The conversation does not provide a conditional jump-to-latest control through the view port.'
    Assert-True ($gui -match 'gui_copy_request' -and $gui -match 'Register-AtaraxiaWpfConversationQueryMenus' -and $gui -match 'copy_query' -and $gui -match 'edit_query' -and $gui -match 'Set-AtaraxiaGuiClipboardText' -and $gui -match 'Update-AtaraxiaConversationUserQuery' -and $gui -notmatch '\$menuItem\.Add_Click') 'User-query copy/edit menu bypasses the view port or is missing.'
    Assert-True ($contextMenuAdapter -match 'project-session-menu:' -and $contextMenuAdapter -match 'edit_prompt' -and $contextMenuAdapter -match 'copy_session_id' -and $drawerAdapter -match 'project-prompt:' -and $drawerAdapter -match 'edit_project_prompt' -and $gui -notmatch '\$script:(RenameSessionMenuItem|SessionPromptMenuItem|CopySessionIdMenuItem)\.Add_Click') 'Project and session context-menu actions are missing or bypass the GUI view port.'
    Assert-True ($gui -match 'x:Name="ConversationHeading"[^>]*IsReadOnly="True"' -and $gui -match 'x:Name="ConversationBody"[^>]*IsReadOnly="True"') 'Conversation headings and bodies are not selectable text.'
    $conversationTemplate=$guiXaml.SelectSingleNode("//*[@x:Name='Conversation']/*[local-name()='ItemsControl.ItemTemplate']/*[local-name()='DataTemplate']",$guiNamespaces)
    Assert-True ($null -ne $conversationTemplate.SelectSingleNode(".//*[@x:Name='UserConversationBody']",$guiNamespaces) -and $null -eq $conversationTemplate.SelectSingleNode(".//*[@x:Name='UserConversationHeading']",$guiNamespaces) -and $null -ne $conversationTemplate.SelectSingleNode(".//*[@x:Name='ReportExpander']",$guiNamespaces) -and $null -ne $conversationTemplate.SelectSingleNode(".//*[local-name()='DataTrigger'][@Value='user']/*[local-name()='Setter'][@TargetName='UserContent'][@Property='Visibility'][@Value='Visible']",$guiNamespaces) -and $null -ne $conversationTemplate.SelectSingleNode(".//*[local-name()='DataTrigger'][@Value='user']/*[local-name()='Setter'][@TargetName='ReportExpander'][@Property='Visibility'][@Value='Collapsed']",$guiNamespaces)) 'User queries still have a label or foldout, or report foldouts were removed.'
    $conversationModel=Get-Content -Raw (Join-Path $projectRoot 'scripts/GuiConversationModel.ps1')
    Assert-True ($conversationModel -match "kind='user'" -and $conversationModel -notmatch "heading='You'") 'Conversation projection still adds a visible user label.'
    Assert-True ($gui -match 'ConversationBubble' -and $gui -match 'HorizontalAlignment" Value="Right"' -and $gui -match 'HorizontalAlignment" Value="Left"' -and $gui -match 'CornerRadius="7" BorderThickness="0"') 'Requests and reports are not shown in a minimal left/right chat layout.'
    Assert-True ($gui -match 'x:Name="SettingsPanel"[^>]*Visibility="Collapsed"' -and $gui -match 'x:Name="SettingsToggle"' -and $gui -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''settings_toggle'' ''activate''' -and $gui -match 'x:Name="SettingsScrollViewer" VerticalScrollBarVisibility="Auto"' -and $gui -match 'x:Name="SettingsGeneralTitle"' -and $gui -match 'x:Name="SettingsModelTitle"' -and $gui -match 'gui_task_settings' -and $gui -notmatch '<Expander x:Name="(TaskSettingsExpander|ParametersExpander)') 'Settings are not shown together in a scrollable dedicated screen.'
        Assert-True ($guiScript -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''settings_toggle'' ''activate''' -and $guiScript -match 'Initialize-AtaraxiaModelParameterEditor' -and $guiScript -match 'Set-AtaraxiaModelParameterEditorInitialized \$script:modelParameterEditorState \$true' -and $guiScript -match 'Refresh-AtaraxiaModelSelector' -and $guiScript -notmatch 'Invoke-AtaraxiaGuiSettingsInitialization') 'Settings event does not initialize parameters directly and refresh the model selector independently.'
    $settingsPanelNode=$guiXaml.SelectSingleNode("//*[@x:Name='SettingsPanel']",$guiNamespaces);$mainContentNode=$guiXaml.SelectSingleNode("//*[@x:Name='MainContent']",$guiNamespaces)
    Assert-True ($null -ne $settingsPanelNode -and $null -ne $mainContentNode -and [object]::ReferenceEquals($settingsPanelNode.ParentNode,$mainContentNode.ParentNode) -and $settingsPanelNode.GetAttribute('Grid.ColumnSpan') -eq '2') 'The settings screen does not occupy the full root layout across the drawer and content columns.'
    $settingsScrollNode=$guiXaml.SelectSingleNode("//*[@x:Name='SettingsScrollViewer']",$guiNamespaces);$generalSettingsNode=$guiXaml.SelectSingleNode("//*[@x:Name='SettingsGeneralTitle']",$guiNamespaces);$modelSettingsNode=$guiXaml.SelectSingleNode("//*[@x:Name='SettingsModelTitle']",$guiNamespaces)
    Assert-True ($null -ne $settingsScrollNode -and $null -ne $generalSettingsNode -and $null -ne $modelSettingsNode -and $gui -match 'settings_general_title=@\(''Text'',''labels\.settings_general''\)' -and $gui -match 'settings_model_title=@\(''Text'',''labels\.settings_model''\)' -and $gui -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''close_settings'' ''activate''') 'General and model settings are not simultaneously visible or the close action is missing.'
    Assert-True ($gui -match 'gui_recent_sessions' -and $gui -match 'Get-AtaraxiaRecentSessions' -and $drawerAdapter.Contains('project_name=[string]$sessionCopy.project_name') -and $drawerAdapter.Contains('session=$sessionCopy') -and $guiScript -match 'recent_sessions_max') 'Recent sessions drawer is missing or does not use the normal project/session selection flow.'
    $wpfAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfGuiViewAdapter.ps1');Assert-True ($gui -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''goal'' ''submit''' -and $wpfAdapter -match '''submit''.*Add_PreviewKeyDown' -and $wpfAdapter -match 'ModifierKeys\]::Shift') 'Enter does not send requests or Shift+Enter preserve a newline.'
    $textBoxStyle=$guiXaml.SelectSingleNode("//*[local-name()='Style'][@TargetType='{x:Type TextBox}']");$goalInputNode=$guiXaml.SelectSingleNode("//*[@x:Name='Goal']",$guiNamespaces);$singleLineNodes=@(foreach($name in @('RuntimeConfig','TaskName','Workspace')){$guiXaml.SelectSingleNode("//*[@x:Name='$name']",$guiNamespaces)})
    Assert-True ($null -ne $textBoxStyle -and $null -ne $textBoxStyle.SelectSingleNode("./*[local-name()='Setter'][@Property='MinLines' and @Value='3']") -and $null -ne $textBoxStyle.SelectSingleNode("./*[local-name()='Setter'][@Property='MaxLines' and @Value='10']") -and $null -ne $goalInputNode -and $goalInputNode.GetAttribute('MinLines') -eq '' -and $goalInputNode.GetAttribute('MaxLines') -eq '' -and $goalInputNode.GetAttribute('Height') -eq '' -and $goalInputNode.GetAttribute('MinHeight') -eq '' -and $goalInputNode.GetAttribute('MaxHeight') -eq '' -and $gui -match 'x:Name="Goal" Grid.Row="1".*AcceptsReturn="True"' -and $gui -match 'x:Name="Goal".*Padding="6,4"' -and $guiScript -notmatch 'Update-AtaraxiaGoalInputHeight|goal'' ''size_change') 'TextBox rows are not shared at three-to-ten lines or the user query still overrides the common auto-sizing policy.'
    foreach($singleLineNode in $singleLineNodes){Assert-True ($singleLineNode.GetAttribute('MinLines') -eq '1' -and $singleLineNode.GetAttribute('MaxLines') -eq '1' -and $singleLineNode.GetAttribute('AcceptsReturn') -eq 'False' -and $singleLineNode.GetAttribute('TextWrapping') -eq 'NoWrap') "Single-line TextBox '$($singleLineNode.GetAttribute('Name','http://schemas.microsoft.com/winfx/2006/xaml'))' does not explicitly override shared multiline defaults."}
    Assert-True ($parameterAdapter -match '\$input\.MinLines=1;\$input\.MaxLines=1' -and $parameterAdapter -match '\$input\.AcceptsReturn=\$true.*\$input\.VerticalScrollBarVisibility=''Auto''') 'Generated parameter TextBoxes do not explicitly choose between the shared multiline default and a single-line override.'
    Assert-True ($gui -notmatch 'ProjectPromptButton|SessionPromptButton' -and $gui -match 'edit_project_prompt' -and $gui -match 'edit_session_prompt' -and $gui -notmatch 'session_prompt_menu' -and $gui -match 'Edit-AtaraxiaCommonPrompt' -and $gui -match 'Save-AtaraxiaCommonPrompt') 'GUI cannot edit the target project and session common prompts from their respective context menus.'
    Assert-True ($gui -notmatch 'lastSystemThemeCheck|TotalSeconds -ge 2' -and $gui -match 'Slider' -and $gui -match 'TextBox' -and $gui -match 'Save-AtaraxiaModelParameters') 'GUI still polls themes or lacks synchronized parameter controls.'
    $ja=Read-Json (Join-Path $projectRoot 'locales/ja.json');$en=Read-Json (Join-Path $projectRoot 'locales/en.json')
    Assert-True ($ja.gui_copy_request -eq 'コピー' -and $en.gui_copy_request -eq 'Copy') 'The conversation copy action is not labeled with the short localized word for copy.'
    foreach($key in @('gui_kobold_start','gui_kobold_stop','gui_kobold_connected','gui_kobold_disconnected','gui_kobold_starting','gui_kobold_stopping','gui_kobold_stop_unconfirmed','gui_kobold_stop_unconfirmed_help','gui_kobold_downloading','gui_kobold_downloaded','gui_kobold_download_failed','gui_kobold_missing_executable','gui_kobold_model_required','gui_model_file','gui_refresh_models','gui_json_repair_title','gui_json_repair_question','gui_json_repair_unavailable','gui_json_repair_none','gui_json_repair_done')){Assert-True ($null -ne $ja.PSObject.Properties[$key] -and $null -ne $en.PSObject.Properties[$key]) "KoboldCpp/JSON GUI label is missing localization: $key"}
    Assert-True ($ja.gui_kobold_stop_unconfirmed -eq '停止未確認' -and $ja.gui_kobold_stop_unconfirmed_help.Length -gt $ja.gui_kobold_stop_unconfirmed.Length -and $en.gui_kobold_stop_unconfirmed -eq 'Stop unconfirmed' -and $en.gui_kobold_stop_unconfirmed_help.Length -gt $en.gui_kobold_stop_unconfirmed.Length) 'KoboldCpp stop confirmation status does not separate its short label from the explanatory tooltip.'
    Assert-True ($null -ne $ja.PSObject.Properties['gui_new_session_for_project'] -and $null -ne $en.PSObject.Properties['gui_new_session_for_project']) 'Project-scoped new-session status is not localized.'
    Assert-True ($guiScript -match 'Get-AppText ''gui_new_session_for_project'' @\(\$ProjectName\)' -and $guiScript -match '\$script:guiScreenState\.pending_session_project=\$ProjectName' -and $guiScript -match 'New-AtaraxiaGuiSession \$script:guiScreenState\.pending_session_project') 'Project-scoped new-session flow does not format its status with the project name or preserve project ownership through session creation.'
    Assert-True ($null -ne $ja.PSObject.Properties['gui_scroll_to_latest'] -and $null -ne $en.PSObject.Properties['gui_scroll_to_latest']) 'Jump-to-latest tooltip is not localized.'
    Assert-True ($null -ne $ja.PSObject.Properties['gui_role_session_namer'] -and $null -ne $en.PSObject.Properties['gui_role_session_namer'] -and $null -ne $ja.PSObject.Properties['gui_running_role'] -and $null -ne $en.PSObject.Properties['gui_running_role']) 'Role status is missing localized labels.'
}

Test-Case 'Dialogs use portable contracts and custom SVG rendering' {
    $dialogScript=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/GuiDialogs.ps1') -Raw -Encoding UTF8
    Assert-True ($dialogScript -notmatch 'Windows\.(Controls|Media|Markup|Input|Visibility)|PresentationFramework') 'GUI dialog application module still depends on WPF types.'
    $dialogConfig=Read-Json (Join-Path $projectRoot 'configs/gui-dialog-contracts.json')
    . (Join-Path $projectRoot 'scripts/GuiDialogContracts.ps1');$contract=New-AtaraxiaDialogContract -Definitions $dialogConfig -Kind input -Title 'Name' -Value 'Draft';$contractRejected=$false;try{$null=New-AtaraxiaDialogContract -Definitions $dialogConfig -Kind unknown -Title 'Bad'}catch{$contractRejected=$true};Assert-True ($contract.contract_id -eq 'ataraxia.dialog.v1' -and $contract.icon -eq 'dialog-input' -and $contract.value -eq 'Draft' -and $contract.outputs -contains 'cancelled' -and $contract.actions -contains 'confirm' -and $contractRejected) 'Portable dialog contract creation did not apply defaults or preserve declared inputs, outputs, and actions.'
    . (Join-Path $projectRoot 'scripts/GuiDialogs.ps1')
    $rendered=[System.Collections.Generic.List[object]]::new();$picked=[System.Collections.Generic.List[object]]::new();$contractFactory={param($Definitions,$Kind,$Title,$Message,$Value,$Icon,$PrimaryLabel,$SecondaryLabel)New-AtaraxiaDialogContract -Definitions $Definitions -Kind $Kind -Title $Title -Message $Message -Value $Value -Icon $Icon -PrimaryLabel $PrimaryLabel -SecondaryLabel $SecondaryLabel};$resolveResult={param($DialogContract,$Result)ConvertTo-AtaraxiaGuiDialogResult $DialogContract $Result};$text={param($Key)"text:$Key"};$render={param($valueContract)$rendered.Add($valueContract);if($valueContract.kind -eq 'confirm'){return $true};if($valueContract.kind -eq 'input'){return 'Alice'};return $null}.GetNewClosure();$pickPath={param($pathContract,$InitialDirectory,$Patterns)$picked.Add([pscustomobject]@{contract=$pathContract;initial=$InitialDirectory;patterns=@($Patterns)});return 'C:\work\task.json'}.GetNewClosure()
    $dialogService=New-AtaraxiaGuiDialogService $dialogConfig $contractFactory $resolveResult $text $render $pickPath
    $messageValue=Invoke-AtaraxiaGuiDialogService $dialogService message @('Notice','warning','Warning text',$false,'','')
    $confirmValue=Invoke-AtaraxiaGuiDialogService $dialogService message @('','question','Continue?',$true,'','')
    $inputValue=Invoke-AtaraxiaGuiDialogService $dialogService input @('Name','Draft','')
    $projectNameValue=Invoke-AtaraxiaGuiDialogService $dialogService project_name @('新しいプロジェクト','','プロジェクトの名前')
    $pathValue=Invoke-AtaraxiaGuiDialogService $dialogService path_picker @('file','Open','C:\work',@('*.task.json'))
    Assert-True ($messageValue -eq $null -and $rendered[0].kind -eq 'message' -and $rendered[0].icon -eq 'dialog-warning' -and $rendered[0].title -eq 'Notice' -and $rendered[0].primary_label -eq 'text:gui_ok' -and $confirmValue -and $rendered[1].kind -eq 'confirm' -and $rendered[1].primary_label -eq 'text:gui_continue' -and $rendered[1].secondary_label -eq 'text:gui_cancel' -and $inputValue -eq 'Alice' -and $rendered[2].kind -eq 'input' -and $rendered[2].value -eq 'Draft' -and $rendered[2].secondary_label -eq 'text:gui_cancel' -and $projectNameValue -eq 'Alice' -and $rendered[3].message -eq 'プロジェクトの名前' -and -not $rendered[3].show_message -and $pathValue -eq 'C:\work\task.json' -and $picked[0].contract.kind -eq 'file_picker' -and $picked[0].patterns[0] -eq '*.task.json') 'Dialog application service did not build localized semantic labels, suppress the duplicate project-name message, normalize renderer results, or pass path options to its injected picker.'
    $ja=Read-Json (Join-Path $projectRoot 'locales/ja.json');$en=Read-Json (Join-Path $projectRoot 'locales/en.json');$gui=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1') -Raw -Encoding UTF8
    Assert-True ($ja.gui_delete_action -eq '削除する' -and $ja.gui_cancel -eq 'キャンセル' -and $ja.gui_json_repair_apply -eq '修復する' -and $en.gui_delete_action -eq 'Delete' -and $en.gui_cancel -eq 'Cancel' -and $gui -match "'gui_delete_action'\) \(Get-AppText 'gui_cancel'\)" -and $gui -match '\x27warning\x27 \$true') 'Destructive confirmations do not use localized action-specific labels or the warning presentation.'
    $confirmContract=New-AtaraxiaDialogContract $dialogConfig confirm 'Confirm';$inputContract=New-AtaraxiaDialogContract $dialogConfig input 'Input';$fileContract=New-AtaraxiaDialogContract $dialogConfig file_picker 'Open';$messageContract=New-AtaraxiaDialogContract $dialogConfig message 'Notice'
    $confirmed=Invoke-AtaraxiaDialogContract $confirmContract {$true};$declined=Invoke-AtaraxiaDialogContract $confirmContract {$false};$emptyInput=Invoke-AtaraxiaDialogContract $inputContract {''};$cancelledInput=Invoke-AtaraxiaDialogContract $inputContract {$null};$picked=Invoke-AtaraxiaDialogContract $fileContract {'C:\work\file.txt'};$cancelledPicker=Invoke-AtaraxiaDialogContract $fileContract {$null};$messageResult=Invoke-AtaraxiaDialogContract $messageContract {$null}
    $invalidRendererRejected=$false;try{$null=Invoke-AtaraxiaDialogContract $inputContract {42}}catch{$invalidRendererRejected=$true};Assert-True ($confirmed.outputs.confirmed -and -not $declined.outputs.confirmed -and $emptyInput.outputs.value -eq '' -and -not $emptyInput.outputs.cancelled -and $cancelledInput.outputs.cancelled -and $picked.outputs.path -eq 'C:\work\file.txt' -and -not $picked.outputs.cancelled -and $cancelledPicker.outputs.cancelled -and @($messageResult.outputs.PSObject.Properties).Count -eq 0 -and $invalidRendererRejected) 'Dialog renderer results were not normalized according to the portable output contracts.'
    $confirmAction=Resolve-AtaraxiaDialogAction $confirmContract primary;$cancelAction=Resolve-AtaraxiaDialogAction $inputContract cancel;$navigateAction=Resolve-AtaraxiaDialogAction $fileContract navigate 'C:\work';$openAction=Resolve-AtaraxiaDialogAction $fileContract open 'C:\work\file.txt';$invalidActionRejected=$false;try{$null=Resolve-AtaraxiaDialogAction $fileContract select 'C:\work\file.txt'}catch{$invalidActionRejected=$true};Assert-True ($confirmAction.outputs.confirmed -and $cancelAction.outputs.cancelled -and -not $navigateAction.completed -and $navigateAction.outputs.path -eq 'C:\work' -and $openAction.completed -and $openAction.outputs.path -eq 'C:\work\file.txt' -and $invalidActionRejected) 'Dialog user actions did not follow each contract action set.'
    $gui=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1') -Raw -Encoding UTF8
    Assert-True ($dialogConfig.schema_version -eq 1 -and $dialogConfig.contract_id -eq 'ataraxia.dialog.v1') 'Dialog contract configuration has an unsupported schema.'
    foreach($kind in @('message','confirm','input','multiline','file_picker','folder_picker')){Assert-True ($null -ne $dialogConfig.kinds.PSObject.Properties[$kind]) "Dialog contract kind is missing: $kind"}
    $dialogContracts=Get-Content -Raw (Join-Path $projectRoot 'scripts/GuiDialogContracts.ps1');Assert-True ($dialogContracts -match 'Definitions\.kinds\.PSObject\.Properties\[\$Kind\]' -and $dialogContracts -match 'contract_id=' -and $dialogScript -notmatch 'Get-Content .*gui-dialog-contracts\.json') 'Portable dialog contract creation remains coupled to WPF rendering or omits configuration-based contracts.'
    $wpfDialogScript=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/adapters/WpfDialogAdapter.ps1') -Raw -Encoding UTF8
    Assert-True ($wpfDialogScript -match 'Add_ContentRendered\(\$focusCancel\)' -and $wpfDialogScript -match 'Add_PreviewKeyDown\(\$cancelOnEscape\)' -and $wpfDialogScript -match '\[Windows\.Input\.Key\]::Escape' -and $wpfDialogScript -match 'parts\.primary\.IsDefault=\$false') 'Confirmation dialogs do not focus the cancel action, intercept Escape as cancellation, and avoid a default affirmative action.'
    Assert-True ($wpfDialogScript -match 'WindowStyle="None"' -and $wpfDialogScript -match 'AllowsTransparency="True"' -and $wpfDialogScript -match 'Get-AtaraxiaWpfUiIconGeometry' -and $wpfDialogScript -match 'Render-AtaraxiaWpfPathPicker' -and $wpfDialogScript -notmatch 'New-AtaraxiaDialogContract|Get-AppText|Invoke-AtaraxiaGuiDialog') 'WPF dialog adapter owns application contract creation, text resolution, or result normalization.'
    Assert-True ($wpfDialogScript -match '\$dialogInput\.MinLines=3;\$dialogInput\.MaxLines=10' -and $wpfDialogScript -match '\$dialogInput\.MinLines=1;\$dialogInput\.MaxLines=1' -and $wpfDialogScript -match '\$address\.MinLines=1;\$address\.MaxLines=1' -and $wpfDialogScript -notmatch '\$dialogInput\.MinHeight=300') 'Dynamic dialog TextBoxes do not inherit the shared three-to-ten-line policy or explicitly override single-line controls.'
    Assert-True ($wpfDialogScript -match '\$upIcon\.StrokeStartLineCap=''Round''.*\$upIcon\.StrokeEndLineCap=''Round''.*\$upIcon\.StrokeLineJoin=''Round''' -and $wpfDialogScript -match '\$glyph\.StrokeStartLineCap=''Round''.*\$glyph\.StrokeEndLineCap=''Round''.*\$glyph\.StrokeLineJoin=''Round''' -and $wpfDialogScript -match '<Path x:Name="DialogCloseIcon".*StrokeLineJoin="Round"') 'WPF dialog icons do not use round stroke caps and joins.'
    Assert-True ($wpfDialogScript -match 'Resolve-AtaraxiaDialogAction' -and $wpfDialogScript -notmatch 'RaiseEvent|RoutedEventArgs' -and ([regex]::Matches($wpfDialogScript,'\.DialogResult=')).Count -eq 1) 'Dialog actions bypass the portable action resolver or complete WPF windows outside the shared completion adapter.'
    Assert-True ($gui -match "GuiDialogs\.ps1" -and $gui -match 'WpfDialogAdapter\.ps1' -and $gui -match 'New-AtaraxiaGuiDialogService' -and $gui -match 'Show-AtaraxiaPathPicker' -and $gui -notmatch 'MessageBox\]::Show|OpenFileDialog|FolderBrowserDialog') 'Main GUI still uses system dialogs or omits the injected dialog service and WPF adapter.'
    foreach($iconName in @('dialog-info','dialog-warning','dialog-error','dialog-question','dialog-input','dialog-text','dialog-close','dialog-folder','dialog-file','dialog-up')){Assert-True (Test-Path -LiteralPath (Join-Path $projectRoot ('assets/ui-icons/'+$iconName+'.svg')) -PathType Leaf) "Dialog SVG icon is missing: $iconName"}
}

Test-Case 'Dialog path adapter filters and resolves entries without WPF' {
    . (Join-Path $projectRoot 'scripts/adapters/PowerShellDialogPathAdapter.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-dialog-path-'+[guid]::NewGuid().ToString('N'));$null=New-Item -ItemType Directory -Path $root
    try {
        $null=New-Item -ItemType Directory -Path (Join-Path $root 'folder')
        [IO.File]::WriteAllText((Join-Path $root 'task-one.task.json'),'{}',[Text.UTF8Encoding]::new($false))
        [IO.File]::WriteAllText((Join-Path $root 'notes.txt'),'notes',[Text.UTF8Encoding]::new($false))
        $resolved=Resolve-AtaraxiaDialogDirectory $root 'Invalid path.'
        $files=@(Get-AtaraxiaDialogPathEntries $resolved file @('*.task.json'))
        $folders=@(Get-AtaraxiaDialogPathEntries $resolved folder @('*.task.json'))
        Assert-True ($resolved -eq [IO.Path]::GetFullPath($root) -and $files.Count -eq 2 -and $files[0].Name -eq 'folder' -and $files[1].Name -eq 'task-one.task.json' -and $folders.Count -eq 1 -and $folders[0].Name -eq 'folder') 'Dialog path adapter did not include folders, filter files by pattern, or restrict folder selection entries.'
        $rejected=$false;try{$null=Resolve-AtaraxiaDialogDirectory (Join-Path $root 'missing') 'Invalid path.'}catch{$rejected=$true};Assert-True $rejected 'Dialog path adapter accepted a missing directory.'
    } finally {Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Conversation store replaces the latest request and branches cleanly' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'ConversationStore.ps1')
    $tempDirectory=Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tempDirectory | Out-Null
    $conversationPath=Join-Path $tempDirectory 'conversation.json'
    Add-AtaraxiaRequest $conversationPath 'First goal' | Out-Null
    Add-AtaraxiaRequest $conversationPath 'Second goal' | Out-Null
    Add-AtaraxiaRequest $conversationPath 'Revised goal' -ReplaceLatest | Out-Null
    $conversation=Get-AtaraxiaConversation $conversationPath
    Assert-True ($conversation.entries.Count -eq 2 -and $conversation.entries[-1].body -eq 'Revised goal') 'Editing the latest request did not replace the active conversation branch.'
    Remove-Item -LiteralPath $conversationPath -Force
    Remove-Item -LiteralPath $tempDirectory -Force
}

Test-Case 'Conversation store uses injected persistence and clock' {
    . (Join-Path $projectRoot 'scripts/ConversationStore.ps1')
    $memory=[pscustomobject]@{conversation=[pscustomobject][ordered]@{schema_version=1;artifact_type='conversation';entries=@([pscustomobject]@{kind='user_query';body='Old query';timestamp='2026-01-01T00:00:00Z'},[pscustomobject]@{kind='report';body='Old report';timestamp='2026-01-01T00:00:01Z'},[pscustomobject]@{kind='user_query';body='Latest query';timestamp='2026-01-01T00:00:02Z'},[pscustomobject]@{kind='report';body='Latest report';timestamp='2026-01-01T00:00:03Z'})};reads=0;saves=0;saved_path=''}
    $read={param($Path)$memory.reads++;return $memory.conversation}.GetNewClosure()
    $write={param($Path,$Conversation)$memory.saves++;$memory.saved_path=$Path;$memory.conversation=$Conversation}.GetNewClosure()
    $now={return [DateTime]::Parse('2026-03-04T05:06:07Z').ToUniversalTime()}.GetNewClosure()
    $dependencies=New-AtaraxiaStoreDependencies -ReadJson $read -WriteJson $write -UtcNow $now
    $result=Add-AtaraxiaRequest -Path 'memory://conversation' -Body 'Revised query' -ReplaceLatest -Dependencies $dependencies
    Assert-True ($memory.reads -eq 1 -and $memory.saves -eq 1 -and $memory.saved_path -eq 'memory://conversation') 'Conversation store did not route persistence through injected adapters.'
    Assert-True ($result.entries.Count -eq 3 -and $result.entries[-1].body -eq 'Revised query' -and $result.entries[-1].timestamp -eq '2026-03-04T05:06:07.0000000Z') 'Injected clock or branch replacement produced the wrong conversation state.'
}

Test-Case 'A selected conversation query can be edited without changing adjacent history' {
    . (Join-Path $projectRoot 'scripts/ConversationStore.ps1')
    $memory=[pscustomobject]@{conversation=[pscustomobject][ordered]@{schema_version=1;artifact_type='conversation';entries=@([pscustomobject]@{kind='user_query';body='First query';timestamp='2026-01-01T00:00:00Z';source='kept'},[pscustomobject]@{kind='role_result';body='First result';timestamp='2026-01-01T00:00:01Z'},[pscustomobject]@{kind='user_query';body='Second query';timestamp='2026-01-01T00:00:02Z'})};writes=0}
    $read={param($Path)$memory.conversation}.GetNewClosure();$write={param($Path,$Conversation)$memory.writes++;$memory.conversation=$Conversation}.GetNewClosure();$dependencies=New-AtaraxiaStoreDependencies -ReadJson $read -WriteJson $write
    $updated=Update-AtaraxiaConversationUserQuery 'memory://conversation' 0 'Edited first query' $dependencies
    Assert-True ($memory.writes -eq 1 -and $updated.entries.Count -eq 3 -and $updated.entries[0].body -eq 'Edited first query' -and $updated.entries[0].source -eq 'kept' -and $updated.entries[1].body -eq 'First result' -and $updated.entries[2].body -eq 'Second query') 'Editing one query changed another query or neighboring conversation results.'
    $rejected=$false;try{$null=Update-AtaraxiaConversationUserQuery 'memory://conversation' 1 'Invalid target' $dependencies}catch{$rejected=$_.Exception.Message -match 'not a user query'}
    Assert-True ($rejected -and $memory.writes -eq 1) 'Editing a role result was accepted or wrote conversation data.'
}

Test-Case 'GUI request persistence commits related files or compensates partial writes' {
    . (Join-Path $projectRoot 'scripts/GuiRequestApplication.ps1')
    $taskPath='memory://session/task';$metadataPath='memory://session/metadata';$conversationPath='memory://session/conversation';$journalPath='memory://session/request-transaction.json'
    $files=@{};$files[$taskPath]=[pscustomobject]@{goal='old goal';name='task'};$files[$metadataPath]=[pscustomobject]@{artifact_type='session';updated_at='2026-01-01T00:00:00Z'}
    $state=[pscustomobject]@{files=$files;writes=[System.Collections.Generic.List[string]]::new();fail_path='';fail_once=$false;rollback_fail_path='';remove_fail_path='';remove_fail_once=$false}
    $read={param($Path)if(-not $state.files.ContainsKey($Path)){throw "missing: $Path"};ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $state.files[$Path] -Depth 100)}.GetNewClosure()
    $write={param($Path,$Value)$state.writes.Add($Path)|Out-Null;$state.files[$Path]=ConvertFrom-Json -InputObject (ConvertTo-Json -InputObject $Value -Depth 100);if($Path -ceq $state.fail_path -and -not $state.fail_once){$state.fail_once=$true;throw 'simulated write failure'};if($Path -ceq $state.rollback_fail_path -and $state.fail_once){throw 'simulated rollback failure'}}.GetNewClosure()
    $exists={param($Path)$state.files.ContainsKey($Path)}.GetNewClosure();$remove={param($Path)$state.files.Remove($Path)|Out-Null;if($Path -ceq $state.remove_fail_path -and -not $state.remove_fail_once){$state.remove_fail_once=$true;$state.fail_once=$true;throw 'simulated delete failure after removal'}}.GetNewClosure();$now={return [DateTime]::Parse('2026-04-05T06:07:08Z').ToUniversalTime()}
    $dependencies=New-AtaraxiaGuiRequestPersistenceDependencies $read $write $exists $remove $now
    $saved=Save-AtaraxiaGuiRequestTransaction $taskPath $metadataPath $conversationPath $journalPath 'new request' $dependencies
    $targetWriteOrder=@($state.writes|Where-Object{$_ -ne $journalPath})
    Assert-True ($saved.task.goal -eq 'new request' -and $saved.conversation.entries[0].body -eq 'new request' -and $saved.conversation.entries[0].timestamp -eq $saved.session.updated_at -and ($targetWriteOrder -join ',') -eq "$taskPath,$metadataPath,$conversationPath" -and -not $state.files.ContainsKey($journalPath)) 'GUI request persistence did not save task, session timestamp, and conversation with one timestamp, or left its journal after commit.'
    $state.files[$conversationPath]=[pscustomobject]@{schema_version=1;artifact_type='conversation';entries=@([pscustomobject]@{kind='user_query';body='old request';timestamp='2026-01-01T00:00:00Z'},[pscustomobject]@{kind='assistant_report';body='old answer'})};$state.files[$taskPath].goal='old request';$state.files[$metadataPath].updated_at='2026-01-01T00:00:00Z';$beforeTask=ConvertTo-Json $state.files[$taskPath] -Depth 20 -Compress;$beforeMetadata=ConvertTo-Json $state.files[$metadataPath] -Depth 20 -Compress;$beforeConversation=ConvertTo-Json $state.files[$conversationPath] -Depth 20 -Compress;$state.fail_path=$conversationPath;$state.fail_once=$false;$state.writes.Clear();$failed=$false;$failureMessage=''
    try{$null=Save-AtaraxiaGuiRequestTransaction $taskPath $metadataPath $conversationPath $journalPath 'replacement' $dependencies -ReplaceLatest}catch{$failureMessage=$_.Exception.Message;$failed=$true}
    Assert-True ($failed -and $failureMessage -match 'simulated write failure' -and (ConvertTo-Json $state.files[$taskPath] -Depth 20 -Compress) -ceq $beforeTask -and (ConvertTo-Json $state.files[$metadataPath] -Depth 20 -Compress) -ceq $beforeMetadata -and (ConvertTo-Json $state.files[$conversationPath] -Depth 20 -Compress) -ceq $beforeConversation) 'A failed conversation write left the task goal, session timestamp, or conversation branch partially updated.'
    $state.files.Remove($conversationPath)|Out-Null;$state.fail_path=$conversationPath;$state.fail_once=$false;$state.rollback_fail_path=$metadataPath;$rollbackMessage=''
    try{$null=Save-AtaraxiaGuiRequestTransaction $taskPath $metadataPath $conversationPath $journalPath 'uncommitted' $dependencies}catch{$rollbackMessage=$_.Exception.Message}
    Assert-True ($rollbackMessage -match 'simulated write failure' -and $rollbackMessage -match 'Rollback also failed' -and $rollbackMessage -match [regex]::Escape($metadataPath)) 'A rollback failure did not identify both the original failure and the inconsistent file path.'
    Assert-True ($state.files.ContainsKey($journalPath) -and $state.files[$journalPath].state -eq 'pending' -and -not $state.files.ContainsKey($conversationPath)) 'A failed compensation did not retain its pending journal for restart recovery.'
    $state.rollback_fail_path='';$state.fail_path='';$recovered=Resolve-AtaraxiaGuiRequestTransaction $taskPath $metadataPath $conversationPath $journalPath $dependencies
    Assert-True ($recovered.recovered -and (ConvertTo-Json $state.files[$metadataPath] -Depth 20 -Compress) -ceq $beforeMetadata -and -not $state.files.ContainsKey($conversationPath) -and -not $state.files.ContainsKey($journalPath)) 'Restart recovery did not restore pre-transaction state and remove the completed journal.'
    $malformedJournal=[pscustomobject]@{schema_version=1;state='committed'};$state.files[$journalPath]=$malformedJournal;$state.writes.Clear();$invalidJournalRejected=$false
    try{$null=Resolve-AtaraxiaGuiRequestTransaction $taskPath $metadataPath $conversationPath $journalPath $dependencies}catch{$invalidJournalRejected=$true}
    Assert-True ($invalidJournalRejected -and $state.writes.Count -eq 0 -and $state.files[$journalPath].state -eq 'committed') 'Malformed transaction journal was applied, rewritten, or discarded.'
    $state.files.Remove($journalPath)|Out-Null;$state.remove_fail_path=$journalPath;$state.remove_fail_once=$false;$state.rollback_fail_path=$metadataPath;$state.fail_once=$false;$deleteFailureMessage=''
    try{$null=Save-AtaraxiaGuiRequestTransaction $taskPath $metadataPath $conversationPath $journalPath 'delete-boundary' $dependencies}catch{$deleteFailureMessage=$_.Exception.Message}
    Assert-True ($deleteFailureMessage -match 'simulated delete failure' -and $deleteFailureMessage -match 'Rollback also failed' -and $state.files.ContainsKey($journalPath) -and $state.files[$journalPath].state -eq 'pending') 'A journal delete that took effect before throwing left partial data without a recovery record.'
    $state.remove_fail_path='';$state.rollback_fail_path='';$null=Resolve-AtaraxiaGuiRequestTransaction $taskPath $metadataPath $conversationPath $journalPath $dependencies
    $temp=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-request-recovery-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $temp -Force|Out-Null;$diskTask=Join-Path $temp 'task.json';$diskMetadata=Join-Path $temp 'session.json';$diskConversation=Join-Path $temp 'conversation.json';$diskJournal=Join-Path $temp 'request-transaction.json'
    try{
        $oldTask=[pscustomobject]@{goal='prior';name='sample';working_directory=$temp};$oldMetadata=[pscustomobject]@{artifact_type='session';id='session-test';updated_at='2026-01-01T00:00:00Z'}
        Write-AtaraxiaJsonStoreFile $diskTask $oldTask;$null=Write-AtaraxiaJsonStoreFile $diskMetadata $oldMetadata
        $pending=[pscustomobject][ordered]@{schema_version=1;state='pending';task_before=$oldTask;session_before=$oldMetadata;conversation_existed=$false;conversation_before=$null}
        Write-AtaraxiaJsonStoreFile $diskJournal $pending
        Write-AtaraxiaJsonStoreFile $diskTask ([pscustomobject]@{goal='interrupted';name='sample';working_directory=$temp});Write-AtaraxiaJsonStoreFile $diskMetadata ([pscustomobject]@{artifact_type='session';id='session-test';updated_at='2026-04-05T06:07:08Z'});Write-AtaraxiaJsonStoreFile $diskConversation ([pscustomobject]@{schema_version=1;artifact_type='conversation';entries=@([pscustomobject]@{kind='user_query';body='interrupted';timestamp='2026-04-05T06:07:08Z'})})
        $diskDeps=New-AtaraxiaGuiRequestPersistenceDependencies {param($Path)Read-AgentJsonFile $Path} {param($Path,$Value)Write-AtaraxiaJsonStoreFile $Path $Value} {param($Path)(Test-Path -LiteralPath $Path -PathType Leaf)} {param($Path)if(Test-Path -LiteralPath $Path -PathType Leaf){[IO.File]::Delete($Path)}} {return [DateTime]::UtcNow}
        $diskResult=Resolve-AtaraxiaGuiRequestTransaction $diskTask $diskMetadata $diskConversation $diskJournal $diskDeps
        $restoredTask=Read-AgentJsonFile $diskTask;$restoredMetadata=Read-AgentJsonFile $diskMetadata;$conversationRemains=Test-Path -LiteralPath $diskConversation;$journalRemains=Test-Path -LiteralPath $diskJournal
        Assert-True ($diskResult.recovered -and $restoredTask.goal -eq 'prior' -and ([DateTime]$restoredMetadata.updated_at).ToUniversalTime().ToString('yyyy-MM-dd') -eq '2026-01-01' -and -not $conversationRemains -and -not $journalRemains) "Restart recovery did not replay its persisted journal: recovered=$($diskResult.recovered), goal=$($restoredTask.goal), updated=$($restoredMetadata.updated_at), conversation=$conversationRemains, journal=$journalRemains."
    }finally{Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'GUI request transaction journals are preserved instead of automatically repaired' {
    . (Join-Path $projectRoot 'scripts/StructuredData.ps1')
    $path=Join-Path ([IO.Path]::GetTempPath()) ('request-transaction-'+[guid]::NewGuid().ToString('N')+'.json');Register-AgentJsonRepairKind $path 'journal'
    $proposal=New-AgentJsonRepairProposal $path ([Text.UTF8Encoding]::new($false).GetBytes('{"schema_version":1,"state":'))
    Assert-True (-not $proposal.repairable -and $proposal.kind -eq 'journal') 'A transaction journal with incomplete data was offered speculative repair.'
}

Test-Case 'GUI request submission uses the transactional persistence application' {
    $source=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1') -Raw -Encoding UTF8
    $submit=[regex]::Match($source,'(?s)function Start-AtaraxiaProcess\s*\{.*?\r?\n\}').Value
    Assert-True ($submit -match 'Save-AtaraxiaGuiRequestTransaction' -and $submit -notmatch 'Add-AtaraxiaRequest|Touch-AtaraxiaSession|\$task\.goal\s*=') 'GUI request submission bypasses its transaction coordinator or persists related files independently.'
    $load=[regex]::Match($source,'(?s)function Load-AtaraxiaTask\([^\r\n]*\)\s*\{.*?\r?\n\}').Value
    Assert-True ($load -match 'Resolve-AtaraxiaGuiRequestTransaction[^\r\n]*\r?\n\s*\$task=Read-AtaraxiaGuiJsonFile \$Path') 'GUI session loading does not recover its transaction journal before reading task state.'
    Assert-True ($submit -match 'pending_session_project.*project_name|project_name.*pending_session_project' -and $submit -match 'Materialize-AtaraxiaPendingSession' -and $submit -match 'Select or create a project') 'Submitting the first query from an active project without a selected session does not create a session before persisting the query.'
}

Test-Case 'Session creation uses injected filesystem clock and identifier' {
    . (Join-Path $projectRoot 'scripts/RoleContracts.ps1')
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    . (Join-Path $projectRoot 'scripts/SessionStore.ps1')
    $fake=[pscustomobject]@{paths=[System.Collections.Generic.List[string]]::new();writes=[System.Collections.Generic.List[object]]::new();directories=[System.Collections.Generic.List[string]]::new()}
    $exists={param($Path)return ($Path -eq 'C:\virtual\project')}.GetNewClosure()
    $mkdir={param($Path)$fake.directories.Add($Path)}.GetNewClosure()
    $write={param($Path,$Value)$fake.writes.Add([pscustomobject]@{path=$Path;value=$Value})}.GetNewClosure()
    $clock={return [DateTime]::Parse('2026-04-05T06:07:08Z').ToUniversalTime()}.GetNewClosure()
    $id={return '0123456789abcdef0123456789abcdef'}.GetNewClosure()
    $dependencies=New-AtaraxiaSessionStoreDependencies -PathExists $exists -CreateDirectory $mkdir -WriteJson $write -UtcNow $clock -NewId $id
    $contracts=Read-Json (Join-Path $projectRoot 'configs/role-contracts.json')
    $session=New-AtaraxiaSession 'C:\virtual\project' $contracts 'Injected session' $dependencies
    Assert-True ($session.id -eq 'session-20260405-060708-01234567' -and $session.created_at -eq '2026-04-05T06:07:08.0000000Z') 'Session id or timestamp did not use injected values.'
    Assert-True ($fake.directories.Count -eq 3 -and $fake.writes.Count -eq 2 -and $fake.writes[0].value.name -eq $session.id -and $fake.writes[1].value.artifact_type -eq 'session') 'Session creation bypassed injected directory or JSON persistence adapters.'
    $cleanup=[System.Collections.Generic.List[string]]::new();$failedWrites={param($Path,$Value)if($Path -like '*session.json'){throw 'metadata write failed'}};$removeSession={param($Path)$cleanup.Add($Path)|Out-Null}.GetNewClosure()
    $failureDependencies=New-AtaraxiaSessionStoreDependencies -PathExists $exists -CreateDirectory $mkdir -WriteJson $failedWrites -UtcNow $clock -NewId $id -RemoveDirectory $removeSession;$createRejected=$false;$sessionFailureMessage=''
    try{$null=New-AtaraxiaSession 'C:\virtual\project' $contracts 'Partial session' $failureDependencies}catch{$createRejected=$true;$sessionFailureMessage=$_.Exception.Message}
    Assert-True ($createRejected -and $cleanup.Count -eq 2 -and $cleanup[0] -eq 'C:\virtual\project\sessions\session-20260405-060708-01234567' -and $cleanup[1] -eq 'C:\virtual\project\sessions' -and $sessionFailureMessage -match 'metadata write failed') 'A partially created session or its newly created sessions directory was left behind, or the original persistence failure was hidden.'
    $cleanup.Clear();$failedCleanup={param($Path)throw 'cleanup failed'};$cleanupFailureDependencies=New-AtaraxiaSessionStoreDependencies -PathExists $exists -CreateDirectory $mkdir -WriteJson $failedWrites -UtcNow $clock -NewId $id -RemoveDirectory $failedCleanup;$cleanupFailureMessage=''
    try{$null=New-AtaraxiaSession 'C:\virtual\project' $contracts 'Partial session' $cleanupFailureDependencies}catch{$cleanupFailureMessage=$_.Exception.Message}
    Assert-True ($cleanupFailureMessage -match 'metadata write failed' -and $cleanupFailureMessage -match 'cleanup failed' -and $cleanupFailureMessage -match 'session-20260405-060708-01234567') 'A failed session cleanup hid the residual session path or the original error.'
    $temporaryRoot=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-session-rollback-'+[guid]::NewGuid().ToString('N'));$temporaryProject=Join-Path $temporaryRoot 'project';New-Item -ItemType Directory -Path $temporaryProject -Force|Out-Null
    $realFailureDependencies=New-AtaraxiaSessionStoreDependencies -PathExists {param($Path)[IO.Directory]::Exists($Path)} -WriteJson {param($Path,$Value)if($Path -like '*session.json'){throw 'real store failure'};Write-AtaraxiaJsonStoreFile $Path $Value}
    try{try{$null=New-AtaraxiaSession $temporaryProject $contracts 'Rollback check' $realFailureDependencies}catch{};Assert-True (-not [IO.Directory]::Exists((Join-Path $temporaryProject 'sessions'))) 'The default filesystem adapter left a partially written session or its newly created parent directory behind.'}finally{Remove-Item -LiteralPath $temporaryRoot -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Allowlisted command execution uses an injected process runner' {
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $source=Get-Content -Raw (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $settings=Read-Json (Join-Path $projectRoot 'configs/agent-harness.json')
    $probe=[pscustomobject]@{calls=0;command=$null;workspace=''}
    $run={param($Resolved,$WorkspaceDirectory)$probe.calls++;$probe.command=$Resolved;$probe.workspace=$WorkspaceDirectory;return [pscustomobject]@{exit_code=0;timed_out=$false;duration_ms=12;stdout="ok`0`e[31mred`e[0m";stderr=''}}.GetNewClosure()
    $dependencies=New-AgentHarnessDependencies -RunCommand $run
    $result=Invoke-AgentAllowedCommand $settings 'C:\work' ([pscustomobject]@{command_id='git_status';arguments=@('status','--short')}) $dependencies
    Assert-True ($probe.calls -eq 1 -and $probe.command.id -eq 'git_status' -and $probe.workspace -eq 'C:\work') 'Allowlist validation did not precede the injected runner or pass the workspace.'
    Assert-True ($result.exit_code -eq 0 -and $result.duration_ms -eq 12 -and $result.stdout -eq 'okred') 'Injected process output was not normalized through the normal result boundary.'
    $rejected=$false;try{$null=Invoke-AgentAllowedCommand $settings 'C:\work' ([pscustomobject]@{command_id='not_allowed';arguments=@()}) $dependencies}catch{$rejected=$true}
    Assert-True ($rejected -and $probe.calls -eq 1) 'An unlisted command reached the injected process runner.'
    Assert-True ($source -notmatch 'ProcessStartInfo|Invoke-AgentNativeCommand') 'AgentHarness still owns the concrete process adapter.'
}

Test-Case 'Process runner port validates adapters and keeps results deterministic' {
    . (Join-Path $projectRoot 'scripts/ProcessRunnerPort.ps1')
    $harnessSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $compositionSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1')
    $adapterSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/PowerShellProcessRunner.ps1')
    Assert-True ($harnessSource -notmatch 'ProcessStartInfo|\.Kill\(\)|Invoke-AtaraxiaPowerShellProcess' -and $compositionSource -match 'PowerShellProcessRunner\.ps1' -and $compositionSource -match 'Invoke-AgentCommandBatch .*\$commandExecutionDependencies' -and $adapterSource -match 'ProcessStartInfo') 'Process execution adapter is not isolated and wired at the CLI composition root.'
    $probe=[pscustomobject]@{calls=0;id='';workspace=''}
    $runner={param($Resolved,$WorkspaceDirectory)$probe.calls++;$probe.id=$Resolved.id;$probe.workspace=$WorkspaceDirectory;return [pscustomobject]@{exit_code=7;timed_out=$false;duration_ms=25L;stdout='out';stderr='err'}}.GetNewClosure()
    $dependencies=New-AgentHarnessDependencies -RunCommand $runner
    $resolved=[pscustomobject]@{id='git_status';executable='git';argument_text='status --short';timeout_seconds=5}
    $result=Invoke-AgentProcessRunner $dependencies $resolved 'C:\work'
    Assert-True ($probe.calls -eq 1 -and $probe.id -eq 'git_status' -and $probe.workspace -eq 'C:\work' -and $result.exit_code -eq 7 -and $result.stderr -eq 'err') 'Process runner port did not forward arguments or preserve the result contract.'
    foreach($bad in @($null,[pscustomobject]@{exit_code='7';timed_out=$false;duration_ms=1;stdout='';stderr=''},[pscustomobject]@{exit_code=0;timed_out='false';duration_ms=1;stdout='';stderr=''},[pscustomobject]@{exit_code=0;timed_out=$false;duration_ms=-1;stdout='';stderr=''},[pscustomobject]@{exit_code=0;timed_out=$false;duration_ms=1;stdout=@('bad');stderr=''})){
        $badRunner={param($Resolved,$WorkspaceDirectory)$bad}.GetNewClosure();$badDependencies=New-AgentHarnessDependencies -RunCommand $badRunner;$rejected=$false;try{$null=Invoke-AgentProcessRunner $badDependencies $resolved 'C:\work'}catch{$rejected=$true};Assert-True $rejected 'An invalid process adapter result crossed the port boundary.'
    }
    $rejected=$false;try{$null=New-AgentHarnessDependencies}catch{$rejected=$true};Assert-True $rejected 'A process runner dependency was allowed to be absent.'
}

Test-Case 'Task execution lock rejects concurrent writers and releases cleanly' {
    . (Join-Path $projectRoot 'scripts/TaskExecutionLock.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-task-lock-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $root -Force|Out-Null
    $lockPath=Join-Path $root '.ataraxia-run.lock';$first=$null;$second=$null
    try {
        $first=Enter-AgentTaskExecutionLock $lockPath
        $rejected=$false;try{$second=Enter-AgentTaskExecutionLock $lockPath}catch{$rejected=$true}
        Assert-True ($rejected -and $null -eq $second) 'A second process acquired a task lock already held by the first.'
        Exit-AgentTaskExecutionLock $first;$first=$null
        $second=Enter-AgentTaskExecutionLock $lockPath
        Assert-True ($null -ne $second -and (Test-Path -LiteralPath $lockPath -PathType Leaf)) 'Task lock could not be reacquired after release.'
    } finally {if($null -ne $first){Exit-AgentTaskExecutionLock $first};if($null -ne $second){Exit-AgentTaskExecutionLock $second};Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue}
    $calls=[System.Collections.Generic.List[string]]::new();$acquire={param($Path)$calls.Add('acquire');[pscustomobject]@{path=$Path}}.GetNewClosure();$release={param($Lock)$calls.Add('release')}.GetNewClosure();$adapter=New-AgentTaskExecutionLockDependencies $acquire $release;$token=Enter-AgentTaskExecutionLock 'C:\virtual\task.lock' $adapter;Exit-AgentTaskExecutionLock $token $adapter
    Assert-True ($calls.Count -eq 2 -and $calls[0] -eq 'acquire' -and $calls[1] -eq 'release') 'Task lock lifecycle bypassed injected acquire/release adapters.'
    $compositionSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1')
    Assert-True ($compositionSource -match 'TaskExecutionLock\.ps1' -and $compositionSource -match 'Enter-AgentTaskExecutionLock' -and $compositionSource -match 'Exit-AgentTaskExecutionLock') 'CLI does not hold the task lock through the complete state/workspace mutation lifecycle.'
    Assert-True ($compositionSource -notmatch 'Test-Path|Get-Item|ReadAllText|ReadAllBytes|WriteAllText|WriteAllBytes|Set-Content|Move-Item|New-Item') 'CLI composition still performs direct filesystem operations instead of using storage ports.'
}

Test-Case 'Conversation view shows queries without labels and expands only the latest report' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'GuiConversationModel.ps1')
    $conversation=[pscustomobject]@{entries=@([pscustomobject]@{kind='user_query';body='First prompt';timestamp='2026-01-01T00:00:00Z'})}
    $state=[pscustomobject]@{history=@(
        [pscustomobject]@{role='planner';timestamp='2026-01-01T00:00:01Z';report=[pscustomobject]@{heading='Plan';body='Plan details'}},
        [pscustomobject]@{role='executor';timestamp='2026-01-01T00:00:02Z';report=[pscustomobject]@{heading='Changes';body='Change details'}},
        [pscustomobject]@{role='reviewer';timestamp='2026-01-01T00:00:03Z';report=[pscustomobject]@{heading='Review';body='Review details'}}
    )}
    $view=ConvertTo-AtaraxiaConversationView $conversation $state
    $reports=@($view|Where-Object{$_.kind -eq 'role_result'})
    $userQueries=@($view|Where-Object{$_.kind -eq 'user'})
    Assert-True ($userQueries.Count -eq 1 -and $userQueries[0].body -eq 'First prompt' -and $userQueries[0].entry_index -eq 0 -and $null -eq $userQueries[0].PSObject.Properties['is_expanded']) 'A user query lacks its stable conversation entry index or still carries foldout state.'
    Assert-True ($reports.Count -eq 3 -and @($reports|Where-Object{$_.is_expanded}).Count -eq 1 -and $reports[-1].is_expanded) 'Only the last report should be expanded by default.'
}

Test-Case 'SVG geometry parser is pure and conversation view accepts icon data' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'GuiConversationModel.ps1')
    $svg='<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 2 L3 4"/><circle cx="5" cy="6" r="2"/><rect x="1" y="2" width="3" height="4"/></svg>'
    $geometry=ConvertFrom-AtaraxiaSvgGeometry $svg
    Assert-True ($geometry -match 'M1 2 L3 4' -and $geometry -match 'A2,2' -and $geometry -match 'H4 V6') 'SVG path, circle, or rectangle geometry was not projected.'
    $conversation=[pscustomobject]@{entries=@()};$state=[pscustomobject]@{history=@([pscustomobject]@{role='planner';timestamp='2026-01-01T00:00:00Z';report=[pscustomobject]@{heading='Plan';body='details'}})}
    $icons=@{planner=$geometry};$view=ConvertTo-AtaraxiaConversationView $conversation $state $icons
    Assert-True ($view.Count -eq 1 -and $view[0].icon_geometry -eq $geometry) 'Conversation view did not use injected role icon geometry.'
    $empty=ConvertTo-AtaraxiaConversationView $conversation $state
    Assert-True ([string]::IsNullOrEmpty($empty[0].icon_geometry)) 'Conversation view relied on hidden global icon state.'
    . (Join-Path $projectRoot 'scripts/adapters/WpfIconAssetAdapter.ps1');$roleAssets=Get-AtaraxiaRoleIconGeometry (Join-Path $projectRoot 'assets/role-icons');Assert-True ($roleAssets.Contains('planner') -and $roleAssets.planner -match 'M' -and (Get-AtaraxiaSvgGeometryFromFile (Join-Path $projectRoot 'assets/role-icons/missing.svg')) -eq '') 'SVG asset adapter did not load role geometry or handle a missing optional asset.'
}

Test-Case 'GUI application models resolve session paths and process updates without WPF' {
    . (Join-Path $projectRoot 'scripts/GuiApplication.ps1')
    . (Join-Path $projectRoot 'scripts/adapters/PowerShellGuiProcessOutputAdapter.ps1')
    . (Join-Path $projectRoot 'scripts/adapters/TcpConnectionAdapter.ps1')
    $probes=[System.Collections.Generic.List[object]]::new();$probe={param($Uri,$TimeoutMilliseconds)$probes.Add([pscustomobject]@{uri=$Uri.AbsoluteUri;timeout=$TimeoutMilliseconds});if($Uri.AbsolutePath.EndsWith('/api/extra/version')){return [pscustomobject]@{status_code=200;body='{"version":"1.0","llm":true}'}};return [pscustomobject]@{status_code=200;body='{"result":"test-model.gguf"}'}}.GetNewClosure()
    $readiness=Get-AtaraxiaGuiKoboldCppReadiness -Endpoint 'http://localhost:5001/api' -GetResponse $probe -TimeoutMilliseconds 125
    $connected=Test-AtaraxiaGuiKoboldCppReadiness -Endpoint 'http://localhost:5001/api' -GetResponse $probe -TimeoutMilliseconds 125
    $rejected=Test-AtaraxiaGuiKoboldCppReadiness -Endpoint 'not-a-uri' -GetResponse $probe -TimeoutMilliseconds 125
    $probeFailure=Test-AtaraxiaGuiKoboldCppReadiness -Endpoint 'http://localhost:5001' -GetResponse {throw 'probe failed'}
    $modelMissing=Test-AtaraxiaGuiKoboldCppReadiness -Endpoint 'http://localhost:5001' -GetResponse {param($Uri,$TimeoutMilliseconds)if($Uri.AbsolutePath.EndsWith('/api/extra/version')){return [pscustomobject]@{status_code=200;body='{"version":"1.0"}'}};return [pscustomobject]@{status_code=200;body='{"result":""}'}}
    $timeoutResult=Get-AtaraxiaGuiKoboldCppReadiness -Endpoint 'http://localhost:5001' -GetResponse {param($Uri,$TimeoutMilliseconds)[pscustomobject]@{status_code=0;body='';error_kind='timeout'}}
    $wrongService=Test-AtaraxiaGuiKoboldCppReadiness -Endpoint 'http://localhost:5001' -GetResponse {param($Uri,$TimeoutMilliseconds)[pscustomobject]@{status_code=200;body='{"version":""}'}}
    Assert-True ($connected -and $readiness.reachable -and $readiness.version -eq '1.0' -and $readiness.model -eq 'test-model.gguf' -and $readiness.probes.Count -eq 2 -and $readiness.probes[0].elapsed_ms -ge 0 -and $readiness.probes[0].route -eq '/api/extra/version' -and $readiness.probes[1].route -eq '/api/v1/model' -and $timeoutResult.failure_reason -eq 'timeout' -and $timeoutResult.probes[0].status_code -eq 0 -and -not $rejected -and -not $probeFailure -and -not $modelMissing -and -not $wrongService -and $probes.Count -eq 4 -and $probes[0].uri -eq 'http://localhost:5001/api/extra/version' -and $probes[1].uri -eq 'http://localhost:5001/api/v1/model' -and $probes[0].timeout -eq 125) 'KoboldCpp readiness did not return per-endpoint timing and failure details while requiring valid version and loaded-model HTTP responses.'
    Assert-True (-not (Test-AtaraxiaTcpEndpoint -HostName 'localhost' -Port 0)) 'TCP connection adapter accepted an invalid port.'
    $outputPaths=New-AtaraxiaGuiProcessOutputPaths
    Assert-True ($outputPaths.stdout -ne $outputPaths.stderr -and $outputPaths.stdout -match 'ataraxia-agent-' -and $outputPaths.stderr -eq ($outputPaths.stdout+'.err')) 'Process output adapter did not allocate a unique stdout/stderr path pair.'
    $outputDir=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-output-test-'+[guid]::NewGuid().ToString('N'));[void](New-Item -ItemType Directory -Path $outputDir)
    try {
        $stdoutPath=Join-Path $outputDir 'stdout.log';$stderrPath=Join-Path $outputDir 'stderr.log'
        [IO.File]::WriteAllLines($stdoutPath,@('noise','Run: planner','Run: reviewer'),[Text.UTF8Encoding]::new($false));[IO.File]::WriteAllText($stderrPath,"diagnostic`0 detail",[Text.UTF8Encoding]::new($false))
        $output=Read-AtaraxiaGuiProcessOutput $stdoutPath $stderrPath 1
        Assert-True ($output.lines.Count -eq 2 -and $output.lines[0] -eq 'Run: planner' -and $output.next_index -eq 3 -and $output.error_text.Contains("`0")) 'Process output adapter did not return only unread stdout lines with the current stderr content.'
        Remove-AtaraxiaGuiProcessOutputFiles $stdoutPath $stderrPath
        Assert-True (-not (Test-Path $stdoutPath) -and -not (Test-Path $stderrPath)) 'Process output adapter did not clean up redirected files.'
    } finally {Remove-Item -LiteralPath $outputDir -Recurse -Force -ErrorAction SilentlyContinue}
    Assert-True ((Resolve-AtaraxiaGuiKoboldStatus $true $false $false) -eq 'connected' -and (Resolve-AtaraxiaGuiKoboldStatus $false $true $false) -eq 'starting' -and (Resolve-AtaraxiaGuiKoboldStatus $false $false $true) -eq 'starting' -and (Resolve-AtaraxiaGuiKoboldStatus $false $false $false) -eq 'disconnected' -and (Resolve-AtaraxiaGuiKoboldStatus $true $true $false) -eq 'connected' -and (Resolve-AtaraxiaGuiKoboldStatus $true $true $false $true) -eq 'stopping' -and (Resolve-AtaraxiaGuiKoboldStatus $true $false $false $true) -eq 'stop_unconfirmed' -and (Resolve-AtaraxiaGuiKoboldStatus $false $false $false $true) -eq 'disconnected') 'KoboldCpp UI status does not resolve API, managed process, setup, and stop-request states consistently.'
    Assert-True ((Resolve-AtaraxiaGuiKoboldToggleAction 'starting') -eq 'stop' -and (Resolve-AtaraxiaGuiKoboldToggleAction 'connected') -eq 'stop' -and (Resolve-AtaraxiaGuiKoboldToggleAction 'stopping') -eq 'stop' -and (Resolve-AtaraxiaGuiKoboldToggleAction 'stop_unconfirmed') -eq 'stop' -and (Resolve-AtaraxiaGuiKoboldToggleAction 'disconnected') -eq 'start') 'KoboldCpp toggle did not choose stop while starting/connected/stopping and start while disconnected.'
    $read={param($Path) return [pscustomobject]@{task_file='session-1.task.json'}}
    $selection=Resolve-AtaraxiaGuiSessionTaskPath -ProjectPath 'C:\work\Research' -SessionPath 'C:\work\Research\sessions\session-1' -ReadMetadata $read
    Assert-True ($selection.task_path -eq 'C:\work\Research\sessions\session-1\session-1.task.json' -and $selection.session_path -eq 'C:\work\Research\sessions\session-1') 'GUI application model returned an incorrect session task path.'
    $activated=[System.Collections.Generic.List[string]]::new();$activate={param($Name)$activated.Add($Name)}.GetNewClosure()
    $opened=Open-AtaraxiaGuiProjectSession 'C:\work\Research' 'C:\work\Research\sessions\session-1' 'Other' $read $activate
    Assert-True ($opened.activated_project -and $opened.project_name -eq 'Research' -and $activated.Count -eq 1 -and $activated[0] -eq 'Research') 'Opening a session did not activate its owning project exactly once.'
    $same=Open-AtaraxiaGuiProjectSession 'C:\work\Research' 'C:\work\Research\sessions\session-1' 'Research' $read $activate
    Assert-True (-not $same.activated_project -and $activated.Count -eq 1) 'Opening a session in the active project performed an unnecessary activation.'
    $rejected=$false;try{$null=Open-AtaraxiaGuiProjectSession 'C:\work\Research' 'C:\work\Other\session-1' 'Other' $read $activate}catch{$rejected=$true}
    Assert-True ($rejected -and $activated.Count -eq 1) 'A session outside its project triggered a project change.'
    $listProjects={param($Root)@('Research','Studio')};$resolve={param($Root,$Name)(Join-Path $Root $Name)};$listSessions={param($Path)@([pscustomobject]@{path=(Join-Path $Path 'sessions/s1');title='Recent'})};$recent={param($Root,$Max)@([pscustomobject]@{project_name='Research'})|Select-Object -First $Max};$exists={param($Path)$false};$createdProjects=[System.Collections.Generic.List[string]]::new();$createdSessions=[System.Collections.Generic.List[string]]::new();$renamed=[System.Collections.Generic.List[string]]::new();$createProject={param($Root,$Name)$createdProjects.Add($Name)}.GetNewClosure();$renameProject={param($Root,$Old,$New)$renamed.Add("$Old->$New");Join-Path $Root $New}.GetNewClosure();$createSession={param($Path,$Contracts,$Title)$createdSessions.Add($Path);[pscustomobject]@{path=(Join-Path $Path 'sessions/s2');task_file='s2.task.json'}}.GetNewClosure();$renameSession={param($Path,$Title,$Source)[pscustomobject]@{path=$Path;title=$Title;title_source=$Source}};$activate={param($Name)$activated.Add($Name)}.GetNewClosure();$deps=New-AtaraxiaGuiProjectSessionDependencies $listProjects $resolve $listSessions $recent $exists $createProject $renameProject $createSession $renameSession $activate
    $overview=Get-AtaraxiaGuiProjectSessionOverview $deps 'C:\work' 'Studio' 1
    Assert-True ($overview.projects.Count -eq 2 -and $overview.projects[1].is_active -and $overview.projects[0].sessions.Count -eq 1 -and $overview.recent_sessions.Count -eq 1) 'Project/session overview did not assemble its view model from the ports.'
    $deletedPaths=[System.Collections.Generic.List[string]]::new();$removeSession={param($Path)$deletedPaths.Add($Path)|Out-Null}.GetNewClosure();$deleteDeps=New-AtaraxiaGuiProjectSessionDependencies $listProjects $resolve $listSessions $recent $exists $createProject $renameProject $createSession $renameSession $activate $null $removeSession
    $removed=Remove-AtaraxiaGuiSession $deleteDeps 'C:\work\Research' 'C:\work\Research\sessions\s1'
    Assert-True ($removed -and $deletedPaths.Count -eq 1 -and $deletedPaths[0] -eq 'C:\work\Research\sessions\s1') 'Project drawer session delete did not use the injected session removal adapter.'
    $rejectedSessionDelete=$false;try{$null=Remove-AtaraxiaGuiSession $deleteDeps 'C:\work\Research' 'C:\work\Other\sessions\s1'}catch{$rejectedSessionDelete=$true}
    Assert-True ($rejectedSessionDelete -and $deletedPaths.Count -eq 1) 'Session delete accepted a path outside the owning project or performed a deletion after rejection.'
    $removedProjects=[System.Collections.Generic.List[string]]::new();$removeProjectPort={param($Root,$Name)$removedProjects.Add((Join-Path $Root $Name))|Out-Null}.GetNewClosure();$projectDeleteDeps=$deps.PSObject.Copy();$projectDeleteDeps|Add-Member -NotePropertyName remove_project -NotePropertyValue $removeProjectPort -Force
    $projectRemoved=Remove-AtaraxiaGuiProject $projectDeleteDeps 'C:\work' 'Research'
    Assert-True ($projectRemoved -and $removedProjects.Count -eq 1 -and $removedProjects[0] -eq 'C:\work\Research') 'Project removal did not call the injected adapter for the project directly under the projects root.'
    $outsideProjectRejected=$false;try{$null=Remove-AtaraxiaGuiProject $projectDeleteDeps 'C:\work' '..\outside'}catch{$outsideProjectRejected=$true}
    Assert-True ($outsideProjectRejected -and $removedProjects.Count -eq 1) 'Project removal accepted a path outside the projects root or invoked the adapter after rejection.'
    $directOverview=Build-AtaraxiaGuiProjectSessionOverview 'C:\work' 'Research' 1 $listProjects $resolve $listSessions $recent
    Assert-True ($directOverview.projects.Count -eq 2 -and $directOverview.projects[0].sessions.Count -eq 1 -and $directOverview.recent_sessions.Count -eq 1) 'Project/session overview builder depends on a caller-scope Dependencies variable.'
    $readerCalls=[System.Collections.Generic.List[string]]::new();$jsonReader={param($Path)$readerCalls.Add($Path)|Out-Null;[pscustomobject]@{task_file='session.task.json'}}.GetNewClosure()
    $sessionsWithReader={param($Path,$Reader)if($Reader -isnot [scriptblock]){throw 'Session metadata reader was not forwarded.'};$readerCalls.Add('sessions')|Out-Null;& $Reader (Join-Path $Path 'session.json')|Out-Null;@([pscustomobject]@{path=(Join-Path $Path 'sessions/s1')})}.GetNewClosure()
    $recentWithReader={param($Root,$Max,$Reader)if($Reader -isnot [scriptblock]){throw 'Recent-session metadata reader was not forwarded.'};$readerCalls.Add('recent')|Out-Null;@([pscustomobject]@{project_name='Research'})|Select-Object -First $Max}.GetNewClosure()
    $readerDeps=New-AtaraxiaGuiProjectSessionDependencies $listProjects $resolve $sessionsWithReader $recentWithReader $exists $createProject $renameProject $createSession $renameSession $activate
    $readerDeps|Add-Member -NotePropertyName json_reader -NotePropertyValue $jsonReader
    $readerOverview=Get-AtaraxiaGuiProjectSessionOverview $readerDeps 'C:\work' 'Research' 1
    Assert-True ($readerOverview.projects.Count -eq 2 -and $readerCalls.Contains('sessions') -and $readerCalls.Contains('recent') -and @($readerCalls|Where-Object{$_ -like '*session.json'}).Count -eq 2) 'Project/session overview did not explicitly forward its injected JSON reader to both session stores.'
    $emptyProjects={param($Root)@()};$observedLimit=[pscustomobject]@{value=-1};$recentLimitProbe={param($Root,$Maximum)$observedLimit.value=$Maximum;@()}.GetNewClosure()
    $emptyOverview=Build-AtaraxiaGuiProjectSessionOverview 'C:\work' 'Research' -2 $emptyProjects $resolve $listSessions $recentLimitProbe
    Assert-True ($emptyOverview.projects.Count -eq 0 -and $emptyOverview.recent_sessions -is [System.Array] -and $emptyOverview.recent_sessions.Count -eq 0 -and $observedLimit.value -eq 0) 'Project/session overview did not return a stable empty array or clamp a negative recent-session limit to zero.'
    $noSessions={param($Path)@()};$emptyProjectOverview=Build-AtaraxiaGuiProjectSessionOverview 'C:\work' 'Research' 1 $listProjects $resolve $noSessions $recentLimitProbe
    Assert-True ($emptyProjectOverview.projects.Count -eq 2 -and $emptyProjectOverview.projects[0].sessions -is [System.Array] -and $emptyProjectOverview.projects[0].sessions.Count -eq 0) 'A project with no sessions did not expose a stable empty session array.'
    $projectsCalls=[pscustomobject]@{count=0};$countProjects={param($Root)$projectsCalls.count++;@()}.GetNewClosure();$invalidPortsRejected=$false
    try{$null=Build-AtaraxiaGuiProjectSessionOverview 'C:\work' 'Research' 5 $null $resolve $listSessions $recent}catch{$invalidPortsRejected=$true}
    Assert-True ($invalidPortsRejected -and $projectsCalls.count -eq 0) 'Project/session overview invoked a store before rejecting an incomplete adapter set.'
    $prepared=Prepare-AtaraxiaGuiProject $deps 'C:\work' 'Studio' 'Research'
    Assert-True ($prepared.created_project -and $prepared.activated_project -and $createdProjects[0] -eq 'Studio') 'Preparing a new session project did not create and activate its project.'
    $renamedProject=Rename-AtaraxiaGuiProject $deps 'C:\work' 'Studio' 'Studio2' 'Studio'
    Assert-True ($renamedProject.active_project_changed -and $renamed[0] -eq 'Studio->Studio2') 'Active project rename did not move and reactivate the new project name.'
    $renameState=[pscustomobject]@{name='Research'};$renameEvents=[System.Collections.Generic.List[string]]::new()
    $compensatingRename={param($Root,$Old,$New)if($renameState.name -cne $Old){throw "Unexpected project path rename: $($renameState.name) -> $Old"};$renameEvents.Add("rename:$Old->$New")|Out-Null;$renameState.name=$New;Join-Path $Root $New}.GetNewClosure()
    $failingActivation={param($Name)$renameEvents.Add("activate:$Name")|Out-Null;if($Name -eq 'Research2'){throw 'activation failed'}}.GetNewClosure()
    $compensationFailed=$false;try{$null=Rename-AtaraxiaGuiProject ([pscustomobject]@{rename_project=$compensatingRename;activate_project=$failingActivation}) 'C:\work' 'Research' 'Research2' 'Research'}catch{$compensationFailed=$true}
    Assert-True ($compensationFailed -and $renameState.name -eq 'Research' -and ($renameEvents -join ',') -eq 'rename:Research->Research2,activate:Research2,rename:Research2->Research,activate:Research') 'A failed active-project switch left its renamed project path inconsistent instead of attempting compensation.'
    $failedRollbackEvents=[System.Collections.Generic.List[string]]::new();$failedRollbackState=[pscustomobject]@{name='Research'};$failedRollbackMessage='';$renameWithFailedRollback={param($Root,$Old,$New)$failedRollbackEvents.Add("rename:$Old->$New")|Out-Null;if($Old -eq 'Research2'){throw 'rename rollback failed'};$failedRollbackState.name=$New;Join-Path $Root $New}.GetNewClosure();$activationWithFailure={param($Name)$failedRollbackEvents.Add("activate:$Name")|Out-Null;if($Name -eq 'Research2'){throw 'activation failed'}}.GetNewClosure()
    try{$null=Rename-AtaraxiaGuiProject ([pscustomobject]@{rename_project=$renameWithFailedRollback;activate_project=$activationWithFailure}) 'C:\work' 'Research' 'Research2' 'Research'}catch{$failedRollbackMessage=$_.Exception.Message}
    Assert-True ($failedRollbackMessage -match 'activation failed' -and $failedRollbackMessage -match 'rename rollback failed' -and ($failedRollbackEvents -join ',') -eq 'rename:Research->Research2,activate:Research2,rename:Research2->Research') 'A failed path rollback was masked or triggered an activation against the missing old path.'
    $createFailureEvents=[System.Collections.Generic.List[string]]::new();$createFailed=$false;$failedCreateProject={param($Root,$Name)$createFailureEvents.Add('create')|Out-Null;throw 'project creation failed'}.GetNewClosure();$failedCreateDeps=$deps.PSObject.Copy();$failedCreateDeps.create_project=$failedCreateProject;$failedCreateDeps.activate_project={param($Name)$createFailureEvents.Add('activate')|Out-Null}.GetNewClosure();$failedCreateDeps.create_session={param($Path,$Contracts,$Title)$createFailureEvents.Add('session')|Out-Null}.GetNewClosure()
    try{$null=New-AtaraxiaGuiSessionForProject $failedCreateDeps 'C:\work' 'NewProject' 'Research' ([pscustomobject]@{})}catch{$createFailed=$true}
    Assert-True ($createFailed -and ($createFailureEvents -join ',') -eq 'create') 'Session creation continued after the project store failed.'
    $activationFailureEvents=[System.Collections.Generic.List[string]]::new();$activationFailed=$false;$failedActivationDeps=$deps.PSObject.Copy();$failedActivationDeps.create_project={param($Root,$Name)$activationFailureEvents.Add('create')|Out-Null}.GetNewClosure();$failedActivationDeps.activate_project={param($Name)$activationFailureEvents.Add('activate')|Out-Null;throw 'activation failed'}.GetNewClosure();$failedActivationDeps.create_session={param($Path,$Contracts,$Title)$activationFailureEvents.Add('session')|Out-Null}.GetNewClosure();$failedActivationDeps.remove_project={param($Root,$Name)$activationFailureEvents.Add('remove')|Out-Null}.GetNewClosure()
    try{$null=New-AtaraxiaGuiSessionForProject $failedActivationDeps 'C:\work' 'NewProject' 'Research' ([pscustomobject]@{})}catch{$activationFailed=$true}
    Assert-True ($activationFailed -and ($activationFailureEvents -join ',') -eq 'create,activate,remove') 'Session creation continued after project activation failed or left the newly created project behind.'
    $prepareEvents=[System.Collections.Generic.List[string]]::new();$failedPrepareDeps=$deps.PSObject.Copy();$failedPrepareDeps.create_project={param($Root,$Name)$prepareEvents.Add('create')|Out-Null}.GetNewClosure();$failedPrepareDeps.activate_project={param($Name)$prepareEvents.Add('activate')|Out-Null;throw 'prepare activation failed'}.GetNewClosure();$failedPrepareDeps.remove_project={param($Root,$Name)$prepareEvents.Add('remove')|Out-Null}.GetNewClosure();$prepareFailed=$false
    try{$null=Prepare-AtaraxiaGuiProject $failedPrepareDeps 'C:\work' 'NewProject' 'Research'}catch{$prepareFailed=$true}
    Assert-True ($prepareFailed -and ($prepareEvents -join ',') -eq 'create,activate,remove') 'Project preparation left a newly created directory after activation failed.'
    $sessionFailureEvents=[System.Collections.Generic.List[string]]::new();$failedSessionDeps=$deps.PSObject.Copy();$failedSessionDeps.create_project={param($Root,$Name)$sessionFailureEvents.Add('create')|Out-Null}.GetNewClosure();$failedSessionDeps.activate_project={param($Name)$sessionFailureEvents.Add('activate')|Out-Null}.GetNewClosure();$failedSessionDeps.create_session={param($Path,$Contracts,$Title)$sessionFailureEvents.Add('session')|Out-Null;throw 'session failure'}.GetNewClosure();$failedSessionDeps.remove_project={param($Root,$Name)$sessionFailureEvents.Add('remove')|Out-Null}.GetNewClosure();$newSessionFailed=$false
    try{$null=New-AtaraxiaGuiSessionForProject $failedSessionDeps 'C:\work' 'NewProject' 'Research' ([pscustomobject]@{})}catch{$newSessionFailed=$true}
    Assert-True ($newSessionFailed -and ($sessionFailureEvents -join ',') -eq 'create,activate,session,remove') 'A failed first session creation left a newly created, unused project behind.'
    $cleanupProjectFailed=$false;$failedProjectCleanup=$failedPrepareDeps.PSObject.Copy();$failedProjectCleanup.remove_project={param($Root,$Name)throw 'project cleanup failed'}.GetNewClosure();$cleanupProjectMessage=''
    try{$null=Prepare-AtaraxiaGuiProject $failedProjectCleanup 'C:\work' 'NewProject' 'Research'}catch{$cleanupProjectMessage=$_.Exception.Message;$cleanupProjectFailed=$true}
    Assert-True ($cleanupProjectFailed -and $cleanupProjectMessage -match 'prepare activation failed' -and $cleanupProjectMessage -match 'project cleanup failed') 'Project cleanup failure hid the original activation failure.'
    $sessionResult=New-AtaraxiaGuiSessionForProject $deps 'C:\work' 'Research' 'Research' ([pscustomobject]@{})
    Assert-True ($sessionResult.task_path -eq (Join-Path $sessionResult.session.path 's2.task.json') -and $createdSessions.Count -eq 1) 'Session creation did not return a task selection model.'
    $renamedSession=Rename-AtaraxiaGuiSession $deps 'C:\work\Research\sessions\s1' 'Notes' 'user'
    Assert-True ($renamedSession.title -eq 'Notes' -and $renamedSession.title_source -eq 'user') 'Session title update did not return its updated model.'
    $rejected=$false;try{$null=Resolve-AtaraxiaGuiSessionTaskPath -ProjectPath 'C:\work\Research' -SessionPath 'C:\work\Other\session-1' -ReadMetadata $read}catch{$rejected=$true}
    Assert-True $rejected 'GUI application model accepted a session outside its project.'
    foreach($invalidTaskFile in @('', '..\outside.task.json', 'nested\task.json')){$badRead={param($Path)[pscustomobject]@{task_file=$invalidTaskFile}}.GetNewClosure();$badTaskRejected=$false;try{$null=Resolve-AtaraxiaGuiSessionTaskPath 'C:\work\Research' 'C:\work\Research\sessions\session-1' $badRead}catch{$badTaskRejected=$true};Assert-True $badTaskRejected "GUI session path accepted an unsafe or missing task filename: $invalidTaskFile"}
    $update=Get-AtaraxiaGuiProcessUpdate -Lines @('Run: planner','Result: cycle=1; phase=plan; role=planner','Run: reviewer') -ErrorText "bad`0 error"
    Assert-True ($update.role_events.Count -eq 2 -and $update.role_events[0].role -eq 'planner' -and $update.role_events[1].role -eq 'reviewer' -and $update.result_events.Count -eq 1 -and $update.error_text -eq 'bad error' -and -not $update.PSObject.Properties['next_index']) 'GUI application model did not parse role and completed-result events, sanitize errors, and leave I/O cursor state to the adapter.'
    $rawInvalidResponse='{"value":"'+[char]27+'[31m"}';$markedError='Schema validation failed.'+"`r`n`r`n[ATARAXIA_MODEL_RESPONSE_JSON]`r`nLLMが返したJSON:`r`n"+$rawInvalidResponse
    $modelResponseUpdate=Get-AtaraxiaGuiProcessUpdate -Lines @() -ErrorText $markedError
    Assert-True ($modelResponseUpdate.error_text.Contains('LLMが返したJSON:') -and $modelResponseUpdate.error_text.EndsWith($rawInvalidResponse,[StringComparison]::Ordinal)) 'GUI error handling changed the rejected model JSON while sanitizing the surrounding error text.'
}

Test-Case 'GUI startup plan handles relaunch arguments and splash policy without WPF' {
    . (Join-Path $projectRoot 'scripts/GuiApplication.ps1')
    $scriptPath='C:\Ataraxia Home\scripts\Start-AtaraxiaGui.ps1'
    $configPath='C:\Ataraxia Home\settings\gui config.json'
    $headless=New-AtaraxiaGuiStartupPlan -ScriptPath $scriptPath -ConfigPath $configPath -NoSplash
    Assert-True (-not $headless.show_splash -and $headless.argument_text.Contains('"'+$scriptPath+'"') -and $headless.argument_text.Contains('"'+$configPath+'"') -and $headless.argument_text -match '-NoSplash') 'Startup plan did not preserve quoted paths or the no-splash option.'
    $normal=New-AtaraxiaGuiStartupPlan -ScriptPath $scriptPath
    Assert-True ($normal.show_splash -and $normal.argument_text -notmatch '-NoSplash' -and $normal.argument_text -notmatch '-ConfigPath') 'Default startup plan changed splash behavior or added an absent config path.'
    $guiSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1')
    $pollTickSource=([regex]::Match($guiSource,'(?s)\$pollTick=\{.*?\}\.GetNewClosure\(\)')).Value;$finishFunction=([regex]::Match($guiSource,'(?s)function Finish-AtaraxiaProcess\s*\{.*?\n\}')).Value
    Assert-True ($pollTickSource -match 'Receive-AtaraxiaProcessOutput' -and $pollTickSource -match 'Complete-KoboldCppAcquisitionIfFinished' -and $pollTickSource -notmatch 'Update-KoboldConnectionIndicator|Test-KoboldCppConnection|Test-AtaraxiaGuiPollingIntervalElapsed' -and $finishFunction -match 'Update-KoboldConnectionIndicator' -and $guiSource -notmatch 'Test-AtaraxiaGuiPollingIntervalElapsed') 'KoboldCpp connection status still runs on a timer instead of updating from the latest explicit connection result.'
    Assert-True ($guiSource -match "Write-AtaraxiaGuiWorkflowDebug 'gui_kobold_connection_checked'" -and $guiSource -match 'Get-AtaraxiaGuiKoboldCppReadiness' -and $guiSource -match 'elapsed_ms' -and $guiSource -match 'failure_reason') 'KoboldCpp connection checks do not record endpoint timing and failure reason.'
    . (Join-Path $projectRoot 'scripts/GuiProcessApplication.ps1')
    $request=New-AtaraxiaGuiStartupRelaunchRequest 'C:\Program Files\PowerShell\pwsh.exe' $headless 'C:\Ataraxia Home'
    Assert-True ($request.executable -match 'pwsh\.exe$' -and $request.arguments -eq $headless.argument_text -and $request.working_directory -eq 'C:\Ataraxia Home' -and $request.stdout_path -eq '') 'STA relaunch request did not preserve its startup plan or working directory.'
}

Test-Case 'GUI instance identity is stable per config and differs across configs' {
    . (Join-Path $projectRoot 'scripts/GuiSingleInstance.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-gui-instance-'+[guid]::NewGuid().ToString('N'))
    $config=Join-Path $root 'gui.json';$equivalent=Join-Path $root '.\gui.json';$other=Join-Path $root 'other.json'
    $identity=Get-AtaraxiaGuiInstanceIdentity $config;$same=Get-AtaraxiaGuiInstanceIdentity $equivalent;$sameCase=Get-AtaraxiaGuiInstanceIdentity $config.ToUpperInvariant();$separate=Get-AtaraxiaGuiInstanceIdentity $other
    Assert-True ($identity.config_path -eq [IO.Path]::GetFullPath($config) -and $identity.mutex_name -eq $same.mutex_name -and $identity.activation_event_name -eq $same.activation_event_name -and $identity.mutex_name -eq $sameCase.mutex_name) 'Equivalent or case-variant config paths do not resolve to the same GUI instance identity.'
    Assert-True ($identity.mutex_name -match '^Local\\Ataraxia\.Gui\.' -and $identity.activation_event_name -ne $same.mutex_name -and $identity.mutex_name -ne $separate.mutex_name -and $identity.activation_event_name -ne $separate.activation_event_name) 'GUI instance names are not scoped by normalized config path and Windows session.'
    $rejected=$false;try{$null=Get-AtaraxiaGuiInstanceIdentity ''}catch{$rejected=$true};Assert-True $rejected 'GUI instance identity accepted an empty config path.'
    $start=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1');$viewPort=Get-Content -Raw (Join-Path $projectRoot 'scripts/GuiPresentationPort.ps1');$viewAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfGuiViewAdapter.ps1');$instanceAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/PowerShellGuiSingleInstanceAdapter.ps1')
    Assert-True ($start -match 'Enter-AtaraxiaGuiInstance \(Get-AtaraxiaGuiInstanceIdentity \$ConfigPath\)' -and $start -match 'if\(-not \$script:guiInstance\.is_primary\)\{exit 0\}' -and $start -match 'Test-AtaraxiaGuiActivationRequested \$guiInstanceForPolling' -and $start -match 'activate_window ''main_window''' -and $start -match 'Exit-AtaraxiaGuiInstance \$script:guiInstance' -and $viewPort -match "ValidateSet\('activate_window'" -and $viewAdapter -match "'activate_window'" -and $viewAdapter -match '\$control\.WindowState=\[Windows\.WindowState\]::Normal' -and $instanceAdapter -match 'WaitOne\(0\)' -and $instanceAdapter -match '\$null=\$activationEvent\.Set\(\)') 'GUI startup does not acquire, signal, consume, activate, and release the per-config instance boundary.'
}

Test-Case 'GUI errors are logged with source details without modal dialogs' {
    . (Join-Path $projectRoot 'scripts/GuiErrorLogging.ps1')
    $writes=[System.Collections.Generic.List[string]]::new()
    $append={param($Path,$Contents)$writes.Add(([string]$Path+"`n"+[string]$Contents))}.GetNewClosure()
    $dependencies=New-AtaraxiaGuiErrorLogDependencies $append
    try{throw 'simulated GUI failure'}catch{$record=$_}
    $logged=Write-AtaraxiaGuiErrorLog $record 'test_action' 'C:\AtaraxiaLogs\gui-error.log' $dependencies
    Assert-True ($logged.written -and $logged.path -eq 'C:\AtaraxiaLogs\gui-error.log' -and $writes.Count -eq 1 -and $writes[0] -match 'simulated GUI failure' -and $writes[0] -match 'test_action' -and $writes[0] -match 'Script stack trace:') 'GUI error logging did not persist the exception, context, and script location through its injected writer.'
    $statusText=Format-AtaraxiaGuiErrorStatusText $record 'test_action' $logged
    Assert-True ($statusText -match 'simulated GUI failure' -and $statusText -match 'test_action' -and $statusText -match 'Script stack trace:' -and $statusText -match 'C:\\AtaraxiaLogs\\gui-error\.log') 'Handled GUI error status does not contain copyable exception details and the log path.'
    $failedStatusText=Format-AtaraxiaGuiErrorStatusText $record 'test_action' ([pscustomobject]@{written=$false;path='C:\AtaraxiaLogs\gui-error.log';error='disk unavailable'})
    Assert-True ($failedStatusText -match 'simulated GUI failure' -and $failedStatusText -match 'disk unavailable') 'GUI status loses exception details when the error log cannot be written.'
    $guiSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1')
    Assert-True ($guiSource -notmatch 'Show-AtaraxiaMessageDialog[^\r\n]*-Kind error' -and $guiSource -match 'Write-AtaraxiaGuiErrorLog' -and $guiSource -match 'Dispatcher\.Add_UnhandledException' -and $guiSource -match 'AppDomain\]::CurrentDomain\.Add_UnhandledException' -and $guiSource -match 'Format-AtaraxiaGuiErrorStatusText' -and $guiSource -notmatch '\$eventArgs\.Handled\s*=\s*\$true') 'Unhandled GUI failures are not logged before exit, or handled failures do not expose details in the copyable status.'
}

Test-Case 'Workflow diagnostics append structured process events without query text' {
    . (Join-Path $projectRoot 'scripts/WorkflowDebugLogging.ps1')
    $writes=[System.Collections.Generic.List[object]]::new();$append={param($Path,$Contents)$writes.Add([pscustomobject]@{path=$Path;contents=$Contents})}.GetNewClosure();$dependencies=New-AtaraxiaWorkflowDebugLogDependencies $append
    $result=Write-AtaraxiaWorkflowDebugEvent 'agent_role_started' ([ordered]@{role='core';phase='Core';query_length=5}) 'C:\AtaraxiaLogs\gui-workflow-debug.jsonl' $dependencies
    $record=ConvertFrom-Json -InputObject $writes[0].contents -ErrorAction Stop
    Assert-True ($result.written -and $result.path -eq 'C:\AtaraxiaLogs\gui-workflow-debug.jsonl' -and $record.event -eq 'agent_role_started' -and $record.data.role -eq 'core' -and $record.data.query_length -eq 5 -and $writes.Count -eq 1 -and $writes[0].contents -notmatch 'こんにちは') 'Workflow diagnostics did not append query-free structured events through the injected writer.'
    $runner=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw
    Assert-True ($runner -match '\[Console\]::Error\.WriteLine\(\$failureOutput\)' -and $runner -match '\$failureOutput=Format-AgentFailureOutput \$_' -and $runner -match 'exception=\$failureMessage' -and $runner -match '\$Host\.SetShouldExit\(1\)' -and $runner -match 'agent_runner_failed' -and $runner -match 'planned_roles' -and $runner -match 'next_stage=\[string\]\$stage\.default_next' -and $runner -match 'core_workflow_roles_normalized' -and $runner -match 'proposed_roles' -and $runner -match 'normalized_roles' -and $runner -notmatch 'planned_initial_stage') 'Agent failures do not send the formatted output to redirected stderr while keeping concise diagnostics, or Core role proposals are not recorded separately from normalized role IDs.'
    Assert-True ($runner -match 'duration_ms=\$roleTimer\.ElapsedMilliseconds') 'Role invocation diagnostics must report measured durations.'
    Assert-True ($runner -match '\[string\[\]\]\$proposedRoles' -and $runner -match '\[string\[\]\]\$normalizedRoles') 'Core proposal and normalized role ID fields must remain JSON arrays when they contain one role.'
}

Test-Case 'Workflow diagnosis selects the latest run and reports its failure without conversation text' {
    . (Join-Path $projectRoot 'scripts/Get-AtaraxiaWorkflowDiagnosis.ps1')
    $log=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-workflow-diagnosis-'+[guid]::NewGuid().ToString('N')+'.jsonl')
    $records=@(
        [pscustomobject]@{timestamp_utc='2026-11-28T09:00:00Z';process_id=100;event='gui_request_received';data=@{}},
        [pscustomobject]@{timestamp_utc='2026-11-28T09:00:01Z';process_id=100;event='gui_agent_process_started';data=@{process_id=101}},
        [pscustomobject]@{timestamp_utc='2026-11-28T09:00:02Z';process_id=101;event='agent_runner_failed';data=@{exception_type='old';exception='old failure'}},
        [pscustomobject]@{timestamp_utc='2026-11-28T10:00:00Z';process_id=200;event='gui_request_received';data=@{user_query='PRIVATE_USER_QUERY'}},
        [pscustomobject]@{timestamp_utc='2026-11-28T10:00:01Z';process_id=200;event='gui_agent_process_started';data=@{process_id=201}},
        [pscustomobject]@{timestamp_utc='2026-11-28T10:00:02Z';process_id=201;event='agent_role_invocation_completed';data=@{role='session_namer'}},
        [pscustomobject]@{timestamp_utc='2026-11-28T10:00:03Z';process_id=201;event='agent_runner_failed';data=@{exception_type='SchemaError';exception='expected array';script='scripts/StructuredData.ps1';line=255}}
    )
    try {
        [IO.File]::WriteAllLines($log,@($records|ForEach-Object{ConvertTo-Json -InputObject $_ -Compress -Depth 5})+[string[]]@('{partial'),[Text.UTF8Encoding]::new($false))
        $diagnosis=Get-AtaraxiaWorkflowDiagnosis $log
        Assert-True ($diagnosis.agent_process_id -eq 201 -and $diagnosis.failure.exception_type -eq 'SchemaError' -and $diagnosis.failure.script -eq 'scripts/StructuredData.ps1' -and $diagnosis.failure.line -eq 255) 'Diagnosis did not select the latest run or preserve its source location.'
        Assert-True ($diagnosis.roles_completed.Count -eq 1 -and $diagnosis.roles_completed[0] -eq 'session_namer' -and $diagnosis.invalid_line_count -eq 1 -and $diagnosis.summary -eq 'expected array') 'Diagnosis did not summarize completed roles, failure, or a partial log line.'
        Assert-True (($diagnosis|ConvertTo-Json -Depth 8) -notmatch 'PRIVATE_USER_QUERY') 'Diagnosis output included conversation text.'
    } finally { Remove-Item -LiteralPath $log -Force -ErrorAction SilentlyContinue }
    $idleLog=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-workflow-idle-'+[guid]::NewGuid().ToString('N')+'.jsonl')
    try {
        $idleEvent=[pscustomobject]@{timestamp_utc='2026-11-28T11:00:00Z';process_id=300;event='gui_conversation_refreshed';data=@{history_count=0}}
        [IO.File]::WriteAllText($idleLog,(ConvertTo-Json -InputObject $idleEvent -Compress -Depth 5)+[Environment]::NewLine,[Text.UTF8Encoding]::new($false))
        $idleDiagnosis=Get-AtaraxiaWorkflowDiagnosis $idleLog
        Assert-True ($idleDiagnosis.summary -eq 'エージェント実行イベントが見つかりません。') 'Diagnosis reported a clean run when no agent execution was recorded.'
    } finally { Remove-Item -LiteralPath $idleLog -Force -ErrorAction SilentlyContinue }
}

Test-Case 'Theme selection failures are logged without escaping the GUI event' {
    $guiSource=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1')
    $themeAction=[regex]::Match($guiSource,"(?m)^Register-AtaraxiaGuiViewAction .*'theme_selector'.*$").Value
    $saveFunction=[regex]::Match($guiSource,'(?s)function Save-AtaraxiaThemePreference[^\r\n]*\{.*?\r?\n\}').Value
    Assert-True ($themeAction -match 'try\{Save-AtaraxiaThemePreference' -and $themeAction -match 'catch\{Report-AtaraxiaGuiError \$_ ''save_theme''\}' -and $saveFunction -match '\$ThemeSelector\.SelectedValue=\$script:themeState\.preference') 'Theme persistence errors can escape the WPF selection event or leave an uncommitted value selected.'
}

Test-Case 'GUI localized presentation model resolves labels and theme options' {
    . (Join-Path $projectRoot 'scripts/GuiLocalizedPresentation.ps1')
    $text={param($Key)"translated:$Key"}
    $presentation=New-AtaraxiaGuiLocalizedPresentation $text
    Assert-True ($presentation.window_title -eq '' -and $presentation.status_ready -eq 'translated:gui_ready' -and $presentation.labels.settings_general -eq 'translated:gui_task_settings' -and $presentation.labels.project_group -eq 'translated:gui_projects' -and $presentation.labels.session_name -eq 'translated:gui_session_name' -and $presentation.labels.request_hint -eq 'translated:gui_request_hint' -and $presentation.menu_labels.copy_request -eq 'translated:gui_copy_request' -and $presentation.menu_labels.edit_request -eq 'translated:gui_edit_request' -and $null -eq $presentation.tooltips.PSObject.Properties['edit_last'] -and $null -eq $presentation.tooltips.PSObject.Properties['new_project'] -and $presentation.theme_options.Count -eq 3 -and $presentation.theme_options[0].key -eq 'system' -and $presentation.theme_options[2].label -eq 'translated:gui_theme_dark') 'Localized presentation data omitted the session label or user-query actions, or retained retired tooltips.'
    $missingResolverRejected=$false;try{$null=New-AtaraxiaGuiLocalizedPresentation $null}catch{$missingResolverRejected=$true};Assert-True $missingResolverRejected 'Localized presentation accepted a missing translation resolver.'
}

Test-Case 'GUI screen state initializes and resets task-scoped workflow state' {
    . (Join-Path $projectRoot 'scripts/GuiScreenState.ps1')
    $state=New-AtaraxiaGuiScreenState
    Assert-True ($state.task_path -eq '' -and -not $state.editing -and $state.pending_session_project -eq '' -and $state.project_tree_expanded.Count -eq 0 -and -not $state.recent_sessions_expanded) 'GUI screen state did not initialize its defaults.'
    $state.editing=$true;$state.pending_session_project='Draft';$state.project_tree_expanded=@{Research=$true};$state.recent_sessions_expanded=$true
    $loaded=Set-AtaraxiaGuiScreenTask $state (Join-Path $env:TEMP 'screen.task.json')
    Assert-True ([IO.Path]::IsPathRooted($loaded.task_path) -and -not $loaded.editing -and $loaded.pending_session_project -eq '') 'Loading a task did not normalize its path or clear pending/editing state.'
    $reset=Reset-AtaraxiaGuiScreenTask $loaded
    Assert-True ($reset.task_path -eq '' -and -not $reset.editing -and $reset.pending_session_project -eq '' -and $reset.project_tree_expanded.Research -and $reset.recent_sessions_expanded) 'Task reset did not clear task state while preserving drawer state.'
    $rejected=$false;try{$null=Set-AtaraxiaGuiScreenTask $state ''}catch{$rejected=$true};Assert-True $rejected 'GUI screen state accepted an empty task path.'
}

Test-Case 'GUI process state tracks output cursor role and terminal transitions' {
    . (Join-Path $projectRoot 'scripts/GuiProcessState.ps1')
    $state=New-AtaraxiaGuiProcessState
    Assert-True ($state.phase -eq 'idle' -and $state.output_line_count -eq 0 -and $state.current_role -eq '' -and $null -eq $state.exit_code) 'GUI process state did not initialize as idle.'
    $state=Start-AtaraxiaGuiProcessState $state
    $update=[pscustomobject]@{role_events=@([pscustomobject]@{role='planner'},[pscustomobject]@{role='reviewer'});next_index=8;error_text=''}
    $state=Update-AtaraxiaGuiProcessState $state $update
    Assert-True ($state.phase -eq 'running' -and $state.output_line_count -eq 8 -and $state.current_role -eq 'reviewer') 'GUI process state did not accept a valid role/output update.'
    $completed=Complete-AtaraxiaGuiProcessState $state 0
    Assert-True ($completed.phase -eq 'completed' -and $completed.exit_code -eq 0 -and $completed.current_role -eq '' -and $completed.output_line_count -eq 8) 'GUI process completion did not retain its cursor or clear transient role state.'
    $stopState=Start-AtaraxiaGuiProcessState (New-AtaraxiaGuiProcessState);$stopState=Update-AtaraxiaGuiProcessState $stopState $update;$stopped=Stop-AtaraxiaGuiProcessState $stopState
    Assert-True ($stopped.phase -eq 'stopped' -and $stopped.exit_code -eq $null -and $stopped.output_line_count -eq 8) 'GUI process stop did not retain output progress.'
    $regressionState=Start-AtaraxiaGuiProcessState (New-AtaraxiaGuiProcessState);$regressionState=Update-AtaraxiaGuiProcessState $regressionState $update
    $rejected=$false;try{$null=Update-AtaraxiaGuiProcessState $regressionState ([pscustomobject]@{role_events=@();next_index=2})}catch{$rejected=$true};Assert-True $rejected 'GUI process state accepted a regressing output cursor.'
}

Test-Case 'GUI process application coordinates polling completion and rollback intent' {
    . (Join-Path $projectRoot 'scripts/GuiProcessState.ps1')
    . (Join-Path $projectRoot 'scripts/GuiApplication.ps1')
    . (Join-Path $projectRoot 'scripts/GuiProcessApplication.ps1')
    $state=Start-AtaraxiaGuiProcessState (New-AtaraxiaGuiProcessState)
    $reader={param($Stdout,$Stderr,$StartIndex)[pscustomobject]@{lines=@('Run: planner','Result: cycle=1; phase=plan; role=planner','Run: reviewer');next_index=4;error_text=''}}
    $poll=Invoke-AtaraxiaGuiProcessPoll $state 'out' 'err' $reader
    Assert-True ($poll.state.current_role -eq 'reviewer' -and $poll.state.output_line_count -eq 4 -and $poll.presentation.kind -eq 'role' -and $poll.presentation.role -eq 'reviewer' -and $poll.conversation_updated) 'Process polling did not combine adapter output with role parsing, report refresh signals, and state updates.'
    $roleStarted=Invoke-AtaraxiaGuiProcessPoll (Start-AtaraxiaGuiProcessState (New-AtaraxiaGuiProcessState)) 'out' 'err' {param($Stdout,$Stderr,$StartIndex)[pscustomobject]@{lines=@('Run: reviewer');next_index=1;error_text=''}}
    Assert-True $roleStarted.conversation_updated 'GUI polling does not refresh the conversation when an empty role result starts.'
    $success=Complete-AtaraxiaGuiProcess $poll.state 0 'C:\tasks\one.task.json'
    $failure=Complete-AtaraxiaGuiProcess (Start-AtaraxiaGuiProcessState (New-AtaraxiaGuiProcessState)) 7 ''
    $failureWithOutput=Complete-AtaraxiaGuiProcess (Start-AtaraxiaGuiProcessState (New-AtaraxiaGuiProcessState)) 0 'C:\tasks\one.task.json' 'Token count request failed.'
    $modelJsonFailure='LLM の結果が JSON Schema に適合しません ($.workflow): required property is missing'+"`r`n`r`n"+'LLMが返したJSON:'+"`r`n"+'{"result":"No workflow returned."}'
    $failureWithModelJson=Complete-AtaraxiaGuiProcess (Start-AtaraxiaGuiProcessState (New-AtaraxiaGuiProcessState)) 1 'C:\tasks\one.task.json' $modelJsonFailure
    Assert-True ($success.state.phase -eq 'completed' -and $success.presentation.kind -eq 'ready' -and $success.refresh_session -and $failure.presentation.kind -eq 'failure' -and -not $failure.refresh_session -and $failureWithOutput.presentation.kind -eq 'failure' -and $failureWithOutput.presentation.text -eq 'Token count request failed.' -and $failureWithModelJson.presentation.text -ceq $modelJsonFailure) 'Process completion did not preserve errors and the complete rejected model JSON for the status and copy action.'
    $rollback=New-AtaraxiaGuiRollbackRequest 'C:\tasks\one.task.json' 'C:\app\configs\config.json'
    $noRollback=New-AtaraxiaGuiRollbackRequest '' 'C:\app\configs\config.json'
    Assert-True ($rollback.required -and $rollback.task_path -eq [IO.Path]::GetFullPath('C:\tasks\one.task.json') -and $rollback.config_path -eq [IO.Path]::GetFullPath('C:\app\configs\config.json') -and -not $noRollback.required) 'Rollback decision contains invalid task/configuration paths or runs without a loaded task.'
    $launch=New-AtaraxiaGuiAgentLaunchRequest 'C:\Program Files\PowerShell\pwsh.exe' 'C:\app\scripts\Invoke-Agent.ps1' 'C:\tasks\one.task.json' 'C:\app\configs\config.json' 'C:\app' 'C:\temp\agent.out' 'C:\temp\agent.err' 'C:\AtaraxiaLogs\gui-workflow-debug.jsonl'
    Assert-True ($launch.executable -match 'pwsh\.exe$' -and $launch.working_directory -eq [IO.Path]::GetFullPath('C:\app') -and $launch.arguments -match '-Run' -and $launch.arguments -match '-Step -1' -and $launch.arguments -match '-WorkflowDebugLogPath' -and $launch.arguments -match 'gui-workflow-debug\.jsonl' -and $launch.stdout_path -eq 'C:\temp\agent.out' -and $launch.stderr_path -eq 'C:\temp\agent.err') 'GUI application did not create a process launch request with task, config, output, and workflow diagnostic paths.'
    $serviceRequest=New-AtaraxiaGuiChildProcessRequest 'C:\models\koboldcpp.exe' '--port 5001' 'C:\models'
    $rejected=$false;try{$null=New-AtaraxiaGuiChildProcessRequest 'C:\models\koboldcpp.exe' '--port 5001' 'C:\models' 'C:\temp\only.out' ''}catch{$rejected=$true}
    Assert-True ($serviceRequest.executable -match 'koboldcpp\.exe$' -and $serviceRequest.stdout_path -eq '' -and $rejected) 'Managed service launch request did not support no redirection or reject an incomplete output pair.'
    $rollbackLaunch=New-AtaraxiaGuiRollbackLaunchRequest 'C:\Program Files\PowerShell\pwsh.exe' 'C:\app\scripts\Invoke-Agent.ps1' 'C:\tasks\one.task.json' 'C:\app\configs\config.json' 'C:\app' 'C:\temp\rollback.out' 'C:\temp\rollback.err'
    Assert-True ($rollbackLaunch.required -and $rollbackLaunch.arguments -match '-Rollback' -and $rollbackLaunch.arguments -match 'config\.json') 'GUI application did not create a rollback process request.'
}

Test-Case 'GUI process adapter validates external process requests before launch' {
    . (Join-Path $projectRoot 'scripts/adapters/PowerShellGuiProcessAdapter.ps1')
    $rejected=$false;try{$null=Start-AtaraxiaGuiChildProcess ([pscustomobject]@{executable='';arguments='';working_directory='';stdout_path='';stderr_path=''})}catch{$rejected=$true};Assert-True $rejected 'GUI process adapter accepted an invalid executable or working directory.'
    $rejected=$false;try{$null=Get-AtaraxiaGuiChildProcessStatus $null}catch{$rejected=$true};Assert-True $rejected 'GUI process status adapter accepted a missing process handle.'
    $rejected=$false;try{$null=Stop-AtaraxiaGuiChildProcess $null}catch{$rejected=$true};Assert-True $rejected 'GUI process stop adapter accepted a missing process handle.'
    $shutdownProcess=[pscustomobject]@{HasExited=$false;KillCount=0;Disposed=$false};$shutdownProcess|Add-Member ScriptMethod Refresh {}; $shutdownProcess|Add-Member ScriptMethod Kill {$this.KillCount++;$this.HasExited=$true};$shutdownProcess|Add-Member ScriptMethod WaitForExit {param($WaitMilliseconds)$this.HasExited};$shutdownProcess|Add-Member ScriptMethod Dispose {$this.Disposed=$true}
    $shutdownResult=Stop-AtaraxiaGuiChildProcess $shutdownProcess 100
    Assert-True ($shutdownResult.was_running -and $shutdownResult.has_exited -and $shutdownProcess.KillCount -eq 1 -and $shutdownProcess.Disposed) 'Managed child process shutdown did not kill, wait for, and dispose its process handle.'
    . (Join-Path $projectRoot 'scripts/adapters/KoboldCppApiAdapter.ps1')
    $fakeProcess=[pscustomobject]@{HasExited=$false;KillCount=0};$fakeProcess|Add-Member ScriptMethod Refresh {}; $fakeProcess|Add-Member ScriptMethod Kill {$this.HasExited=$true;$this.KillCount++}
    Request-AtaraxiaGuiChildProcessStop $fakeProcess
    Assert-True ($fakeProcess.KillCount -eq 1 -and $fakeProcess.HasExited) 'KoboldCpp stop request did not issue a non-blocking process termination request.'
    $koboldApiAdapter=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/adapters/KoboldCppApiAdapter.ps1') -Raw -Encoding UTF8
    Assert-True ($koboldApiAdapter -match '\$Uri\.IsLoopback' -and $koboldApiAdapter -match '\$request\.Proxy\s*=\s*\$null') 'KoboldCpp HTTP readiness checks do not bypass system proxies for loopback endpoints.'
    $guiComposition=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1') -Raw -Encoding UTF8
    Assert-True ($guiComposition -match 'Request-AtaraxiaGuiChildProcessStop' -and $guiComposition -notmatch 'koboldStopRequestedAt|AddSeconds\(10\)' -and $guiComposition -match 'Get-AtaraxiaGuiKoboldCppReadiness') 'KoboldCpp stop status still uses an elapsed-time cutoff or TCP-only readiness.'
    $shutdownStart=$guiComposition.LastIndexOf('} finally {');$shutdownTail=if($shutdownStart -ge 0){$guiComposition.Substring($shutdownStart)}else{''}
    Assert-True ($shutdownTail -match 'Stop-KoboldCppOnGuiExit' -and $guiComposition -match 'function Stop-KoboldCppOnGuiExit' -and $guiComposition -match 'Stop-AtaraxiaGuiChildProcess \$process') 'GUI shutdown does not stop its own managed KoboldCpp process through the process adapter.'
    $guiScript=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1')
    $koboldStart=[regex]::Match($guiScript,'(?s)function Start-KoboldCppFromGui\s*\{.*?\n\}').Value;$koboldSetup=[regex]::Match($guiScript,'(?s)function Start-KoboldCppAcquisitionIfMissing\s*\{.*?\n\}').Value
    Assert-True ($koboldStart -match 'Start-AtaraxiaGuiChildProcess' -and $koboldStart -match 'koboldStdoutPath' -and $koboldStart -match 'koboldStderrPath' -and $koboldStart -notmatch 'Start-Process' -and $koboldSetup -match 'Start-AtaraxiaGuiChildProcess' -and $koboldSetup -notmatch 'Start-Process' -and $guiScript -match 'Get-AtaraxiaGuiChildProcessFailure' -and $guiScript -notmatch '\$script:koboldProcess\.(Kill|WaitForExit|Refresh|Dispose)\(') 'KoboldCpp managed process creation, startup diagnostics, or lifecycle bypasses the shared process adapter.'
    $koboldAcquisitionCompletion=[regex]::Match($guiScript,'(?s)function Complete-KoboldCppAcquisitionIfFinished\s*\{.*?\n\}').Value
    Assert-True ($koboldSetup -match 'Start-KoboldCppFromGui' -and $koboldAcquisitionCompletion -match 'Start-KoboldCppFromGui' -and $guiScript -match 'Start-KoboldCppAcquisitionIfMissing') 'GUI startup does not start an installed KoboldCpp immediately or launch it after acquisition completes.'
}

Test-Case 'KoboldCpp startup failures preserve exit code and captured diagnostics' {
    . (Join-Path $projectRoot 'scripts/GuiApplication.ps1')
    $failure=Get-AtaraxiaGuiChildProcessFailure 17 'console output' 'model initialization failed'
    Assert-True ($failure -match '17' -and $failure -match 'model initialization failed' -and $failure -match 'console output') 'KoboldCpp startup failure omitted its exit code or captured output.'
    Assert-True ($null -eq (Get-AtaraxiaGuiChildProcessFailure 0 '' '')) 'A successful child process was reported as a startup failure.'
}

Test-Case 'GUI navigation model resolves settings and conversation visibility' {
    . (Join-Path $projectRoot 'scripts/GuiNavigationState.ps1')
    $state=New-AtaraxiaGuiNavigationState
    Assert-True ($state.page -eq 'conversation' -and $state.project_drawer_open) 'GUI navigation did not start on the conversation page with the project drawer open.'
    $settings=Set-AtaraxiaGuiNavigationState $state 'open_settings'
    Assert-True ($settings.state.page -eq 'settings' -and -not $settings.state.project_drawer_open -and -not $settings.visibility.conversation_page -and $settings.visibility.settings_panel -and -not $settings.visibility.project_drawer) 'Opening settings did not resolve exclusive settings visibility.'
    $conversation=Set-AtaraxiaGuiNavigationState $settings.state 'close_settings'
    Assert-True ($conversation.state.page -eq 'conversation' -and $conversation.state.project_drawer_open -and $conversation.visibility.conversation_page -and -not $conversation.visibility.settings_panel -and $conversation.visibility.project_drawer) 'Closing settings did not restore conversation and project drawer visibility.'
    $rejected=$false;try{$null=Set-AtaraxiaGuiNavigationState $state 'unknown'}catch{$rejected=$true};Assert-True $rejected 'GUI navigation accepted an unknown action.'
}

Test-Case 'WPF localized presentation adapter applies neutral labels and theme choices' {
    . (Join-Path $projectRoot 'scripts/GuiLocalizedPresentation.ps1')
    . (Join-Path $projectRoot 'scripts/adapters/WpfGuiViewAdapter.ps1')
    $guiComposition=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1') -Raw -Encoding UTF8
    $localizedMap=[regex]::Match($guiComposition,'(?s)\$script:localizedControls=@\{(?<map>.*?)\}').Groups['map'].Value
    $localizedKeys=@([regex]::Matches($localizedMap,'(?:^|;)\s*(?<key>[A-Za-z_][A-Za-z0-9_]*)\s*=')|ForEach-Object{$_.Groups['key'].Value})
    $presentation=New-AtaraxiaGuiLocalizedPresentation {param($Key)"translated:$Key"}
    $controls=@{window=[pscustomobject]@{Title='old';Tag='old';Resources=@{ThemeOptionTemplate='theme-template'}};theme_selector=[pscustomobject]@{ItemsSource=@();ItemTemplate=$null;SelectedValuePath='';SelectedValue=''} }
    $bindings=@{settings_general_title='labels.settings_general';config_label='labels.runtime_config';theme_label='labels.theme';settings_model_title='labels.settings_model';thinking_mode='labels.thinking_mode';project_group_title='labels.project_group';recent_sessions_title='labels.recent_sessions';new_project_label='labels.new_project';session_name_label='labels.session_name';workspace_label='labels.working_directory';browse_config='tooltips.browse_config';browse_task='tooltips.open_task';browse_workspace='tooltips.browse_folder';model_file_label='labels.model_file';refresh_models='tooltips.refresh_models';conversation_label='labels.conversation';scroll_latest='tooltips.scroll_to_latest';run_task='tooltips.send_run';copy_status_button='tooltips.copy_status';reload_parameter_preset='labels.parameter_preset_reload';save_parameter_preset='labels.parameter_preset_save';save_as_parameter_preset='labels.parameter_preset_save_as';rename_parameter_preset='labels.parameter_preset_rename';delete_parameter_preset='labels.parameter_preset_delete'}
    foreach($target in $bindings.Keys){$property=if($target -eq 'thinking_mode'){'Content'}elseif($target -in @('reload_parameter_preset','save_parameter_preset','save_as_parameter_preset','rename_parameter_preset','delete_parameter_preset')){'ToolTip'}elseif($bindings[$target].StartsWith('labels.')){'Text'}else{'ToolTip'};$controls[$target]=[pscustomobject]@{};$controls[$target]|Add-Member -NotePropertyName $property -NotePropertyValue ''}
    Set-AtaraxiaWpfLocalizedPresentation $controls $presentation 'dark'
    foreach($target in $bindings.Keys){Assert-True ($localizedKeys -contains $target) "GUI composition root does not map localized WPF control: $target"}
    Assert-True ($controls.settings_general_title.Text -eq 'translated:gui_task_settings' -and $controls.project_group_title.Text -eq 'translated:gui_projects' -and $controls.new_project_label.Text -eq 'translated:gui_new_project' -and $controls.session_name_label.Text -eq 'translated:gui_session_name' -and $controls.thinking_mode.Content -eq 'translated:gui_thinking_mode' -and $controls.copy_status_button.ToolTip -eq 'translated:gui_copy_status' -and $controls.reload_parameter_preset.ToolTip -eq 'translated:gui_parameter_preset_reload' -and $controls.save_parameter_preset.ToolTip -eq 'translated:gui_parameter_preset_save' -and $controls.delete_parameter_preset.ToolTip -eq 'translated:gui_parameter_preset_delete' -and $controls.window.Tag -eq 'translated:gui_copy_request' -and $controls.window.Title -eq '' -and $controls.theme_selector.ItemsSource.Count -eq 3 -and $controls.theme_selector.ItemTemplate -eq 'theme-template' -and $controls.theme_selector.SelectedValuePath -eq 'key' -and $controls.theme_selector.SelectedValue -eq 'dark') 'WPF localized presentation adapter failed to map translated display values to controls.'
}

Test-Case 'GUI input layout model calculates bounded multiline height' {
    . (Join-Path $projectRoot 'scripts/GuiInputLayout.ps1')
    $single=Get-AtaraxiaGuiInputHeight 1 14 8 48 160;$multi=Get-AtaraxiaGuiInputHeight 4 14 8 48 160;$bounded=Get-AtaraxiaGuiInputHeight 20 14 8 48 160;$fallback=Get-AtaraxiaGuiInputHeight 2 0 10 48 160;$empty=Get-AtaraxiaGuiInputHeight 0 14 8 48 160
    Assert-True ($single -eq 48 -and $multi -eq 92 -and $bounded -eq 160 -and $fallback -eq 52 -and $empty -eq 48) 'Multiline height did not account for line count and vertical padding within the configured bounds.'
    foreach($parameters in @(@(2,14,-1,48,160),@(2,14,8,160,48),@(2,[double]::NaN,8,48,160))){$rejected=$false;try{$null=Get-AtaraxiaGuiInputHeight @parameters}catch{$rejected=$true};Assert-True $rejected 'Input height accepted invalid padding, font size, or height bounds.'}
}

Test-Case 'GUI view port separates presentation updates from the UI framework' {
    . (Join-Path $projectRoot 'scripts/GuiPresentationPort.ps1')
    . (Join-Path $projectRoot 'scripts/GuiInputLayout.ps1')
    $calls=[System.Collections.Generic.List[object]]::new()
    $setItems={param($Target,$Items)$calls.Add([pscustomobject]@{kind='items';target=$Target;items=@($Items)})}.GetNewClosure()
    $setValue={param($Target,$Value)$calls.Add([pscustomobject]@{kind='value';target=$Target;value=$Value})}.GetNewClosure()
    $bindAction={param($Target,$Action,$Handler)$calls.Add([pscustomobject]@{kind='action';target=$Target;action=$Action;handler=$Handler})}.GetNewClosure()
    $schedule={param($Priority,$Callback)$calls.Add([pscustomobject]@{kind='schedule';priority=$Priority;callback=$Callback})}.GetNewClosure()
    $startTimer={param($Interval,$Callback)$handle=[pscustomobject]@{interval=$Interval;callback=$Callback};$calls.Add([pscustomobject]@{kind='timer_start';handle=$handle});return $handle}.GetNewClosure()
    $stopTimer={param($Handle)$calls.Add([pscustomobject]@{kind='timer_stop';handle=$Handle})}.GetNewClosure()
    $wait={param($Milliseconds)$calls.Add([pscustomobject]@{kind='wait';milliseconds=$Milliseconds})}.GetNewClosure()
    $registerTarget={param($Target,$Handle)$calls.Add([pscustomobject]@{kind='target';target=$Target;handle=$Handle})}.GetNewClosure()
    $setClipboard={param($Text)$calls.Add([pscustomobject]@{kind='clipboard';text=$Text})}.GetNewClosure()
    $invokeViewOperation={param($Operation,$Target,$Value)$calls.Add([pscustomobject]@{kind='view_operation';operation=$Operation;target=$Target;value=$Value})}.GetNewClosure()
    $port=New-AtaraxiaGuiViewPort $setItems $setValue $bindAction $schedule $startTimer $stopTimer $wait $registerTarget $setClipboard $invokeViewOperation
    $rows=@([pscustomobject]@{id='s1'},[pscustomobject]@{id='s2'})
    Set-AtaraxiaGuiViewItems $port 'sessions' $rows
    Set-AtaraxiaGuiViewValue $port 'status' 'Ready'
    $handler={param($Sender,$EventArgs)};Register-AtaraxiaGuiViewAction $port 'session_selector' 'selection_change' $handler
    $deferred={};Schedule-AtaraxiaGuiViewCallback $port 'layout_idle' $deferred
    $tick={};$timer=Start-AtaraxiaGuiViewTimer $port 250 $tick;Stop-AtaraxiaGuiViewTimer $port $timer;Wait-AtaraxiaGuiViewDelay $port 400
    Set-AtaraxiaGuiClipboardText $port 'session-123'
    Invoke-AtaraxiaGuiViewOperation $port activate_window 'main_window'
    Invoke-AtaraxiaGuiViewOperation $port focus 'goal'
    Invoke-AtaraxiaGuiViewOperation $port set_text_focus_end 'goal' 'Draft request'
    Invoke-AtaraxiaGuiViewOperation $port scroll_to_end 'conversation_scroll'
    Invoke-AtaraxiaGuiViewOperation $port toggle_expanded 'recent_sessions_group'
    Invoke-AtaraxiaGuiViewOperation $port open_context_menu 'other_session'
    Invoke-AtaraxiaGuiViewOperation $port sync_scroll_to_latest_visibility 'scroll_latest' 'conversation_scroll'
    Invoke-AtaraxiaGuiViewOperation $port update_multiline_input_height 'goal'
    Assert-True ($calls.Count -eq 16 -and $calls[0].kind -eq 'items' -and $calls[0].target -eq 'sessions' -and $calls[0].items.Count -eq 2 -and $calls[1].value -eq 'Ready' -and $calls[2].action -eq 'selection_change' -and $calls[2].handler -eq $handler -and $calls[3].kind -eq 'schedule' -and $calls[3].priority -eq 'layout_idle' -and $calls[3].callback -eq $deferred -and $calls[4].handle.interval -eq 250 -and $calls[5].handle -eq $timer -and $calls[6].milliseconds -eq 400 -and $calls[7].kind -eq 'clipboard' -and $calls[7].text -eq 'session-123' -and $calls[8].operation -eq 'activate_window' -and $calls[9].operation -eq 'focus' -and $calls[10].value -eq 'Draft request' -and $calls[11].operation -eq 'scroll_to_end' -and $calls[12].operation -eq 'toggle_expanded' -and $calls[13].operation -eq 'open_context_menu' -and $calls[14].operation -eq 'sync_scroll_to_latest_visibility' -and $calls[15].operation -eq 'update_multiline_input_height') 'Framework-neutral view port did not relay view updates, actions, clipboard, activation, view operations, timers, and delays.'
    $missingRejected=$false;try{$null=New-AtaraxiaGuiViewPort $null $setValue $bindAction $schedule $startTimer $stopTimer $wait $registerTarget $setClipboard $invokeViewOperation}catch{$missingRejected=$true}
    $missingClipboardRejected=$false;try{$null=New-AtaraxiaGuiViewPort $setItems $setValue $bindAction $schedule $startTimer $stopTimer $wait $registerTarget $null}catch{$missingClipboardRejected=$true}
    $missingViewOperationRejected=$false;try{$null=New-AtaraxiaGuiViewPort $setItems $setValue $bindAction $schedule $startTimer $stopTimer $wait $registerTarget $setClipboard $null}catch{$missingViewOperationRejected=$true}
    Assert-True ($missingRejected -and $missingClipboardRejected -and $missingViewOperationRejected) 'View port accepted a missing UI adapter operation.'
    . (Join-Path $projectRoot 'scripts/adapters/WpfGuiViewAdapter.ps1')
    $dispatcher=[pscustomobject]@{Invocations=[System.Collections.Generic.List[object]]::new()}
    Add-Member -InputObject $dispatcher -MemberType ScriptMethod -Name BeginInvoke -Value {param($Callback)$this.Invocations.Add($Callback)}
    $conversationControl=[pscustomobject]@{ItemsSource=@();ScrollPosition='';ScrollableHeight=100;VerticalOffset=0};Add-Member -InputObject $conversationControl -MemberType ScriptMethod -Name ScrollToEnd -Value {$this.ScrollPosition='end'};Add-Member -InputObject $conversationControl -MemberType ScriptMethod -Name ScrollToTop -Value {$this.ScrollPosition='top'};$statusControl=[pscustomobject]@{Text=''};$settingsViewControl=[pscustomobject]@{Visibility='Collapsed'};$goalControl=[pscustomobject]@{Text='';CaretIndex=0;Focused=$false;LineCount=4;FontSize=14;Padding=[pscustomobject]@{Top=4;Bottom=4};MinHeight=48;MaxHeight=160;Height=48};Add-Member -InputObject $goalControl -MemberType ScriptMethod -Name Focus -Value {$this.Focused=$true;return $true};$expanderControl=[pscustomobject]@{IsExpanded=$false};$contextMenu=[pscustomobject]@{PlacementTarget=$null;IsOpen=$false};$menuControl=[pscustomobject]@{ContextMenu=$contextMenu};$scrollButton=[pscustomobject]@{Visibility='Collapsed'}
    $adapterClipboard=[System.Collections.Generic.List[string]]::new();$wpfClipboard={param($Text)$adapterClipboard.Add([string]$Text)}.GetNewClosure()
    $wpfPort=New-AtaraxiaWpfGuiViewPort @{conversation=$conversationControl;conversation_scroll=$conversationControl;goal=$goalControl;status=$statusControl;settings_view=$settingsViewControl;recent_sessions_group=$expanderControl;other_session=$menuControl;scroll_latest=$scrollButton;dispatcher=$dispatcher} @{status='Text';settings_view='Visibility'} $wpfClipboard ${function:Get-AtaraxiaGuiInputHeight}
    Set-AtaraxiaGuiViewItems $wpfPort 'conversation' $rows;Set-AtaraxiaGuiViewValue $wpfPort 'status' 'Ready'
    Set-AtaraxiaGuiViewValue $wpfPort 'settings_view' $true
    Assert-True ($conversationControl.ItemsSource.Count -eq 2 -and $statusControl.Text -eq 'Ready' -and $settingsViewControl.Visibility -eq 'Visible') 'WPF adapter did not map collection, text, or abstract visibility updates to controls.'
    Set-AtaraxiaGuiViewValue $wpfPort 'settings_view' $false
    Assert-True ($settingsViewControl.Visibility -eq 'Collapsed') 'WPF adapter did not map a hidden view state to collapsed visibility.'
    $invalidVisibilityRejected=$false;try{Set-AtaraxiaGuiViewValue $wpfPort 'settings_view' 'Visible'}catch{$invalidVisibilityRejected=$true};Assert-True $invalidVisibilityRejected 'WPF visibility adapter accepted a non-boolean application state.'
    Set-AtaraxiaGuiClipboardText $wpfPort 'copied through WPF adapter'
    Assert-True ($adapterClipboard.Count -eq 1 -and $adapterClipboard[0] -eq 'copied through WPF adapter') 'WPF view adapter did not route clipboard text through its replaceable implementation.'
    Invoke-AtaraxiaGuiViewOperation $wpfPort focus 'goal';Invoke-AtaraxiaGuiViewOperation $wpfPort set_text_focus_end 'goal' 'Restored request';Invoke-AtaraxiaGuiViewOperation $wpfPort scroll_to_end 'conversation_scroll';Invoke-AtaraxiaGuiViewOperation $wpfPort toggle_expanded 'recent_sessions_group';Invoke-AtaraxiaGuiViewOperation $wpfPort open_context_menu 'other_session';Invoke-AtaraxiaGuiViewOperation $wpfPort sync_scroll_to_latest_visibility 'scroll_latest' 'conversation_scroll';Invoke-AtaraxiaGuiViewOperation $wpfPort update_multiline_input_height 'goal';Assert-True ($goalControl.Focused -and $goalControl.Text -eq 'Restored request' -and $goalControl.CaretIndex -eq $goalControl.Text.Length -and $conversationControl.ScrollPosition -eq 'end' -and $expanderControl.IsExpanded -and $contextMenu.IsOpen -and $contextMenu.PlacementTarget -eq $menuControl -and $scrollButton.Visibility -eq 'Visible' -and $goalControl.Height -eq 92) 'WPF adapter did not implement injected focus, edit-caret, scroll, expander, menu, scroll-button, or input-layout operations.'
    $scheduled={};Schedule-AtaraxiaGuiViewCallback $wpfPort 'normal' $scheduled
    Assert-True ($dispatcher.Invocations.Count -eq 1) 'WPF adapter did not schedule a deferred callback.'
    $eventControl=[pscustomobject]@{ClickHandler=$null;SelectionHandler=$null;TextHandler=$null;SizeHandler=$null;ValueHandler=$null;LostFocusHandler=$null;ExpandedHandler=$null;CollapsedHandler=$null;IsExpanded=$false;ScrollHandler=$null;ClosingHandler=$null;ContentHandler=$null;PreviewKeyHandler=$null}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_Click -Value {param($ActionHandler)$this.ClickHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_SelectionChanged -Value {param($ActionHandler)$this.SelectionHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_TextChanged -Value {param($ActionHandler)$this.TextHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_SizeChanged -Value {param($ActionHandler)$this.SizeHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_ValueChanged -Value {param($ActionHandler)$this.ValueHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_LostFocus -Value {param($ActionHandler)$this.LostFocusHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_Expanded -Value {param($ActionHandler)$this.ExpandedHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_Collapsed -Value {param($ActionHandler)$this.CollapsedHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_ScrollChanged -Value {param($ActionHandler)$this.ScrollHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_Closing -Value {param($ActionHandler)$this.ClosingHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_ContentRendered -Value {param($ActionHandler)$this.ContentHandler=$ActionHandler}
    Add-Member -InputObject $eventControl -MemberType ScriptMethod -Name Add_PreviewKeyDown -Value {param($ActionHandler)$this.PreviewKeyHandler=$ActionHandler}
    $eventPort=New-AtaraxiaWpfGuiViewPort @{button=$eventControl;dispatcher=$dispatcher} @{} $null ${function:Get-AtaraxiaGuiInputHeight}
    Register-AtaraxiaGuiViewTarget $eventPort 'dynamic_button' $eventControl
    $clickHandler={};$selectionHandler={};$textHandler={};$sizeHandler={};$scrollHandler={};$closingHandler={};$contentHandler={};$submitHandler={}
    Register-AtaraxiaGuiViewAction $eventPort 'button' 'activate' $clickHandler;Register-AtaraxiaGuiViewAction $eventPort 'button' 'selection_change' $selectionHandler;Register-AtaraxiaGuiViewAction $eventPort 'button' 'text_change' $textHandler;Register-AtaraxiaGuiViewAction $eventPort 'button' 'size_change' $sizeHandler;Register-AtaraxiaGuiViewAction $eventPort 'button' 'value_change' $sizeHandler;Register-AtaraxiaGuiViewAction $eventPort 'button' 'lost_focus' $sizeHandler;Register-AtaraxiaGuiViewAction $eventPort 'button' 'expanded_change' $sizeHandler;Register-AtaraxiaGuiViewAction $eventPort 'button' 'scroll' $scrollHandler;Register-AtaraxiaGuiViewAction $eventPort 'button' 'close' $closingHandler;Register-AtaraxiaGuiViewAction $eventPort 'button' 'content_ready' $contentHandler
    Register-AtaraxiaGuiViewAction $eventPort 'button' 'submit' $submitHandler;Register-AtaraxiaGuiViewAction $eventPort 'dynamic_button' 'activate' $clickHandler
    Assert-True ($eventControl.ClickHandler -eq $clickHandler -and $eventControl.SelectionHandler -eq $selectionHandler -and $eventControl.TextHandler -eq $textHandler -and $eventControl.SizeHandler -eq $sizeHandler -and $eventControl.ValueHandler -eq $sizeHandler -and $eventControl.LostFocusHandler -eq $sizeHandler -and $null -ne $eventControl.ExpandedHandler -and $eventControl.ExpandedHandler -eq $eventControl.CollapsedHandler -and $eventControl.ScrollHandler -eq $scrollHandler -and $eventControl.ClosingHandler -eq $closingHandler -and $eventControl.ContentHandler -eq $contentHandler -and $eventControl.PreviewKeyHandler) 'WPF adapter did not map neutral actions to framework events.'
    $unmappedRejected=$false;try{Set-AtaraxiaGuiViewValue $wpfPort 'missing' 'x'}catch{$unmappedRejected=$true}
    Assert-True $unmappedRejected 'WPF adapter accepted an unmapped view target.'
    $module=Get-Content -Raw (Join-Path $projectRoot 'scripts/GuiPresentationPort.ps1')
    $wpfAdapter=Get-Content -Raw (Join-Path $projectRoot 'scripts/adapters/WpfGuiViewAdapter.ps1')
    $start=Get-Content -Raw (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1')
    Assert-True ($wpfAdapter -match '\$timer\.Add_Tick\(\$Callback\)' -and $wpfAdapter -notmatch '\$Callback\.GetNewClosure\(\)') 'WPF timer adapter changes the callback script scope and loses the GUI polling state under Windows PowerShell.'
    Assert-True ($module -notmatch 'Windows\.|PresentationFramework|XamlReader|Dispatcher') 'Framework-neutral view port contains a GUI framework dependency.'
    Assert-True ($start -match 'Schedule-AtaraxiaGuiViewCallback \$script:guiViewPort' -and $start -match 'Start-AtaraxiaGuiViewTimer \$script:guiViewPort' -and $start -match 'Wait-AtaraxiaGuiViewDelay \$script:guiViewPort' -and $start -notmatch 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''goal'' ''(text_change|size_change)''' -and $start -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''goal'' ''submit''' -and $start -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''main_window'' ''close''' -and $start -notmatch '\$Goal\.Add_TextChanged|\$Goal\.Add_SizeChanged|\$Goal\.Add_PreviewKeyDown|\$RunTask\.RaiseEvent|Windows\.Input\.Keyboard|\$ConversationScrollViewer\.Add_ScrollChanged|\$window\.Add_Closing|\$window\.Add_ContentRendered|DispatcherTimer|DispatcherFrame|\[Windows\.Threading\.Dispatcher\]') 'GUI composition root still calls framework event, dispatcher, or timer APIs directly.'
    Assert-True ($start -match 'Set-AtaraxiaGuiViewItems \$script:guiViewPort ''conversation''' -and $start -notmatch 'Set-AtaraxiaGuiViewItems.*sessions|session_selector' -and $start -match 'Set-AtaraxiaGuiViewItems \$script:guiViewPort ''models''' -and $start -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''theme_selector'' ''selection_change''' -and $start -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''model_selector'' ''selection_change''' -and $start -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''run_task'' ''activate''' -and $start -notmatch '\$RunTask\.Add_Click\(' -and $start -notmatch '\$Status\.Text\s*(?:=|\+=)' -and $start -match 'Set-AtaraxiaGuiStatusText') 'GUI composition root bypasses the view port for a collection, primary action, or status update.'
    Assert-True ($start -match "Invoke-AtaraxiaGuiNavigation 'open_settings'" -and $start -match "Invoke-AtaraxiaGuiNavigation 'close_settings'" -and $start -match 'Set-AtaraxiaGuiNavigationState \$script:guiNavigationState' -and $start -match 'Set-AtaraxiaGuiViewValue \$script:guiViewPort \$target' -and $start -notmatch '\$(ConversationPage|ProjectDrawer|SettingsPanel)\.Visibility') 'Settings navigation does not resolve through the headless navigation model and view port.'
    Assert-True ($start -match 'Set-AtaraxiaGuiClipboardText \$script:guiViewPort' -and $start -notmatch '\[Windows\.Clipboard\]') 'GUI composition root performs clipboard access instead of using the injected view port.'
    Assert-True ($start -match 'Invoke-AtaraxiaGuiViewOperation \$script:guiViewPort focus' -and $start -notmatch '\$Goal\.Focus\(|\$Goal\.CaretIndex\s*=|\$ConversationScrollViewer\.ScrollTo(End|Top)\(') 'GUI composition root performs focus, caret, or conversation scrolling outside the view adapter.'
    Assert-True ($start -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''recent_sessions_group'' ''expanded_change''' -and $start -notmatch 'open_context_menu|other_session|OtherSession' -and $start -match 'Invoke-AtaraxiaGuiViewOperation \$script:guiViewPort sync_scroll_to_latest_visibility' -and $start -notmatch 'toggle_expanded|RecentSessionsExpander\.IsExpanded\s*=|\$ScrollToLatest\.Visibility\s*=') 'GUI composition root still wires the removed session action button or directly manipulates expanders and scroll affordance visibility.'
}

Test-Case 'Default unit suite does not launch the GUI executable' {
    $runner=Get-Content -Raw (Join-Path $PSScriptRoot 'run_tests.ps1')
    $gate=$runner.IndexOf('if ($GuiIntegration)',[StringComparison]::Ordinal)
    $launch=$runner.IndexOf("Start-Process -FilePath (Join-Path `$projectRoot 'Ataraxia.exe')",[StringComparison]::Ordinal)
    $legacyGate='ATARAXIA_RUN_GUI_'+'INTEGRATION'
    Assert-True ($runner -match '(?m)^param\(\[switch\]\$GuiIntegration\)' -and $runner -notmatch [regex]::Escape($legacyGate) -and $gate -ge 0 -and $launch -gt $gate) 'GUI integration is not controlled by an explicit per-invocation switch, so inherited environment can launch windows during unit tests.'
}

Test-Case 'WPF control emulation is isolated and never displays windows' {
    $emulationPath=Join-Path $PSScriptRoot 'run_wpf_control_tests.ps1'
    Assert-True (Test-Path -LiteralPath $emulationPath -PathType Leaf) 'WPF control emulation test runner is missing.'
    $emulation=Get-Content -LiteralPath $emulationPath -Raw -Encoding UTF8
    Assert-True ($emulation -match 'GetApartmentState\(\)' -and $emulation -match 'XamlReader\]::Load' -and $emulation -match 'IsVisible' -and $emulation -match 'New-AtaraxiaWpfModelParameterControls' -and $emulation -match 'Set-AtaraxiaWpfThemeResources' -and $emulation -match 'ConvertTo-AtaraxiaConversationView' -and $emulation -match 'ModelFileSelector' -and $emulation -match 'sync_scroll_to_latest_visibility' -and $emulation -notmatch '\.(Show|ShowDialog)\(' -and $emulation -notmatch 'Start-Process|Ataraxia\.exe') 'WPF control emulation does not enforce STA, exercise parameter, theme, conversation, selector, and scroll controls, or stay separate from visible GUI/process startup.'
}

Test-Case 'GUI window view is valid XAML and retains presentation control contracts' {
    $viewPath=Join-Path $projectRoot 'scripts/presentation/AtaraxiaWindow.xaml'
    Assert-True (Test-Path -LiteralPath $viewPath -PathType Leaf) 'Standalone GUI window view is missing.'
    [xml]$view=[IO.File]::ReadAllText($viewPath)
    $ns=[Xml.XmlNamespaceManager]::new($view.NameTable);$ns.AddNamespace('x','http://schemas.microsoft.com/winfx/2006/xaml')
    $names=@($view.SelectNodes('//*[@x:Name]',$ns)|ForEach-Object{[string]$_.GetAttribute('Name','http://schemas.microsoft.com/winfx/2006/xaml')})
    foreach($required in @('ProjectTreePanel','Conversation','Goal','RunTask','SettingsPanel')){Assert-True ($names -contains $required) "GUI view is missing presentation control '$required'."}
    Assert-True (-not ($names -contains 'SessionSelector') -and -not ($names -contains 'NewSession')) 'The top-right session selector or new-session button remains in the GUI view.'
    $settingsScroll=$view.SelectSingleNode("//*[@x:Name='SettingsScrollViewer']",$ns);$settingsContent=$settingsScroll.SelectSingleNode('./*[local-name()="StackPanel"]')
    Assert-True ($null -ne $settingsContent -and $settingsContent.GetAttribute('Margin') -eq '20') 'The settings content does not keep a consistent inner margin from the scroll viewport.'
    $status=$view.SelectSingleNode("//*[@x:Name='Status']",$ns);$statusCopy=$view.SelectSingleNode("//*[@x:Name='CopyStatus']",$ns);$statusGrid=$status.SelectSingleNode('ancestor::*[local-name()="Grid"][1]');$statusColumn=$status.GetAttribute('Grid.Column')
    Assert-True ($null -ne $statusCopy -and $status.GetAttribute('Width') -eq '' -and $status.GetAttribute('Margin') -eq '0,0,8,0' -and $status.GetAttribute('TextAlignment') -eq 'Right' -and $status.GetAttribute('TextTrimming') -eq 'None' -and $status.GetAttribute('ClipToBounds') -eq 'True' -and $status.GetAttribute('Height') -eq '30' -and $statusCopy.GetAttribute('Width') -eq '30' -and $statusCopy.GetAttribute('Height') -eq '30' -and [int]$statusCopy.GetAttribute('Grid.Column') -gt [int]$statusColumn -and $statusGrid.SelectSingleNode('./*[local-name()="Grid.ColumnDefinitions"]/*[last()]').GetAttribute('Width') -eq '30' -and $statusGrid.SelectSingleNode('./*[local-name()="Grid.ColumnDefinitions"]/*[2]').GetAttribute('Width') -eq '*') 'The status text does not expand in a star-sized column with an explicit gap, right alignment and left clipping, or its adjacent copy button is not a same-height square.'
    Assert-True ($statusCopy.GetAttribute('ToolTip') -eq 'Copy status text' -and $statusCopy.HasAttribute('AutomationProperties.Name')) 'The status copy button does not expose its localized action accessibly.'
    foreach($name in @('RuntimeConfig','TaskName','Workspace')){$input=$view.SelectSingleNode(('//*[@x:Name="'+$name+'"]'),$ns);Assert-True ($null -ne $input -and [double]$input.GetAttribute('Height') -ge 34 -and $input.GetAttribute('Padding') -eq '6,2' -and $input.GetAttribute('VerticalContentAlignment') -eq 'Center') "Single-line input '$name' does not reserve readable text height and vertical alignment."}
    Assert-True ($view.OuterXml -match 'TargetType="\{x:Type TextBox\}"[^>]*' -and $view.OuterXml -match 'Setter Property="Padding" Value="7,2"') 'Default TextBox style uses excessive vertical padding for compact single-line controls.'
    $modelSelector=$view.SelectSingleNode("//*[@x:Name='ModelFileSelector']",$ns);$modelTemplate=$modelSelector.SelectSingleNode('./*[local-name()="ComboBox.ItemTemplate"]');$modelText=$modelTemplate.SelectSingleNode('.//*[local-name()="TextBlock"]');$modelScript=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1') -Raw -Encoding UTF8
    Assert-True ($null -ne $modelText -and $modelText.GetAttribute('Text') -eq '{Binding name}' -and $modelScript -notmatch '\$ModelFileSelector\.DisplayMemberPath') 'Model selector does not render the selected model name through an explicit item template.'
    $modelRow=$modelSelector.SelectSingleNode('ancestor::*[local-name()="Grid"][1]');$configRow=$view.SelectSingleNode("//*[@x:Name='RuntimeConfig']/ancestor::*[local-name()='Grid'][1]",$ns)
    foreach($controlName in @('KoboldStatusDot','KoboldToggle')){$control=$view.SelectSingleNode("//*[@x:Name='$controlName']",$ns);$controlRow=$control.SelectSingleNode('ancestor::*[local-name()="Grid"][1]');Assert-True ($null -ne $control -and $null -ne $modelRow -and $controlRow -eq $modelRow) "KoboldCpp control '$controlName' is not in the model-file row."}
    $statusDot=$view.SelectSingleNode("//*[@x:Name='KoboldStatusDot']",$ns);$visibleStatusLabel=$view.SelectSingleNode("//*[@x:Name='KoboldStatusText']",$ns)
    Assert-True ($null -eq $visibleStatusLabel -and $statusDot.HasAttribute('AutomationProperties.Name') -and $modelScript -match 'Set-AtaraxiaWpfAutomationName \$KoboldStatusDot') 'KoboldCpp state text labels remain visible or the status icon lacks a localized accessible name.'
    Assert-True ($null -eq $view.SelectSingleNode("//*[@x:Name='KoboldRestart']",$ns)) 'A separate KoboldCpp restart button remains in the GUI.'
    Assert-True (@($configRow.SelectNodes('.//*[@x:Name]',$ns)|ForEach-Object{$_.GetAttribute('Name','http://schemas.microsoft.com/winfx/2006/xaml')}) -notcontains 'KoboldToggle') 'KoboldCpp controls remain in the general configuration row.'
    $start=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1') -Raw -Encoding UTF8
    Assert-True ($start -match "presentation/AtaraxiaWindow\.xaml" -and $start -match 'XamlReader') 'GUI composition root does not load the standalone XAML view.'
    Assert-True ($start -match 'Register-AtaraxiaGuiViewAction \$script:guiViewPort ''status_copy'' ''activate''' -and $start -match 'Set-AtaraxiaGuiClipboardText \$script:guiViewPort \(\[string\]\$Status\.Text\)') 'Status copy button is not connected to copy the complete status text through the clipboard port.'
    Assert-True ($start -match '\$windowIconPath=Join-Path \$projectRoot ''assets/branding/ataraxia-app-icon\.png''' -and $start -match '\$window\.Icon=\[Windows\.Media\.Imaging\.BitmapFrame\]::Create') 'WPF window and taskbar icon do not use the requested PNG asset.'
    Assert-True ($start -notmatch 'SessionSelector|\$NewSession|sessionSelectionState|Set-AtaraxiaGuiSessionSelectionSynchronization') 'The removed top-right session controls or their synchronization state remain in the GUI composition root.'
}

Test-Case 'GUI splash view is valid standalone XAML' {
    $splashPath=Join-Path $projectRoot 'scripts/presentation/AtaraxiaSplash.xaml'
    [xml]$splash=[IO.File]::ReadAllText($splashPath)
    $ns=[Xml.XmlNamespaceManager]::new($splash.NameTable);$ns.AddNamespace('x','http://schemas.microsoft.com/winfx/2006/xaml')
    $image=$splash.SelectSingleNode('//*[@x:Name="SplashImage"]',$ns)
    Assert-True ($splash.DocumentElement.GetAttribute('Width') -eq '560' -and $splash.DocumentElement.GetAttribute('Height') -eq '315' -and $null -ne $image) 'Standalone splash view lost its size or image target.'
}

Test-Case 'Every built-in role has an SVG icon in report headings' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'GuiConversationModel.ps1')
    $contracts=Read-Json (Join-Path $projectRoot 'configs/role-contracts.json')
    $history=@()
    foreach($role in $contracts.generic_agent.roles){
        $iconPath=Join-Path (Join-Path $projectRoot 'assets/role-icons') ($role.id+'.svg')
        Assert-True (Test-Path -LiteralPath $iconPath -PathType Leaf) "Missing SVG role icon: $($role.id)"
        $xml=[xml]::new();$xml.Load($iconPath)
        Assert-True ($xml.DocumentElement.LocalName -eq 'svg') "Role icon is not a valid SVG: $($role.id)"
        $history+=@([pscustomobject]@{role=$role.id;timestamp='2026-01-01T00:00:01Z';report=[pscustomobject]@{heading=$role.id;body='result'}})
    }
    $icons=@{};foreach($role in $contracts.generic_agent.roles){$iconPath=Join-Path (Join-Path $projectRoot 'assets/role-icons') ($role.id+'.svg');$icons[$role.id]=ConvertFrom-AtaraxiaSvgGeometry ([IO.File]::ReadAllText($iconPath))}
    $view=ConvertTo-AtaraxiaConversationView ([pscustomobject]@{entries=@()}) ([pscustomobject]@{history=$history}) $icons
    Assert-True (@($view|Where-Object{[string]::IsNullOrWhiteSpace([string]$_.icon_geometry)}).Count -eq 0) 'A built-in role report has no display icon geometry.'
}

Test-Case 'New project dialog requests wait until an active workflow finishes' {
    $gui=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Start-AtaraxiaGui.ps1') -Raw -Encoding UTF8
    $request=([regex]::Match($gui,'(?s)function Request-AtaraxiaNewProjectDialog\s*\{.*?\n\}')).Value
    $finish=([regex]::Match($gui,'(?s)function Finish-AtaraxiaProcess\s*\{.*?\n\}')).Value
    Assert-True ($request -match '\$script:pendingNewProjectDialog=\$true' -and $request -match "gui_project_dialog_queued" -and $request -match 'New-AtaraxiaProjectFromGui' -and $finish -match 'if\(\$script:pendingNewProjectDialog\)' -and $finish -match 'New-AtaraxiaProjectFromGui' -and $finish -match '\$script:pendingNewProjectDialog=\$false') 'New-project clicks during a workflow are dropped instead of opening one dialog once the workflow has finished.'
}

Test-Case 'Project drawer operations create, switch, list, and rename safely' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'Localization.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'ProjectStore.ps1')
    $tempDirectory=Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
    $projectsRoot=Join-Path $tempDirectory 'projects';$configPath=Join-Path $tempDirectory 'config.json'
    New-Item -ItemType Directory -Path $projectsRoot -Force | Out-Null
    [IO.File]::WriteAllText($configPath,'{"project_name":"Ataraxia"}',[Text.UTF8Encoding]::new($false))
    New-AtaraxiaProject $projectsRoot 'Research' | Out-Null
    $listed=Get-AtaraxiaProjectNames $projectsRoot
    Assert-True ($listed -contains 'Research') 'New project is absent from the project list.'
    Set-AtaraxiaActiveProject $configPath $projectsRoot 'Research' | Out-Null
    Assert-True ((Read-Json $configPath).project_name -eq 'Research') 'Switching project did not update the active project setting.'
    Rename-AtaraxiaProject $projectsRoot 'Research' 'Studio' | Out-Null
    Assert-True ((Get-AtaraxiaProjectNames $projectsRoot) -contains 'Studio' -and -not (Test-Path (Join-Path $projectsRoot 'Research'))) 'Project rename did not move the folder.'
    Set-AtaraxiaActiveProject $configPath $projectsRoot 'Studio' | Out-Null
    Assert-True ((Read-Json $configPath).project_name -eq 'Studio') 'Renamed active project was not selected.'
    $rejected=$false;try{New-AtaraxiaProject $projectsRoot '../escape'|Out-Null}catch{$rejected=$true}
    Assert-True $rejected 'Invalid project name was accepted.'
    Remove-Item -LiteralPath $configPath -Force
    Remove-Item -LiteralPath (Join-Path $projectsRoot 'Studio') -Force
    Remove-Item -LiteralPath $projectsRoot -Force
    Remove-Item -LiteralPath $tempDirectory -Force
}

Test-Case 'Project names and resolved paths enforce lexical boundaries' {
    . (Join-Path $projectRoot 'scripts/ProjectStore.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) 'Ataraxia Projects'
    $valid=Get-AtaraxiaProjectPath ($root+[IO.Path]::DirectorySeparatorChar) 'Project_01-test'
    $normalizedRoot=[IO.Path]::GetFullPath($root).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    Assert-True ($valid -eq (Join-Path $normalizedRoot 'Project_01-test') -and $valid.StartsWith($normalizedRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) 'Project path did not resolve beneath the normalized root.'
    $longName='A'+('x'*63);Assert-True ((Get-AtaraxiaProjectPath $root $longName).EndsWith($longName)) 'Maximum-length project name was rejected.'
    foreach($badName in @('', '..', '../escape', '.hidden', 'with space', 'dot.name', 'slash/name', ('A'+('x'*64)))){$rejected=$false;try{$null=Get-AtaraxiaProjectPath $root $badName}catch{$rejected=$true};Assert-True $rejected "Invalid project name was accepted: '$badName'"}
}

Test-Case 'Session title validation rejects unsafe values without changing metadata' {
    . (Join-Path $projectRoot 'scripts/SessionStore.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-title-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $root -Force|Out-Null
    $metadataPath=Join-Path $root 'session.json';[IO.File]::WriteAllText($metadataPath,'{"artifact_type":"session","id":"session-test","title":"Original","title_generated":false,"title_source":"pending","updated_at":"2026-01-01T00:00:00Z"}',[Text.UTF8Encoding]::new($false))
    try{
        $tooLong=[string]::new([char]120,65)
        foreach($badTitle in @('', '   ', $tooLong, "unsafe`0title")){$rejected=$false;try{$null=Set-AtaraxiaSessionTitle $root $badTitle 'user'}catch{$rejected=$true};$current=Read-AgentJsonFile $metadataPath;Assert-True ($rejected -and $current.title -eq 'Original') "Unsafe title changed session metadata: '$badTitle'"}
        $renamed=Set-AtaraxiaSessionTitle $root "  two`n  words  " 'agent'
        Assert-True ($renamed.title -eq 'two words' -and $renamed.title_generated -and $renamed.title_source -eq 'agent' -and ([string]$renamed.updated_at) -match 'Z$') 'Valid session title was not normalized and timestamped in UTC.'
        $genericDependencies=[pscustomobject]@{unrelated='value'};$renamedWithGenericDependencies=Set-AtaraxiaSessionTitle $root 'Stored with fallback' 'agent' $genericDependencies
        Assert-True ($renamedWithGenericDependencies.title -eq 'Stored with fallback' -and (Read-AgentJsonFile $metadataPath).title -eq 'Stored with fallback') 'JSON store operations failed instead of using the default adapter when optional dependencies lacked store ports.'
        $rejected=$false;try{$null=Set-AtaraxiaSessionTitle $root 'A title' 'invalid-source'}catch{$rejected=$true};Assert-True $rejected 'Unsupported session title source was accepted.'
    }finally{Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Default workspace filesystem adapter lists and reads workspace files' {
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-default-workspace-'+[guid]::NewGuid().ToString('N'));$null=New-Item -ItemType Directory -Path $root
    try{$path=Join-Path $root 'sample.txt';[IO.File]::WriteAllText($path,'adapter content',[Text.UTF8Encoding]::new($false));$dependencies=New-AgentWorkspaceFileSystemDependencies;$entries=Get-AgentWorkspaceDirectoryEntries $dependencies $root;$bytes=Read-AgentWorkspaceBytes $dependencies $path;$hash=Get-AgentWorkspaceFileHash $dependencies $path;Assert-True (@($entries).Count -eq 1 -and $entries[0].name -eq 'sample.txt' -and [Text.Encoding]::UTF8.GetString($bytes) -eq 'adapter content' -and $hash -eq (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()) 'Default workspace filesystem adapters did not enumerate, read, and hash a file.'}finally{Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue}
}

Test-Case 'Empty workspace collections remain arrays in the Core input schema' {
    . (Join-Path $projectRoot 'scripts/AgentCore.ps1')
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-empty-core-workspace-'+[guid]::NewGuid().ToString('N'));$null=New-Item -ItemType Directory -Path $root -Force
    try {
        $contracts=Import-RoleContracts ([pscustomobject]@{})
        $task=Agent-NewTaskTemplate 'empty-workspace' $contracts;$task.goal='Check a workspace with no files.';$task.working_directory='.'
        $state=[pscustomobject]@{cycle=0;history=@();results=[pscustomobject]@{}}
        $phaseInput=Agent-GetPhaseInput $task $state 'Core'
        $settings=Import-AgentHarnessSettings ([pscustomobject]@{})
        $workspace=Get-AgentWorkspaceContext $root $settings
        $phaseInput|Add-Member -NotePropertyName workspace_files -NotePropertyValue $workspace.files -Force
        $phaseInput|Add-Member -NotePropertyName workspace_media -NotePropertyValue $workspace.media -Force
        $phaseInput|Add-Member -NotePropertyName available_roles -NotePropertyValue @(Agent-GetAvailableWorkflowRoles $task) -Force
        $phaseInput|Add-Member -NotePropertyName required_workflow_roles -NotePropertyValue @(Get-AgentCoreExpectedWorkflowRoles $task) -Force
        $core=@($task.roles|Where-Object{$_.id -eq 'core'})[0]
        $selected=Agent-SelectRoleInput $phaseInput $core ([pscustomobject]@{user_output_language='Japanese'})
        Assert-True ($selected.workspace_files -is [array] -and $selected.workspace_files.Count -eq 0 -and $selected.workspace_media -is [array] -and $selected.workspace_media.Count -eq 0) 'Core input lost empty workspace file or media arrays during workspace projection.'
    } finally { Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue }
}

Test-Case 'Workspace media discovery enforces type size and ignored directory limits' {
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $root='C:\virtual\workspace'
    $tree=[pscustomobject]@{children=@{};bytes=@{};list_calls=0;read_calls=0}
    $tree.children[$root]=@(
        [pscustomobject]@{full_path="$root\a.png";name='a.png';extension='.png';is_directory=$false;is_reparse_point=$false;length=3L},
        [pscustomobject]@{full_path="$root\b.wav";name='b.wav';extension='.wav';is_directory=$false;is_reparse_point=$false;length=3L},
        [pscustomobject]@{full_path="$root\large.jpg";name='large.jpg';extension='.jpg';is_directory=$false;is_reparse_point=$false;length=5L},
        [pscustomobject]@{full_path="$root\.git";name='.git';extension='';is_directory=$true;is_reparse_point=$false;length=0L},
        [pscustomobject]@{full_path="$root\linked";name='linked';extension='';is_directory=$true;is_reparse_point=$true;length=0L}
    )
    $tree.children["$root\.git"]=@([pscustomobject]@{full_path="$root\.git\ignored.png";name='ignored.png';extension='.png';is_directory=$false;is_reparse_point=$false;length=1L})
    $tree.children["$root\linked"]=@([pscustomobject]@{full_path="$root\linked\outside.png";name='outside.png';extension='.png';is_directory=$false;is_reparse_point=$false;length=1L})
    $tree.bytes["$root\a.png"]=[byte[]]@(1,2,3);$tree.bytes["$root\b.wav"]=[byte[]]@(4,5,6);$tree.bytes["$root\large.jpg"]=[byte[]]@(1,2,3,4,5);$tree.bytes["$root\.git\ignored.png"]=[byte[]]@(7);$tree.bytes["$root\linked\outside.png"]=[byte[]]@(8)
    $list={param($Path)$tree.list_calls++;if($tree.children.ContainsKey($Path)){return @($tree.children[$Path])};return @()}.GetNewClosure()
    $read={param($Path)$tree.read_calls++;if(-not $tree.bytes.ContainsKey($Path)){throw "Missing fake file: $Path"};return ,$tree.bytes[$Path]}.GetNewClosure()
    $hash={param($Path)$bytes=$tree.bytes[$Path];$sha=[Security.Cryptography.SHA256]::Create();try{return ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','')}finally{$sha.Dispose()}}.GetNewClosure()
    $dependencies=New-AgentWorkspaceReaderDependencies -ListDirectory $list -ReadBytes $read -HashFile $hash
    $settings=[pscustomobject]@{workspace=[pscustomobject]@{max_file_bytes=4;max_total_bytes=5;max_media_bytes=4;max_total_media_bytes=5;media_extensions=@('.png','.wav','.jpg');ignored_directories=@('.git')}}
    $snapshot=Get-AgentWorkspaceSnapshot $root $settings -Dependencies $dependencies
    Assert-True ($snapshot.Count -eq 3 -and $snapshot[0].path -eq 'a.png' -and $snapshot[0].content_available -and $snapshot[1].path -eq 'b.wav' -and -not $snapshot[1].content_available -and $snapshot[2].path -eq 'large.jpg' -and -not $snapshot[2].content_available) ("Workspace snapshot did not apply per-file and aggregate size limits while retaining metadata: " + ($snapshot|ConvertTo-Json -Compress))
    $media=Get-AgentWorkspaceMedia $root $settings -Dependencies $dependencies
    Assert-True ($media.Count -eq 1 -and $media[0].path -eq 'a.png' -and $media[0].mime_type -eq 'image/png' -and $media[0].byte_length -eq 3 -and $media[0].sha256 -eq '039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81') 'Workspace media scan exceeded a size limit, returned an incorrect hash, or included a reparse/ignored path.'
    $rejected=$false;$badDependencies=New-AgentWorkspaceReaderDependencies -ListDirectory $list -ReadBytes $read -HashFile {param($Path)'invalid'};try{$null=Get-AgentWorkspaceFileHash $badDependencies "$root\a.png"}catch{$rejected=$true};Assert-True $rejected 'Invalid workspace hash adapter output crossed the reader port.'
    $settings.workspace.max_total_media_bytes=6;$allMedia=Get-AgentWorkspaceMedia $root $settings -Dependencies $dependencies
    Assert-True ($allMedia.Count -eq 2 -and $allMedia[1].path -eq 'b.wav' -and $allMedia[1].mime_type -eq 'audio/wav' -and $tree.list_calls -gt 0 -and $tree.read_calls -gt 0) 'Workspace media scan did not include supported audio through the injected reader.'
    $tree.list_calls=0;$context=Get-AgentWorkspaceContext $root $settings $dependencies
    Assert-True ($tree.list_calls -eq 1 -and $context.files.Count -eq 3 -and $context.media.Count -eq 2) 'A combined workspace context performed duplicate directory walks or changed file/media results.'
}

Test-Case 'Workspace file store contract validates adapters and rejected changes have no write effects' {
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-store-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $root -Force|Out-Null
    $calls=[pscustomobject]@{writes=0;deletes=0};$exists={param($Path)(Test-Path -LiteralPath $Path -PathType Leaf)}.GetNewClosure();$length={param($Path)(Get-Item -LiteralPath $Path).Length}.GetNewClosure();$read={param($Path),([IO.File]::ReadAllBytes($Path))}.GetNewClosure();$write={param($Path,$Bytes)$calls.writes++;[IO.File]::WriteAllBytes($Path,$Bytes)}.GetNewClosure();$delete={param($Path)$calls.deletes++;Remove-Item -LiteralPath $Path -Force}.GetNewClosure();$ensure={param($Path)New-Item -ItemType Directory -Force -Path $Path|Out-Null}.GetNewClosure();$move={param($Source,$Destination,$Force)if($Force){Move-Item -LiteralPath $Source -Destination $Destination -Force}else{[IO.File]::Move($Source,$Destination)}}.GetNewClosure();$replace={param($Source,$Destination,$Backup)[IO.File]::Replace($Source,$Destination,$Backup)}.GetNewClosure();$store=New-AgentWorkspaceMutationDependencies $exists $length $read $write $delete $ensure $move $replace
    $rejected=$false;try{$bad=@([pscustomobject]@{path='new.txt';action='create';base_hash=(Get-AgentWorkspaceHash '');operations=@([pscustomobject]@{op='insert';count=0;lines=@('valid')})},[pscustomobject]@{path='../escape.txt';action='create';base_hash=(Get-AgentWorkspaceHash '');operations=@()});$null=Apply-AgentWorkspaceChanges $root $bad '' $store}catch{$rejected=$true}
    Assert-True ($rejected -and $calls.writes -eq 0 -and $calls.deletes -eq 0 -and -not(Test-Path (Join-Path $root 'new.txt'))) 'A rejected workspace batch wrote or deleted a file before validation completed.'
    Assert-True ((Get-AgentWorkspaceStoreLength $store (Join-Path $projectRoot 'LICENSE')) -gt 0) 'File store length contract returned an invalid value.'
    $badStore=New-AgentWorkspaceMutationDependencies $exists $length $read $write $delete $ensure $move $replace; $badStore.read_bytes={param($Path)'not bytes'};$contractRejected=$false;try{$null=Read-AgentWorkspaceStoreBytes $badStore (Join-Path $projectRoot 'LICENSE')}catch{$contractRejected=$true};Assert-True $contractRejected 'Invalid file store bytes crossed the adapter boundary.'
    Remove-Item -LiteralPath $root -Recurse -Force
}

Test-Case 'Executor diff validation retries before apply and never writes rejected proposals' {
    . (Join-Path $projectRoot 'scripts/AgentHarness.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-diff-preview-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $root -Force|Out-Null
    $path=Join-Path $root 'sample.txt';[IO.File]::WriteAllText($path,"alpha`r`nbeta",[Text.UTF8Encoding]::new($false))
    $calls=[pscustomobject]@{writes=0;deletes=0};$exists={param($Path)(Test-Path -LiteralPath $Path -PathType Leaf)}.GetNewClosure();$length={param($Path)(Get-Item -LiteralPath $Path).Length}.GetNewClosure();$read={param($Path),([IO.File]::ReadAllBytes($Path))}.GetNewClosure();$write={param($Path,$Bytes)$calls.writes++;[IO.File]::WriteAllBytes($Path,$Bytes)}.GetNewClosure();$delete={param($Path)$calls.deletes++;Remove-Item -LiteralPath $Path -Force}.GetNewClosure();$ensure={param($Path)New-Item -ItemType Directory -Force -Path $Path|Out-Null}.GetNewClosure();$move={param($Source,$Destination,$Force)if($Force){Move-Item -LiteralPath $Source -Destination $Destination -Force}else{[IO.File]::Move($Source,$Destination)}}.GetNewClosure();$replace={param($Source,$Destination,$Backup)[IO.File]::Replace($Source,$Destination,$Backup)}.GetNewClosure();$store=New-AgentWorkspaceMutationDependencies $exists $length $read $write $delete $ensure $move $replace
    $hash=Get-AgentWorkspaceHash "alpha`r`nbeta";$bad=@([pscustomobject]@{path='sample.txt';action='modify';base_hash=$hash;operations=@([pscustomobject]@{op='delete';count=0;lines=@('wrong old line')},[pscustomobject]@{op='insert';count=0;lines=@('new line')})})
    $rejected=$false;try{$null=Apply-AgentWorkspaceChanges $root $bad '' $store -ValidateOnly}catch{$rejected=$_.Exception.Message -match 'delete lines do not match'}
    Assert-True ($rejected -and $calls.writes -eq 0 -and $calls.deletes -eq 0 -and [IO.File]::ReadAllText($path) -ceq "alpha`r`nbeta") 'A dry-run diff validation did not reject mismatched context without modifying the file.'
    $good=@([pscustomobject]@{path='sample.txt';action='modify';base_hash=$hash;operations=@([pscustomobject]@{op='retain';count=1;lines=@()},[pscustomobject]@{op='delete';count=0;lines=@('beta')},[pscustomobject]@{op='insert';count=0;lines=@('gamma')})})
    $preview=Apply-AgentWorkspaceChanges $root $good '' $store -ValidateOnly
    Assert-True ($preview.valid -and $calls.writes -eq 0 -and $calls.deletes -eq 0 -and [IO.File]::ReadAllText($path) -ceq "alpha`r`nbeta") 'A valid dry-run changed the workspace instead of returning a validation result.'
}

Test-Case 'Executor workflow validates file diffs inside the structured response retry boundary' {
    $invoke=Get-Content (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    Assert-True ($invoke -match 'Apply-AgentTaskWorkspaceChanges.*\$executorOutput\.file_changes.*ValidateOnly' -and $invoke -match 'elseif\(\$role -eq ''executor''\).*Assert-AgentRequestedArtifactChanges') 'Executor diff application errors cannot be corrected by the role response retry mechanism before side effects.'
}

Test-Case 'Project sessions retain isolated task context' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'RoleContracts.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'SessionStore.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'ConversationStore.ps1')
    $tempDirectory=Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
    $projectPath=Join-Path $tempDirectory 'Ataraxia';New-Item -ItemType Directory -Path $projectPath -Force|Out-Null
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $first=New-AtaraxiaSession $projectPath $contracts 'First context'
    $second=New-AtaraxiaSession $projectPath $contracts 'Second context'
    Assert-True ($first.id -ne $second.id -and (Test-Path (Join-Path $first.path $first.task_file)) -and (Test-Path (Join-Path $second.path $second.task_file))) 'Sessions do not have distinct task contexts.'
    $firstConversation=Join-Path $first.path 'conversation.json';$secondConversation=Join-Path $second.path 'conversation.json'
    Add-AtaraxiaRequest $firstConversation 'Context for the first session'|Out-Null
    Assert-True ((Get-AtaraxiaSessions $projectPath).Count -eq 2 -and -not(Test-Path $secondConversation)) 'Session context leaked into another session.'
    Add-AtaraxiaRequest $secondConversation 'A more recent request'|Out-Null
    $older=Get-AtaraxiaConversation $firstConversation;$older.entries[0].timestamp='2026-01-01T00:00:00.0000000Z';Save-AtaraxiaConversation $firstConversation $older
    $newer=Get-AtaraxiaConversation $secondConversation;$newer.entries[0].timestamp='2026-01-02T00:00:00.0000000Z';Save-AtaraxiaConversation $secondConversation $newer
    $recent=Get-AtaraxiaRecentSessions $tempDirectory 5
    Assert-True ($recent.Count -eq 2 -and $recent[0].id -eq $second.id -and $recent[1].id -eq $first.id -and $recent[0].project_name -eq 'Ataraxia') 'Recent requests are not ordered newest first or session project ownership was lost.'
    $renamed=Set-AtaraxiaSessionTitle $first.path 'Planning notes' 'user'
    Assert-True ($renamed.title -eq 'Planning notes' -and $renamed.title_generated -and $renamed.title_source -eq 'user') 'Manual session naming was not persisted.'
    $runner=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    Assert-True ($runner -match 'title_generated' -and $runner -match 'session_namer' -and $runner -match 'first_prompt') 'Runner does not name new sessions from their first prompt.'
    Assert-True ($runner -notmatch '\$reportInput' -and $runner -notmatch 'Agent-InvokeRole.*reporter') 'Reporter is still being invoked after every workflow role instead of as the final workflow stage.'
    Touch-AtaraxiaSession $first.path
    Remove-Item -LiteralPath $tempDirectory -Recurse -Force
}

Test-Case 'Project and session common prompts are stored and composed' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'CommonPrompts.ps1')
    $root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-prompt-'+[guid]::NewGuid().ToString('N'))
    $project=Join-Path $root 'Sample';$session=Join-Path $project 'sessions/session-1';New-Item -ItemType Directory -Force $session|Out-Null;[IO.File]::WriteAllText((Join-Path $session 'session.json'),'{"artifact_type":"session","id":"session-1"}')
    try{
        $storeCalls=[System.Collections.Generic.List[string]]::new();$readJson={param($Path,$MaximumBytes)$storeCalls.Add('read');[IO.File]::ReadAllText($Path)|ConvertFrom-Json}.GetNewClosure();$writeJson={param($Path,$Value,$Depth)$storeCalls.Add('write');$json=ConvertTo-Json -InputObject $Value -Depth $Depth;[IO.File]::WriteAllText($Path,$json,[Text.UTF8Encoding]::new($false))}.GetNewClosure();$fileStore=New-AtaraxiaJsonFileStoreDependencies -ReadJson $readJson -WriteJson $writeJson
        Set-AtaraxiaProjectCommonPrompt $project 'Keep all output concise.' $fileStore
        Set-AtaraxiaSessionCommonPrompt $session 'Use the existing terminology.' $fileStore
        $combined=Get-AtaraxiaCommonPromptForTaskDirectory $session $fileStore
        Assert-True ($combined -match 'Keep all output concise\.' -and $combined -match 'Use the existing terminology\.') 'Common prompts were not both resolved for the session.'
        . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
        $rolePrompt=Agent-GetRoleSystemPrompt ([pscustomobject]@{resources_root='';resources_user='default-user';agent_common_prompt=$combined}) ([pscustomobject]@{system_prompt='missing-prompt';purpose='Role purpose.'}) 'Role purpose.'
        Assert-True ($rolePrompt -match 'Role purpose\.' -and $rolePrompt -match 'Keep all output concise\.' -and $rolePrompt -match 'Use the existing terminology\.') 'Common prompts are not appended to role system messages.'
        Assert-True ($storeCalls -contains 'read' -and $storeCalls -contains 'write') 'Common prompt storage bypassed the injected JSON store.'
        $sessionOnly=Get-AtaraxiaCommonPromptForTaskDirectory (Join-Path $root 'NoProject/sessions/session-2')
        Assert-True ([string]::IsNullOrEmpty($sessionOnly)) 'Missing common prompts should resolve to empty text.'
    }finally{Remove-Item -LiteralPath $root -Recurse -Force}
}

Test-Case 'Role prompt identifiers resolve to files and JSON prompts tolerate a UTF-8 BOM' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $contracts=Import-RoleContracts ([pscustomobject]@{})
    $config=[pscustomobject]@{resources_root=$projectRoot;resources_user='default-user'}
    $coreRole=@($contracts.generic_agent.roles|Where-Object id -eq 'core')[0]
    $reviewerRole=@($contracts.generic_agent.roles|Where-Object id -eq 'reviewer')[0]
    $reporterRole=@($contracts.generic_agent.roles|Where-Object id -eq 'reporter')[0]
    $researcherRole=@($contracts.generic_agent.roles|Where-Object id -eq 'researcher')[0]
    $corePrompt=Agent-GetRoleSystemPrompt $config $coreRole $coreRole.purpose
    $reviewerPrompt=Agent-GetRoleSystemPrompt $config $reviewerRole $reviewerRole.purpose
    $reporterPrompt=Agent-GetRoleSystemPrompt $config $reporterRole $reporterRole.purpose
    $researcherPrompt=Agent-GetRoleSystemPrompt $config $researcherRole $researcherRole.purpose
    Assert-True ($coreRole.system_prompt -eq 'agent_core' -and $corePrompt -match 'Classify intent before selecting roles' -and $corePrompt -match '関心や理解を表す文でも') 'The core contract did not load its detailed core.json instructions for implicit information requests.'
    Assert-True ($reviewerRole.purpose -match 'existing workspace documents' -and $reviewerPrompt -match 'read-only review' -and $reviewerPrompt -match 'approved\s*=\s*true means the requested review was completed' -and $reviewerPrompt -match 'Do not list possible referents or system states unless supported by workspace evidence') 'The reviewer contract does not define evidence-based, non-speculative review of existing workspace documents without an executor.'
    Assert-True ($reporterPrompt -match 'Do not infer artifact contents' -and $reporterPrompt -match 'Do not add possible meanings or system behavior') 'The reporter contract did not constrain summaries of unresolved or ambiguous findings.'
    Assert-True ($contracts.schemas.agent_researcher_output.properties.findings.maxItems -eq 8 -and $researcherPrompt -match 'one to eight concise, non-duplicated findings' -and $researcherPrompt -match 'answer the query itself instead of classifying or paraphrasing the request') 'The Researcher contract does not bound findings or prevent task-summary-only responses.'
}

Test-Case 'Read-only review E2E checks an existing document and preserves it through the final answer' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $runner=Get-Content -LiteralPath (Join-Path $projectRoot 'scripts/Invoke-Agent.ps1') -Raw -Encoding UTF8
    Assert-True ($e2e -match '\[switch\]\$ReviewTask' -and $e2e -match 'onboarding-checklist\.md' -and $e2e -match 'Read-only review' -and $e2e -match 'reviewerEntry\.result\.findings' -and $e2e -match '\$hasUndefinedReferent' -and $e2e -match '\$hasUndefinedCompletion' -and $e2e -match 'The read-only review modified its source document' -and $e2e -match 'Final answer:' -and $runner -match 'Normalize-AgentReadOnlyReviewReporterOutput') 'The live E2E harness must exercise a read-only reviewer workflow, require both evidence-backed ambiguities, preserve the source document, normalize the final answer, and inspect it.'
}

Test-Case 'Core document-review hint runs the natural-language task end to end' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $goal='引継ぎメモの「処理を閉じる」は、ある担当者には保存、別の担当者には完了扱いと読まれています。新任者が迷う表現を示してください。'
    Assert-True ($e2e -match '\[switch\]\$DocumentReviewTask' -and $e2e -match [regex]::Escape($goal) -and $e2e -match 'Get-AgentCoreExpectedWorkflowRoles \$task' -and $e2e -match 'free-handoff-note\.md' -and $e2e -match 'reviewerEntry' -and $e2e -match '未定義|決まっていません|決まっていない|定義されていない|定義されていません|確定されておらず' -and $e2e -match '保存' -and $e2e -match '完了扱い' -and $e2e -match 'Core failed to enforce the mechanical single-reviewer contract' -and $e2e -match 'selected_reviewer' -and $e2e -match 'reviewer_only_exact' -and $e2e -match 'source_unchanged=True' -and $e2e -match 'DocumentReviewTask.*mutually exclusive') 'The document-review E2E must use the inferred reviewer-only sequence, preserve its synthetic evidence, and check Reviewer and Reporter results.'
}

Test-Case 'Reviewer findings flow to Improver and Reporter without applying the plan' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $reporterPrompt=Get-Content -LiteralPath (Join-Path $projectRoot 'data/default-user/sysprompt/reporter.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $goal='Review this patch and prepare a repair plan from its findings.'
    Assert-True ($reporterPrompt.content -match 'When an Improver result is present' -and $reporterPrompt.content -match 'unapplied unless workspace or Executor evidence confirms application' -and $reporterPrompt.content -match 'Do not apply the read-only-review-only rule when an Improver result is present' -and $e2e -match '\[switch\]\$ImproverTask' -and $e2e -match [regex]::Escape($goal) -and $e2e -match 'reviewer,improver' -and $e2e -match 'reviewerEntry\.result\.findings' -and $e2e -match 'improverEntry\.result\.changes' -and $e2e -match 'improverEntry\.result\.next_plan' -and $e2e -match 'source_unchanged=True' -and $e2e -match 'ImproverTask.*mutually exclusive' -and $e2e -match 'plan.*not applied|not applied.*plan' -and $e2e -match 'formulaChangeIndex' -and $e2e -match 'testChangeIndex' -and $e2e -match '\$hasInputs=.*improverArtifactName' -and $e2e -match 'Reporter did not report the prioritized repair plan') 'The Reporter prompt must prioritize the requested improvement plan over review-only summaries; the E2E must check the full plan and preserve the source.'
}

Test-Case 'Reviewer findings can drive an applied repair verified before Reporter summarizes it' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    $goal='Use the review findings to fix discount-pricing.py and verify the correction.'
    Assert-True ($e2e -match '\[switch\]\$ImproverApplyTask' -and $e2e -match [regex]::Escape($goal) -and $e2e -match "improver,executor,verifier" -and $e2e -match 'review-to-apply' -and $e2e -match 'verifierApplyEntry\.result\.verified' -and $e2e -match 'source_changed=True' -and $e2e -match 'Reporter.*applied|applied.*Reporter' -and $e2e -match 'claimsTestExecuted' -and $e2e -match 'statesTestNotRun' -and $e2e -match 'ImproverApplyTask.*mutually exclusive') 'The applied Improver E2E must execute the selected repair, independently verify it, distinguish source inspection from an unrun test, and protect the source-change boundary.'
}

Test-Case 'Live command-execution workflow E2E constrains, runs, and records its synthetic test command' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    Assert-True ($e2e -match '\[switch\]\$CommandExecutionTask' -and $e2e -match 'discount-pricing\.ps1' -and $e2e -match 'tests[/\\]run_tests\.ps1' -and $e2e -match 'run_project_tests' -and $e2e -match 'exit_code' -and $e2e -match 'timed_out' -and $e2e -match 'commands_run' -and $e2e -match 'command-execution' -and $e2e -match 'CommandExecutionTask.*mutually exclusive') 'The live E2E harness must isolate an applied source repair, permit only the configured test command, require a successful recorded exit, and inspect the answer and artifact.'
    Assert-True ($e2e -match '-not\s+\$CommandExecutionTask.*Core must select only the researcher') 'Command execution must not be scored by the unrelated information-request Core assertion.'
    Assert-True ($e2e -match '200 cents.*10 percent.*180 cents') 'The synthetic query must explicitly ask the final answer to include the verified 200-cent, 10-percent, 180-cent example that its acceptance check requires.'
    Assert-True ($e2e -match '\$answerHasResult=.*Passed 3 pricing cases') 'The final Japanese answer may report the actual command output marker verbatim as evidence of the executed cases.'
    Assert-True ($e2e -match '\[ValidateSet\(''en'',''ja''\)\]\[string\]\$CommandLanguage=''en''' -and $e2e -match '割引計算の式を修正し.*回帰テストを実行' -and $e2e -match 'task_language=if\(\$CommandExecutionTask\)' -and $e2e -match 'report_schema_version=8') 'The command E2E must support a Japanese input variant and persist the task language in schema v8 for language-specific measurements.'
    $contracts=Import-RoleContracts ([pscustomobject]@{});$japaneseTask=Agent-NewTaskTemplate 'japanese-command-e2e' $contracts;$japaneseTask.goal='割引計算の式を修正し、回帰テストを実行して、動作を確認してください。'
    Assert-True ((@(Get-AgentCoreExpectedWorkflowRoles $japaneseTask) -join ',') -ceq 'executor,verifier') 'The Japanese command-execution query must infer executor followed by verifier.'
}

Test-Case 'Slow KoboldCpp command-execution E2E uses its local high-priority launch override' {
    . (Join-Path $projectRoot 'scripts/KoboldCppSettings.ps1')
    $settings=Get-Content -LiteralPath (Join-Path $projectRoot 'configs/koboldcpp-settings.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $settings.startup_parameters=@([pscustomobject]@{name='highpriority'})
    $arguments=@(Get-KoboldCppLaunchArguments $settings 'C:\models\synthetic.gguf')
    $flagIndex=[array]::IndexOf($arguments,'--highpriority')
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    Assert-True ($flagIndex -ge 0 -and $arguments[$flagIndex+1] -ceq '--jinja' -and $e2e -match 'CommandExecutionTask.*highpriority') 'The E2E may use KoboldCpp high priority only as a local override and must emit it as a valueless launch flag.'
    Assert-True ($e2e -match '\[ValidateRange\(4096,16384\)\]\[int\]\$CommandContextSize=6144' -and $e2e -match '\[ValidateRange\(512,2048\)\]\[int\]\$CommandMaxTokens=1024' -and $e2e -match '\$settings\.request_parameters\.context_size=\$CommandContextSize' -and $e2e -match '\$settings\.request_parameters\.max_tokens=\$CommandMaxTokens') 'The command-execution E2E must use bounded, local context and output-token settings to reduce slow-prefill and long-generation risk without truncating structured role output.'
}

Test-Case 'Live KoboldCpp E2E can run one evidence-grounded security review benchmark case' {
    $e2e=Get-Content -LiteralPath (Join-Path $projectRoot 'tests/run_koboldcpp_workflow_e2e.ps1') -Raw -Encoding UTF8
    Assert-True ($e2e -match '\[switch\]\$SecurityTask' -and $e2e -match '\$SecurityBenchmarkCase' -and $e2e -match 'security-review-benchmark-2026-12\.json' -and $e2e -match 'security_reviewer' -and $e2e -match 'benchmark_case_id' -and $e2e -match 'security_benchmark_checks' -and $e2e -match 'observed_findings_min' -and $e2e -match 'required_action_types' -and $e2e -match 'prohibited_finding_patterns' -and $e2e -match 'Get-AgentSecurityBenchmarkProhibitedMatches' -and $e2e -match 'required_finding_patterns' -and $e2e -match 'Get-AgentSecurityBenchmarkMissingRequiredMatches' -and $e2e -match 'positiveControl' -and $e2e -match 'security-review') 'The live E2E harness must select a named fixed security case, require its specific positive-control finding, allow evidence-limited empty findings only for negative controls, check actions and prohibited claims, and persist the rubric checks separately from independent semantic scoring.'
    Assert-True ($e2e -match '\$findingText=' -and $e2e -match 'Get-AgentSecurityBenchmarkProhibitedMatches \$findingText' -and $e2e -notmatch 'Get-AgentSecurityBenchmarkProhibitedMatches \$reviewText') 'Prohibited finding patterns must score structured finding claims, not verification questions or the reporter summary.'
}

Test-Case 'Stopped agent run restores workspace diffs and prior task state' {
    . (Join-Path (Join-Path $projectRoot 'scripts') 'WorkspaceDiff.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentHarness.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'FileSystemWorkspaceStore.ps1')
    . (Join-Path (Join-Path $projectRoot 'scripts') 'AgentCore.ps1')
    $workspaceFileStore=New-AgentWorkspaceFileStoreDependencies
    $root=Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
    $workspace=Join-Path $root 'workspace';$task=Join-Path $root 'task';New-Item -ItemType Directory -Path $workspace,$task -Force|Out-Null
    $existing=Join-Path $workspace 'existing.txt';$statePath=Join-Path $task 'state.json';$journal=Join-Path $task 'run-changes.json'
    [IO.File]::WriteAllText($existing,'before',[Text.UTF8Encoding]::new($false));[IO.File]::WriteAllText($statePath,'old-state',[Text.UTF8Encoding]::new($false))
    New-AgentChangeJournal $journal $workspace $statePath $workspaceFileStore | Out-Null
    $change=[pscustomobject]@{path='existing.txt';action='modify';base_hash=(Get-AgentWorkspaceHash 'before');operations=@([pscustomobject]@{op='delete';count=0;lines=@('before')},[pscustomobject]@{op='insert';count=0;lines=@('after')})}
    $create=[pscustomobject]@{path='created.txt';action='create';base_hash=(Get-AgentWorkspaceHash '');operations=@([pscustomobject]@{op='insert';count=0;lines=@('new')})}
    Apply-AgentWorkspaceChanges $workspace @($change,$create) $journal $workspaceFileStore | Out-Null
    Agent-SaveState $statePath ([pscustomobject]@{value='new-state'}) $journal $workspaceFileStore
    Assert-True (([IO.File]::ReadAllText($existing) -eq 'after') -and (Test-Path -LiteralPath (Join-Path $workspace 'created.txt'))) 'Diffs were not applied for the rollback test.'
    Restore-AgentRunChanges $workspace $journal $statePath $workspaceFileStore | Out-Null
    Assert-True (([IO.File]::ReadAllText($existing) -eq 'before') -and -not (Test-Path -LiteralPath (Join-Path $workspace 'created.txt')) -and [IO.File]::ReadAllText($statePath) -eq 'old-state') 'Stopping did not restore changed files and prior task state.'
    Remove-Item -LiteralPath $existing -Force;Remove-Item -LiteralPath $statePath -Force;Remove-Item -LiteralPath $workspace -Force;Remove-Item -LiteralPath $task -Force;Remove-Item -LiteralPath $root -Force
}

Test-Case 'Documentation defines the accepted workflow and role-result model' {
    $readme=Get-Content -LiteralPath (Join-Path $projectRoot 'README.md') -Raw -Encoding UTF8
    $englishReadmePath=Join-Path $projectRoot 'docs/README/en/README.md'
    Assert-True (Test-Path -LiteralPath $englishReadmePath -PathType Leaf) 'English README is not stored in its language folder.'
    $englishReadme=Get-Content -LiteralPath $englishReadmePath -Raw -Encoding UTF8
    $coverPath=Join-Path (Split-Path $englishReadmePath -Parent) '../../../assets/splash/ataraxia-project-cover.png'
    Assert-True (Test-Path -LiteralPath ([IO.Path]::GetFullPath($coverPath)) -PathType Leaf) 'English README cover image link does not resolve relative to its document.'
    $spec=Get-Content -LiteralPath (Join-Path $projectRoot 'docs/SPECIFICATION.md') -Raw -Encoding UTF8
    $requirements=Get-Content -Raw (Join-Path $projectRoot 'docs/REQUIREMENTS.md')
    $policy=Get-Content -LiteralPath (Join-Path $projectRoot 'AGENTS.md') -Raw -Encoding UTF8
    Assert-True ($readme -match '(?m)^言語: 日本語 \| \[English\]\(docs/README/en/README\.md\)\r?$' -and $readme -match 'configs/koboldcpp-settings\.json' -and $englishReadme -match '(?m)^Languages: \[日本語\]\(../../../README\.md\) \| English\r?$') 'Japanese and English README files or their language switch links are missing.'
    Assert-True ($spec -match '(?m)^## 用語定義\r?$' -and $spec -match '\| ロール結果 \|' -and $spec -match '\| ワークフロー \|' -and $spec -match '廃止した旧タスク保存モデル' -and $spec -notmatch 'エージェントへの入力.*本書では規定しない') 'Specification does not define the accepted terms or still treats the discarded model as unspecified.'
    Assert-True ($spec -match 'KoboldCppの接続表示は定期ヘルスチェックで更新しない' -and $spec -match '各APIの経路、応答時間、HTTP状態、失敗理由' -and $readme -match '接続表示は定期確認で切り替えず') 'Documentation does not define event-based KoboldCpp status and safe connection diagnostics.'
    Assert-True ($spec -match 'role_text' -and $spec -match 'response_text' -and $spec -match 'messages' -and $spec -match '報告者.*最終ロール' -and $spec -match '報告者のロール結果を開くと' -and $requirements -match '報告者の結果を開くと作業要約と最終回答') 'Specification omits role output fields, message history, expanded reporter content, or the final reporter stage.'
    Assert-True ($spec -match '(?m)^### 組込みロールの機能\r?$' -and $spec -match '\| `core` \|' -and $spec -match '\| `planner` \|' -and $spec -match '\| `executor` \|' -and $spec -match '\| `researcher` \|' -and $spec -match '\| `reviewer` \|' -and $spec -match '\| `improver` \|' -and $spec -match '\| `verifier` \|' -and $spec -match '\| `security_reviewer` \|' -and $spec -match '\| `impact_reviewer` \|' -and $spec -match '\| `router` \|' -and $spec -match '\| `context_compressor` \|' -and $spec -match '\| `reporter` \|' -and $spec -match '\| `session_namer` \|' -and $spec -match 'available_roles' -and $spec -match '次に実行する段階') 'Functional specification does not document built-in role responsibilities and their selection/control boundaries.'
    Assert-True ($spec -match 'required_artifact_paths' -and $spec -match 'Verifierは現行ワークスペース' -and $spec -match '対象パス数と一致' -and $readme -match 'required_artifact_paths' -and $readme -match '読み取り可能なことを確認') 'README and specification do not document explicit artifact path contracts and grounded verifier checks.'
    Assert-True ($spec -match '最大行数を明示した場合' -and $spec -match '節ごとの個数も検査' -and $spec -match '指定された箇条書き個数' -and $spec -match '現在のワークスペース上の読み取り可能な内容も照合' -and $spec -match '構造化リスク水準が `high` または `critical`' -and $readme -match '各見出しの箇条書き数' -and $readme -match 'Verifierが成功を返す場合も' -and $readme -match '構造化リスク水準が高または重大') 'README and specification omit deterministic artifact checks or high-risk summary consistency behavior.'
    Assert-True ($spec -match 'ステータス欄は、操作ボタンと進捗表示を除いた利用可能な横幅まで伸長' -and $spec -match '幅を超えた場合は左側を見切れさせ' -and $spec -match 'ステータス欄のテキスト全体をクリップボードへコピー' -and $readme -match 'ステータス全文をコピー') 'README and specification omit the expanded right-aligned status and full-text copy behavior.'
    Assert-True ($spec -match 'Core回答は必ずトップレベルの `workflow` オブジェクトと1件以上の `roles`' -and $spec -match '`workflow\.roles` は `workflow-settings\.json` の `max_workflow_roles` 設定値以下' -and $spec -match '段階ID、遷移、結果キーなど冗長なフィールドを含めない' -and $spec -match '長さ、文字種、空白などによる追加制約' -and $spec -match '追加段階の表示名は報告者のロール定義から取得' -and $spec -match '`json_retry_limit` の回数まで検証内容を添えて再生成' -and $spec -match '表示値を選択値へ追従・反映' -and $spec -match '攻撃者・第三者による状態再利用' -and $spec -match '具体的な変更の波及先' -and $readme -match '`workflow\.roles`' -and $readme -match '表示名を返します' -and $readme -match '`json_retry_limit` の回数まで再試行' -and $readme -match 'ロール数上限.*再読込' -and $englishReadme -match 'without a reporter stage' -and $englishReadme -match 'display name from its role definition') 'Documentation does not describe the configurable workflow role limit, reporter registration, and the new mechanically recognized intent patterns.'
    Assert-True ($spec.StartsWith('# Ataraxia 技術仕様書') -and $spec -notmatch '(?m)^## (Purpose|Entry points|Domain-independent workflow|Workspace changes and commands|Context and local resource assumptions|Reports and GUI behavior|Configuration and dependencies|Development requirements)$') 'Technical specification prose and section headings are not Japanese.'
    Assert-True ($policy -match 'テスト駆動開発') 'Development policy no longer states TDD.'
    Assert-True ($spec -match '(?m)^### 単体テスト設計方法論\r?$' -and $spec -match '振る舞いを特定する' -and $spec -match '正常系、境界値、異常系' -and $spec -match 'アダプターとして注入する' -and $spec -match '行カバレッジ' -and $spec -match '(?m)^\| 単体テスト \|' -and $spec -match '(?m)^\| 契約テスト \|' -and $spec -match '(?m)^\| 統合テスト \|') 'Specification is missing the test selection, dependency isolation, coverage, or test-layer methodology.'
    Assert-True ($policy -match '単体テストはヘッドレスで実行する' -and $policy -match '正常系、境界値、拒否・不正入力') 'Agent development instructions do not enforce headless GUI unit tests and behavior-based test cases.'
    Assert-True ($policy -match 'UTF-8 BOM' -and $policy -match 'Windows PowerShell 5\.1') 'Agent development instructions do not preserve PowerShell 5.1 script encoding compatibility.'
    Assert-True ($policy -match 'ウィンドウの可視性' -and $policy -match '成功扱いにせず' -and $policy -match '対話可能なWindowsデスクトップで再検証する') 'Agent development instructions do not define how to handle GUI integration failures caused by the host desktop.'
    Assert-True ($spec -match '(?m)^## 設計原則と段階的再設計\r?$' -and $spec -match '高凝集' -and $spec -match '依存性逆転' -and $spec -match 'composition root' -and $spec -match '大規模な一括書き換えを避ける') 'Architecture policy is missing abstraction, cohesion, dependency inversion, composition, or incremental migration rules.'
    foreach($jsonContract in @('config.example.json','koboldcpp-settings.json','agent-harness.json','workflow-settings.json','gui-dialog-contracts.json','gui-themes.json','sysprompt/*.json','ja.json','en.json','startup_parameters','request_parameters','response_format')){Assert-True ($spec.Contains($jsonContract)) "Technical specification JSON catalog is missing a structure: $jsonContract"}
    Assert-True ($policy -match '高凝集・疎結合' -and $policy -match '依存性逆転' -and $policy -match 'Composition root' -and $policy -match '縦切り') 'Contributor instructions do not enforce the project architecture principles.'
    $architecturePath=Join-Path $projectRoot 'docs/ARCHITECTURE_REDESIGN.md'
    Assert-True (Test-Path -LiteralPath $architecturePath -PathType Leaf) 'Architecture redesign map is missing.'
    $architecture=Get-Content -Raw $architecturePath
    Assert-True ($architecture -match 'scripts/domain/WorkspaceChanges\.ps1' -and $architecture -match 'scripts/application/WorkspaceService\.ps1' -and $architecture -match 'scripts/ports/' -and $architecture -match 'scripts/adapters/' -and $architecture -match 'scripts/presentation/AtaraxiaGui\.ps1' -and $architecture -match '(?m)^## 移行手順\r?$' -and $architecture -match '旧タスクの永続化形式.*廃止した' -and $architecture -match '\| MIG-02 \| 廃止 \|' -and $architecture -match '\| IMP-003 \| 廃止 \|') 'Architecture map still treats the retired task and role model as an active target.'
    $requirements=Get-Content -Raw (Join-Path $projectRoot 'docs/REQUIREMENTS.md')
    $requirementRows=@($requirements -split "`r?`n"|Where-Object{$_ -match '^\| REQ-01[23] \|'})
    Assert-True ($requirements -match '製品に求める成果と制約' -and $requirements -match '具体的なロール一覧' -and $requirements -match '機能仕様は要求を実装可能な振る舞いへ具体化' -and $requirementRows.Count -eq 2 -and ($requirementRows -join "`n") -notmatch 'workflow\.roles|response_text|role_text|Chat API|スキーマ') 'Requirements mix product outcomes with implementation-specific role fields instead of delegating details to the functional specification.'
    Assert-True ($requirements -match '(?m)^\| REQ-001 \| 必須 \| 廃止 \|' -and $requirements -match '(?m)^\| REQ-002 \| 必須 \| 廃止 \|' -and $requirements -match '(?m)^\| REQ-006 \| 必須 \| 廃止 \|' -and $requirements -match '(?m)^\| REQ-007 \| 重要 \| 廃止 \|') 'The discarded task and role assumptions are not marked as retired requirements.'
    Assert-True ($requirements -match '(?m)^\| REQ-012 \| 必須 \| 受け入れ済み \|' -and $requirements -match '(?m)^\| REQ-013 \| 必須 \| 受け入れ済み \|' -and $requirements -match '(?m)^\| REQ-015 \| 必須 \| 受け入れ済み \|' -and $requirements -match '空でない要約.*設定された回数まで再試行') 'The accepted workflow, role-result, or non-empty role summary requirements are missing or not accepted.'
    Assert-True ($requirements -match '(?m)^\| REQ-014 \| 重要 \| 受け入れ済み \|' -and $spec -match '(?m)^### GUIコントロールの配置\r?$' -and $spec -match '領域分割と.*位置揃え規則' -and $policy -match '個別座標の直接指定や、座標値の加減算で配置を決めない' -and $policy -match '配置テストも座標差分ではなく領域と揃え規則') 'UI placement policy is not consistently defined in requirements, functional specification, and contributor instructions.'
    Assert-True ($readme -match 'ロール結果' -and $readme -match 'response_text' -and $englishReadme -match 'role result' -and $englishReadme -match 'response_text') 'Japanese and English README files do not summarize the accepted role-result behavior.'
    $knowledge=Get-Content -Raw (Join-Path $projectRoot 'docs/ENGINEERING_KNOWLEDGE.md')
    $policy=Get-Content -Raw (Join-Path $projectRoot 'AGENTS.md')
    Assert-True ($requirements -match '(?m)^\| REQ-[0-9]{3} \|' -and $knowledge -match '(?m)^\| KNW-[0-9]{3} \|' -and $knowledge -notmatch '(?m)^\| K-[0-9]{3} \|' -and $architecture -match '(?m)^\| MIG-[0-9]{2} \|' -and $architecture -match '(?m)^\| IMP-[0-9]{3} \|' -and $policy -match '資料項目の安定識別子' -and $policy -match 'KNW-NNN') 'Cross-document identifiers do not use stable type prefixes.'
    Assert-True ($requirements -match '(?m)^\| REQ-011 \| 重要 \| 受け入れ済み \|' -and $spec -match '(?m)^### 利用者データ JSON の修復\r?$' -and $spec -match '拒否された場合は原本に一切書き込まず' -and $spec -match '原子的に置換' -and $spec -match '差分ジャーナル') 'User-approved JSON recovery requirements do not define safe, schema-aware, information-preserving repair.'
}

Test-Case 'Engineering knowledge is tracked in a structured Markdown table' {
    $knowledgePath=Join-Path $projectRoot 'docs/ENGINEERING_KNOWLEDGE.md'
    Assert-True (Test-Path -LiteralPath $knowledgePath -PathType Leaf) 'Engineering knowledge register is missing.'
    $knowledge=Get-Content -Raw $knowledgePath
    Assert-True ($knowledge -match '\| ID \| 分類 \| 知見・観察 \| 適用条件・根拠 \| 設計への反映 \| 検証方法 \| 関連箇所 \|' -and $knowledge -match '(?m)^\| KNW-[0-9]{3} \|') 'Engineering knowledge table does not include the agreed fields and stable identifiers.'
    $ids=@([regex]::Matches($knowledge,'(?m)^\| (KNW-[0-9]{3}) \|')|ForEach-Object{$_.Groups[1].Value})
    Assert-True ($ids.Count -ge 1 -and @($ids|Select-Object -Unique).Count -eq $ids.Count) 'Knowledge entries are empty or have duplicate identifiers.'
}

if(-not $GuiIntegration){
    Test-Case 'Default unit suite does not load WPF assemblies' {
        $wpfAssemblyNames=@('PresentationFramework','PresentationCore','WindowsBase','UIAutomationClient','UIAutomationTypes','ReachFramework')
        $loadedWpfAssemblies=@([AppDomain]::CurrentDomain.GetAssemblies()|ForEach-Object{$_.GetName().Name}|Where-Object{$wpfAssemblyNames -contains $_})
        Assert-True ($loadedWpfAssemblies.Count -eq 0) "Headless unit tests loaded WPF assemblies: $($loadedWpfAssemblies -join ', ')."
    }
}

Write-Output "Result: $passed passed, $failed failed"
Remove-Item Env:ATARAXIA_USER_DATA_DIRECTORY -ErrorAction SilentlyContinue
if(-not [string]::IsNullOrWhiteSpace($previousUserDataDirectory)){$env:ATARAXIA_USER_DATA_DIRECTORY=$previousUserDataDirectory}
if(Test-Path -LiteralPath $testUserDataDirectory){Remove-Item -LiteralPath $testUserDataDirectory -Recurse -Force -ErrorAction SilentlyContinue}
if ($failed -gt 0) { exit 1 }


