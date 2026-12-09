import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const smokeRunner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');

test('実配置証跡に画面配置とdialog配置のaudit結果を両方保存する', () => {
  assert.match(smokeRunner, /layoutEvaluation:\s*result\.layoutEvaluation/u);
  assert.match(smokeRunner, /searchInputLayoutEvaluation:\s*result\.searchInputLayoutEvaluation/u);
  assert.match(smokeRunner, /dialogLayoutEvaluation:\s*result\.dialogLayoutEvaluation/u);
});

test('設定検索のscroll復元と入力別キーボード遷移を証拠JSONへ保存する', () => {
  assert.match(smokeRunner, /settingsSearchWorks:\s*result\.settingsSearchWorks[\s\S]{0,420}settingsSearchScrollRestored:\s*result\.settingsSearchScrollRestored[\s\S]{0,160}settingsSearchInitialScrollTop:\s*result\.settingsSearchInitialScrollTop[\s\S]{0,160}settingsSearchFinalScrollTop:\s*result\.settingsSearchFinalScrollTop/u);
  assert.match(smokeRunner, /settingsSearchMcpTokenOpened:\s*result\.settingsSearchMcpTokenOpened/u);
  assert.match(smokeRunner, /settingsSearchGenericTokenDisambiguated:\s*result\.settingsSearchGenericTokenDisambiguated/u);
  assert.match(smokeRunner, /settingsSearchConnectionProfileOpened:\s*result\.settingsSearchConnectionProfileOpened/u);
  assert.match(smokeRunner, /settingsSearchLabelRoutesPassed:\s*result\.settingsSearchLabelRoutesPassed/u);
  assert.match(smokeRunner, /settingsSearchLabelRoutes:\s*result\.settingsSearchLabelRoutes/u);
  assert.match(smokeRunner, /sessionSearchKeyboard:\s*result\.sessionSearchKeyboard[\s\S]{0,160}newSessionCancelStayedInSettings:\s*result\.newSessionCancelStayedInSettings/u);
});

test('Windows GUI smokeはsandbox ACL付与の同期process adapterを明示importする', async () => {
  const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /import\s*\{[^}]*\bspawnSync\b[^}]*\}\s*from\s*'node:child_process'/u);
  assert.match(runner, /run:\s*\(command,\s*args\)\s*=>\s*spawnSync\(command,\s*args/u);
});

test('応答改稿のsnapshot判定は本文を特定した同一requestの保存候補から算出する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const response = main.slice(main.lastIndexOf('responseRefinementSnapshotReferencePersisted:'));
  const summary = response.slice(0, response.indexOf('responseRefinementCancelFocused:'));
  assert.match(summary, /persistedSmokeCandidates\s*\.some\(/u);
  assert.match(summary, /snapshot-completed-\\d\{8\}-\[a-f0-9\]\{32\}/u);
  assert.doesNotMatch(summary, /conversationAfterRename\.entries\.find\(/u);
});

test('GUI smoke失敗は会話smokeの早期終了状態とMCP一覧の判定を診断へ残す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(/composerUnavailable:\s*\{[\s\S]{0,700}inputPresent:[\s\S]{0,700}submitDisabled:/u.test(main));
  assert.ok(/mcpToolsListDisplayed:\s*\{[\s\S]{0,240}discovered:\s*mcpSettingsResult\.discovered[\s\S]{0,240}toolRendered:\s*mcpSettingsResult\.toolRendered/u.test(main));
  assert.ok(/conversationSmoke:\s*conversationResult\.composerUnavailable\s*\?\?\s*\{/u.test(main));
  assert.ok(/sessionPresetSaved:\s*conversationResult\.sessionPresetSaved\s*===\s*true/u.test(main));
  assert.ok(/sessionSwitchDuringWorkflow:\s*conversationResult\.sessionSwitchDuringWorkflow\s*===\s*true/u.test(main));
  assert.ok(/sessionOperationGates:\s*\{[\s\S]*?workflowStart:[\s\S]*?mediaStart:[\s\S]*?followUpStart:/u.test(main));
});

test('Session分類操作は一覧の再描画と選択完了を待ってから入力する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const tagSaveTrace = main.indexOf("traceSessionSmoke('Sessionタグを保存')");
  const sessionSelectionActionStart = main.indexOf('sessionButton = row.querySelector(', tagSaveTrace);
  const sessionSelectionActionEnd = main.indexOf('const selectedSessionTitle', sessionSelectionActionStart);
  const sessionSelectionAction = main.slice(sessionSelectionActionStart, sessionSelectionActionEnd);
  assert.ok(sessionSelectionAction.indexOf('sessionButton.focus()') >= 0
    && sessionSelectionAction.indexOf('sessionButton.click()') > sessionSelectionAction.indexOf('sessionButton.focus()'),
  'タグdialog終了後の選択操作でも実利用者のfocus状態を経由してください');
  const sessionFlow = main.slice(main.indexOf("const sessionResult = await mainWindow.webContents.executeJavaScript"),
    main.indexOf("const conversationResult = await mainWindow.webContents.executeJavaScript"));
  const selectionWait = sessionFlow.slice(sessionFlow.indexOf('const sessionSelectionDeadline'),
    sessionFlow.indexOf('const initialClassification'));
  assert.match(selectionWait, /#selected-session/u,
    'aria-pressedが先に切り替わるため、完了表示まで選択待ちしてください');
  assert.match(selectionWait, /data-session-status[\s\S]{0,180}data-session-priority/u,
    '選択Sessionの新しい分類コントロールを取得してから保存してください');
  assert.match(selectionWait, /document\.activeElement\s*===\s*row\.querySelector\('\[data-session-select/u,
    'Session一覧を再描画した後、選択buttonへkeyboard focusが戻るまで待ってください');
  assert.ok(/sessionSelectionFocusReturned\s*=\s*document\.activeElement\s*===\s*row\.querySelector/u.test(main)
    && main.includes('sessionSelectionFocusReturned,')
    && main.includes('sessionSelectionFocusReturned: sessionResult.sessionSelectionFocusReturned'),
    'GUI smoke結果に選択後focus復帰を保存してください');
  const checksStart = main.indexOf('const checks = {');
  const checksEnd = main.indexOf('const failedChecks = Object.fromEntries', checksStart);
  assert.ok(checksStart >= 0 && checksEnd > checksStart
    && /sessionSelectionFocusReturned:\s*sessionResult\.sessionSelectionFocusReturned\s*===\s*true/u.test(main.slice(checksStart, checksEnd)),
  '選択後focus復帰を記録するだけでなく、GUI smokeの受入れ条件へ接続してください');
  const classificationFlow = sessionFlow.slice(sessionFlow.indexOf('const sessionActionDetails = openSessionActions'),
    sessionFlow.indexOf('const statusSelect = row.querySelector'));
  assert.match(classificationFlow, /sessionActionDetails\?\.open[\s\S]*?getClientRects\(\)\.length === 0/u,
    '低頻度の分類操作はDisclosureを開き、実表示を確認してから使ってください');
  assert.match(main, /currentSessionDetails\?\.querySelector\('\[data-session-status\]'\)/u,
    '英語smokeもSession行直下ではなく操作Disclosureから状態selectを取得してください');
});

test('Project profile失敗のGUI証拠には実測矩形と操作ごとの到達性を残す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /projectProfileLayout:\s*sessionResult\.projectProfileLayout/u);
  assert.match(main, /projectProfilePlacements:\s*sessionResult\.projectProfilePlacements/u);
});

test('実Electron smokeは操作要素ごとのDOM入力イベント到達を証跡へ残す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /__ataraxiaGuiSmokeOperationCoverage/u);
  assert.match(main, /\['click',\s*'focusin',\s*'input',\s*'change'\]/u);
  assert.match(main, /operationCoverage:\s*guiOperationCoverage/u,
    'screen全体の数ではなく対象要素単位のイベント実測を結果へ保存してください');
  assert.match(main, /unoperatedControlCount/u,
    '実行経路で一度も操作されなかったDOM標的の数を分母付きで報告してください');
  assert.match(main, /!element\.closest\('dialog:not\(\[open\]\)'\)/u,
    '閉じたnative dialog内のDOM要素を表示中の操作分母へ含めないでください');
  for (const stage of ['KoboldCppモデル選択', 'KoboldCpp合成インストール', 'KoboldCpp合成起動', 'KoboldCpp合成停止']) {
    assert.ok(main.includes(`reportGuiSmokeStage('${stage}')`), `停止位置を${stage}単位で特定してください`);
  }
  assert.ok((main.match(/referenceToolsDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/gu) ?? []).length >= 2,
    '参考ツールDisclosureを表示するsmokeはsummaryを操作してください');
  assert.ok((main.match(/agentProfileToolsDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/gu) ?? []).length >= 2,
    'Agent profile Disclosureを表示するsmokeはsummaryを操作してください');
  assert.ok(main.includes("mediaDisclosure.querySelector(':scope > summary')?.click()"),
    'Media Disclosureを表示するsmokeはsummaryを操作してください');
});

test('GUI smoke受入失敗は失敗項目の短い一覧を出力する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("console.error('GUI smoke failed checks: ' + Object.keys(failedChecks).join(', '));"),
    '受け入れ失敗時に全診断JSONだけでなく失敗項目名を短く記録してください');
  assert.ok(main.includes("console.error('GUI smoke focused diagnostics: ' + JSON.stringify({"),
    '代表的な操作領域ごとの根拠を短い診断へ含めてください');
  assert.ok(main.includes('workflowSwitchDetails: { sessionStartGate: sessionSwitchStartResult?.started'),
    'Session切替中のWorkflow競合失敗を段階状態で診断してください');
  assert.ok(main.includes('modelComparisonDetails: conversationResult.modelComparisonDetails'),
    'response candidate失敗は保存snapshotと描画状態を診断してください');
});

test('実GUI smokeは最近Session選択でfocusを再現しsmooth scroll完了後に設定配置を測る', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const recentStart = main.indexOf('conversationResult.recentSessionNavigation = await mainWindow.webContents.executeJavaScript');
  const recentEnd = main.indexOf("reportGuiSmokeStage('最近一覧・選択')", recentStart);
  const recentFlow = main.slice(recentStart, recentEnd);
  assert.ok(recentFlow.indexOf('selected?.focus(') >= 0
    && recentFlow.indexOf('selected?.click()') > recentFlow.indexOf('selected?.focus('),
  '実クリック前にselected Recent Sessionへfocusしてください');
  const settingsStart = main.indexOf('const settingsSearchResult = await mainWindow.webContents.executeJavaScript');
  const settingsEnd = main.indexOf('const settingsAuditOriginalWindowBounds', settingsStart);
  const settingsFlow = main.slice(settingsStart, settingsEnd);
  assert.match(settingsFlow, /if \(targetIds\.length\) \{\s*await waitForScrollSettled\(\);[\s\S]*?settingsSearchPlacements\.push/u,
    'smooth scroll中の中間位置を最終配置と誤認しないでください');
  const selectionReady = main.indexOf('if (!sessionSelectionReady()) throw');
  const focusMeasurement = main.indexOf('const sessionSelectionFocusReturned =', selectionReady);
  const actionDisclosure = main.indexOf('const sessionActionDetails = openSessionActions', selectionReady);
  assert.ok(selectionReady >= 0 && focusMeasurement > selectionReady && focusMeasurement < actionDisclosure,
    'Session選択直後、分類disclosureを開く前のfocus復帰を測定してください');
});

test('MCP tools一覧の表示判定はServer切替による一覧消去より前に行う', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const mcpSettingsResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const credentialIdentity =', start);
  const mcp = main.slice(start, end);
  const renderCheck = mcp.indexOf("const toolRendered = result.textContent.includes('合成ツール');");
  const serverChange = mcp.indexOf("select.dispatchEvent(new Event('change', { bubbles: true }));");
  assert.ok(renderCheck >= 0, 'MCP tools表示の観測値があること');
  assert.ok(serverChange >= 0, '次Server切替の実際の変更イベントがあること');
  assert.ok(renderCheck < serverChange, '一覧DOMを消すServer変更より先に表示を観測すること');
});

test('Sessionプリセットsmokeは一覧取得だけでなく保存buttonの再有効化も待つ', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const conversationResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const globalPresetBeforeSessionSelection', start);
  const flow = main.slice(start, end);
  assert.ok(flow.includes('const sessionPresetSave = presetPanel?.querySelector(\'button\')'));
  assert.ok(/while \(Date\.now\(\) < presetLoadDeadline[\s\S]*?sessionPresetSave\?\.disabled/u.test(flow),
    '非同期loadが操作可能になるまでクリック前に待つこと');
  assert.ok(/if \(presetPanel && !presetPanel\.open\) presetPanel\.querySelector\('summary'\)\?\.click\(\)/u.test(flow),
    'すでに開いたdetailsを誤って閉じないこと');
  assert.ok(flow.includes('const sessionPresetButton = [...(selectedSessionRow?.querySelectorAll(\'[data-session-select]\') ?? [])]'),
    'プリセット操作は対象Sessionの選択ボタンから同じSession行へ結び付けること');
  assert.ok(flow.includes('const sessionPresetRow = sessionPresetButton?.closest(\'li\')'));
});

test('MCP resource／prompt smokeは各読込・挿入後に段階を記録して失敗位置を特定する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf("traceSessionSmoke('MCP resourceを表示')");
  const end = main.indexOf('const promptImportDialog =', start);
  const flow = main.slice(start, end);
  const stages = ['MCP resource本文を表示', 'MCP resourceを挿入', 'MCP prompt一覧を表示', 'MCP prompt本文を表示', 'MCP promptを挿入'];
  let previous = -1;
  for (const stage of stages) {
    const current = flow.indexOf(`traceSessionSmoke('${stage}')`);
    assert.ok(current > previous, `各実操作後の段階を順に記録してください: ${stage}`);
    previous = current;
  }
});

test('Session行の再描画後は現行DOMからクイック依頼管理を取得する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf("traceSessionSmoke('MCP promptを挿入')");
  const end = main.indexOf('const mstyButton =', start);
  const flow = main.slice(start, end);
  assert.ok(/const currentProjectRow = document\.querySelector\('#project-list > li\[data-project-name=/u.test(flow),
    '状態更新で差し替わったProject行を現行documentから再取得してください');
  assert.ok(flow.includes('const quickManager = currentProjectRow?.querySelector(\'.quick-request-manager\')'));
  assert.ok(flow.includes("const quickStatus = quickManager?.querySelector('[role=\"status\"]')"));
  assert.ok(/if \(!currentProjectRow \|\| !quickManager \|\| !quickStatus\)\s*\{/u.test(flow),
    '必要な操作要素がない時にnullのtextContent参照で失敗しないでください');
});

test('Msty取込Quick Requestを保存後に実Pickerから下書き挿入し送信しない', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flowStart = main.indexOf("const mstyQuickRequest = (await window.ataraxia.quickRequests.get(");
  const flowEnd = main.indexOf("traceSessionSmoke('Quick Request pickerを開く')", flowStart);
  const flow = main.slice(flowStart, flowEnd);
  assert.ok(flowStart >= 0 && flowEnd > flowStart, 'Msty Quick Request実操作smokeを取得できること');
  assert.match(flow, /openQuickPicker\(\)[\s\S]*?quickPicker\.options[\s\S]*?quickPicker\.value\s*=\s*mstyQuickRequest\.id/u,
    '保存済みMstyテンプレートを実Quick Request pickerから選択してください');
  assert.match(flow, /quickPicker\.dispatchEvent\(new Event\('change',[\s\S]*?conversationAfterMstyQuickRequest\.entries\.length\s*===\s*conversationBeforeMstyQuickRequest\.entries\.length/u,
    'Composer下書きへの挿入と会話未送信を同一経路で確認してください');
  assert.match(main, /mstyQuickRequestInsertedWithoutSending:\s*sessionResult\.mstyQuickRequestInserted\s*===\s*true/u,
    'Msty Quick Requestの利用可能性をGUI smoke受入れへ接続してください');
  const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /mstyQuickRequestInsertedWithoutSending:\s*result\.mstyQuickRequestInsertedWithoutSending/u,
    'GUI smoke証跡へMsty Quick Request挿入結果を残してください');
});

test('回答お気に入りsmokeは更新後の同じrequest/candidateを追跡して保存とfocusを判定する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('const findUpdatedFavoriteButton = () => [...document.querySelectorAll(\'#conversation-entries button[data-favorite-request-id]\')]'),
    '再描画後に一覧先頭でなく対象お気に入りbuttonを取り直してください');
  assert.ok(main.includes('candidate.dataset.favoriteRequestId === favoriteRequestId'));
  assert.ok(main.includes('candidate.dataset.favoriteCandidateId === favoriteCandidateId'));
});
