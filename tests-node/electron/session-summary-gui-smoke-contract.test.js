import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Session要約の保存・生成・取消・復元をSession操作と配布smokeの受入れgateに含める', async () => {
  const [html, ui, main, report, packageParser] = await Promise.all([
    readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8'),
    readFile(new URL('./packaged-gui-smoke-summary.js', import.meta.url), 'utf8'),
  ]);
  assert.ok(html.includes('id="session-summary-dialog"') && html.includes('自動挿入されません'), '要約の用途説明付きdialogが必要です');
  assert.ok(ui.includes('window.ataraxia.sessions.generateSummary') && ui.includes('window.ataraxia.sessions.saveSummary'), 'Rendererから要約候補を確認後に明示保存してください');
  assert.ok(ui.includes('window.ataraxia.sessions.cancelSummary') && ui.includes('restorePreviousSummary'), 'dialog取消と直前版復元を操作可能にしてください');
  assert.ok(main.includes("document.querySelector('#session-summary-generate')?.click()")
    && main.includes('generatedSummaryWasNotSaved') && main.includes('sessionSummaryPassed'), '可視GUI smokeで候補未保存と全操作結果を確認してください');
  assert.ok(report.includes('sessionSummary: result.sessionSummaryPassed === true'), 'テスト報告へ結果を含めてください');
  assert.ok(packageParser.includes('summary.sessionSummary === true'), 'Windows配布smokeで成功を必須にしてください');
});
