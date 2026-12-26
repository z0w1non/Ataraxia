import test from 'node:test';
import { projectMenuGroups } from '../../src/electron/react-project-menu.js';
import { inspectProjectRename } from '../../src/electron/gui-smoke-project-accordion.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { formatUiTranslation, localeData } from './renderer-test-localization.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('合成改名の再試行は未変更の対象と一時的なrename失敗に限定する', () => {
  const source = inspectProjectRename.toString();
  assert.match(source, /\['EPERM', 'EBUSY'\]\.includes\(code\)/u);
  assert.match(source, /names\.includes\(name\) && !names\.includes\(target\)/u);
  assert.match(source, /operation === 'rename'/u);
  assert.match(source, /attempt < 3/u);
});

test('改名GUI検証は保存された既定プロジェクト参照を照合する', async () => {
  const main = await read('../../src/electron/main.js');
  assert.match(main, /projectDefaultReferenceUpdated:/u);
  assert.match(main, /renameProjectReference: \(oldName, newName\) => configurationSettings\.renameProjectReference/u);
  assert.match(main, /persistedProjectReference === renamedSmokeName/u);
});

async function runProjectRename({ renameFails = false, listFails = false, compensationFails = false } = {}) {
  const source = await read('../../src/electron/project-ui.js');
  const handler = source.match(/    renameForm\.addEventListener\('submit', async \(event\) => \{[\s\S]*?\n    \}\);/u)?.[0];
  const refresh = source.match(/async function refreshProjects\(\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(handler && refresh, '実際の名前変更と一覧更新を検証する');
  const calls = [];
  let submit;
  const sandbox = {
    renameForm: { reportValidity: () => true, addEventListener: (_, callback) => { submit = callback; } },
    renameSubmit: {}, renameCancel: {}, renameInput: { value: 'Beta' },
    renameDialog: { close: (value) => calls.push(['close', value]) }, name: 'Alpha',
    selectedSession: { projectName: 'Alpha', id: 's1' }, sessionSelectionRevision: 0,
    sessionHistoryLoader: { isLoading: () => false, cancel: () => calls.push(['cancel']) },
    window: { ataraxia: { projects: {
      rename: async (oldName, newName) => { calls.push(['rename', oldName, newName]); if (compensationFails) throw Error('PROJECT_RENAME_COMPENSATION_FAILED'); if (renameFails) throw Error('rename'); return { name: newName }; },
      list: async () => { if (listFails) throw Error('list'); return ['Beta']; },
    } } },
    projectListRefreshRevision: 0, projectStatus: { textContent: '' }, translate: (value) => value, formatUiTranslation, localeData,
    reportProjectOperationFailure(message) { sandbox.projectFailure = message; },
    renderProjects: async () => {}, getProjectRows: () => [],
  };
  vm.runInNewContext(`${refresh}\n${handler}`, sandbox);
  await submit({ preventDefault() {} });
  return { sandbox, calls };
}

test('プロジェクト名変更後の一覧取得失敗を成功表示で上書きしない', async () => {
  const { sandbox, calls } = await runProjectRename({ listFails: true });
  assert.equal(sandbox.selectedSession.projectName, 'Beta');
  assert.deepEqual(calls, [['rename', 'Alpha', 'Beta'], ['cancel'], ['close', 'renamed']]);
  assert.equal(sandbox.projectFailure, 'プロジェクト一覧を読み込めませんでした。');
});

test('プロジェクト名変更失敗時は選択とダイアログを保持する', async () => {
  const { sandbox, calls } = await runProjectRename({ renameFails: true });
  assert.equal(sandbox.selectedSession.projectName, 'Alpha');
  assert.deepEqual(calls, [['rename', 'Alpha', 'Beta']]);
  assert.equal(sandbox.projectFailure, 'プロジェクト名を変更できませんでした。名前と保存先を確認してください。');
});

test('改名補償の失敗は保存先の確認が必要な状態として表示する', async () => {
  const { sandbox, calls } = await runProjectRename({ compensationFails: true });
  assert.equal(sandbox.selectedSession.projectName, 'Alpha');
  assert.deepEqual(calls, [['rename', 'Alpha', 'Beta']]);
  assert.equal(sandbox.projectFailure, '設定の保存とプロジェクト名の復元に失敗しました。プロジェクトの保存先を確認してください。');
});

test('プロジェクト名変更と一覧更新の成功後にだけ成功を表示する', async () => {
  const { sandbox, calls } = await runProjectRename();
  assert.equal(sandbox.selectedSession.projectName, 'Beta');
  assert.deepEqual(calls, [['rename', 'Alpha', 'Beta'], ['cancel'], ['close', 'renamed']]);
  assert.equal(sandbox.projectStatus.textContent, localeData.targetLocale.gui_project_rename_completed);
});

test('Project操作は常設アイコンからレイアウト外Popoverを開き、会話取込とQuick Request管理を含む', async () => {
  const [ui, css] = await Promise.all([read('../../src/electron/project-ui.js'), read('../../src/electron/styles.css')]);
  const header = await read('../../src/electron/react-project-menu.js');
  assert.match(header, /popover: 'auto'/u);
  assert.match(header, /icon: 'more'/u);
  assert.match(header, /tooltip: moreLabel/u);
  assert.match(ui, /moreLabel: translate\('プロジェクトの操作'\)/u);
  assert.ok(!/projectActionsSummary\.textContent\s*=\s*translate\('その他の操作'\)/u.test(ui), '可視ラベルを残さないでください');
  assert.deepEqual(projectMenuGroups(String)[1].map((action) => action.id), ['archived', 'import']);
  assert.ok(projectMenuGroups(String).flat().some((action) => action.id === 'quick'));
  assert.ok(/\.project-context-menu\[popover\][\s\S]{0,1000}position:\s*fixed/su.test(css), 'Popoverを通常配置から分離してください');
  assert.ok(/projectActionsMenu\.addEventListener\('toggle',[\s\S]{0,180}projectActionsTrigger\.setAttribute\('aria-expanded'/u.test(ui), 'menuの開閉状態をアイコンへ反映してください');
});

test('Quick Request編集はmenu内のボタンからdialogとして開き、Expanderを使わない', async () => {
  const ui = await read('../../src/electron/project-ui.js');
  assert.ok(/createQuickRequestManager\(projectName,\s*openButton,\s*returnFocus\)/u.test(ui), '管理dialogを起動buttonへ関連付けてください');
  assert.ok(/createUiDialog\(document\)[\s\S]{0,160}quick-request-manager/u.test(ui), 'Quick Request管理をdialogにしてください');
  assert.ok(/dialog\.id = `quick-request-manager-\$\{projectName\}`/u.test(ui), '管理dialogをアクセシビリティ監査で識別してください');
  assert.match(ui, /dialog\.classList\.add\('quick-request-manager'\)/u,
    '管理dialogの共有ui-dialog classを保持して固有classを追加してください');
  assert.match(ui, /renameDialog\.classList\.add\('project-rename-dialog'\)/u,
    'rename dialogの共有ui-dialog classを上書きしないでください');
  assert.ok(!/document\.createElement\('details'\)[\s\S]{0,100}quick-request-manager/u.test(ui), 'Quick RequestにExpanderを使わないでください');
  assert.equal(projectMenuGroups(String).flat().find((action) => action.id === 'quick').label, 'クイックリクエストを管理');
  assert.ok(/openButton\?\.addEventListener\('click',[\s\S]{0,180}dialog\.showModal\(\)/u.test(ui), '管理buttonからmodalを開いてください');
  assert.ok(/dialogLayer\.append\(dialog\)/u.test(ui), 'Quick Request dialogを共有dialog layer直下に配置してください');
});

test('プロジェクト行から開くdialogは全て共有dialog layer直下に配置する', async () => {
  const ui = await read('../../src/electron/project-ui.js');
  for (const name of ['renameDialog', 'archivedSessionsDialog']) {
    assert.ok(new RegExp(`dialogLayer\\.append\\(${name}\\)`, 'u').test(ui), `${name}を共有dialog layerへ移してください`);
    assert.ok(!new RegExp(`item\\.append\\([\\s\\S]{0,160}${name}`, 'u').test(ui), `${name}をproject item内へ配置しないでください`);
  }
});

test('プロジェクト既定プロフィールは操作メニューからdialogで開き、一覧へ常設しない', async () => {
  const ui = await read('../../src/electron/project-ui.js');
  assert.ok(/プロンプトに追加する作業上の指示[\s\S]{0,80}プロフィール管理で追加・取り込み済み/u.test(ui), '候補条件とプロフィールの内容を説明してください');
  const actions = projectMenuGroups(String).flat().map((action) => action.id);
  assert.ok(actions.indexOf('profile') >= 0 && actions.indexOf('profile') < actions.indexOf('delete'));
  assert.ok(/dialogLayer\.append\(projectProfileDialog\)/u.test(ui), 'プロフィール選択UIを画面外の共通dialog layerに置いてください');
  assert.ok(/sessionsSection\.append\(sessionList\)/u.test(ui), 'Project配下にはSession一覧だけを置いてください');
  assert.ok(!/sessionsSection\.append\(sessionList,\s*projectProfileDetails\)/u.test(ui), 'プロフィール設定をProject一覧へ常設しないでください');
  assert.ok(/projectProfileDialog\.showModal\(\)/u.test(ui), 'コンテキストメニュー操作でプロフィールdialogを開いてください');
});

test('閉じたプロジェクトプロフィールdialogは固有display指定があっても画面へ描画しない', async () => {
  const css = await read('../../src/electron/styles.css');
  const ui = await read('../../src/electron/project-ui.js');
  assert.match(css, /dialog\.ui-dialog:not\(\[open\]\)\s*\{[^}]*display:\s*none\s*;/u,
    '共有dialog規則でclosed状態を明示的に非表示にしてください');
  assert.match(css, /\.project-agent-profile-dialog:not\(\[open\]\)\s*\{[^}]*display:\s*none\s*;/u,
    'プロフィール固有のgrid規則より優先されるclosed状態を指定してください');
  assert.match(css, /\.project-agent-profile-dialog\s*\{[^}]*display:\s*grid/su,
    '開いたプロフィールdialogは固有のgrid layoutを維持してください');
  assert.ok(/projectProfileDialog\.classList\.add\('project-agent-profile-dialog'\)[\s\S]{0,140}projectProfileDialog\.hidden\s*=\s*true/u.test(ui),
    'プロフィールdialogはDOMへ追加する前からhiddenにしてください');
  assert.ok(/if \(!projectProfileDialog\.isConnected \|\| projectProfileDialog\.open\) return;\s*projectProfileDialog\.hidden\s*=\s*false;\s*projectProfileDialog\.showModal\(\)/u.test(ui),
    'メニュー操作時だけhiddenを解除してmodalを開いてください');
  assert.ok(/projectProfileDialog\.addEventListener\('close',[\s\S]{0,160}projectProfileDialog\.hidden\s*=\s*true/u.test(ui),
    '閉じた直後にプロフィールdialogを再びhiddenにしてください');
});

test('ツールチップはpointerover位置に固定し、入力開始後のtextareaから消す', async () => {
  const tooltip = await read('../../src/electron/tooltip-layer.js');
  assert.ok(/function positionAtPoint\(x,\s*y,\s*tooltip\)/u.test(tooltip), '初期pointer位置に表示してください');
  assert.ok(/document\.addEventListener\('input',[\s\S]{0,300}activeTarget\?\.tagName\s*===\s*'TEXTAREA'[\s\S]{0,160}hide\(activeTarget\)/u.test(tooltip), '入力開始でtextareaのtooltipを消してください');
  assert.ok(!/addEventListener\('pointermove'/u.test(tooltip), 'tooltipをマウスに追従させないでください');
});

test('Composer、emoji、Session名の配置を共通規則で明示する', async () => {
  const [html, css] = await Promise.all([read('../../src/electron/index.html'), read('../../src/electron/styles.css')]);
  const submit = html.match(/<button\b(?=[^>]*\bid="conversation-submit")[^>]*>([\s\S]*?)<\/button>/u)?.[0] ?? '';
  assert.match(submit, /aria-label="依頼を送信"[^>]*><\/button>/u);
  assert.ok(!/\b実行\b/u.test(submit), 'submitに実行の文字ラベルを付けないでください');
  assert.ok(/#project-panel \.session-row > :is\([^}]*width:\s*100%/su.test(css), "Session名buttonを行方向へ伸長してください");
  assert.ok(/\.emoji-picker-options button\.ui-button\s*\{[^}]*display:\s*grid;[^}]*padding:\s*0;[^}]*place-items:\s*center/su.test(css), '絵文字を矩形中央に揃えてください');
});

test('Projectのrenameはdetailsや行内フォームではなくdialogで完結する', async () => {
  const ui = await read('../../src/electron/project-ui.js');
  assert.ok(/const renameDialog = createUiDialog\(document\)/u.test(ui), '名前変更dialogを生成してください');
  assert.ok(/renameDialog\.id = `project-rename-dialog-\$\{name\}-\$\{window\.crypto\.randomUUID\(\)\}`/u.test(ui),
    '再描画で同名Projectのdialog IDが重複しないよう一意にしてください');
  assert.ok(/renameButton\.dataset\.renameDialogId = renameDialog\.id/u.test(ui), '操作ボタンから現在のdialogを特定してください');
  const renameButtonHandler = ui.slice(ui.indexOf("renameButton.addEventListener('click'"), ui.indexOf("projectActionsMenu.addEventListener('click'"));
  assert.ok(renameButtonHandler.includes('renameDialog.showModal()'), 'rename dialogを実際の操作ボタン自身から開いてください');
  const showModalIndex = renameButtonHandler.indexOf('renameDialog.showModal()');
  const parentPopoverCloseIndex = renameButtonHandler.indexOf('closeProjectContextMenu(projectActionsMenu)');
  assert.ok(parentPopoverCloseIndex >= 0 && showModalIndex > parentPopoverCloseIndex
    && renameButtonHandler.includes('setTimeout'),
  '親Popoverを閉じた後の次のtaskでmodalを開いてください');
  assert.match(ui, /renderReactElements\(renameDialog, \[reactRuntime\.createElement\(reactRuntime\.ProjectRenameFields/u,
    '入力フォームをdialogに帰属させてください');
  assert.doesNotMatch(ui, /item\.append\([^;]*renameForm/u, '名前変更フォームをProject行へ折りたたみ配置しないでください');
  assert.match(ui, /renameCancel\.addEventListener\('click',[\s\S]{0,100}renameDialog\.close/u);
  assert.match(ui, /for \(const dialog of dialogLayer\.querySelectorAll\([\s\S]{0,240}!dialog\.open\) dialog\.remove\(\)/u,
    '再描画後に閉じたProject dialogを残さないでください');
  const renameSubmit = ui.slice(ui.indexOf("renameForm.addEventListener('submit'"));
  const closeIndex = renameSubmit.indexOf("renameDialog.close('renamed')");
  assert.ok(closeIndex >= 0 && renameSubmit.indexOf('await refreshProjects()') > closeIndex,
    '名前変更成功時に古いmodalを閉じてからProject行を再描画してください');
});

test('GUI smokeのProject renameはdialogを開閉してから保存する', async () => {
  const main = await read('../../src/electron/main.js');
  const start = main.indexOf('const renameResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf("reportGuiSmokeStage('Project名称変更')", start);
  const flow = main.slice(start, end);
  assert.match(flow, /const renameDialog = document\.getElementById\(renameButton\.dataset\.renameDialogId\)/u,
    '再描画後の重複DOM IDを避け、操作ボタンが参照するdialogを取得してください');
  assert.match(flow, /renameClickObserved[\s\S]{0,350}renameDialogCloseObserved[\s\S]{0,250}projectMenuOpenBeforeRename/u,
    'rename action配送とdialog・Popover開閉を判別できる受け入れ証跡を採取してください');
  assert.match(flow, /renameButton\.click\(\)[\s\S]{0,400}renameDialog\?\.open/u);
  assert.match(flow, /renameCancel\?\.click\(\)[\s\S]{0,240}!renameDialog\.open/u);
  assert.doesNotMatch(flow, /form\.hidden/u, 'dialogの状態はhiddenではなくopenで検査してください');
});

test('プロジェクトmenu内の操作は枠線なしで中央揃えし、アイコンを読みやすい大きさにする', async () => {
  const css = await read('../../src/electron/styles.css');
  assert.match(css, /\.project-context-menu\[popover\] > button,\s*\.project-context-menu\[popover\] \.context-submenu-items > button,\s*\.project-context-menu\[popover\] \.session-menu-group > button\s*\{[^}]*align-items:\s*center;[^}]*border:\s*0/su);
  assert.match(css, /:is\(\.project-context-menu, \.conversation-entry-context-menu\) button\[data-icon\]::before\s*\{[^}]*height:\s*1\.35rem;[^}]*width:\s*1\.35rem/su);
  assert.doesNotMatch(css, /\.project-context-menu[^\{]*details|\.project-context-menu[^\{]*summary/u,
    'menu階層にdisclosureを使わないでください');
});

test('Projectコンテキストメニューの操作は意味に合う左側SVGアイコンを持つ', async () => {
  const icons = new Map(projectMenuGroups(String).flat().map((action) => [action.id, action.icon]));
  for (const [control, icon] of [
    ['delete', 'trash'], ['rename', 'rename-project'], ['create', 'new-session'],
    ['import', 'import'], ['import-prompt', 'import'], ['versions', 'side-chat'], ['msty', 'import'],
    ['knowledge', 'dialog-text'], ['import-knowledge', 'import'], ['quick', 'session-prompt-button'],
  ]) {
    assert.equal(icons.get(control), icon, `${control}に${icon}アイコンを付与してください`);
  }
  assert.match(await read('../../src/electron/styles.css'), /:is\(\.project-context-menu, \.conversation-entry-context-menu\) button\[data-icon="session-prompt-button"\]::before[^}]*session-prompt-button\.svg/su);
});

test('Composer実行ボタンはQueue状態を含め可視テキストを一切持たない', async () => {
  const [ui, main] = await Promise.all([read('../../src/electron/project-ui.js'), read('../../src/electron/main.js')]);
  const index = ui.indexOf('function updateRequestQueuePresentation');
  const end = ui.indexOf('\nfunction clearPromptInspection', index);
  const render = ui.slice(index, end);
  assert.match(render, /conversationSubmit\.textContent\s*=\s*''/u, '全状態でbuttonの可視文字を空にしてください');
  assert.match(render, /conversationSubmit\.setAttribute\('aria-label',[\s\S]{0,160}translate\(/u,
    '操作名はアクセシビリティラベルに設定してください');
  assert.doesNotMatch(render, /conversationSubmit\.textContent\s*=\s*[\s\S]{0,120}translate\('実行'\)/u,
    '実行を含む可視ラベル代入を残さないでください');
  assert.match(main, /submit\.getAttribute\('aria-label'\)\s*===\s*\$\{JSON\.stringify\(guiSmokeLiteralMessages\["順番待ちに追加"\]\)\}/u,
    'Queue状態のsmokeは可視文字ではなくaccessible nameで確認してください');
  assert.doesNotMatch(main, /submit\.textContent\s*===\s*'順番待ちに追加'/u,
    'smokeからQueue操作名を可視ラベルへ依存させないでください');
});

test('名称変更スモークは失敗時にダイアログの診断を残す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('renameFailureCategory: renameDialog.querySelector'));
});
