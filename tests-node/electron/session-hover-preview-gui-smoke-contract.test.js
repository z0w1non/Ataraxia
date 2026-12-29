import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectImportedSessionHoverTarget } from '../../src/electron/gui-smoke-row-hover.js';

test('既知のインポートSessionだけを読み取り依頼と回答が揃う場合だけ候補にする', async () => {
  const reads = [];
  const read = async (id) => {
    reads.push(id);
    return { entries: [
      { kind: 'user_query', body: 'Question from synthetic ChatGPT ZIP' },
      { kind: 'assistant_report', body: 'Answer from synthetic ChatGPT ZIP' },
    ] };
  };
  assert.equal((await inspectImportedSessionHoverTarget('imported', read)).expectedSessionId, 'imported');
  assert.deepEqual(reads, ['imported']);
  assert.equal((await inspectImportedSessionHoverTarget('', read)).expectedSessionId, '');
  assert.deepEqual(reads, ['imported']);
  const incomplete = await inspectImportedSessionHoverTarget('other', async () => ({ entries: [
    { kind: 'user_query', body: 'Question from synthetic ChatGPT ZIP' },
  ] }));
  assert.equal(incomplete.expectedSessionId, '');
  assert.equal(incomplete.requestMatchCount, 1);
  assert.equal((await inspectImportedSessionHoverTarget('missing', async () => { throw new Error('synthetic'); })).readFailed, true);
});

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
  const row = await readFile(new URL('../../src/electron/react-session-row.js', import.meta.url), 'utf8');
  assert.match(row, /'data-session-preview': 'true'/u);
  assert.match(ui, /window\.ataraxia\.conversation\.get\(projectName, sessionId\)/u);
  assert.match(adapter, /getSessionPreview\(conversation\)/u);
  assert.match(adapter, /tooltip\.textContent = describe\(preview\.items/u);
  assert.match(adapter, /root\.addEventListener\('pointerover'/u);
  assert.match(adapter, /root\.addEventListener\('focusin'/u);
  assert.ok(main.includes('sessionHoverPreviewResult') && main.includes('conversationUnchanged')
    && main.includes("sendInputEvent({ type: 'mouseMove'"));
  assert.ok(main.includes('positionedWithinViewport') && main.includes('hiddenOnLeave') && main.includes('contentClearedOnLeave'));
  assert.ok(main.includes('stateReady') && main.includes('requestVisible') && main.includes('responseVisible'),
    'プレビュー本文が未表示のとき状態・依頼・回答のどこで失敗したか記録してください');
  assert.ok(main.includes('previewQueryCount') && main.includes('expectedResponseExists'),
    '合成会話で期待回答がプレビュー対象に残っているか本文なしで診断してください');
  assert.ok(main.includes('targetHovered') && main.includes('targetTopmostAtSample') && main.includes('documentFocused'),
    'native pointerを送った後のtarget hover・前面要素・Window focusを診断してください');
  assert.match(main, /const sessionHoverPreviewBooleanKeys = \['shown',[\s\S]{0,350}sessionHoverPreviewBooleanKeys\.every\(\(key\) => sessionHoverPreviewResult\[key\] === true\)/u,
    '診断objectを合否フラグとして扱わず、boolean契約だけで判定してください');
  assert.match(main, /const projectAccordion = session\.closest\('li\[data-project-name\]'\)\?\.querySelector\('\[data-project-accordion\]'\)[\s\S]{0,300}getClientRects\(\)\.length === 0/u,
    '閉じたProjectアコーディオンを展開してからSession previewの矩形を採取してください');
  assert.match(main, /session\.scrollIntoView\(\{ block: 'center', inline: 'nearest' \}\)[\s\S]{0,260}Date\.now\(\) \+ 8000/u,
    '表示中のProject配下でSessionをスクロールし、レイアウト確定を十分待ってから矩形を検査してください');
  assert.ok(main.includes('ancestorVisibility'), '対象が隠れている場合の祖先表示状態を診断してください');
  assert.match(main, /hitDialogId:[\s\S]{0,250}openDialogIds:/u,
    'hover対象がdialogに遮られた場合は本文を含めずdialog IDを記録してください');
  assert.match(main, /const sessionHoverTarget = await mainWindow\.webContents\.executeJavaScript\(`\(async \(\) => \{[\s\S]{0,280}settingsPanel\.hidden[\s\S]{0,180}settings-close/u,
    'プロジェクト欄を操作する前に設定画面を閉じ、生成画面の表示状態へ戻してください');
  const hoverStart = main.indexOf("console.log('GUI smoke Session hover preview stage: locating target')");
  const hoverTarget = main.indexOf('const sessionHoverTarget =', hoverStart);
  const restore = main.indexOf('guiSmokeWindowController?.prepareForInput()', hoverStart);
  assert.ok(hoverStart >= 0 && restore > hoverStart && restore < hoverTarget,
    'Window復元後の表示寸法でhover対象の座標を測定してください');
  const fingerprint = main.indexOf('GUI smoke Session hover preview stage: conversation fingerprinted', hoverTarget);
  const hitTest = main.indexOf('const sessionHoverHitTarget =', fingerprint);
  const sendMove = main.indexOf("sendInputEvent({ type: 'mouseMove'", fingerprint);
  assert.ok(hitTest > fingerprint && sendMove > hitTest,
    '非同期取得後に対象を再配置してhit testした座標でpointerを送ってください');
  assert.match(main, /let currentSession;[\s\S]{0,500}currentSession = \[\.\.\.document\.querySelectorAll\([\s\S]{0,220}button\.dataset\.sessionId === expectedSessionId[\s\S]{0,120}button\.isConnected/u,
    '非同期会話取得中のProject再描画後に、接続中のSession行を取り直してください');
  assert.match(main, /document\.elementFromPoint\(\$\{sessionHoverTarget\.x\},\s*\$\{sessionHoverTarget\.y\}\)/u,
    'main processのSession座標をRendererの診断へシリアライズしてください');
  assert.ok(main.includes('conversationResult.chatGptZipImportedSessionId')
    && main.includes('Question from synthetic ChatGPT ZIP') && main.includes('Answer from synthetic ChatGPT ZIP'),
  '依頼と回答が存在する独立した合成Sessionをプレビューへ使ってください');
  assert.match(main, /await \(\$\{inspectImportedSessionHoverTarget\.toString\(\)\}\)\(\$\{JSON\.stringify\(conversationResult\.chatGptZipImportedSessionId\)\},\s*\(id\) => window\.ataraxia\.conversation\.get\(/u,
    '既知のインポートSessionだけを読み取り、依頼と回答の組を確認してください');
  assert.doesNotMatch(main.slice(hoverTarget, fingerprint), /for\s*\(const button of candidates\)/u,
    '対象を探すために全Sessionの会話を読み込まないでください');
  assert.ok(main.includes('sessionHoverPreview: sessionHoverPreviewPassed'), 'プレビュー結果をGUI smokeの必須判定へ加えてください');
  assert.match(report, /sessionHoverPreview: result\.sessionHoverPreviewPassed === true/u);
  assert.match(packageParser, /summary\.sessionHoverPreview === true/u);
});

test('GUI Main result exports the preview gate and per-condition evidence consumed by the runner', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /console\.log\(JSON\.stringify\(\{[\s\S]{0,500}?sessionSummaryPassed:\s*checks\.sessionSummary,[\s\S]{0,180}?sessionHoverPreviewPassed,[\s\S]{0,100}?sessionHoverPreviewDetails:\s*sessionHoverPreviewResult/u,
    '親プロセスが受け取るJSON結果へhover gateと詳細flagsを渡してください');
});

test('フォーカスの保存はDOM要素をプロセス境界へ返さない', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /window\.__ataraxiaSessionHoverPreviewFocus = document\.activeElement; true/u);
});
