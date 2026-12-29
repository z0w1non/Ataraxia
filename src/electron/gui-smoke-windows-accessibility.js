import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const controls = Object.freeze({
  'settings-view-toggle': 'Button', 'conversation-request': 'Edit', 'settings-search': 'Edit',
});

// 非表示検証ランナーへ所有ウィンドウの照会を依頼する。
export async function inspectWindowsAccessibility(window, accessibilityApp, ids, readResponse) {
  if (!Array.isArray(ids) || !ids.length || ids.some((id) => !Object.hasOwn(controls, id))) {
    throw new TypeError('検証対象の操作要素が不正です。');
  }
  const labels = await window.webContents.executeJavaScript(`(${JSON.stringify(ids)}).map((id) => ({
    id, name: document.getElementById(id)?.getAttribute('aria-label')
  }))`, true);
  const expected = labels.map((entry) => ({ ...entry, role: controls[entry.id] }));
  if (typeof readResponse !== 'function') throw new TypeError('検証応答の読取が必要です。');
  const requestId = randomUUID();
  const request = Buffer.from(JSON.stringify({
    requestId, handle: window.getNativeWindowHandle().toString('base64'), expected,
  })).toString('base64');
  const observeSearch = ids.includes('settings-search');
  const observeNavigation = ids.includes('settings-view-toggle');
  if (observeNavigation) await window.webContents.executeJavaScript(`(() => {
    if (!document.querySelector('#settings-panel')?.hidden) throw new Error('設定画面の初期状態が不正です。');
  })()`, true);
  if (observeSearch) await window.webContents.executeJavaScript(`(() => {
    const input = document.querySelector('#settings-search');
    const status = document.querySelector('#settings-search-status');
    if (!input || !status || input.value || window.__ataraxiaWindowsSearchProbe) throw new Error('検索欄の初期状態が不正です。');
    const evidence = { searched: false, cleared: false };
    const listener = () => {
      if (input.value === 'theme' && status.textContent.trim()) evidence.searched = true;
      if (evidence.searched && input.value === '' && !status.textContent.trim()) evidence.cleared = true;
    };
    input.addEventListener('input', listener);
    window.__ataraxiaWindowsSearchProbe = { evidence, remove: () => input.removeEventListener('input', listener) };
  })()`, true);
  const wasEnabled = accessibilityApp.accessibilitySupportEnabled;
  if (!wasEnabled) accessibilityApp.setAccessibilitySupportEnabled(true);
  try {
    process.stdout.write('GUI_WINDOWS_ACCESSIBILITY_REQUEST:' + request + '\n');
    const deadline = Date.now() + 35000;
    while (Date.now() < deadline) {
      let text;
      try { text = await readResponse(requestId); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (text !== undefined) {
        const response = JSON.parse(text);
        if (response.error || !response.result) throw new Error(response.error ?? '照会結果がありません。');
        if (observeNavigation) {
          if (!response.result.navigation?.invoked) throw new Error('UI Automation の設定操作を確認できません。');
          const evidence = await window.webContents.executeJavaScript(`(async () => {
            const panel = document.querySelector('#settings-panel'), close = document.querySelector('#settings-close');
            const wait = async hidden => {
              const deadline = Date.now() + 3000;
              while (Date.now() < deadline) {
                if (panel.hidden === hidden) return true;
                await new Promise(resolve => setTimeout(resolve, 50));
              }
              return false;
            };
            const opened = await wait(false);
            if (!panel.hidden) close.click();
            return { opened, restored: await wait(true) };
          })()`, true);
          if (!evidence.opened || !evidence.restored) throw new Error('UI Automation の設定画面操作を確認できませんでした。');
          return { ...response.result, navigation: { ...response.result.navigation, ...evidence } };
        }
        if (observeSearch) {
          const evidence = await window.webContents.executeJavaScript('window.__ataraxiaWindowsSearchProbe.evidence', true);
          if (!evidence.searched || !evidence.cleared) throw new Error('UI Automation の入力が設定検索へ反映されませんでした。');
          return { ...response.result, action: { ...response.result.action, ...evidence } };
        }
        return response.result;
      }
      await delay(50);
    }
    throw new Error('Windows UI Automation の照会が期限を超えました。');
  } finally {
    try {
      if (observeNavigation) await window.webContents.executeJavaScript(`(() => {
        if (!document.querySelector('#settings-panel').hidden) document.querySelector('#settings-close').click();
      })()`, true);
      if (observeSearch) await window.webContents.executeJavaScript(`(() => {
        window.__ataraxiaWindowsSearchProbe?.remove();
        delete window.__ataraxiaWindowsSearchProbe;
      })()`, true);
    } finally { if (!wasEnabled) accessibilityApp.setAccessibilitySupportEnabled(false); }
  }
}

export function assessWindowsAccessibility(views) {
  const matches = (view, ids) => view && ['count', 'named', 'buttons', 'edits']
    .every((key) => Number.isSafeInteger(view[key]) && view[key] >= 0)
    && view.named > 0 && Array.isArray(view.matched) && ids.every((id) => view.matched.includes(id));
  return Boolean(matches(views?.mainView, ['settings-view-toggle', 'conversation-request'])
    && views.mainView.buttons > 0 && views.mainView.edits > 0
    && views.mainView.navigation?.id === 'settings-view-toggle' && views.mainView.navigation.opened === true
    && views.mainView.navigation.restored === true
    && matches(views?.settingsView, ['settings-search']) && views.settingsView.edits > 0
    && views.settingsView.action?.id === 'settings-search' && views.settingsView.action.changed === true
    && views.settingsView.action.restored === true && views.settingsView.action.searched === true
    && views.settingsView.action.cleared === true);
}
