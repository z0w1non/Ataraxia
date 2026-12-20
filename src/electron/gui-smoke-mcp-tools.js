export async function inspectMcpToolApproval() {
  const setValue = (selector, value) => {
    const control = document.querySelector(selector);
    if (!control || control.disabled || control.readOnly) throw new Error('Unavailable MCP control: ' + selector);
    control.value = String(value);
    control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  };
  const settingsPanel = document.querySelector('#settings-panel');
  if (settingsPanel.hidden) document.querySelector('#settings-view-toggle').click();
  document.querySelector('#settings-tab-mcp')?.click();
  const settingsDeadline = Date.now() + 3000;
  while (Date.now() < settingsDeadline && (settingsPanel.hidden
      || document.querySelector('#settings-tab-mcp')?.getAttribute('aria-selected') !== 'true')) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  if (settingsPanel.hidden || document.querySelector('#settings-tab-mcp')?.getAttribute('aria-selected') !== 'true') {
    throw new Error('MCP settings tab did not open.');
  }
  const details = document.querySelector('#mcp-settings-details');
  const form = document.querySelector('#mcp-settings-form');
  const json = document.querySelector('#mcp-settings-json');
  const save = document.querySelector('#mcp-settings-save');
  const select = document.querySelector('#mcp-server-select');
  const discover = document.querySelector('#mcp-tools-discover');
  const status = document.querySelector('#mcp-settings-status');
  const result = document.querySelector('#mcp-tools-result');
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline && (!json?.value || save.disabled)) await new Promise((resolve) => setTimeout(resolve, 25));
  if (!details || !form || !json || !save || !select || !discover || !result || save.disabled) return { loaded: false, saved: false, discovered: false };
  if (!details.open) details.querySelector(':scope > summary')?.click();
  setValue('#mcp-settings-json', JSON.stringify([
    { id: 'smoke_mcp', name: '合成MCP', enabled: true, transport: 'stdio',
      command_id: 'mcp_tools', arguments: ['synthetic-server.js'] },
    { id: 'smoke_http', name: '合成HTTP MCP', enabled: true, transport: 'streamable-http',
      endpoint: 'https://mcp.example.test/mcp' },
  ], null, 2));
  save.click();
  while (Date.now() < deadline && status.textContent !== 'MCP設定を保存しました。') await new Promise((resolve) => setTimeout(resolve, 25));
  const saved = status.textContent === 'MCP設定を保存しました。' && select.value === 'smoke_mcp';
  if (!saved) return { loaded: true, saved, discovered: false, status: status.textContent };
  discover.click();
  while (Date.now() < deadline && !result.textContent) await new Promise((resolve) => setTimeout(resolve, 25));
  const discovered = result.textContent.includes('smoke_echo') && status.textContent === '1件のMCPツールを取得しました。';
  const toolRendered = result.textContent.includes('合成ツール');
  const callForm = document.querySelector('#mcp-tool-call-form');
  const args = document.querySelector('#mcp-tool-arguments');
  const review = document.querySelector('#mcp-tool-review');
  const dialog = document.querySelector('#mcp-tool-confirmation-dialog');
  const summary = document.querySelector('#mcp-tool-confirmation-summary');
  const preview = document.querySelector('#mcp-tool-confirmation-arguments');
  const cancel = document.querySelector('#mcp-tool-confirmation-cancel');
  const accept = document.querySelector('#mcp-tool-confirmation-accept');
  const callStatus = document.querySelector('#mcp-tool-call-status');
  const callResult = document.querySelector('#mcp-tool-call-result');
  const toolSelect = document.querySelector('#mcp-tool-select');
  if (!discovered || !callForm || !args || review.disabled) return { loaded: true, saved, discovered, toolRendered: false, approvalShown: false, callSucceeded: false };
  setValue('#mcp-tool-select', toolSelect.value);
  setValue('#mcp-tool-arguments', JSON.stringify({ text: 'approved synthetic input' }, null, 2));
  review.click();
  const dialogRect = dialog.getBoundingClientRect();
  const cancelRect = cancel.getBoundingClientRect();
  const confirmRect = accept.getBoundingClientRect();
  const box = (rect) => ({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
    width: rect.width, height: rect.height });
  const toolDialogGeometry = { viewport: { width: innerWidth, height: innerHeight }, dialog: box(dialogRect),
    cancel: box(cancelRect), confirm: box(confirmRect) };
  const maximumDialogWidth = Math.min(36 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize), innerWidth - 48);
  const toolDialogLayoutValid = dialogRect.width > 0 && dialogRect.height > 0 && dialogRect.width <= maximumDialogWidth + 1
    && dialogRect.left >= 0 && dialogRect.top >= 0 && dialogRect.right <= innerWidth && dialogRect.bottom <= innerHeight
    && cancelRect.width > 0 && cancelRect.height > 0 && cancelRect.left >= dialogRect.left && cancelRect.right <= dialogRect.right
    && cancelRect.top >= dialogRect.top && cancelRect.bottom <= dialogRect.bottom
    && confirmRect.width > 0 && confirmRect.height > 0 && confirmRect.left >= dialogRect.left && confirmRect.right <= dialogRect.right
    && confirmRect.top >= dialogRect.top && confirmRect.bottom <= dialogRect.bottom;
  const approvalShown = dialog.open && document.activeElement === cancel
    && summary.textContent.includes('合成MCP') && summary.textContent.includes('合成ツール')
    && preview.textContent.includes('approved synthetic input') && toolDialogLayoutValid
    && dialog.getAttribute('aria-describedby') === 'mcp-tool-confirmation-summary mcp-tool-confirmation-arguments-label';
  cancel.click();
  const cancelDeadline = Date.now() + 3000;
  while (dialog.open && Date.now() < cancelDeadline) await new Promise((resolve) => setTimeout(resolve, 20));
  const cancellationPreventedCall = !dialog.open && !callResult.textContent;
  review.click();
  if (dialog.open) accept.click();
  while (Date.now() < deadline && !callResult.textContent) await new Promise((resolve) => setTimeout(resolve, 25));
  const callSucceeded = cancellationPreventedCall && callResult.textContent.includes('合成ツール結果: approved synthetic input')
    && callStatus.textContent.includes('未検証データ');
  setValue('#mcp-tool-arguments', JSON.stringify({ text: 'synthetic transport failure' }));
  review.click();
  if (dialog.open) accept.click();
  while (Date.now() < deadline && !callStatus.textContent.includes('実行できませんでした')) await new Promise((resolve) => setTimeout(resolve, 25));
  const mcpToolRetryClearedOldResult = callStatus.textContent.includes('実行できませんでした')
    && callResult.textContent === '';
  select.value = 'smoke_http';
  const httpOptionEnabled = !select.selectedOptions[0]?.disabled;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  const mcpServerSwitchClearedCallResult = callSucceeded && callResult.textContent === ''
    && callStatus.textContent === '' && result.textContent === '' && toolSelect.disabled;
  discover.click();
  while (Date.now() < deadline && status.textContent !== '1件のMCPツールを取得しました。') await new Promise((resolve) => setTimeout(resolve, 25));
  const httpToolListed = httpOptionEnabled && result.textContent.includes('smoke_echo');
  return { passed: saved && discovered && toolRendered && approvalShown && toolDialogLayoutValid
    && cancellationPreventedCall && callSucceeded && httpOptionEnabled && mcpToolRetryClearedOldResult
    && mcpServerSwitchClearedCallResult && httpToolListed,
    loaded: true, saved, discovered, toolRendered, approvalShown, toolDialogLayoutValid, toolDialogGeometry,
    cancellationPreventedCall, callSucceeded, httpOptionEnabled, mcpToolRetryClearedOldResult,
    mcpServerSwitchClearedCallResult, httpToolListed };
}
