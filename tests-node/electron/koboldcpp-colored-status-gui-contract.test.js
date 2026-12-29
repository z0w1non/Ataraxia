import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const action = await readFile(new URL('../../src/electron/local-backend-action.js', import.meta.url), 'utf8');
const preload = await readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8');
const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('KoboldCpp status has an accessible colored indicator for connection and lifecycle states', () => {
  assert.match(html, /id="koboldcpp-process-status"[^>]*>[\s\S]*?id="koboldcpp-connection-indicator"[^>]*aria-hidden="true"/u,
    '状態ラベルの隣に読み上げ対象外の状態アイコンを置いてください');
  assert.match(css, /\.ui-status-indicator\[data-state="connected"\][^{]*\{[^}]*#2e7d32/iu,
    'API接続中はPowerShell版と同じ緑色にしてください');
  assert.match(css, /\.ui-status-indicator\[data-state="(?:starting|stopping|stop_unconfirmed)"\][^{]*\{[^}]*#d99100/iu,
    '遷移中と停止未確認はPowerShell版と同じ橙色にしてください');
  assert.match(css, /\.ui-status-indicator\[data-state="disconnected"\][^{]*\{[^}]*#c62828/iu,
    '未接続はPowerShell版と同じ赤色にしてください');
  assert.match(renderer, /function setKoboldCppProcessStatus\([\s\S]{0,250}renderLocalBackendAction/u,
    '接続状態と表示文を一つの関数で更新してください');
  assert.match(action, /indicator\.dataset\.state\s*=\s*state/u);
  assert.match(html, /id="llama-cpp-indicator"[^>]*class="ui-status-indicator"/u);
  assert.match(renderer, /setKoboldCppProcessStatus\(running \? 'connected'/u,
    'readinessを通過した起動状態は接続中として表示してください');
  assert.match(renderer, /setKoboldCppProcessStatus\('disconnected'/u,
    '停止状態は未接続として表示してください');
});

test('子プロセスの自発終了を画面へ通知し、実GUIで切断表示を確認する', () => {
  assert.match(main, /onStatusChanged:[\s\S]{0,300}webContents\.send\('ataraxia:models:koboldcpp-status-changed', status\)/u);
  assert.match(preload, /ipcRenderer\.on\('ataraxia:models:koboldcpp-status-changed', listener\)/u);
  assert.match(renderer, /onKoboldCppStatusChanged\(\(status\) => applyKoboldCppProcessStatus\(status\)\)/u);
  assert.match(main, /koboldcppUnexpectedExitVisible:\s*checks\.koboldcppUnexpectedExitVisible/u);
});
