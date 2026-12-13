import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Session管理操作の可視smokeは開示summaryを操作してから子操作を実行する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const helper = source.match(/const openSessionActions = \(sessionId, list = row, open = true\) => \{[\s\S]*?\n\s*\};/u)?.[0] ?? '';
  assert.match(helper, /trigger\?\.click\(\)/u,
    'Popoverは利用者が使うアイコン操作でSession操作を開閉してください');
  assert.match(helper, /\.project-archived-sessions[\s\S]{0,220}querySelector\(':scope > summary'\)\?\.click\(\)/u,
    'アーカイブ一覧からの操作では親開示も操作してSession行へ到達してください');
  assert.doesNotMatch(helper, /details\.open\s*=\s*true/u,
    '非表示の管理操作をプログラムで直接展開しないでください');
});

test('Session状態smokeはdetailsではなく共有Popoverの表示状態を確認する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flow = source.match(/const sessionActionDetails = openSessionActions\(currentSessionId\);[\s\S]*?Session classification controls did not become visible/u)?.[0] ?? '';
  assert.match(flow, /sessionActionDetails\?\.matches\(':popover-open'\)/u,
    '操作メニューの表示確認はnative Popover状態から行ってください');
  assert.doesNotMatch(flow, /sessionActionDetails\?\.open/u,
    'Popoverに存在しないdetails.openを参照しないでください');
});

test('英語localeの操作名・export smokeもSessionの親menuと横展開menuを操作する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const localeFlow = source.match(/const localeProjectRow = \[\.\.\.document\.querySelectorAll\('#project-list > li\[data-project-name\]'\)\][\s\S]*?const projectRow = currentProjectRow/u)?.[0] ?? '';
  assert.match(localeFlow, /sessionDetails\.previousElementSibling\?\.click\(\)/u,
    'Session操作は利用者が見るアイコンから開いてください');
  assert.match(localeFlow, /data-session-submenu-trigger="export"[\s\S]{0,180}exportMenuTrigger\?\.click\(\)/u,
    'export menuはサブメニュー起動buttonから開いてください');
  assert.doesNotMatch(localeFlow, /(?:sessionDetails|exportMenu)\.open\s*=\s*true/u,
    'locale smokeで閉じたPopoverを直接開かないでください');
});

test('英語Session flag smokeは意図したボタン文言を確認しUI再描画完了後に次の操作へ進む', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = source.indexOf('const applyEnglishSessionFlag = async (flag, value, expectedStatus) => {');
  const end = source.indexOf("const englishSessionFlagsPassed =", start);
  const flow = start >= 0 && end > start ? source.slice(start, end) : '';
  assert.match(flow, /const expectedActionLabel =/u,
    '保存値ではなく実際に押す英語操作ラベルも期待する状態と一致させてください');
  assert.match(flow, /targetButton\.textContent\.trim\(\) === expectedActionLabel/u,
    '前状態の古いDOM操作を避けるため、未読・既読などの操作ラベルを照合してください');
  assert.match(flow, /targetButton\.disabled === false/u,
    'statusと保存値だけで次の操作へ進まず、前操作の非同期再描画完了を待ってください');
});

test('English locale smokeの待機失敗には満たせなかった画面条件を含める', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flow = source.match(/const waitFor = async \(predicate\) => \{[\s\S]*?\n\s*\};/u)?.[0] ?? '';
  assert.match(flow, /predicate\.toString\(\)/u,
    'GUI locale遷移失敗時にstatusだけでなく未達の条件を記録してください');
});

test('状態保存中にmetadata一覧をpollせず、画面の完了status後にだけ永続状態を読む', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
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

test('Project既定プロフィールsmokeはdetailsを開き表示されたselectと保存操作を使う', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const profileFlow = source.match(/let profileRow;\s*let projectProfilePanel;[\s\S]*?const sessionProfilePanel =/u)?.[0] ?? '';
  assert.match(profileFlow, /projectProfileSummary\.click\(\)/u,
    'Project既定プロフィールのsummaryを使ってdetailsを開いてください');
  assert.match(profileFlow, /projectProfilePanel\?\.open/u,
    'プロフィール操作前に開示状態を確認してください');
  assert.match(profileFlow, /revealSidebarControl\(projectProfileSelect, 'select', projectProfilePlacements\)/u,
    'プロフィールselectのscrollport到達性を実測してください');
  assert.match(profileFlow, /revealSidebarControl\(projectProfileSave, 'save', projectProfilePlacements\)/u,
    '保存buttonのscrollport到達性を実測してください');
  assert.match(profileFlow, /const revealSidebarControl = async \(control, name, placements\)/u,
    '操作対象ごとのProject sidebar scroll到達性を計測してください');
  assert.match(profileFlow, /projectProfilePlacements\.every\(\(placement\) => placement\.reachable\)/u,
    'summary/select/saveの全到達位置がscrollport内にあることを受入れ条件にしてください');
  assert.match(profileFlow, /projectProfileLayoutValid/u,
    'detailsへの包含とselect/save矩形の非重複を配置受入れ条件にしてください');
  assert.match(profileFlow, /projectProfileSave\.click\(\)/u,
    '表示中の保存buttonからProject既定プロフィールを保存してください');
});

test('実配置sampleのdetails展開もsummary操作から行い利用操作の経路を保つ', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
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
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const profileFlow = source.match(/const sessionProfilePlacements = \[\];[\s\S]*?const profileImportButton =/u)?.[0] ?? '';
  assert.match(profileFlow, /sessionActionsSummary\.click\(\)/u,
    'Sessionプロフィールの前に親「その他の操作」summaryを開いてください');
  assert.match(profileFlow, /data-session-submenu-trigger="agent-profile"[\s\S]{0,500}sessionProfileTrigger\.click\(\)/u,
    'Sessionプロフィールを右側のサブメニューから開いてください');
  assert.match(profileFlow, /revealSidebarControl\([\s\S]{0,100}sessionActionsSummary, 'session-actions-summary', sessionProfilePlacements\)/u,
    '親summaryのProject sidebar scroll到達性を実測してください');
  assert.match(profileFlow, /revealSidebarControl\([\s\S]{0,120}sessionProfileSelect, 'select-' \+ name, sessionProfilePlacements\)/u,
    'Sessionプロフィールselectのscroll到達性を実測してください');
  assert.match(profileFlow, /revealSidebarControl\([\s\S]{0,120}sessionProfileSave, 'save-' \+ name, sessionProfilePlacements\)/u,
    'Sessionプロフィール保存buttonのscroll到達性を実測してください');
  assert.match(profileFlow, /sessionProfilePlacements\.every\(\(placement\) => placement\.reachable\)/u,
    'Sessionプロフィールの親・子Popover triggerとselect/saveがscrollport内で到達可能か確認してください');
  assert.match(profileFlow, /sessionProfileLayoutValid/u,
    'Sessionプロフィール操作のdetails包含・非重複を判定してください');
});

test('設定smokeはコマンド・モデル・MCP・接続profile・OpenAPIのsummaryを操作する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /(?:details|manager|openapi-settings-details)\.open\s*=\s*true/u,
    '設定detailsの直接展開を禁止し、summaryによる利用者の状態遷移を通してください');
  assert.doesNotMatch(source, /document\.querySelector\('#(?:openapi|web-search)-settings-details'\)\.open\s*=\s*true/u,
    'OpenAPI・Web検索設定もdetails.openを書き換えず、利用者が押すsummaryから開いてください');
  assert.match(source, /const openApiDetails = document\.querySelector\('#openapi-settings-details'\);\s*if \(openApiDetails && !openApiDetails\.open\) openApiDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/u);
  assert.match(source, /const webSearchDetails = document\.querySelector\('#web-search-settings-details'\);\s*if \(webSearchDetails && !webSearchDetails\.open\) webSearchDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/u);
  assert.match(source, /details\.querySelector\(':scope > summary'\)\?\.click\(\)/u,
    '設定smokeでsummaryの実操作を行ってください');
  assert.match(source, /manager\.querySelector\(':scope > summary'\)\?\.click\(\)/u,
    '接続profile管理をsummaryの実操作で開いてください');
  assert.match(source, /openapi-settings-details[\s\S]{0,160}querySelector\(':scope > summary'\)\?\.click\(\)/u,
    'OpenAPI設定をsummaryの実操作で開いてください');
});

test('設定検索smokeは各遷移先summaryを画面内へ移動して実寸を検査する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flow = source.match(/const settingsSearchResult = await mainWindow\.webContents\.executeJavaScript\([\s\S]*?const mcpSettingsResult/u)?.[0] ?? '';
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
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const flow = source.match(/const settingsSearchResult = await mainWindow\.webContents\.executeJavaScript\([\s\S]*?const mcpSettingsResult/u)?.[0] ?? '';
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
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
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
  assert.match(flow, /regular-settings-details[\s\S]*?minimum-settings-details/u,
    '通常と最小対応Windowの両方で操作対象を測定してください');
  assert.match(source, /settingsAuditOriginalWindowBounds = mainWindow\.getBounds\(\)/u,
    'サイズ変更前の実Window boundsを監査のローカル状態として保存してください');
  assert.match(flow, /finally[\s\S]*?setSize\(settingsAuditOriginalWindowBounds\.width, settingsAuditOriginalWindowBounds\.height\)/u,
    '最小Window測定の成否に関わらず元サイズを復元してください');
  assert.match(flow, /initialOpenStates[\s\S]*?initialScrollTop[\s\S]*?viewRestored[\s\S]*?scrollRestored/u,
    '検査後にdetails開閉状態とdocument scroll位置を復元してください');
});
