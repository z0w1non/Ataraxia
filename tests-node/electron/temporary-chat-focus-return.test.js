import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');

test('一時チャットとサイドチャットは起動元を記録し、dialog終了時にfocusを戻す', () => {
  const start = projectUi.indexOf('function openTemporaryChat(');
  const end = projectUi.indexOf('\ntemporaryChatOpen.addEventListener', start);
  const implementation = projectUi.slice(start, end);
  assert.ok(start >= 0 && end > start, 'temporary chatの表示・終了処理が見つかりません');
  assert.match(implementation, /function openTemporaryChat\(mode, state = createTemporaryChatState\(\), returnFocusTarget = document\.activeElement\)/u);
  assert.match(implementation, /temporaryChatReturnFocusTarget\s*=\s*returnFocusTarget/u);
  assert.match(implementation, /temporaryChatDialog\.close\(\);[\s\S]*?returnFocusTarget\?\.isConnected[\s\S]*?returnFocusTarget\.focus\(\)/u,
    'dialogを閉じた同期経路で接続中の起動元へfocusを戻してください');
  assert.match(projectUi, /openTemporaryChat\('temporary',\s*createTemporaryChatState\(\),\s*temporaryChatOpen\)/u);
  assert.match(projectUi, /openTemporaryChat\('side',[\s\S]*?sessionActionsSummary\)/u);
});

test('一時チャットdialogはnative focus復元後まで起動元を保持する', () => {
  assert.match(projectUi, /connectDialogFocusReturn\(temporaryChatDialog,\s*\(\)\s*=>\s*temporaryChatReturnFocusTarget\)/u);
  assert.match(projectUi, /setTimeout\(\(\)\s*=>\s*\{\s*if\s*\(temporaryChatReturnFocusTarget === returnFocusTarget\)\s*temporaryChatReturnFocusTarget = undefined;\s*\},\s*75\)/u,
    '共通dialog focus adapterが復帰先を解決するまで動的な起動元を保持してください');
});
