param([Parameter(Mandatory = $true)][string]$SandboxId)

$ErrorActionPreference = 'Stop'
if ($SandboxId -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') {
  throw 'Sandboxの識別子が不正です。'
}
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class AtaraxiaSandboxWindow {
  private delegate bool WindowCallback(IntPtr window, IntPtr state);
  [DllImport("user32.dll")] private static extern bool EnumWindows(WindowCallback callback, IntPtr state);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr window, int command);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
  public static IntPtr FindWindow(int processId) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((window, state) => {
      uint id;
      GetWindowThreadProcessId(window, out id);
      if (id == processId && IsWindowVisible(window)) {
        found = window;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
'@
$previous = @(Get-Process -Name WindowsSandboxRemoteSession -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
$startInfo = New-Object System.Diagnostics.ProcessStartInfo
$startInfo.FileName = (Get-Command wsb.exe -ErrorAction Stop).Source
$startInfo.Arguments = "connect --id $SandboxId --raw"
$startInfo.UseShellExecute = $false
$startInfo.CreateNoWindow = $true
$startInfo.RedirectStandardOutput = $true
$startInfo.RedirectStandardError = $true
$connection = [System.Diagnostics.Process]::Start($startInfo)
$connection.BeginOutputReadLine()
$connection.BeginErrorReadLine()
$deadline = [DateTime]::UtcNow.AddSeconds(10)
do {
  if ($connection.HasExited -and $connection.ExitCode -ne 0) { throw 'SANDBOX_VIEWER_CONNECT_FAILED' }
  $candidates = @(Get-Process -Name WindowsSandboxRemoteSession -ErrorAction SilentlyContinue |
    Where-Object { $_.Id -notin $previous })
  if ($candidates.Count -gt 1) { throw '接続画面を一意に識別できません。' }
  if ($candidates.Count -eq 1) {
    $handle = [AtaraxiaSandboxWindow]::FindWindow($candidates[0].Id)
    if ($handle -ne [IntPtr]::Zero) {
      if (![AtaraxiaSandboxWindow]::IsIconic($handle)) {
        if (![AtaraxiaSandboxWindow]::ShowWindowAsync($handle, 7)) { throw 'SANDBOX_VIEWER_MINIMIZE_FAILED' }
      }
      for ($i = 0; $i -lt 50; $i++) {
        if ([AtaraxiaSandboxWindow]::IsIconic($handle)) { exit 0 }
        Start-Sleep -Milliseconds 100
      }
      throw 'SANDBOX_VIEWER_MINIMIZE_FAILED'
    }
  }
  Start-Sleep -Milliseconds 500
} while ([DateTime]::UtcNow -lt $deadline)
throw 'SANDBOX_VIEWER_NOT_FOUND'
