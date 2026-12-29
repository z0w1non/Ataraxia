import { execFile } from 'node:child_process';
import { writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const executeFile = promisify(execFile);

// 検証ウィンドウに属する HWND だけを Windows UI Automation から読み取る。
const controls = Object.freeze({
  'settings-view-toggle': 'Button', 'conversation-request': 'Edit', 'settings-search': 'Edit',
});

export function createWindowsAccessibilityCommand(handle, processId, expected) {
  if (!Buffer.isBuffer(handle) || ![4, 8].includes(handle.length)
      || !Number.isSafeInteger(processId) || processId < 1) throw new TypeError('検証ウィンドウの識別子が不正です。');
  const value = handle.length === 8 ? handle.readBigUInt64LE() : BigInt(handle.readUInt32LE());
  if (!value || value > 0x7fffffffffffffffn) throw new TypeError('ウィンドウハンドルが不正です。');
  if (!Array.isArray(expected) || !expected.length || new Set(expected.map((entry) => entry.id)).size !== expected.length
      || expected.some((entry) => !Object.hasOwn(controls, entry.id) || entry.role !== controls[entry.id]
        || typeof entry.name !== 'string' || !entry.name || entry.name.length > 256)) {
    throw new TypeError('検証対象の操作要素が不正です。');
  }
  const expectedData = Buffer.from(JSON.stringify(expected), 'utf8').toString('base64');
  const script = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class GuiSmokeWindowOwner {
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
}
'@
$handle = [IntPtr]::new([long]'HANDLE')
$owner = [uint32]0
[void][GuiSmokeWindowOwner]::GetWindowThreadProcessId($handle, [ref]$owner)
if ($owner -ne PID_VALUE) { throw '検証ウィンドウの所有者が一致しません。' }
$root = [System.Windows.Automation.AutomationElement]::FromHandle($handle)
if ($null -eq $root) { throw 'UI Automation のルートがありません。' }
$condition = [System.Windows.Automation.OrCondition]::new(
  [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button),
  [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit),
  [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem))
$expected = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('EXPECTED_DATA')) | ConvertFrom-Json
$deadline = [DateTime]::UtcNow.AddSeconds(10)
do {
$controls = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition)
$matched = @()
$observed = @()
$actionElement = $null
$navigationElement = $null
$named = 0
$buttons = 0
$edits = 0
foreach ($control in $controls) {
  $current = $control.Current
  if (-not [string]::IsNullOrWhiteSpace($current.Name)) { $named++ }
  if ($current.ControlType -eq [System.Windows.Automation.ControlType]::Button) { $buttons++ }
  if ($current.ControlType -eq [System.Windows.Automation.ControlType]::Edit) { $edits++ }
  foreach ($entry in $expected) {
    if ($current.Name -ceq $entry.name -and $current.ControlType.ProgrammaticName -ceq ('ControlType.' + $entry.role)) {
      $pattern = $null
      $supportsOperation = if ($entry.role -eq 'Button') {
        $control.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pattern) -or
          $control.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$pattern) -or
          $control.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$pattern)
      } else {
        $control.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$pattern) -or
          $control.TryGetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern, [ref]$pattern)
      }
      $observed += @{ id = $entry.id; enabled = $current.IsEnabled; focusable = $current.IsKeyboardFocusable;
        operation = [bool]$supportsOperation; offscreen = $current.IsOffscreen }
      if ($current.IsEnabled -and $current.IsKeyboardFocusable -and -not $current.IsOffscreen -and $supportsOperation -and $matched -notcontains $entry.id) {
        $matched += $entry.id
        if ($entry.id -eq 'settings-search') { $actionElement = $control }
        if ($entry.id -eq 'settings-view-toggle') { $navigationElement = $control }
      }
    }
  }
}
if ($matched.Count -lt @($expected).Count -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 150 }
else { break }
} while ([DateTime]::UtcNow -lt $deadline)
$action = $null
$navigation = $null
if ($null -ne $navigationElement) {
  $pattern = $null
  if ($navigationElement.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pattern)) {
    $pattern.Invoke()
    $kind = 'invoke'
  } elseif ($navigationElement.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$pattern)) {
    $pattern.Toggle()
    $kind = 'toggle'
  } elseif ($navigationElement.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$pattern)) {
    $pattern.Expand()
    $kind = 'expand'
  } else { throw '設定ボタンに操作パターンがありません。' }
  $navigation = @{ id = 'settings-view-toggle'; pattern = $kind; invoked = $true }
}
if ($null -ne $actionElement) {
  $actionPattern = $null
  if ((-not $actionElement.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$actionPattern)) -or $actionPattern.Current.IsReadOnly -or $actionPattern.Current.Value -ne '') { throw '検索欄が空の編集可能状態ではありません。' }
  $waitValue = { param([string]$value)
    $until = [DateTime]::UtcNow.AddSeconds(3)
    do {
      if ($actionPattern.Current.Value -ceq $value) { return $true }
      Start-Sleep -Milliseconds 50
    } while ([DateTime]::UtcNow -lt $until)
    return $false
  }
  $changed = $false
  $restored = $false
  try {
    $actionPattern.SetValue('theme')
    $changed = & $waitValue 'theme'
  } finally {
    $actionPattern.SetValue('')
    $restored = & $waitValue ''
  }
  $action = @{ id = 'settings-search'; pattern = 'value'; changed = $changed; restored = $restored }
}
@{ count = $controls.Count; named = $named; buttons = $buttons; edits = $edits; matched = @($matched); readiness = @($observed); action = $action; navigation = $navigation } | ConvertTo-Json -Compress
`.replace('HANDLE', String(value)).replace('PID_VALUE', String(processId)).replace('EXPECTED_DATA', expectedData);
  return ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
}

export async function probeWindowsAccessibility(handle, processId, expected, run = executeFile) {
  const args = createWindowsAccessibilityCommand(handle, processId, expected);
    const { stdout } = await run('powershell.exe', args, { windowsHide: true, timeout: 25000, maxBuffer: 65536 });
    const result = JSON.parse(stdout.trim());
    if (result.action?.id === 'settings-search' && result.action.pattern === 'value'
        && typeof result.action.changed === 'boolean' && typeof result.action.restored === 'boolean'
        && (!result.action.changed || !result.action.restored)) {
      throw new Error(`UIA_SEARCH_STATE changed=${result.action.changed} restored=${result.action.restored}`);
    }
    if (!['count', 'named', 'buttons', 'edits'].every((key) => Number.isSafeInteger(result[key]) && result[key] >= 0)
        || result.named > result.count || result.buttons + result.edits > result.count
        || !Array.isArray(result.readiness) || result.readiness.some((item) => !item
          || !expected.some((entry) => entry.id === item.id)
          || !['enabled', 'focusable', 'operation', 'offscreen'].every((key) => typeof item[key] === 'boolean'))
        || !Array.isArray(result.matched) || new Set(result.matched).size !== result.matched.length
        || (result.matched.includes('settings-view-toggle') && (result.navigation?.id !== 'settings-view-toggle'
          || !['invoke', 'toggle', 'expand'].includes(result.navigation.pattern) || result.navigation.invoked !== true))
        || result.matched.some((id) => !result.readiness.some((item) => item.id === id
          && item.enabled && item.focusable && item.operation && !item.offscreen))
        || (result.matched.includes('settings-search') && (result.action?.id !== 'settings-search'
          || result.action.pattern !== 'value' || result.action.changed !== true || result.action.restored !== true))) {
      throw new Error('Windows UI Automation の結果が不正です。');
    }
    return result;
}

// 子プロセスが要求した検証ウィンドウだけを逐次照会する。
export function attachWindowsAccessibilityResponder(child, directory, run = probeWindowsAccessibility) {
  let pending = '', queue = Promise.resolve(), failure;
  const prefix = 'GUI_WINDOWS_ACCESSIBILITY_REQUEST:';
  child.stdout.on('data', (chunk) => {
    pending = (pending + chunk.toString('utf8')).slice(-4 * 1024 * 1024);
    const lines = pending.split(/\r?\n/u);
    pending = lines.pop();
    for (const line of lines) {
      if (!line.startsWith(prefix)) continue;
      queue = queue.then(async () => {
        let response, request;
        try {
          request = JSON.parse(Buffer.from(line.slice(prefix.length), 'base64').toString('utf8'));
          if (typeof request.requestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(request.requestId)) {
            throw new TypeError('照会識別子が不正です。');
          }
          const handle = Buffer.from(request.handle, 'base64');
          response = { result: await run(handle, child.pid, request.expected) };
        } catch (error) {
          const detail = typeof error?.stderr === 'string' ? error.stderr.trim().slice(-1200) : error?.message?.slice(0, 300);
          process.stderr.write(`WINDOWS_ACCESSIBILITY_PROBE_FAILED:${detail ?? 'unknown'}\n`);
          const state = /^UIA_SEARCH_STATE changed=(true|false) restored=(true|false)$/u.test(error?.message ?? '')
            ? ` ${error.message}` : '';
          response = { error: 'Windows UI Automation の照会に失敗しました。' + state };
        }
        if (!request || typeof request.requestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(request.requestId)) return;
        const target = path.join(directory, `windows-accessibility-${request.requestId}.json`);
        const temporary = target + '.tmp';
        await writeFile(temporary, JSON.stringify(response), { flag: 'wx' });
        await rename(temporary, target);
      }).catch((error) => { failure ??= error; });
    }
  });
  return async () => { await queue; if (failure) throw failure; };
}
