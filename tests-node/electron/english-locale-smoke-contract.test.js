import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('英語GUIはセッション名の拒否・取消・保存・復元を実操作で確認する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8');
  const flow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'), main.indexOf('async function start()'));
  for (const operation of ['renameRejected', 'renameCancelled', 'renameSaved', 'renameRestored']) {
    assert.ok(flow.includes(operation), operation);
  }
  assert.ok(flow.includes('Object.values(englishSessionRename).every(Boolean)'));
  assert.ok(flow.includes("'セッション名は1～64文字で入力してください。'"));
  assert.ok(flow.includes("openGuiSmokeSessionAction.toString()") && flow.includes('#session-rename-cancel'));
});

test('英語GUI検査の表示比較は静的翻訳の英文を直接保持しない', async () => {
  const [main, staticTranslations, englishTranslations] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales/electron-ui-static-en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales/en.json'), 'utf8'),
  ]);
  const translations = JSON.parse(staticTranslations.replace(/^\uFEFF/u, ''));
  const english = JSON.parse(englishTranslations.replace(/^\uFEFF/u, ''));
  const start = main.indexOf('async function runGuiLocaleSmoke()');
  const flow = main.slice(start, main.indexOf('async function start()', start));
  const literals = new Set([...Object.values(translations), ...Object.values(english)]
    .filter((value) => typeof value === 'string'));
  const comparisonPattern = /(?:===|!==|\.includes\(\s*|\.startsWith\(\s*|\.endsWith\(\s*)\s*(['"])([^'"\r\n]+)\1/gu;
  const comparisons = [...flow.matchAll(comparisonPattern)]
    .map((match) => match[2]).filter((value) => literals.has(value));
  assert.deepEqual([...('text === "Session tags saved."'.matchAll(comparisonPattern))].map((match) => match[2]),
    ['Session tags saved.']);
  assert.deepEqual([...new Set(comparisons)], []);
  assert.match(flow, /result\.settingsTabLayout = await mainWindow\.webContents\.executeJavaScript\(`\(async \(\) => \{\s*const expectedUiText = \$\{JSON\.stringify\(expectedUiText\)\}/u,
    '別のRenderer評価にも翻訳期待値を渡してください');
});

test('英語スモークの表示期待値は翻訳キーから取得する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8');
  const start = main.indexOf('async function runGuiLocaleSmoke()');
  const locale = main.slice(start, main.indexOf('async function start()', start));
  assert.match(locale, /const expectedUiText = /u);
  for (const key of ['gui_session_tags_saved', 'gui_file_save_cancelled', 'gui_session_summary_no_previous',
    'gui_core_workflow', 'gui_settings_tab_display']) assert.ok(locale.includes(key), key);
  assert.doesNotMatch(locale, /=== 'Session tags saved\.'/u);
});

test('復帰点とプロジェクト削除の警告は翻訳定義全体と照合する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8');
  const flow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  for (const phrase of ["includes('workspace state')", "includes('cannot be undone')",
    "includes('cannot be recovered')"]) assert.ok(!flow.includes(phrase), phrase);
  for (const phrase of ["'Loaded 1 resources.'", "'Loaded 1 prompts.'", "'Unverified external data'",
    "'Imported 1 work profiles.", "'Multiple terms must all match.'", "'Saved the conversation “'"]) {
    assert.ok(!flow.includes(phrase), phrase);
  }
  for (const key of ['checkpointRestoreMessage', 'checkpointDeleteMessage', 'projectDeleteDescription']) {
    assert.ok(flow.includes(key), key);
  }
});

test('英語GUIの結果集計も翻訳期待値を使用する', async () => {
  const report = await readFile(path.join(repositoryRoot, 'tests-node/electron/gui-smoke-report.js'), 'utf8');
  assert.match(report, /localeExpected/u);
  assert.doesNotMatch(report, /=== 'Session pinned\.'|=== 'Session state saved\.'|=== 'Connection profile saved\.'/u);
});

test('英語スモークは Main のファイル読取 API で翻訳を読み込む', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8');
  const start = main.indexOf('async function runGuiLocaleSmoke()');
  const localeStartup = main.slice(start, main.indexOf('const result = await mainWindow.webContents.executeJavaScript', start));
  assert.match(localeStartup, /JSON\.parse\(\(await fsPromises\.readFile\(/u);
  assert.match(localeStartup, /\.replace\(\/\^\\uFEFF\/u, ''\)/u);
  assert.doesNotMatch(localeStartup, /\bfileSystem\./u);
});

test('英語GUIでも設定の保存・復元と拒否を共有操作で確認する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8');
  assert.ok(main.includes('localeConfigurationOperations = await (${inspectApplicationConfiguration.toString()})(${guiObservedWaitExpression});'));
  assert.match(main, /&& localeConfigurationOperations\.passed/u);
  const localeScript = main.slice(main.indexOf('const reportLocaleSmokeStage'), main.indexOf('result.openApiEnglishWarning ='));
  for (const name of ['localeSettingsPanel', 'localeSettingsToggle']) {
    assert.equal((localeScript.match(new RegExp(`\\bconst ${name}\\b`, 'gu')) ?? []).length, 1);
  }
});

test('英語GUIスモークはOpenAPI応答の挿入と未検証警告を実操作で検査する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8');
  const smoke = await readFile(path.join(repositoryRoot, 'src/electron/gui-smoke-openapi.js'), 'utf8');
  assert.match(main, /inspectOpenApiEnglishWarning\.toString\(\)/u);
  assert.match(main, /result\.passed\s*=\s*result\.passed\s*&&\s*result\.openApiEnglishWarning\.passed/u);
  assert.match(smoke, /export async function inspectOpenApiEnglishWarning/u);
  assert.match(smoke, /Unverified data returned by OpenAPI/u);
});

test('プロジェクト削除の所有確認は選択履歴の読込完了後に行う', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8');
  const probe = main.slice(main.indexOf('const siblingDeadline'), main.indexOf('const projectSessionOwnershipVerified'));
  assert.equal((probe.match(/conversation-entries'\)\.getAttribute\('aria-busy'\) === 'false'/gu) ?? []).length, 2);
});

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
  assert.match(main, /async function runGuiLocaleSmoke\(\) \{\s*const projectName = createGuiSmokeProjectName\(process\.argv\[process\.argv\.indexOf\('--ataraxia-gui-smoke'\) \+ 1\], true\);/u,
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
  assert.ok(main.includes("inspectPromptInspectionToggle.toString()"));
  assert.match(main, /&& promptInspectionToggleOperated/u);
  assert.match(main, /expectedUiText\['gui_no_matching_sessions'\]/u);
  assert.match(main, /searchBusyWhilePending[\s\S]{0,220}searchIdleAfterCompletion[\s\S]{0,300}searchClearSettled/u,
    'English locale smokeで検索busy表示、完了、query解除の最終状態を確認してください');
  assert.match(main, /scrollWidth:\s*document\.documentElement\.scrollWidth/u);
  assert.match(main, /bounds\.document\.scrollWidth\s*<=\s*bounds\.document\.clientWidth/u);
  assert.match(main, /matchedProjectCount\s*===\s*expectedProjectCount/u);
  assert.match(main, /accessibleNames\.sessionStatus\s*===\s*currentSessionTitle\s*\+\s*' status'/u);
  assert.match(main, /workflow:\s*workflowAccessibleName/u);
  assert.match(main, /accessibleNames\.workflow\s*===\s*expectedUiText\['gui_core_workflow'\]/u,
    'Core workflowはProject固有ではなく全体設定のアクセシブル名として確認してください');
  assert.match(main, /workflowAccessibleName\s*=\s*document\.querySelector\('#core-workflow-enabled'\)\?\.getAttribute\('aria-label'\)/u,
    'Core workflowのglobal settingからARIA名を取得してください');
  assert.match(main, /const refreshedSessionActionsTrigger\s*=\s*refreshedSessionSelect\?\.parentElement\.querySelector\('\[data-session-actions-trigger\]'\)/u);
  assert.match(main, /sessionActionsAccessibleName\s*=\s*refreshedSessionActionsTrigger\?\.getAttribute\('aria-label'\)/u);
  assert.match(main, /accessibleNames\.sessionActions\s*===\s*localizedSmokeText\.moreActions\.replace\('\{0\}', currentSessionTitle\)/u);
  assert.match(main, /accessibleNames\.archivedSessions\s*===\s*localizedSmokeText\.archivedSessions\.replace\('\{0\}', projectName\)/u);
  assert.ok(main.includes("accessibleNames.session?.startsWith(currentSessionTitle)"),
    '利用者のセッション名は言語にかかわらず保持してください');
  assert.match(main, /classificationChoices\.status/u);
  assert.match(main, /window\.__ataraxiaGuiSmokeSetValue\(statusControl, statusControl\.value === 'in_progress' \? 'waiting' : 'in_progress'\)/u,
    '英語locale画面で状態selectを操作してください');
  assert.match(main, /classificationSaveStatus\s*===\s*expectedUiText\['gui_session_state_saved'\]/u,
    '英語locale画面の状態変更結果を確認してください');
  assert.ok(main.includes("tagEditButton?.click();") && main.includes("document.querySelector('#session-tags-dialog')"),
    '英語locale画面でSessionタグdialogを実際に開いてください');
  assert.ok(main.includes("expectedUiText['gui_could_not_save_the_tags_check_the_number_of_tags_character_limits_and_input_format']")
    && main.includes('tagSaveButton?.click();') && main.includes("expectedUiText['gui_session_tags_saved']"),
    '英語locale画面でタグ検証エラーと保存成功の最終statusを確認してください');
  assert.ok(main.includes('tagValidationStatus, tagValidationKeptDialogOpen, tagSaveStatus'),
    'タグの英語status両方をlocale smoke結果へ残してください');
  assert.ok(main.includes("let currentSessionSelect = await waitFor(() => [...document.querySelectorAll('#project-list [data-session-select]')]")
    && main.includes('element.dataset.sessionId === localeSessionId'),
    'タグ保存によるSession行の再描画後は同じSession IDの現行DOMを取り直してください');
  assert.match(main, /window\.__ataraxiaGuiSmokeSetValue\(priorityControl, priorityControl\.value === 'high' \? 'low' : 'high'\)/u,
    '英語locale画面で優先度selectを操作してください');
  assert.match(main, /prioritySaveStatus\s*===\s*expectedUiText\['gui_session_priority_saved_text'\]/u,
    '英語locale画面の優先度変更結果を確認してください');
  assert.ok(main.includes("const localeSettingsToggle = document.querySelector('#settings-view-toggle');")
    && main.includes("const localeProfileManager = document.querySelector('#model-profile-manager');"),
  '英語locale smokeで設定画面のprofile管理を操作してください');
  assert.match(main, /localeProfileStatus\.textContent\s*===\s*expectedUiText\['gui_connection_profile_added_you_can_enable_it_from_the_selection_list'\]/u,
    '英語localeのprofile追加statusを実画面で確認してください');
  assert.match(main, /localeProfileStatus\.textContent\s*===\s*expectedUiText\['gui_connection_profile_saved'\]/u,
    '英語localeのprofile保存statusを実画面で確認してください');
  assert.match(main, /window\.__ataraxiaGuiSmokeSetValue\(localeProfileHost, 'example\.com'\)[\s\S]{0,220}expectedUiText\['gui_could_not_save_the_connection_profile_check_the_loopback_host_api_path_tokenizer_contract_and_media_capabilities'\]/u,
    '英語localeで拒否後に入力を訂正できるprofileエラー経路を実操作してください');
  assert.match(main, /connectionProfilePersistedHost\s*===\s*'127\.0\.0\.3'/u,
    'profile検証拒否後に保存値が変わっていないことを確認してください');
  assert.ok(main.includes("const agentProfileImportButton = document.querySelector('#agent-profile-import-sillytavern');")
    && main.includes('agentProfileImportButton.click();')
    && main.includes("document.querySelector('#agent-profile-import-dialog')"),
  'English smokeで作業profileの取込dialogを表示してください');
  assert.match(main, /agentProfileImportedStatus === localizedSmokeText\.profileImport/u,
    '作業profile初回取込の書式付き成功statusをEnglish画面で確認してください');
  assert.match(main, /GUI locale card \$\{randomUUID\(\)\.slice\(0, 8\)\}/u,
    '反復実行でも既存catalogに衝突しない固有の合成profileを使ってください');
  assert.match(main, /await waitFor\(\(\) => \{\s*try \{ return JSON\.parse\(agentProfileImportJson\.value\)\.length === 1 && !agentProfileImportSave\.disabled/u,
    '取込dialogが開いただけで保存を押さず、非同期preview完了を待ってください');
  assert.match(main, /expectedUiText\['gui_a_profile_with_this_id_already_exists_remove_the_duplicate_entry_the_catalog_was_not_changed'\]/u,
    '重複拒否のEnglish説明と可能な復旧操作を確認してください');
  assert.match(main, /duplicateProfileKeptDialogOpen[\s\S]{0,240}duplicateProfileRemovedWithoutChanges/u,
    '重複拒否後にdialogを保ち、重複項目の除去後はcatalogが変わらないことを検査してください');
  assert.match(main, /duplicateProfileRemovalStatus\s*===\s*expectedUiText\['gui_there_are_no_profiles_to_save'\]/u,
    '重複候補を取り除いた後の空取込statusを確認してください');
  const zoom = await readFile(path.join(repositoryRoot, 'src/electron/gui-smoke-zoom-layout.js'), 'utf8');
  assert.match(zoom, /let exportMenuElement = targetSessionRow\?\.querySelector\('\.session-export-menu:popover-open'\);\s*if \(!exportMenuElement\)\s*\{[\s\S]{0,800}exportTrigger\?\.dispatchEvent\(new PointerEvent\('pointermove', \{ bubbles: false \}\)\)/u,
    '共通サブメニューのpointermove操作で開いた状態を計測してください');
  assert.match(projectUi, /agentProfileImportDialog\.close\('saved'\); finish\(\); await refreshProjects\(\); projectStatus\.textContent\s*=\s*savedStatus/u,
    'profile catalogを再描画しても取込結果の成功statusを消さないでください');
  assert.match(main, /'gui_option_not_set', 'gui_session_status_backlog', 'gui_session_status_todo'/u);
  assert.match(main, /'gui_option_not_set', 'gui_session_priority_urgent', 'gui_session_priority_high'/u);
  assert.match(main, /'gui_export_format_json', 'gui_export_format_jsonl', 'gui_export_format_training_jsonl'/u);
  assert.match(main, /const fileSaveButton = exportMenu\?\.querySelector\('\[data-export-action="save"\]\[data-export-format="json"\]'\)/u,
    '英語localeの可視smokeでもSession行から保存操作を実行してください');
  assert.ok(/expectedFileSaveStatus\s*=\s*localizedSmokeText\.exportStatus/u.test(main)
    && /conversationFileSaveStatus\s*===\s*expectedFileSaveStatus/u.test(main),
    '保存後の英語statusまで画面上で確認してください');
  assert.ok(/fileSaveCancelButton\?\.click\(\)/u.test(main)
    && /fileSaveCancelStatus\s*===\s*expectedUiText\['gui_file_save_cancelled'\]/u.test(main)
    && /fileSaveCancelPreservedFile\s*=\s*smokeExportCancellationPreservedTarget\(\)/u.test(main),
  '保存取消後の英語statusも実画面で確認してください');
  assert.match(main, /while \(Date\.now\(\) < selectDeadline[\s\S]{0,180}projectRow\(targetName\)\?\.querySelector[\s\S]{0,120}#selected-session/u,
    'Session選択完了を対象行の存在も含めて待機してください');
  assert.match(main, /fileSaveStatus:\s*conversationFileSaveStatus/u,
    'locale smoke結果へファイル保存statusを記録してください');
  assert.match(projectUi, /function getProjectRows\(\)\s*\{\s*return \[\.\.\.projectList\.children\]/u);
  assert.match(projectUi, /for \(const projectRow of getProjectRows\(\)\)/u);
  assert.match(projectUi, /flag === 'pinned' \? translate\(value \? 'セッションを固定しました。'/u);
  assert.ok(main.includes('const englishSessionFlagOperations = []')
    && main.includes("'electron-ui-static-en.json'")
    && ['pinned', 'unpinned', 'unread', 'read', 'archived', 'restored'].every((_, index) =>
      main.includes('sessionFlagStatuses[' + index + ']')),
  'English localeで6種類のSession flag遷移を実操作し、最終statusを確認してください');
  assert.ok(main.includes("const localeResourceDialog = document.querySelector('#mcp-resource-dialog');")
    && main.includes("localeResourceDiscoverButton?.click();")
    && main.includes("localeResourceReadButton?.click();")
    && main.includes("localeResourceCancelButton?.click();"),
  'English localeでresource dialogを開き、一覧・読取・取消を実操作してください');
  assert.ok(main.includes("expectedUiText['gui_browse_mcp_resource']") && main.includes("expectedUiText['gui_resource_loaded_review_its_contents']")
    && main.includes("localizedSmokeText.resourceUri.replace('{0}', 'ataraxia://smoke/guide')")
    && main.includes("'合成ガイド'")
    && main.includes('localeResourceOpenButton?.focus();')
    && main.includes('localeResourceInitialFocusCancel'),
  'dialog文言とURIラベルは翻訳し、外部resource名は原文のまま保持してください');
  assert.ok(main.includes("const localePromptDialog = document.querySelector('#mcp-prompt-dialog');")
    && main.includes("localePromptDiscoverButton?.click();")
    && main.includes("localePromptGetButton?.click();")
    && main.includes("localePromptCloseButton?.click();"),
  'English localeでMCP prompt dialogを開き、一覧・取得・取消まで実操作してください');
  assert.ok(main.includes("expectedUiText['gui_load_mcp_prompt']") && main.includes("expectedUiText['gui_prompt_loaded_review_its_contents']")
    && main.includes("'合成prompt (smoke_prompt)'")
    && main.includes('localePromptInitialFocusClose'),
  'prompt dialog文言・取得status・focusを確認し、server提供名は原文で保持してください');
  assert.match(html, /<p data-i18n="gui_advertised_argument_schema_read_only" id="mcp-prompt-schema-label">[^<]+<\/p>\s*<pre id="mcp-prompt-schema" aria-labelledby="mcp-prompt-schema-label"><\/pre>/u,
    'prompt schemaの読み取り専用表示へ有効なアクセシブル名を関連付けてください');
});

test('英語locale smokeの各画面待機は個別の期限を持つ', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const start = main.indexOf('async function runGuiLocaleSmoke()');
  const waitFor = main.slice(start).match(/const waitFor = async \(predicate, timeoutOrStage = 12000\) => \{[\s\S]*?\n\s*\};/u)?.[0] ?? '';
  assert.match(waitFor, /await observedWait\(/u,
    'MCP resource/promptなど前の操作時間を後続画面の待機期限に累積させないでください');
});

test('設定ボタンの英語名は実際のaria-labelで検証する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /getAttribute\('aria-label'\)\?\.trim\(\)\s*\?\?\s*''/u,
    '設定ボタンの操作名をaria-labelから検証してください');
  assert.doesNotMatch(localeFlow, /getAttribute\('title'\)\?\.trim\(\)\s*\?\?\s*''/u,
    '存在しないtitle属性をアクセシブル名の根拠にしないでください');
  assert.match(localeFlow, /settingsLabel\s*===\s*expectedUiText\['gui_open_settings'\]/u,
    '設定ボタンのaria-labelとtooltip上のショートカットを混同しないでください');
});

test('左右分割の受け入れ測定はproject sidebarとconversation panelを比較する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /const sidebar = document\.querySelector\('#project-panel'\)\.getBoundingClientRect\(\);\s*const primary = document\.querySelector\('#conversation-panel'\)\.getBoundingClientRect\(\)/u,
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
  assert.match(profileFlow, /agentProfileToolsDetails\?\.hasAttribute\('data-static-group'\)/u);
  assert.match(profileFlow, /const openWebUiImportClosed = await waitFor\(\(\) => !agentProfileImportDialog\?\.open\)/u);
  assert.match(profileFlow, /openWebUiImportFocusDiagnostics/u,
    '取込dialog close後のfocus先とtrigger到達状態を安全な分類で残してください');
  assert.match(profileFlow, /localeSettingsPanel\.hidden\) document\.querySelector\('#settings-close'\)\.click\(\)[\s\S]{0,500}await waitFor\(\(\) => localeSettingsPanel\.hidden && !document\.querySelector\('#conversation-panel'\)\.hidden\)/u,
    '会話画面の一時チャットを設定画面を閉じた可視状態で操作してください');
  assert.match(localeFlow, /const temporaryChatClosed = await waitFor\(\(\) => temporarySessionControls\?\.hidden\)/u);
  assert.match(localeFlow, /temporaryChatFocusDiagnostics/u,
    '一時セッション終了と起点focusを分け、focus先・表示状態を診断してください');
  assert.match(localeFlow, /const localeTextComparisonClosed = await waitFor\(\(\) => !localeTextComparisonDialog\?\.open\)/u);
  assert.match(localeFlow, /localeTextComparisonFocusDiagnostics/u,
    '英語localeでの文章比較適用後にcomposer focusと表示状態を記録してください');
  assert.match(localeFlow, /const localeTextComparisonCancelClosed = await waitFor\(\(\) => !localeTextComparisonDialog\?\.open\)/u);
  assert.match(localeFlow, /localeTextComparisonCancelFocusDiagnostics/u,
    '文章比較の取消後にfocus先と起点の到達状態を記録してください');
  assert.match(localeFlow, /inspectProjectCreateValidation\.toString\(\)/u);
  const projectSmoke = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-project-accordion.js'), 'utf8');
  assert.match(projectSmoke, /invalidProjectCreateRejected[\s\S]{0,320}cancel\.click\(\)[\s\S]{0,500}projectCreateDialogClosed/u,
    '必須項目拒否を検証した後は作成dialogを利用者のcancel操作で閉じてから別dialogへ進んでください');
  assert.match(localeFlow, /duplicateProfileRemovedWithoutChanges[\s\S]{0,500}await closeLocaleSettings\(\)[\s\S]{0,120}const englishProfileProjectRow/u,
    '作業プロフィールのSession選択前に設定画面を閉じてください');
  assert.match(localeFlow, /englishSessionProfileMenuOperations[\s\S]{0,1000}const sidebar/u,
    'Project sidebarの配置確認より前に英語プロフィール操作を閉じてください');
  assert.match(localeFlow, /projectCreateDialogClosed[\s\S]{0,300}if \(localeSettingsPanel\.hidden\) localeSettingsToggle\.click\(\)/u,
    '作業プロフィール管理前に設定画面を表示状態へ戻してください');
});

test('英語localeのProjectとSessionメニューからプロフィール選択を保存して復元する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /englishProjectProfileMenuOperations/u,
    '英語localeのProjectプロフィール操作もGUI smoke証跡へ含めてください');
  assert.match(localeFlow, /expectedUiText\['gui_project_default_working_profile'\]/u);
  assert.match(localeFlow, /expectedUiText\['gui_default_work_profile_for_this_project'\]/u);
  assert.match(localeFlow, /expectedUiText\['gui_use_the_user_default'\]/u);
  assert.match(localeFlow, /expectedUiText\['gui_save_default'\]/u);
  assert.match(localeFlow, /getSettings\(smokeProjectName\)[\s\S]{0,180}localeCardCandidateId/u,
    'Project default profile IDが保存されたことを確認してください');
  assert.match(localeFlow, /englishProjectProfileRestoredThroughMenu/u,
    'Project default profileを英語メニューから利用者の既定へ戻してください');
  assert.match(localeFlow, /englishSessionProfileMenuOperations/u,
    '英語localeのSessionプロフィール操作をGUI smoke証跡へ含めてください');
  assert.match(localeFlow, /data-session-submenu-trigger="agent-profile"/u,
    'Session操作menuからプロフィールsubmenuを開いてください');
  assert.match(localeFlow, /let englishProfileSubmenuWasShown = false[\s\S]{0,1000}englishProfileSubmenuWasShown \|\|= englishProfileSubmenu\?\.matches\(':popover-open'\) === true/u,
    '保存後のpopover自動閉鎖に依存せず、操作中にsubmenuが表示されたことを記録してください');
  assert.match(localeFlow, /const englishProfileMenuStatus = englishProfileSubmenu\?\.querySelector\('\[role="status"\]'\)[\s\S]{0,300}englishProfileMenuStatus\?\.textContent[\s\S]{0,120}expectedUiText\['gui_working_profile_selection_saved_for_this_session'\]/u,
    'Session作業プロフィールの保存結果は、実際に状態文を出すsubmenu内のstatus要素で確認してください');
  assert.match(localeFlow, /expectedUiText\['gui_select_a_working_profile'\]/u);
  assert.match(localeFlow, /expectedUiText\['gui_use_project_or_user_default'\]/u);
  assert.match(localeFlow, /getSessionSelection\([^)]*\)[\s\S]{0,300}localeCardCandidateId/u,
    '選択したプロフィールIDが対象Sessionへ永続化されたことを確認してください');
  assert.match(localeFlow, /localeProfileSelectionRestored/u,
    'synthetic Sessionのプロフィール選択を継承状態へ戻してください');
  assert.match(localeFlow, /Object\.values\(englishProjectProfileMenuOperations\)\.every\(Boolean\)[\s\S]{0,120}Object\.values\(englishSessionProfileMenuOperations\)\.every\(Boolean\)/u,
    '英語locale smoke全体の受け入れ条件へSessionプロフィール経路を加えてください');
});

test('表示とセッション操作の保存通知は翻訳定義を参照する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  for (const key of ['gui_display_settings_saved', 'gui_session_state_saved',
    'gui_session_priority_saved_text', 'gui_compare_text_ready']) {
    assert.ok(main.includes('${JSON.stringify(uiMessages.' + key + ')}'), key);
  }
});

test('英語localeの表示設定を実操作し保存後に読み戻して初期値へ戻す', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const audit = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-operation-audit.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /guiDisplaySettingsLabelsEnglish/u,
    '表示設定ラベルの英語表示を画面上で確認してください');
  assert.match(localeFlow, /const originalGuiDisplaySettings = await window\.ataraxia\.guiTheme\.getDisplaySettings\(\)/u);
  assert.match(localeFlow, /installGuiSmokeOperationAudit\.toString\(\)/u);
  assert.match(audit, /__ataraxiaGuiSmokeSetValue\s*=\s*\(selector,\s*value\)/u);
  assert.match(audit, /__ataraxiaGuiSmokeSetChecked\s*=\s*\(selector,\s*checked\)/u);
  assert.match(localeFlow, /inspectDisplaySettings\.toString\(\)\}\)\(changedGuiDisplaySettings\)[\s\S]{0,250}displaySettingsPersistedByReadback/u,
    '共有検査で表示設定を操作し、GUI APIから保存値を読み戻してください');
  assert.match(localeFlow, /inspectDisplaySettings\.toString\(\)\}\)\(originalGuiDisplaySettings\)[\s\S]{0,250}displaySettingsRestored/u,
    '共有検査で元の表示設定を復元してください');
  assert.match(localeFlow, /guiDisplaySettingsLabelsEnglish[\s\S]{0,120}displaySettingsPersistedByReadback[\s\S]{0,100}displaySettingsRestored/u,
    '検証後は元の全設定値へ戻し、locale表示とあわせて結果へ含めてください');
  assert.match(localeFlow, /displaySettingsPersistedByReadback[\s\S]{0,140}displaySettingsRestored/u);
  assert.match(localeFlow, /displaySettingsRenderedAfterSave/u, '保存後の会話本文の実描画を確認してください');
  assert.match(localeFlow, /displaySettingsRenderedAfterRestore/u, '復元後の会話本文の実描画を確認してください');
  assert.match(localeFlow, /renderedTextFontSize\s*=\s*getComputedStyle\(probeText\)\.fontSize/u,
    '会話リストの指定値に加え実際の本文の文字サイズを測定してください');
  assert.match(localeFlow, /renderedTextWidth\s*=\s*probeText\.getBoundingClientRect\(\)\.width/u,
    '会話本文が実際に描画される幅を測定してください');
  assert.match(localeFlow, /getComputedStyle\(localeSettingsTab\)\.transitionDuration/u,
    '動きを減らす設定は実コントロールの遷移時間でも確認してください');
  assert.match(localeFlow, /renderConversationEntries\(\{/u,
    '自動追従は実際の会話描画処理で確認してください');
  assert.match(localeFlow, /scrollProbe\.scrollTop/u, '実スクロール位置を確認してください');
  assert.match(localeFlow, /\[data-workflow-role\] \.conversation-generation-duration/u,
    'ロールの経過時間は現在の時間表示要素で照合してください');
  assert.match(localeFlow, /renderedTimestampsMatch/u, '会話とロールの時刻は実DOMで照合してください');
  assert.match(localeFlow, /&& guiDisplaySettingsLabelsEnglish && displaySettingsPersistedByReadback && displaySettingsRestored/u,
    '英語locale smoke全体の合格条件に表示設定操作を含めてください');
  assert.match(localeFlow, /localeOperations: \{[^}]*guiDisplaySettingsLabelsEnglish[^}]*displaySettingsPersistedByReadback[^}]*displaySettingsRestored/u,
    '表示設定操作の受け入れ結果を英語locale smokeへ記録してください');
});

test('モデル数値欄のstepUpとstepDownは上下限とstepを実コントロールで守る', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /modelParameterStepOperations/u,
    'モデル数値欄の各step操作結果を英語GUI smokeへ記録してください');
  assert.match(localeFlow, /field\.stepDown\(\)[\s\S]{0,300}field\.stepUp\(\)/u,
    '実HTMLInputElementの下限・増分stepを操作してください');
  assert.match(localeFlow, /field\.stepUp\(\)[\s\S]{0,300}field\.stepDown\(\)/u,
    '実HTMLInputElementの上限・減分stepを操作してください');
  assert.match(localeFlow, /field\.min[\s\S]{0,180}field\.max[\s\S]{0,180}field\.step/u,
    '各コントロールのmin・max・stepを個別に検証してください');
  assert.match(localeFlow, /modelParameterStepOperations\.every\(\(operation\) => operation\.passed\)/u,
    '全数値欄の境界・step操作が成功したときだけlocale smokeを通してください');
  assert.match(localeFlow, /originalValue[\s\S]{0,1400}window\.__ataraxiaGuiSmokeSetValue\(field,\s*originalValue\)/u,
    'モデルパラメータの入力値を操作前へ復元してください');
});

test('英語locale renderer reload後の実操作も独立した操作台帳へ記録する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const audit = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-operation-audit.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /installGuiSmokeOperationAudit\.toString\(\)/u);
  assert.match(audit, /const elements\s*=\s*new Set\(\)/u,
    '再読み込み後の英語renderer上で実DOM操作要素を採取してください');
  assert.match(audit, /for\s*\(const element of document\.querySelectorAll\(selector\)\)\s*rememberElement\(element\)/u,
    '初期DOMを安定ID採取の共通経路へ登録してください');
  assert.match(audit, /document\.addEventListener\(type,\s*\(event\)\s*=>/u,
    '英語rendererのclick/input/changeを実イベントから記録してください');
  assert.match(localeFlow, /const operationCoverage\s*=\s*localeOperationCoverage\(\)/u,
    '英語locale smoke結果に同rendererの操作台帳を保存してください');
  assert.match(localeFlow, /operationCoverage,\s*localeOperations:/u);
  assert.match(audit, /'summary:'\s*\+\s*\(element\.closest\('details'\)\?\.id\s*\|\|\s*'unidentified'\)/u,
    '匿名summaryは親detailsの安定IDで特定してください');
  assert.doesNotMatch(localeFlow, /getAttribute\('aria-label'\)\s*\|\|\s*\(element\.tagName/u,
    'アクセシブル名やSession由来文字列を操作台帳の識別子へ複製しないでください');
});

test('英語locale画面で表示中の操作要素を実操作し未操作を受け入れない', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const localeFlow = main.slice(main.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(localeFlow, /skipNavigationLink\?\.click\(\)/u);
  assert.match(localeFlow, /inspectModalTooltip\.toString\(\)/u, '共有検査でショートカットをモーダル表示してください');
  assert.match(localeFlow, /inspectSessionSearchTooltip\.toString\(\)/u,
    '検索構文のtooltipを共有のpointer操作検査で表示してください');
  assert.match(localeFlow, /searchSyntaxTooltipText[\s\S]{0,260}localizedSmokeText\.searchSyntax[\s\S]{0,180}!\/\[ぁ-んァ-ン一-龯\]/u,
    'English locale画面のTooltip本文が翻訳され日本語を残さないことを確認してください');
  for (const sectionId of ['web-search-open', 'media-tools-open']) {
    assert.ok(localeFlow.includes(`document.querySelector('#${sectionId}')`), `${sectionId}を英語画面で確認してください`);
  }
  assert.match(localeFlow, /inspectRecentSessionsDisclosure\.toString\(\)/u,
    '最近のセッションを共有検査で英語画面でも操作してください');
  assert.ok(localeFlow.includes("document.querySelectorAll('[data-session-side-chat]')"),
    '英語画面で対象セッションのサイドチャット操作を確認してください');
  for (const selector of ['#project-create-open', '#project-create-button', '#agent-profile-manage-open', '#agent-profile-import-openwebui',
    '#temporary-chat-open', '#conversation-attachment-pick']) {
    assert.ok(localeFlow.includes(`document.querySelector('${selector}')`), `${selector}を英語画面で操作してください`);
  }
  assert.ok(localeFlow.includes('inspectEmojiPickerOperations.toString()')
    && localeFlow.includes('Faces and emotion|Hands and actions|Symbols and status|Nature|Food and drink|Tools and work')
    && localeFlow.includes('const localeRequestCount =')
    && localeFlow.includes('length === localeRequestCount')
    && localeFlow.includes('localeEmojiTextInserted') && localeFlow.includes('localeEmojiCaretRestored')
    && localeFlow.includes('emptyConversationAllowed')
    && localeFlow.includes('emptyConversationCompleted')
    && localeFlow.includes("document.querySelector('#prompt-inspection-open')")
    && localeFlow.includes('localeInspectionOpen.click()')
    && localeFlow.includes('localeComposer.checkValidity()'),
  '英語表示で絵文字選択と空の依頼を送信できる状態を確認してください');
  assert.ok(localeFlow.includes("const sideChatSessionSelect = [...document.querySelectorAll('#project-list [data-session-select]')]"),
    'Side chatの開始前に英語Rendererで対象Sessionを実際に選択してください');
  assert.ok(localeFlow.includes('const sideChatSessionId = sideChatSessionSelect?.dataset.sessionId;')
    && localeFlow.includes('element.dataset.sessionId === sideChatSessionId'),
  '選択後のDOM再描画を越えて同じSessionの選択状態を確認してください');
  assert.ok(localeFlow.indexOf('await waitFor(() => [...document.querySelectorAll(\'#project-list [data-session-select]\')]')
    < localeFlow.indexOf("const sideChatOpenButton = [...document.querySelectorAll('[data-session-side-chat]')]"),
  'Side chat disclosureはSession選択による再描画後に開いてください');
  assert.ok(localeFlow.includes("sideChatRow?.querySelector('[data-session-actions-trigger]')?.click()")
    && localeFlow.includes('sideChatOpenButton?.click()'),
  '保存済み会話の読込が完了しサイドチャットが有効になるまで待ってください');
  assert.match(localeFlow, /unverifiedVisibleEnabledControlCount\s*===\s*0/u,
    '英語locale rendererの表示・有効要素に操作または状態確認を残してください');
  assert.ok(localeFlow.includes('failedChecks: [...new Set(failedChecks)]')
    && localeFlow.includes('unoperatedVisibleEnabledIds:'),
  '英語locale GUI失敗時は合成値の詳細を省き、失敗条件と操作漏れだけを診断出力してください');
  assert.match(localeFlow, /reference-locale-smoke\.md/u,
    '別Rendererのworkspace添付確認で同一合成Sessionの先行ファイルと衝突しないでください');
});
test('英語GUI smokeは別プロジェクトのセッション作成と元プロジェクトへの切替を保存状態まで確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const projectDeletionResult =');
  const end = main.indexOf('const projectDeletionCompletion =', start);
  assert.ok(start >= 0 && end > start);
  const flow = main.slice(start, end);
  for (const marker of ['[data-create-session]', 'siblingSessionSelected', 'targetSessionReselected',
    'projectSessionOwnershipVerified', '#selected-session', 'window.ataraxia.sessions.list']) {
    assert.ok(flow.includes(marker), `${marker} を実操作の証拠に含める`);
  }
  assert.match(main, /projectSwitchPreservesSessionOwnership: projectDeletionResult\.projectSessionOwnershipVerified/u);
});

test('英語GUI smokeは全設定タブの表示名と選択先を実画面で確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /settingsTabLabelsVerified/u);
  assert.match(main, /tab\.getAttribute\('aria-controls'\)/u);
  assert.match(main, /tab\.click\(\)/u);
  assert.match(main, /&& settingsTabLabelsVerified/u);
});
