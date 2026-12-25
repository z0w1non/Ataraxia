import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { settingsSearchSmokeScript } from '../../src/electron/gui-smoke-settings-search.js';
import { openGuiSmokeSessionAction } from '../../src/electron/gui-smoke-session-management.js';

// 同じ実行内の契約は同一のGUIソースを照合する。
const guiMainSource = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('共有Session操作は対象行だけを開き開いているメニューを再操作しない', () => {
  let open = false, clicks = 0;
  const action = { disabled: false, closest: () => null };
  const menu = { matches: () => open, querySelector: (selector) => selector === '[data-action]' ? action : null };
  const row = { querySelector: (selector) => selector === '[data-session-actions]' ? menu
    : selector === '[data-session-actions-trigger]' ? { click() { clicks++; open = true; } } : null };
  const button = { closest: () => row };
  assert.equal(openGuiSmokeSessionAction(button, '[data-action]'), action);
  assert.equal(openGuiSmokeSessionAction(button, '[data-action]'), action);
  assert.equal(clicks, 1);
  assert.throws(() => openGuiSmokeSessionAction(button, '[missing]'));
  assert.throws(() => openGuiSmokeSessionAction(null, '[data-action]'));
  action.disabled = true;
  assert.throws(() => openGuiSmokeSessionAction(button, '[data-action]'));
});

test('要約読込の古い応答は別プロジェクトの対象や閉じた画面を変更しない', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const fn = source.slice(source.indexOf('async function openSessionSummary('), source.indexOf('function closeSessionSummary('));
  for (const order of ['failure-first', 'success-first', 'closed']) {
    const pending = [];
    const dialog = { open: false, showModal() { this.open = true; } };
    const editor = { value: '', focus() {} }, status = { textContent: '' };
    const context = { sessionSummaryDialog: dialog, sessionSummaryEditor: editor, sessionSummaryStatus: { textContent: '' },
      projectStatus: status, translate: (s) => s,
      window: { ataraxia: { sessions: { getSummary: () => new Promise((resolve, reject) => pending.push({ resolve, reject })) } } } };
    runInNewContext('let sessionSummaryTarget, sessionSummaryReturnFocus; ' + fn
      + '; globalThis.open = openSessionSummary; globalThis.clear = () => { sessionSummaryTarget = undefined; };', context);
    const first = context.open('A', { id: 'same' }, {});
    const second = context.open('B', { id: 'same' }, {});
    if (order === 'failure-first') {
      pending[0].reject(new Error('old failure')); await first;
      pending[1].resolve({ summary: 'B summary' }); await second;
    } else if (order === 'success-first') {
      pending[1].resolve({ summary: 'B summary' }); await second;
      pending[0].reject(new Error('old failure')); await first;
    } else {
      context.clear();
      pending[0].resolve({ summary: 'stale A' }); pending[1].resolve({ summary: 'stale B' });
      await Promise.all([first, second]);
      assert.equal(dialog.open, false); assert.equal(editor.value, ''); continue;
    }
    assert.equal(dialog.open, true); assert.equal(editor.value, 'B summary'); assert.equal(status.textContent, '');
  }
});

test('拡大入力の高倍率配置は表示・非表示の両方で同じ操作と復元を検査する', async () => {
  const main = guiMainSource;
  const probe = await readFile(new URL('../../src/electron/gui-smoke-expanded-composer-layout.js', import.meta.url), 'utf8');
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.equal((main.match(/inspectExpandedComposerZoomLayout\.toString\(\)/gu) ?? []).length, 2);
  assert.match(probe, /dialog\.getBoundingClientRect\(\)/u);
  assert.match(probe, /focusReturned/u);
  assert.match(probe, /draftRestored/u);
  assert.match(runner, /expandedComposerZoom/u);
});

test('失敗ターンのGUI検査は送信可能状態と保存済み依頼を確認してから復帰点を読む', async () => {
  const main = guiMainSource;
  const start = main.indexOf('guiSmokeFailedTurnScenario = scenario;');
  const end = main.indexOf('const baseSnapshot = await guiSmokeSnapshotStore.getTurnSnapshot', start);
  const flow = main.slice(start, end);
  assert.match(flow, /!input\.disabled && !submit\.disabled/u);
  assert.match(flow, /failedConversation\s*=\s*await conversationApplication\.getConversation[\s\S]*?failedEntry\s*=\s*failedConversation\.entries\.find/u);
  assert.match(flow, /baseIndex < 0/u);
});

test('非表示GUIはセッション要約の生成候補・取消・保存・前版復元を照合する', async () => {
  const flow = await readFile(new URL('../../src/electron/gui-smoke-session-management.js', import.meta.url), 'utf8');
  const main = guiMainSource;
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  for (const field of ['cancelPreserved', 'generatedUnsaved', 'saved', 'restored']) {
    assert.ok(flow.includes(field) && main.includes(`sessionSummary.${field}`) && runner.includes(`sessionSummary.${field}`), field);
  }
  assert.match(flow, /session-summary-generate/u);
});

test('非表示Session操作は状態・優先度・固定・未読を保存先と照合する', async () => {
  const flow = await readFile(new URL('../../src/electron/gui-smoke-session-management.js', import.meta.url), 'utf8');
  const main = guiMainSource;
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  for (const field of ['statusSaved', 'prioritySaved', 'pinnedSaved', 'unreadSaved', 'classificationRestored']) {
    assert.ok(flow.includes(field) && main.includes(`sessionManagement.${field}`) && runner.includes(`sessionManagement.${field}`), field);
  }
  assert.match(flow, /data-session-status/u);
  assert.match(flow, /data-session-priority/u);
  assert.match(flow, /data-session-flag/u);
});

test('未読操作の検証では対象以外のセッションを選択して既読化との競合を避ける', async () => {
  const flow = await readFile(new URL('../../src/electron/gui-smoke-session-management.js', import.meta.url), 'utf8');
  assert.match(flow, /await selectOtherSessionBeforeUnread\(\)/u);
  assert.match(flow, /data-session-select\]\[aria-pressed="true"\]/u);
  assert.match(flow, /flagSaveDiagnostics/u);
});

test('非表示Session操作はタグの取消・拒否・保存を実操作して結果を検査する', async () => {
  const flow = await readFile(new URL('../../src/electron/gui-smoke-session-management.js', import.meta.url), 'utf8');
  const runner = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.match(flow, /data-edit-session-tags/u);
  assert.match(flow, /session-tags-cancel/u);
  assert.match(flow, /session-tags-save/u);
  for (const field of ['tagsCancelled', 'tagsInvalidRejected', 'tagsSaved']) {
    assert.ok(flow.includes(field) && runner.includes(`sessionManagement.${field}`), field);
  }
});

test('アーカイブ済みSessionの可視smokeはProject操作menuから専用dialogを開く', async () => {
  const source = guiMainSource;
  const flow = await readFile(new URL('../../src/electron/gui-smoke-project-accordion.js', import.meta.url), 'utf8');
  assert.match(flow, /const dialog = document\.getElementById\('archived-sessions-dialog-' \+ projectName\)[\s\S]*?const list = dialog\.querySelector\('\[data-archived-session-list\]'\)/u,
    '共有dialog layerへ移した専用dialogと一覧をdocumentから特定してください');
  assert.match(flow, /data-view-archived-sessions[\s\S]{0,150}waitFor\(\(\) => dialog\.open\)/u,
    '利用者がプロジェクト操作から選んだときだけアーカイブ参照dialogを開いてください');
  assert.match(flow, /inspectVisibility\(row, list, sessionId\)/u, '通常一覧からアーカイブ済みSessionが消えたことを確かめてください');
  assert.match(source, /inspectSessionArchiveVisibility\.toString\(\)/u, '共有アーカイブ検査を使用してください');
  const probe = await readFile(new URL('../../src/electron/gui-smoke-project-accordion.js', import.meta.url), 'utf8');
  assert.match(probe, /archivedList\?\.querySelectorAll\('\[data-session-select\]'\)/u, 'アーカイブSessionはdialog内の別一覧から操作してください');
  assert.doesNotMatch(flow, /project-archived-sessions/u, '折りたたみ一覧を残さないでください');
});

test('アーカイブSession確認後にmodalを閉じてから他のfocus検査へ進む', async () => {
  const source = guiMainSource;
  const flow = await readFile(new URL('../../src/electron/gui-smoke-project-accordion.js', import.meta.url), 'utf8');
  assert.match(flow, /dialog\.querySelector\('\[data-icon="dialog-close"\]'\)\.click\(\)/u,
    'archive専用dialogの共通閉じるbuttonを実際に操作してください');
  assert.match(flow, /await waitFor\(\(\) => !dialog\.open\)/u,
    'modalが閉じ切った後にMCPのfocus検査へ進んでください');
  assert.match(flow, /archiveDialogClosed: !dialog\.open/u,
    'アーカイブdialogの終了状態を受け入れ条件へ含めてください');
  assert.match(source, /const sessionFlagsUpdated[\s\S]{0,300}archiveDialogClosed/u,
    'アーカイブ表示・検索・復元・modal終了をSession状態の合否へ含めてください');
});

test('Session状態smokeはdetailsではなく共有Popoverの表示状態を確認する', async () => {
  const source = guiMainSource;
  const flow = source.match(/const sessionActionDetails = openSessionActions\(currentSessionId\);[\s\S]*?Session classification controls did not become visible/u)?.[0] ?? '';
  assert.match(flow, /sessionActionDetails\?\.matches\(':popover-open'\)/u,
    '操作メニューの表示確認はnative Popover状態から行ってください');
  assert.doesNotMatch(flow, /sessionActionDetails\?\.open/u,
    'Popoverに存在しないdetails.openを参照しないでください');
});

test('英語localeの操作名・export smokeもSessionの親menuと横展開menuを操作する', async () => {
  const source = guiMainSource;
  const localeFlow = source.match(/const localeProjectRow = \[\.\.\.document\.querySelectorAll\('#project-list > li\[data-project-name\]'\)\][\s\S]*?const projectRow = currentProjectRow/u)?.[0] ?? '';
  assert.match(localeFlow, /sessionDetails\.previousElementSibling\?\.click\(\)/u,
    'Session操作は利用者が見るアイコンから開いてください');
  assert.match(localeFlow, /data-session-submenu-trigger="export"[\s\S]{0,180}exportMenuTrigger\?\.click\(\)/u,
    'export menuはサブメニュー起動buttonから開いてください');
  assert.doesNotMatch(localeFlow, /(?:sessionDetails|exportMenu)\.open\s*=\s*true/u,
    'locale smokeで閉じたPopoverを直接開かないでください');
});

test('英語Session flag smokeは意図したボタン文言を確認しUI再描画完了後に次の操作へ進む', async () => {
  const source = guiMainSource;
  const start = source.indexOf('const applyEnglishSessionFlag = async (flag, value, expectedStatus) => {');
  const end = source.indexOf("const englishSessionFlagsPassed =", start);
  const flow = start >= 0 && end > start ? source.slice(start, end) : '';
  assert.match(flow, /const expectedActionLabel =/u,
    '保存値ではなく実際に押す英語操作ラベルも期待する状態と一致させてください');
  assert.match(flow, /targetButton\.textContent\.trim\(\) === expectedActionLabel/u,
    '前状態の古いDOM操作を避けるため、未読・既読などの操作ラベルを照合してください');
  assert.match(flow, /currentSession\?\.\[flag\] === value/u,
    '保存結果を対象セッションの永続状態で確認してください');
});

test('English locale smokeの待機失敗には満たせなかった画面条件を含める', async () => {
  const source = guiMainSource;
  const flow = source.match(/const waitFor = async \(predicate, timeoutOrStage = 12000\) => \{[\s\S]*?\n\s*\};/u)?.[0] ?? '';
  assert.match(flow, /predicate\.toString\(\)/u,
    'GUI locale遷移失敗時にstatusだけでなく未達の条件を記録してください');
});

test('状態保存中にmetadata一覧をpollせず、画面の完了status後にだけ永続状態を読む', async () => {
  const source = guiMainSource;
  const smokeStart = source.indexOf('const sessionResult = await mainWindow.webContents.executeJavaScript');
  assert.match(source.slice(smokeStart, smokeStart + 1000), /const waitFor = async \(predicate, timeout = 5000\)/u,
    'Session GUI smokeのRenderer scope内に条件待ちhelperを定義してください');
  const statusStart = source.indexOf("statusSelect.dispatchEvent(new Event('change', { bubbles: true }))");
  const priorityStart = source.indexOf("prioritySelect.dispatchEvent(new Event('change', { bubbles: true }))", statusStart);
  const classificationEnd = source.indexOf('const sessionClassificationUpdated =', priorityStart);
  assert.ok(statusStart >= 0 && priorityStart > statusStart && classificationEnd > priorityStart,
    '状態・優先度の可視操作範囲を特定してください');
  const statusFlow = source.slice(statusStart, priorityStart);
  const statusReady = statusFlow.indexOf('statusControlSaved');
  assert.ok(statusReady >= 0 && statusFlow.indexOf('window.ataraxia.sessions.list', statusReady) > statusReady,
    '保存完了statusとselect再有効化を待ってから状態を1回読み取ってください');
  assert.equal(statusFlow.slice(0, statusReady).includes('window.ataraxia.sessions.list'), false,
    '書込み中のsession.jsonを一覧pollで繰り返し開かないでください');
  const priorityFlow = source.slice(priorityStart, classificationEnd);
  const priorityReady = priorityFlow.indexOf('priorityControlSaved');
  assert.ok(priorityReady >= 0 && priorityFlow.indexOf('window.ataraxia.sessions.list', priorityReady) > priorityReady,
    '優先度の保存完了status後に永続状態を確認してください');
  assert.equal(priorityFlow.slice(0, priorityReady).includes('window.ataraxia.sessions.list'), false,
    '優先度の書込み中にsession.jsonを一覧pollしないでください');
});

test('Project既定プロフィールsmokeは操作menuからdialogを開き、表示されたselectと保存操作を使う', async () => {
  const source = guiMainSource;
  assert.match(source, /const parentMenu = control\.closest\('\.session-management-menu, \.project-context-menu'\)/u,
    'Project・Session menuにある操作を同じoverlay測定で扱ってください');
  assert.match(source, /const menuRect = parentMenu\.getBoundingClientRect\(\)[\s\S]{0,220}rect\.bottom > menuRect\.bottom/u,
    'メニューの表示領域に合わせて縦スクロールしてください');
  const profileFlow = source.match(/let profileRow;\s*let projectProfilePanel;[\s\S]*?const sessionProfilePanel =/u)?.[0] ?? '';
  assert.match(profileFlow, /projectActionsTrigger\.click\(\)/u,
    'Projectの操作menuを実操作で開いてください');
  assert.match(profileFlow, /if \(menuPlacement\.reachable\) \{[\s\S]{0,160}projectProfilePlacements\.push\(menuPlacement\)[\s\S]{0,100}projectActionsTrigger\.click\(\)/u,
    '一時的に表示されない操作は到達可能になるまで再取得してください');
  assert.match(profileFlow, /if \(menuActionPlacement\.reachable\) \{[\s\S]{0,160}projectProfilePlacements\.push\(menuActionPlacement\)[\s\S]{0,100}projectProfileButton\.click\(\)/u,
    '一時的に表示されないプロフィール操作は到達可能になるまで再取得してください');
  assert.match(profileFlow, /projectProfileButton\.click\(\)/u,
    '操作menuから既定プロフィールdialogを開いてください');
  assert.match(profileFlow, /projectProfilePanel\?\.open/u,
    'プロフィールdialogの表示状態を確認してください');
  assert.match(profileFlow, /measureOverlayControl\(projectProfileSelect, 'select', projectProfilePlacements\)/u,
    'dialog内のプロフィールselectが画面上に到達できることを測定してください');
  assert.match(profileFlow, /measureOverlayControl\(projectProfileSave, 'save', projectProfilePlacements\)/u,
    'dialog内の保存buttonが画面上に到達できることを測定してください');
  assert.match(profileFlow, /const revealSidebarControl = async \(control, name, placements\)/u,
    '操作対象ごとのProject sidebar scroll到達性を計測してください');
  assert.match(profileFlow, /projectProfilePlacements\.length === 4[\s\S]{0,100}projectProfilePlacements\.every\(\(placement\) => placement\.reachable\)/u,
    'Project操作menu・プロフィール操作・select・saveの全到達位置を受入れ条件にしてください');
  assert.match(profileFlow, /projectProfileLayoutValid/u,
    'dialogへの包含とselect/save矩形の非重複を配置受入れ条件にしてください');
  assert.match(profileFlow, /GUI smoke Project profile dialog result:[\s\S]{0,350}projectProfileLayoutValid[\s\S]{0,220}projectAgentProfileSaved/u,
    'Project既定プロフィールの実画面配置と保存結果を段階直後に証跡化してください');
  assert.match(profileFlow, /if \(!projectProfileInitiallyHidden \|\| !projectProfileControlsReachable \|\| !projectProfileLayoutValid \|\| !projectAgentProfileSaved\)[\s\S]{0,180}Project default profile menu dialog acceptance failed/u,
    'プロフィールの失敗を後続GUI操作まで持ち越さず、該当stageで受入れ拒否してください');
  assert.match(profileFlow, /projectProfileSave\.click\(\)/u,
    '表示中の保存buttonからProject既定プロフィールを保存してください');
});

test('実配置sampleのdetails展開もsummary操作から行い利用操作の経路を保つ', async () => {
  const source = guiMainSource;
  const start = source.indexOf('const detailsState = await mainWindow.webContents.executeJavaScript');
  const endMarker = "await captureSessionTagsDialogLayout('minimum-session-tags-dialog'";
  const end = source.indexOf(endMarker, start);
  const layoutFlow = start >= 0 && end >= 0 ? source.slice(start, end + endMarker.length) : '';
  assert.match(layoutFlow, /trigger\.click\(\)/u,
    'Session行のPopoverをアイコン操作で開いてから実配置を測ってください');
  assert.doesNotMatch(layoutFlow, /sessionActions\.open\s*=\s*true/u,
    '実配置sampleのSession操作を状態代入で開かないでください');
  assert.match(layoutFlow, /displayDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/u,
    '設定detailsの展開状態もsummary操作から作ってください');
  assert.match(layoutFlow, /modelDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/u,
    'モデル設定detailsの展開状態もsummary操作から作ってください');
  assert.match(layoutFlow, /actions\.matches\(':popover-open'\)[\s\S]{0,100}actionsTrigger\?\.click\(\)/u,
    'dialog実配置sampleの親Session操作をPopoverアイコンで表示してください');
  assert.doesNotMatch(layoutFlow, /actions\.open\s*=\s*true/u,
    'dialog実配置sampleもdetails状態を直接変更しないでください');
});

test('Sessionプロフィールsmokeは親menuと横展開Popoverを開き各操作の実配置を確認する', async () => {
  const source = guiMainSource;
  const profileFlow = source.match(/const sessionProfilePlacements = \[\];[\s\S]*?const profileImportButton =/u)?.[0] ?? '';
  assert.match(profileFlow, /sessionActionsSummary\.click\(\)/u,
    'Sessionプロフィールの前に親「その他の操作」summaryを開いてください');
  assert.match(profileFlow, /data-session-submenu-trigger="agent-profile"[\s\S]{0,500}sessionProfileTrigger\.focus\(\)/u,
    'Sessionプロフィールは親Popover項目へのフォーカス・ホバー操作で開いてください');
  assert.match(profileFlow, /sessionProfileTrigger\.dispatchEvent\(new PointerEvent\('pointerenter'/u,
    '既にフォーカス済みのtriggerでも、利用者のhover経路からsubmenuを開いてください');
  assert.doesNotMatch(profileFlow, /if\s*\(!sessionProfilePanel\.matches\(':popover-open'\)\)\s*sessionProfileTrigger\.click\(\)/u,
    '親Popover配下のsubmenuをクリック開閉扱いにしないでください');
  assert.match(profileFlow, /revealSidebarControl\([\s\S]{0,100}sessionActionsSummary, 'session-actions-summary', sessionProfilePlacements\)/u,
    '親summaryのProject sidebar scroll到達性を実測してください');
  assert.match(source, /const measureOverlayControl = async \(control, name, placements\)/u,
    'Popover内のコントロールは画面内のオーバーレイ配置で測定してください');
  assert.match(source, /const parentMenu = control\.closest\('\.session-management-menu, \.project-context-menu'\)[\s\S]{0,450}parentMenu\.scrollTop \+= rect\.bottom - menuRect\.bottom/u,
    'Project／Sessionメニュー内で表示領域からはみ出した項目を内部スクロールで到達可能にしてください');
  assert.match(source, /control\.scrollIntoView\(\{ block: 'nearest', inline: 'nearest' \}\)/u,
    '画面下端にある親メニュー項目を測定する前に、メニュー内部で可視化してください');
  assert.match(source, /const viewportRoundingTolerance = 8;[\s\S]{0,500}rect\.bottom <= viewport\.bottom \+ viewportRoundingTolerance/u,
    'ウィンドウ境界のDIP丸め誤差を測定許容幅として明示してください');
  assert.match(profileFlow, /measureOverlayControl\([\s\S]{0,120}sessionProfileTrigger, 'session-profile-trigger', sessionProfilePlacements\)/u,
    'Sessionプロフィールのsubmenu triggerをsidebar scrollportで測らないでください');
  assert.match(profileFlow, /measureOverlayControl\([\s\S]{0,120}sessionProfileSelect, 'select-' \+ name, sessionProfilePlacements\)/u,
    'SessionプロフィールselectをPopoverの表示配置で測定してください');
  assert.match(profileFlow, /measureOverlayControl\([\s\S]{0,120}sessionProfileSave, 'save-' \+ name, sessionProfilePlacements\)/u,
    'Sessionプロフィール保存buttonをPopoverの表示配置で測定してください');
  assert.match(profileFlow, /sessionProfilePlacements\.every\(\(placement\) => placement\.reachable\)/u,
    'Sessionプロフィールの親・子Popover triggerとselect/saveがscrollport内で到達可能か確認してください');
  assert.match(profileFlow, /sessionProfileLayoutValid/u,
    'Sessionプロフィール操作のdetails包含・非重複を判定してください');
});

test('設定smokeはコマンド・モデル・MCP・接続profile・OpenAPIのsummaryを操作する', async () => {
  const source = guiMainSource;
  assert.doesNotMatch(source, /(?:details|manager|openapi-settings-details)\.open\s*=\s*true/u,
    '設定detailsの直接展開を禁止し、summaryによる利用者の状態遷移を通してください');
  assert.doesNotMatch(source, /document\.querySelector\('#(?:openapi|web-search)-settings-details'\)\.open\s*=\s*true/u,
    'OpenAPI・Web検索設定もdetails.openを書き換えず、利用者が押すsummaryから開いてください');
  const openapi = await readFile(new URL('../../src/electron/gui-smoke-openapi.js', import.meta.url), 'utf8');
  assert.match(source, /inspectOpenApiSettings\.toString\(\)/u);
  assert.match(openapi, /const openApiDetails = document\.querySelector\('#openapi-settings-details'\);\s*if \(openApiDetails && !openApiDetails\.open\) openApiDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/u);
  const web = await readFile(new URL('../../src/electron/gui-smoke-web-research.js', import.meta.url), 'utf8');
  assert.match(source, /inspectWebResearch\.toString\(\)/u);
  assert.match(web, /const webSearchDetails = document\.querySelector\('#web-search-settings-details'\);\s*if \(webSearchDetails && !webSearchDetails\.open\) webSearchDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/u);
  assert.match(source, /details\.querySelector\(':scope > summary'\)\?\.click\(\)/u,
    '設定smokeでsummaryの実操作を行ってください');
  const profiles = await readFile(new URL('../../src/electron/gui-smoke-model-profiles.js', import.meta.url), 'utf8');
  assert.match(profiles, /manager\.querySelector\(':scope > summary'\)\?\.click\(\)/u,
    '接続profile管理をsummaryの実操作で開いてください');
});

test('設定検索smokeは各遷移先summaryを画面内へ移動して実寸を検査する', () => {
  const flow = settingsSearchSmokeScript;
  assert.match(flow, /settingsSearchPlacements/u,
    '設定検索で選んだSection summaryの実測値を採取してください');
  assert.match(flow, /getBoundingClientRect\(\)/u,
    '設定遷移先の実DOM矩形を使ってください');
  assert.match(flow, /window\.innerWidth[\s\S]{0,120}window\.innerHeight/u,
    '遷移先がviewport内で操作できるかを判定してください');
  assert.match(flow, /viewportBoundaryTolerance = 1/u,
    '既存layout auditと同じ1 CSS pxの小数座標境界許容を使ってください');
  assert.match(flow, /viewport\.top - viewportBoundaryTolerance/u,
    '上端を含む4辺で境界許容を適用してください');
  assert.match(flow, /settingsSearchLayoutValid/u,
    'すべての検索遷移先summary到達性を受入れ条件にしてください');
  assert.match(flow, /search\('auto-scroll', 'general'\)/u, '表示設定の自動追従語から実際に検索してください');
  assert.match(flow, /generalOpened/u, '表示設定の検索結果をsmoke受入れへ接続してください');
  assert.match(flow, /search\('embedding', 'model'\)/u, 'モデル設定のEmbedding語から実際に検索してください');
  assert.match(flow, /modelOpened/u, 'モデル設定の検索結果をsmoke受入れへ接続してください');
});

test('設定検索smokeは検索解除後に開始時の開閉状態を復元したことを検査する', async () => {
  const source = guiMainSource;
  const flow = settingsSearchSmokeScript;
  assert.match(flow, /initialOpenStates/u, '検索開始時のdetails開閉状態を記録してください');
  assert.match(flow, /initialScrollTop/u, '検索開始時の文書スクロール位置を記録してください');
  assert.match(flow, /Object\.entries\(groups\)\.every\(\(\[id, group\]\) => group\.open === initialOpenStates\[id\]/u,
    '検索解除後に各detailsが初期状態へ戻ったことを確認してください');
  assert.match(flow, /settingsSearchScrollRestored/u, '検索解除後に文書スクロール位置を復元したことを実測してください');
  assert.match(flow, /finalScrollTop/u, '復元の成否を実測した最終scroll値として保存してください');
  assert.match(flow, /groupsRestored[\s\S]{0,180}statusCleared/u,
    '開閉状態・通知文・scrollの各条件を個別に診断可能にしてください');
  assert.match(source, /settingsSearchResult\.settingsSearchScrollRestored/u,
    '検索位置の復元をGUI smoke受け入れgateへ含めてください');
});

test('設定detailsの全表示操作を実画面へ移動して到達性を監査し、開示とscrollを復元する', async () => {
  const source = guiMainSource;
  assert.match(source, /const captureSettingsDetailLayout = async \(sampleName\)/u,
    '設定details内の表示可能な操作対象を実Rendererで監査してください');
  const flow = source.match(/const captureSettingsDetailLayout = async \(sampleName\)[\s\S]*?const settingsDetailLayoutResult[\s\S]*?const mcpSettingsResult/u)?.[0] ?? '';
  assert.match(flow, /querySelectorAll\('details'\)/u,
    'model profile managerを含む全detailsを調べてください');
  assert.match(flow, /scrollIntoView\(\{ block: 'center'/u,
    '見出しと操作対象を実際にviewportへ移動してください');
  assert.match(flow, /getBoundingClientRect\(\)/u,
    '操作要素の実DOM矩形を測定してください');
  assert.match(source, /settingsDetailsReachable/u,
    '全操作対象の到達性をGUI smoke gateへ含めてください');
  assert.match(flow, /minimum-settings-details/u, '下限Windowで操作対象を測定してください');
  assert.match(source, /settingsAuditOriginalWindowBounds = mainWindow\.getBounds\(\)/u,
    'サイズ変更前の実Window boundsを監査のローカル状態として保存してください');
  assert.match(flow, /finally[\s\S]*?setSize\(settingsAuditOriginalWindowBounds\.width, settingsAuditOriginalWindowBounds\.height\)/u,
    '最小Window測定の成否に関わらず元サイズを復元してください');
  assert.match(flow, /initialOpenStates[\s\S]*?initialScrollTop[\s\S]*?viewRestored[\s\S]*?scrollRestored/u,
    '検査後にdetails開閉状態とdocument scroll位置を復元してください');
});

test('設定配置の各操作は即時スクロール後の実寸を測り描画待機を繰り返さない', () => {
  const loop = guiMainSource.match(/for \(const \[index, target\] of targets\.entries\(\)\) \{([\s\S]*?)\n\s*\}/u)?.[1];
  assert.ok(loop);
  assert.match(loop, /target\.scrollIntoView\(\{ block: 'center', inline: 'nearest', behavior: 'instant' \}\)/u);
  assert.match(loop, /placements\.push\(readPlacement\(target, detail\.id, index\)\)/u);
  assert.doesNotMatch(loop, /await waitForLayout\(/u);
});

test('配布スモークは再描画後のセッション行から承認操作を待つ', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('const approvalOpener = await waitFor(() => {'));
});
