import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('GUI smoke boots a synthetic English user profile and exercises rendered locale state', async () => {
  const [main, runner, projectUi, html] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'tests-node', 'run-electron-gui-smoke.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8'),
  ]);
  assert.match(runner, /smokeConfig\.interface_language\s*=\s*'English'/u);
  assert.match(runner, /--ataraxia-locale-smoke/u);
  assert.match(runner, /localeSmokeResult/u);
  assert.match(main, /process\.argv\.includes\('--ataraxia-locale-smoke'\)[\s\S]{0,120}runGuiLocaleSmoke/u);
  assert.match(main, /async function runGuiLocaleSmoke\(\) \{\s*const projectName = `Smoke-\$\{process\.argv\[process\.argv\.indexOf\('--ataraxia-gui-smoke'\) \+ 1\]\.slice\(0, 8\)\}-Renamed`;/u,
    'English locale smokeの対象Projectを現在の合成GUI実行IDから導出してください');
  assert.match(main, /const language\s*=\s*document\.documentElement\.lang/u);
  assert.ok(main.includes("const smokeProjectName = ${JSON.stringify(projectName)};")
    && main.includes("const localeProjectRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]")
    && main.includes('row.dataset.projectName === smokeProjectName'),
    'English locale smokeは対象の合成Project内でSessionを選んでください');
  assert.ok(main.indexOf('sideChatSessionSelect?.click();') < main.indexOf("const promptInspectionControl = document.querySelector('#prompt-inspection-enabled');"),
    'Session選択後に有効なPrompt Inspection checkboxを操作してください');
  assert.match(main, /const promptInspectionControl\s*=\s*document\.querySelector\('#prompt-inspection-enabled'\)[\s\S]{0,900}promptInspectionToggleOperated/u,
    'Prompt Inspection checkboxをEnglish locale smokeで実操作して初期状態へ戻してください');
  assert.match(main, /await waitFor\(\(\) => promptInspectionControl && !promptInspectionControl\.disabled\)/u,
    'Session選択によりPrompt Inspectionが有効になるまで待機してください');
  assert.match(main, /promptInspectionControl\.dispatchEvent\(new Event\('change', \{ bubbles: true \}\)\)/u);
  assert.match(main, /&& promptInspectionToggleOperated/u);
  assert.match(main, /No matching sessions\./u);
  assert.match(main, /searchBusyWhilePending[\s\S]{0,220}searchIdleAfterCompletion[\s\S]{0,300}searchClearSettled/u,
    'English locale smokeで検索busy表示、完了、query解除の最終状態を確認してください');
  assert.match(main, /scrollWidth:\s*document\.documentElement\.scrollWidth/u);
  assert.match(main, /bounds\.document\.scrollWidth\s*<=\s*bounds\.document\.clientWidth/u);
  assert.match(main, /matchedProjectCount\s*===\s*expectedProjectCount/u);
  assert.match(main, /accessibleNames\.sessionStatus\s*===\s*currentSessionTitle\s*\+\s*' status'/u);
  assert.match(main, /accessibleNames\.workflow\s*===\s*'Enable the Core workflow'/u,
    'Core workflowはProject固有ではなく全体設定のアクセシブル名として確認してください');
  assert.match(main, /workflowAccessibleName\s*=\s*document\.querySelector\('#core-workflow-enabled'\)\?\.getAttribute\('aria-label'\)/u,
    'Core workflowのglobal settingからARIA名を取得してください');
  assert.match(main, /const refreshedSessionActionsTrigger\s*=\s*refreshedSessionSelect\?\.parentElement\.querySelector\('\[data-session-actions-trigger\]'\)/u);
  assert.match(main, /sessionActionsAccessibleName\s*=\s*refreshedSessionActionsTrigger\?\.getAttribute\('aria-label'\)/u);
  assert.match(main, /accessibleNames\.sessionActions\s*===\s*'More actions for '\s*\+\s*currentSessionTitle/u);
  assert.match(main, /accessibleNames\.archivedSessions\s*===\s*projectName\s*\+\s*' archived sessions'/u);
  assert.ok(main.includes("!/[ぁ-んァ-ン一-龯]/u.test(accessibleNames.session)"));
  assert.match(main, /classificationChoices\.status/u);
  assert.match(main, /window\.__ataraxiaGuiSmokeSetValue\(statusControl, 'in_progress'\)/u,
    '英語locale画面で状態selectを操作してください');
  assert.match(main, /classificationSaveStatus\s*===\s*'Session state saved\.'/u,
    '英語locale画面の状態変更結果を確認してください');
  assert.ok(main.includes("tagEditButton?.click();") && main.includes("document.querySelector('#session-tags-dialog')"),
    '英語locale画面でSessionタグdialogを実際に開いてください');
  assert.ok(main.includes("'Could not save the tags. Check the number of tags, character limits, and input format.'")
    && main.includes('tagSaveButton?.click();') && main.includes("'Session tags saved.'"),
    '英語locale画面でタグ検証エラーと保存成功の最終statusを確認してください');
  assert.ok(main.includes('tagValidationStatus, tagValidationKeptDialogOpen, tagSaveStatus'),
    'タグの英語status両方をlocale smoke結果へ残してください');
  assert.ok(main.includes("let currentSessionSelect = [...document.querySelectorAll('[data-session-select]')]")
    && main.includes('element.dataset.sessionId === sessionSelect.dataset.sessionId'),
    'タグ保存によるSession行の再描画後は同じSession IDの現行DOMを取り直してください');
  assert.match(main, /window\.__ataraxiaGuiSmokeSetValue\(priorityControl, 'high'\)/u,
    '英語locale画面で優先度selectを操作してください');
  assert.match(main, /prioritySaveStatus\s*===\s*'Session priority saved\.'/u,
    '英語locale画面の優先度変更結果を確認してください');
  assert.ok(main.includes("const localeSettingsToggle = document.querySelector('#settings-view-toggle');")
    && main.includes("const localeProfileManager = document.querySelector('#model-profile-manager');"),
  '英語locale smokeで設定画面のprofile管理を操作してください');
  assert.match(main, /localeProfileStatus\.textContent\s*===\s*'Connection profile added\. You can enable it from the selection list\.'/u,
    '英語localeのprofile追加statusを実画面で確認してください');
  assert.match(main, /localeProfileStatus\.textContent\s*===\s*'Connection profile saved\.'/u,
    '英語localeのprofile保存statusを実画面で確認してください');
  assert.match(main, /window\.__ataraxiaGuiSmokeSetValue\(localeProfileHost, 'example\.com'\)[\s\S]{0,220}Could not save the connection profile\. Check the loopback host, API path, tokenizer contract, and media capabilities\./u,
    '英語localeで拒否後に入力を訂正できるprofileエラー経路を実操作してください');
  assert.match(main, /connectionProfilePersistedHost\s*===\s*'127\.0\.0\.3'/u,
    'profile検証拒否後に保存値が変わっていないことを確認してください');
  assert.ok(main.includes("const agentProfileImportButton = document.querySelector('#agent-profile-import-sillytavern');")
    && main.includes('agentProfileImportButton.click();')
    && main.includes("document.querySelector('#agent-profile-import-dialog')"),
  'English smokeで作業profileの取込dialogを表示してください');
  assert.match(main, /Imported 1 work profiles\. They will not apply until selected in a session\./u,
    '作業profile初回取込の書式付き成功statusをEnglish画面で確認してください');
  assert.match(main, /GUI locale card \$\{randomUUID\(\)\.slice\(0, 8\)\}/u,
    '反復実行でも既存catalogに衝突しない固有の合成profileを使ってください');
  assert.match(main, /await waitFor\(\(\) => \{\s*try \{ return JSON\.parse\(agentProfileImportJson\.value\)\.length === 1 && !agentProfileImportSave\.disabled/u,
    '取込dialogが開いただけで保存を押さず、非同期preview完了を待ってください');
  assert.match(main, /A profile with this ID already exists\. Remove the duplicate entry\. The catalog was not changed\./u,
    '重複拒否のEnglish説明と可能な復旧操作を確認してください');
  assert.match(main, /duplicateProfileKeptDialogOpen[\s\S]{0,240}duplicateProfileRemovedWithoutChanges/u,
    '重複拒否後にdialogを保ち、重複項目の除去後はcatalogが変わらないことを検査してください');
  assert.match(main, /duplicateProfileRemovalStatus\s*===\s*'There are no profiles to save\.'/u,
    '重複候補を取り除いた後の空取込statusを確認してください');
  assert.match(main, /let exportMenuElement = targetSessionRow\?\.querySelector\('\.session-export-menu:popover-open'\);\s*if \(!exportMenuElement\)\s*\{[\s\S]{0,800}exportTrigger\?\.dispatchEvent\(new PointerEvent\('pointerenter', \{ bubbles: false \}\)\)/u,
    '共通サブメニューのpointerenter操作で開いた状態を計測してください');
  assert.match(projectUi, /agentProfileImportDialog\.close\('saved'\); finish\(\); await refreshProjects\(\); projectStatus\.textContent\s*=\s*savedStatus/u,
    'profile catalogを再描画しても取込結果の成功statusを消さないでください');
  assert.match(main, /\['Not set', 'Backlog', 'To do', 'In progress', 'Waiting', 'Done'\]/u);
  assert.match(main, /\['Not set', 'Urgent', 'High', 'Medium', 'Low'\]/u);
  assert.match(main, /exportFormatChoices\)\s*===\s*JSON\.stringify\(\['JSON', 'JSONL \(Ataraxia\)', 'Training JSONL', 'Text', 'Markdown', 'CSV'\]\)/u);
  assert.match(main, /const fileSaveButton = exportMenu\?\.querySelector\('\[data-export-action="save"\]\[data-export-format="json"\]'\)/u,
    '英語localeの可視smokeでもSession行から保存操作を実行してください');
  assert.ok(/expectedFileSaveStatus\s*=\s*'Saved the conversation/u.test(main)
    && /conversationFileSaveStatus\s*===\s*expectedFileSaveStatus/u.test(main),
    '保存後の英語statusまで画面上で確認してください');
  assert.ok(/fileSaveCancelButton\?\.click\(\)/u.test(main)
    && /fileSaveCancelStatus\s*===\s*'File save was cancelled\.'/u.test(main)
    && /fileSaveCancelPreservedFile\s*=\s*smokeExportCancellationPreservedTarget\(\)/u.test(main),
  '保存取消後の英語statusも実画面で確認してください');
  assert.match(main, /while \(Date\.now\(\) < selectDeadline\s*&& !\(targetRow && targetRow\.querySelector\('\[data-session-select\]\[aria-pressed="true"\]'\)\)\)/u,
    'Session選択完了を対象行の存在も含めて待機してください');
  assert.match(main, /fileSaveStatus:\s*conversationFileSaveStatus/u,
    'locale smoke結果へファイル保存statusを記録してください');
  assert.match(projectUi, /function getProjectRows\(\)\s*\{\s*return \[\.\.\.projectList\.children\]/u);
  assert.match(projectUi, /for \(const projectRow of getProjectRows\(\)\)/u);
  assert.match(projectUi, /flag === 'pinned' \? \(value \? translate\('セッションを固定しました。'\)/u);
  assert.ok(main.includes('const englishSessionFlagOperations = []')
    && main.includes("'Session pinned.'") && main.includes("'Session unpinned.'")
    && main.includes("'Session marked as unread.'") && main.includes("'Session marked as read.'")
    && main.includes("'Session archived.'") && main.includes("'Session restored.'"),
  'English localeで6種類のSession flag遷移を実操作し、最終statusを確認してください');
  assert.ok(main.includes("const localeResourceDialog = document.querySelector('#mcp-resource-dialog');")
    && main.includes("localeResourceDiscoverButton?.click();")
    && main.includes("localeResourceReadButton?.click();")
    && main.includes("localeResourceCancelButton?.click();"),
  'English localeでresource dialogを開き、一覧・読取・取消を実操作してください');
  assert.ok(main.includes("'Browse MCP resource'") && main.includes("'Resource loaded. Review its contents.'")
    && main.includes("'Resource URI: ataraxia://smoke/guide'")
    && main.includes("'合成ガイド'")
    && main.includes('localeResourceOpenButton?.focus();')
    && main.includes('localeResourceInitialFocusCancel'),
  'dialog文言とURIラベルは翻訳し、外部resource名は原文のまま保持してください');
  assert.ok(main.includes("const localePromptDialog = document.querySelector('#mcp-prompt-dialog');")
    && main.includes("localePromptDiscoverButton?.click();")
    && main.includes("localePromptGetButton?.click();")
    && main.includes("localePromptCloseButton?.click();"),
  'English localeでMCP prompt dialogを開き、一覧・取得・取消まで実操作してください');
  assert.ok(main.includes("'Load MCP prompt'") && main.includes("'Prompt loaded. Review its contents.'")
    && main.includes("'合成prompt (smoke_prompt)'")
    && main.includes('localePromptInitialFocusClose'),
  'prompt dialog文言・取得status・focusを確認し、server提供名は原文で保持してください');
  assert.match(html, /<p id="mcp-prompt-schema-label">広告された引数schema（読み取り専用）<\/p>\s*<pre id="mcp-prompt-schema" aria-labelledby="mcp-prompt-schema-label"><\/pre>/u,
    'prompt schemaの読み取り専用表示へ有効なアクセシブル名を関連付けてください');
});

test('英語locale smokeの各画面待機は個別の期限を持つ', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const start = main.indexOf('async function runGuiLocaleSmoke()');
  const waitFor = main.slice(start).match(/const waitFor = async \(predicate\) => \{[\s\S]*?\n\s*\};/u)?.[0] ?? '';
  assert.match(waitFor, /const deadline = Date\.now\(\) \+ 12000/u,
    'MCP resource/promptなど前の操作時間を後続画面の待機期限に累積させないでください');
});

test('設定ボタンの英語名は実際のaria-labelで検証する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /getAttribute\('aria-label'\)\?\.trim\(\)\s*\?\?\s*''/u,
    '設定ボタンの操作名をaria-labelから検証してください');
  assert.doesNotMatch(localeFlow, /getAttribute\('title'\)\?\.trim\(\)\s*\?\?\s*''/u,
    '存在しないtitle属性をアクセシブル名の根拠にしないでください');
  assert.match(localeFlow, /settingsLabel\s*===\s*'Open settings'/u,
    '設定ボタンのaria-labelとtooltip上のショートカットを混同しないでください');
});

test('左右分割の受け入れ測定はproject sidebarとconversation panelを比較する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /const sidebar = document\.querySelector\('#project-sidebar'\)\.getBoundingClientRect\(\);\s*const primary = document\.querySelector\('#conversation-panel'\)\.getBoundingClientRect\(\)/u,
    '現在のsecondary-view分割でproject sidebarと会話paneの境界を検証してください');
  assert.doesNotMatch(localeFlow, /const primary = document\.querySelector\('#primary-view'\)\.getBoundingClientRect\(\)/u,
    'primary-view全体の矩形を左右の会話paneとして扱わないでください');
});

test('英語locale smokeはMCPと一時チャットの起点画面を表示してから操作する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  const mcpSetup = localeFlow.slice(localeFlow.indexOf('const mcpSettingsDetails ='),
    localeFlow.indexOf('const localeResourceDialog ='));
  assert.match(mcpSetup, /settings-tab-mcp[\s\S]*?await waitFor\(\(\) => document\.querySelector\('#settings-page-mcp'\)\?\.hidden === false\)/u,
    'MCP resource/promptの起点ボタンがある設定drawerを表示してから操作してください');
  const temporaryChatFlow = localeFlow.slice(localeFlow.indexOf('const temporaryChatSession ='),
    localeFlow.indexOf('const sideChatSessionSelect ='));
  assert.match(temporaryChatFlow, /data-session-select[\s\S]*?\.click\(\)[\s\S]*?await waitFor[\s\S]*?temporaryChatOpen\?\.getClientRects\(\)\.length > 0/u,
    '一時チャットはセッション操作群と起点ボタンが表示されてから開いてください');
});

test('英語locale smokeはセッション復帰後にアーカイブ一覧dialogを閉じてから設定へ進む', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  const archiveRestore = localeFlow.indexOf("await applyEnglishSessionFlag('archived', false");
  const archiveClose = localeFlow.indexOf('const archivedSessionsDialogClosed', archiveRestore);
  const mcpOpen = localeFlow.indexOf('const mcpSettingsTab', archiveClose);
  assert.ok(archiveRestore >= 0 && archiveClose > archiveRestore && mcpOpen > archiveClose,
    'アーカイブ一覧dialogはセッション復帰後、MCP操作より前に閉じてください');
  assert.match(localeFlow.slice(archiveRestore, mcpOpen), /localeArchivedSessionsDialog[\s\S]*?\.click\(\)[\s\S]*?await waitFor\(\(\) => !localeArchivedSessionsDialog\?\.open\)/u,
    '表示中dialogの閉じる操作後に閉鎖状態を待ってください');
  assert.match(localeFlow, /const liveProjectRow = \[\.\.\.document\.querySelectorAll\('#project-list > li\[data-project-name\]'\)\][\s\S]{0,220}dataset\.projectName === projectName[\s\S]{0,280}getElementById\('archived-sessions-dialog-' \+ projectName\)/u,
    '再描画後のProject行とdialog layer上のアーカイブ一覧を現在のDOMから取得してください');
  assert.ok(localeFlow.includes("const archivedSessionSelect = [...document.querySelectorAll('[data-archived-session-list] [data-session-select]')]"),
    'dialog layerへ移したアーカイブ済みSessionをProject一覧の外から検索してください');
  assert.match(localeFlow, /return value === expectedMatchStatus \? value : null/u,
    '英語検索結果は古い件数の表示を受け入れず、操作後の期待件数一致を待ってください');
  assert.ok(localeFlow.includes('const searchMatches = await window.ataraxia.sessions.search(search.value)')
    && localeFlow.includes('const archivedSearchCount = searchMatches.filter('),
    'Project行に通常表示されないアーカイブ一致も検索件数の期待値へ含めてください');
  assert.match(localeFlow, /archivedSessionsDialogClosed[\s\S]{0,700}refreshedSessionSelect[\s\S]{0,250}refreshedSessionActions/u,
    'アーカイブ復帰で再描画されたセッション操作要素を現在のDOMから再取得してください');
  assert.match(localeFlow, /const accessibleNames\s*=\s*\{\s*session:\s*refreshedSessionSelect/u,
    'ARIA名はdetachedな旧行ではなく、再取得した操作対象から検証してください');
});

test('英語localeの作業プロフィール操作は設定画面の表示中に実操作する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  const profileFlow = localeFlow.slice(localeFlow.indexOf("const localeSettingsPanel = document.querySelector('#settings-panel')"),
    localeFlow.indexOf('const temporaryChatOpen ='));
  assert.match(profileFlow, /if \(localeSettingsPanel\.hidden\) localeSettingsToggle\.click\(\)/u);
  assert.match(profileFlow, /localeSettingsTab\.click\(\)/u);
  assert.match(profileFlow, /await waitFor\(\(\) => !localeSettingsPanel\.hidden[\s\S]{0,220}localeSettingsPage\.hidden === false/u);
  assert.match(profileFlow, /if \(!agentProfileToolsDetails\.open\) agentProfileToolsDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/u);
  assert.match(profileFlow, /const openWebUiImportClosed = await waitFor\(\(\) => !agentProfileImportDialog\?\.open\)/u);
  assert.match(profileFlow, /openWebUiImportFocusDiagnostics/u,
    '取込dialog close後のfocus先とtrigger到達状態を安全な分類で残してください');
  assert.match(profileFlow, /localeSettingsPanel\.hidden\) document\.querySelector\('#settings-close'\)\.click\(\)[\s\S]{0,180}await waitFor\(\(\) => localeSettingsPanel\.hidden\)/u,
    '会話画面の一時チャットを設定画面を閉じた可視状態で操作してください');
  assert.match(localeFlow, /const temporaryChatClosed = await waitFor\(\(\) => !temporaryChatDialog\?\.open\)/u);
  assert.match(localeFlow, /temporaryChatFocusDiagnostics/u,
    'dialog閉鎖と起点focusを分け、focus先・表示状態を診断してください');
  assert.match(localeFlow, /const localeTextComparisonClosed = await waitFor\(\(\) => !localeTextComparisonDialog\?\.open\)/u);
  assert.match(localeFlow, /localeTextComparisonFocusDiagnostics/u,
    '英語localeでの文章比較適用後にcomposer focusと表示状態を記録してください');
  assert.match(localeFlow, /const localeTextComparisonCancelClosed = await waitFor\(\(\) => !localeTextComparisonDialog\?\.open\)/u);
  assert.match(localeFlow, /localeTextComparisonCancelFocusDiagnostics/u,
    '文章比較の取消後にfocus先と起点の到達状態を記録してください');
  assert.match(localeFlow, /invalidProjectCreateRejected[\s\S]{0,320}project-create-cancel[\s\S]{0,180}projectCreateDialogClosed/u,
    '必須項目拒否を検証した後は作成dialogを利用者のcancel操作で閉じてから別dialogへ進んでください');
  assert.match(localeFlow, /duplicateProfileRemovedWithoutChanges[\s\S]{0,500}await waitFor\(\(\) => localeSettingsPanel\.hidden\)[\s\S]{0,220}const sidebar =/u,
    'Project sidebarと会話の確認は設定画面を閉じてから実操作してください');
  assert.match(localeFlow, /projectCreateDialogClosed[\s\S]{0,300}if \(localeSettingsPanel\.hidden\) localeSettingsToggle\.click\(\)/u,
    '作業プロフィール管理前に設定画面を表示状態へ戻してください');
});

test('英語locale renderer reload後の実操作も独立した操作台帳へ記録する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /const localeOperationElements\s*=\s*new Set\(\)/u,
    '再読み込み後の英語renderer上で実DOM操作要素を採取してください');
  assert.match(localeFlow, /for\s*\(const element of document\.querySelectorAll\(selector\)\)\s*rememberElement\(element\)/u,
    '初期DOMを安定ID採取の共通経路へ登録してください');
  assert.match(localeFlow, /document\.addEventListener\(type,\s*\(event\)\s*=>/u,
    '英語rendererのclick/input/changeを実イベントから記録してください');
  assert.match(localeFlow, /const operationCoverage\s*=\s*localeOperationCoverage\(\)/u,
    '英語locale smoke結果に同rendererの操作台帳を保存してください');
  assert.match(localeFlow, /operationCoverage,\s*localeOperations:/u);
  assert.match(localeFlow, /'summary:'\s*\+\s*\(element\.closest\('details'\)\?\.id\s*\|\|\s*'unidentified'\)/u,
    '匿名summaryは親detailsの安定IDで特定してください');
  assert.doesNotMatch(localeFlow, /getAttribute\('aria-label'\)\s*\|\|\s*\(element\.tagName/u,
    'アクセシブル名やSession由来文字列を操作台帳の識別子へ複製しないでください');
});

test('英語locale画面で表示中の操作要素を実操作し未操作を受け入れない', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /skipNavigationLink\?\.click\(\)/u);
  assert.match(localeFlow, /shortcutsDialog\.showModal\(\)/u, 'ショートカットをモーダルで表示してください');
  assert.match(localeFlow, /syntaxTrigger\.dispatchEvent\(new PointerEvent\('pointerover'[\s\S]{0,300}shared-tooltip/u,
    '検索構文のtooltipを検索入力のpointer操作で表示してください');
  for (const detailsId of ['reference-tools-details', 'media-tools-details']) {
    assert.ok(localeFlow.includes(`toggleDisclosureAndRestore('${detailsId}')`), `${detailsId}を英語画面で操作してください`);
  }
  for (const detailsId of ['recent-sessions-details', 'side-chat-details']) {
    assert.ok(localeFlow.includes(`document.querySelector('#${detailsId}')`), `${detailsId}を英語画面で操作してください`);
  }
  for (const selector of ['#project-create-open', '#project-create-button', '#agent-profile-manage-open', '#agent-profile-import-openwebui',
    '#temporary-chat-open', '#workspace-reference-pick']) {
    assert.ok(localeFlow.includes(`document.querySelector('${selector}')`), `${selector}を英語画面で操作してください`);
  }
  assert.ok(localeFlow.includes("const localeEmojiPickerOpen = document.querySelector('#emoji-picker-open');")
    && localeFlow.includes('localeEmojiPickerOpen?.click()')
    && localeFlow.includes('localeEmojiTextInserted') && localeFlow.includes('localeEmojiCaretRestored')
    && localeFlow.includes('emptyConversationRejected'),
  'English localeで絵文字選択と空Composer送信拒否を実操作してください');
  assert.ok(localeFlow.includes("const sideChatSessionSelect = [...document.querySelectorAll('#project-list [data-session-select]')]"),
    'Side chatの開始前に英語Rendererで対象Sessionを実際に選択してください');
  assert.ok(localeFlow.includes('const sideChatSessionId = sideChatSessionSelect?.dataset.sessionId;')
    && localeFlow.includes('element.dataset.sessionId === sideChatSessionId'),
  '選択後のDOM再描画を越えて同じSessionの選択状態を確認してください');
  assert.ok(localeFlow.indexOf('await waitFor(() => [...document.querySelectorAll(\'#project-list [data-session-select]\')]')
    < localeFlow.indexOf("const sideChatDetails = document.querySelector('#side-chat-details');"),
  'Side chat disclosureはSession選択による再描画後に開いてください');
  assert.ok(localeFlow.includes("const sideChatOpenButton = document.querySelector('#side-chat-open');")
    && localeFlow.indexOf('await waitFor(() => sideChatOpenButton && !sideChatOpenButton.disabled)')
      < localeFlow.indexOf("const sideChatDetails = document.querySelector('#side-chat-details');"),
  '保存済み会話の読込が完了しサイドチャットが有効になるまで待ってください');
  assert.match(localeFlow, /unoperatedVisibleEnabledControlCount\s*===\s*0/u,
    '英語locale rendererの表示・有効要素に未操作を残さないでください');
  assert.ok(localeFlow.includes('failedChecks: [...new Set(failedChecks)]')
    && localeFlow.includes('unoperatedVisibleEnabledIds:'),
  '英語locale GUI失敗時は合成値の詳細を省き、失敗条件と操作漏れだけを診断出力してください');
  assert.match(localeFlow, /reference-locale-smoke\.md/u,
    '別Rendererのworkspace添付確認で同一合成Sessionの先行ファイルと衝突しないでください');
});
