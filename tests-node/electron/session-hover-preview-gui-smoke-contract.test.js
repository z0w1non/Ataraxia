import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Session一覧の各表示経路が遅延会話読込のread-only GUI受入れgateへ接続される', async () => {
  const [html, ui, adapter, main, report, packageParser] = await Promise.all([
    readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/session-hover-preview.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8'),
    readFile(new URL('./packaged-gui-smoke-summary.js', import.meta.url), 'utf8'),
  ]);
  assert.match(html, /id="session-hover-preview"[^>]*role="tooltip"/u);
  assert.match(ui, /button\.dataset\.sessionPreview = 'true'/u);
  assert.match(ui, /window\.ataraxia\.conversation\.get\(projectName, sessionId\)/u);
  assert.match(adapter, /getSessionPreview\(conversation\)/u);
  assert.match(adapter, /tooltip\.textContent = preview\.items/u);
  assert.match(adapter, /root\.addEventListener\('pointerover'/u);
  assert.match(adapter, /root\.addEventListener\('focusin'/u);
  assert.ok(main.includes('sessionHoverPreviewResult') && main.includes('conversationUnchanged')
    && main.includes("sendInputEvent({ type: 'mouseMove'"));
  assert.ok(main.includes('positionedToRight') && main.includes('hiddenOnLeave') && main.includes('contentClearedOnLeave'));
  assert.ok(main.includes('sessionHoverPreview: sessionHoverPreviewPassed'), 'プレビュー結果をGUI smokeの必須判定へ加えてください');
  assert.match(report, /sessionHoverPreview: result\.sessionHoverPreviewPassed === true/u);
  assert.match(packageParser, /summary\.sessionHoverPreview === true/u);
});

test('GUI Main result exports the preview gate and per-condition evidence consumed by the runner', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /console\.log\(JSON\.stringify\(\{[\s\S]{0,500}?sessionSummaryPassed:\s*checks\.sessionSummary,[\s\S]{0,180}?sessionHoverPreviewPassed,[\s\S]{0,100}?sessionHoverPreviewDetails:\s*sessionHoverPreviewResult/u,
    '親プロセスが受け取るJSON結果へhover gateと詳細flagsを渡してください');
});
