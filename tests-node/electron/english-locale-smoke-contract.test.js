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
  assert.match(main, /No matching sessions\./u);
  assert.match(main, /searchBusyWhilePending[\s\S]{0,220}searchIdleAfterCompletion[\s\S]{0,300}searchClearSettled/u,
    'English locale smokeで検索busy表示、完了、query解除の最終状態を確認してください');
  assert.match(main, /scrollWidth:\s*document\.documentElement\.scrollWidth/u);
  assert.match(main, /bounds\.document\.scrollWidth\s*<=\s*bounds\.document\.clientWidth/u);
  assert.match(main, /matchedProjectCount\s*===\s*expectedProjectCount/u);
  assert.match(main, /accessibleNames\.sessionStatus\s*===\s*currentSessionTitle\s*\+\s*' status'/u);
  assert.match(main, /accessibleNames\.workflow\s*===\s*'Enable the Core workflow for '\s*\+\s*projectName/u);
  assert.match(main, /sessionActionsAccessibleName\s*=\s*currentSessionDetails\?\.querySelector\(':scope > summary'\)/u);
  assert.match(main, /accessibleNames\.sessionActions\s*===\s*'More actions for '\s*\+\s*currentSessionTitle/u);
  assert.match(main, /accessibleNames\.archivedSessions\s*===\s*projectName\s*\+\s*' archived sessions'/u);
  assert.ok(main.includes("!/[ぁ-んァ-ン一-龯]/u.test(accessibleNames.session)"));
  assert.match(main, /classificationChoices\.status/u);
  assert.match(main, /statusControl\.value\s*=\s*'in_progress'[\s\S]{0,180}statusControl\.dispatchEvent\(new Event\('change'/u,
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
  assert.ok(main.includes("const currentSessionSelect = [...document.querySelectorAll('[data-session-select]')]")
    && main.includes('element.dataset.sessionId === sessionSelect.dataset.sessionId'),
    'タグ保存によるSession行の再描画後は同じSession IDの現行DOMを取り直してください');
  assert.match(main, /priorityControl\.value\s*=\s*'high'[\s\S]{0,180}priorityControl\.dispatchEvent\(new Event\('change'/u,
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
  assert.match(main, /localeProfileHost\.value\s*=\s*'example\.com'[\s\S]{0,220}Could not save the connection profile\. Check the loopback host, API path, tokenizer contract, and media capabilities\./u,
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
  assert.match(main, /let exportMenuElement = document\.querySelector\('\.session-export-menu\[open\]'\);\s*if \(!exportMenuElement\)\s*\{[\s\S]{0,260}closedExportMenu\?\.querySelector\('summary'\)\?\.click\(\)/u,
    '実際に開いたエクスポートメニューの配置を計測してください');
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
