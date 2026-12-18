param(
    [Parameter(Mandatory = $true)][int]$TargetProcessId,
    [Parameter(Mandatory = $true)][ValidateSet('Select', 'Cancel', 'Close', 'Escape', 'Default')][string]$Action,
    [Parameter(Mandatory = $true)][ValidateSet('File', 'Directory', 'BackgroundFile', 'BackgroundDirectory', 'ConfirmationJa', 'ConfirmationEn')][string]$Picker,
    [Parameter(Mandatory = $true)][string]$FixturePath
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type @'
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class NativePickerWindows {
    private delegate bool EnumProc(IntPtr window, IntPtr parameter);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc callback, IntPtr parameter);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, EnumProc callback, IntPtr parameter);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr window, StringBuilder text, int count);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder text, int count);
    [DllImport("user32.dll", SetLastError=true)] private static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern IntPtr SendMessageTimeout(
        IntPtr window, uint message, IntPtr wParam, StringBuilder lParam, uint flags, uint timeout, out IntPtr result);
    public static bool ClickButton(IntPtr parent, string label) {
        IntPtr found = IntPtr.Zero;
        EnumChildWindows(parent, (window, unused) => {
            var cls = new StringBuilder(128);
            GetClassName(window, cls, cls.Capacity);
            if (cls.ToString() != "Button") return true;
            var text = new StringBuilder(256);
            IntPtr result;
            if (SendMessageTimeout(window, 0x000D, new IntPtr(text.Capacity), text, 2, 500, out result) != IntPtr.Zero
                && text.ToString().Replace("&", "") == label) { found = window; return false; }
            return true;
        }, IntPtr.Zero);
        return found != IntPtr.Zero && PostMessage(found, 0x00F5, IntPtr.Zero, IntPtr.Zero);
    }
    public static bool Act(IntPtr window, bool select) {
        return PostMessage(window, 0x0111, new IntPtr(select ? 1 : 2), IntPtr.Zero);
    }
    public static bool Close(IntPtr window) {
        return PostMessage(window, 0x0010, IntPtr.Zero, IntPtr.Zero);
    }
    public static bool Key(IntPtr window, int key) {
        return PostMessage(window, 0x0100, new IntPtr(key), IntPtr.Zero)
            && PostMessage(window, 0x0101, new IntPtr(key), IntPtr.Zero);
    }
    public static IntPtr Find(int processId, string title) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((window, unused) => {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner != processId || !IsWindowVisible(window)) return true;
            var text = new StringBuilder(512);
            var cls = new StringBuilder(128);
            GetWindowText(window, text, text.Capacity);
            GetClassName(window, cls, cls.Capacity);
            if (text.ToString() == title && cls.ToString() == "#32770") { found = window; return false; }
            return true;
        }, IntPtr.Zero);
        return found;
    }
}
'@
$target = Get-CimInstance Win32_Process -Filter "ProcessId = $TargetProcessId"
if (-not $target -or $target.ParentProcessId -ne (Get-CimInstance Win32_Process -Filter "ProcessId = $PID").ParentProcessId -or
    $target.CommandLine -notlike '*--ataraxia-native-picker-probe*') {
    throw '対象はこのテストが起動したElectronプロセスに限ります。'
}
if (-not [System.IO.Path]::IsPathRooted($FixturePath) -or -not [System.IO.File]::Exists($FixturePath)) {
    throw '合成fixtureが存在しません。'
}
$fixtureRoot = [System.IO.Path]::GetDirectoryName($FixturePath)
$rootName = [System.IO.Path]::GetFileName($fixtureRoot)
$ownerMatch = [regex]::Match($rootName, '^ataraxia-native-picker-([a-f0-9]{32})$')
if (-not $ownerMatch.Success -or
    [System.IO.Path]::GetFileName($FixturePath) -ne 'synthetic.json' -or
    [System.IO.File]::ReadAllText((Join-Path $fixtureRoot '.ataraxia-test-owner')) -ne $ownerMatch.Groups[1].Value) {
    throw 'fixtureの所有マーカーが一致しません。'
}

# 指定されたテストプロセスの、指定タイトルのダイアログだけを操作する。
$deadline = [DateTime]::UtcNow.AddSeconds(12)
$handle = [IntPtr]::Zero
$title = switch ($Picker) {
    'File' { '会話をインポート' }
    'Directory' { 'Msty Prompt Libraryを取り込む' }
    'BackgroundFile' { '背景画像をインポート' }
    'BackgroundDirectory' { '背景画像フォルダを追加' }
    'ConfirmationJa' { '順番待ちの依頼' }
    'ConfirmationEn' { 'Pending requests' }
}
do {
    $handle = [NativePickerWindows]::Find($TargetProcessId, $title)
    if ($handle -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 150 }
} while ($handle -eq [IntPtr]::Zero -and [DateTime]::UtcNow -lt $deadline)
if ($handle -eq [IntPtr]::Zero) { throw '対象プロセスのネイティブダイアログを確認できません。' }
if ($Picker -like 'Confirmation*') {
    if ($Action -in @('Escape', 'Default')) {
        $key = if ($Action -eq 'Escape') { 0x1B } else { 0x0D }
        if ([NativePickerWindows]::Find($TargetProcessId, $title) -ne $handle -or
            -not [NativePickerWindows]::Key($handle, $key)) { throw '確認ダイアログへキーを送れません。' }
        return
    }
    if ($Action -eq 'Close') {
        if ([NativePickerWindows]::Find($TargetProcessId, $title) -ne $handle -or
            -not [NativePickerWindows]::Close($handle)) { throw '確認ダイアログを閉じられません。' }
        return
    }
    $cancelLabel = if ($Picker -eq 'ConfirmationJa') { 'キャンセル' } else { 'Cancel' }
    $discardLabel = if ($Picker -eq 'ConfirmationJa') { '破棄して終了' } else { 'Discard and close' }
    $label = if ($Action -eq 'Cancel') { $cancelLabel } else { $discardLabel }
    $clicked = $false
    do {
        if ([NativePickerWindows]::Find($TargetProcessId, $title) -ne $handle) {
            throw '確認ダイアログの所有プロセスが変わりました。'
        }
        $clicked = [NativePickerWindows]::ClickButton($handle, $label)
        if (-not $clicked) { Start-Sleep -Milliseconds 150 }
    } while (-not $clicked -and [DateTime]::UtcNow -lt $deadline)
    if (-not $clicked) { throw '確認ダイアログの操作ボタンを確認できません。' }
    return
}
# Electronに渡した合成ファイルの既定選択に対して、IDOKまたはIDCANCELを送る。
if ([NativePickerWindows]::Find($TargetProcessId, $title) -ne $handle -or
    -not [NativePickerWindows]::Act($handle, $Action -eq 'Select')) {
    throw 'ダイアログへの操作送信に失敗しました。'
}
