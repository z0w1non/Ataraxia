import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Project操作は常設アイコンからレイアウト外Popoverを開き、会話取込とQuick Request管理を含む', async () => {
  const [ui, css] = await Promise.all([read('../../src/electron/project-ui.js'), read('../../src/electron/styles.css')]);
  assert.ok(/projectActionsMenu\.setAttribute\('popover',\s*'auto'\)/u.test(ui), 'Project menuをPopoverにしてください');
  assert.ok(/projectActionsTrigger\.dataset\.icon\s*=\s*'more'/u.test(ui), '常設menuアイコンを使ってください');
  assert.ok(/projectActionsTrigger\.dataset\.tooltip\s*=\s*translate\('プロジェクトの操作'\)/u.test(ui), 'アイコンに補足を付けてください');
  assert.ok(!/projectActionsSummary\.textContent\s*=\s*translate\('その他の操作'\)/u.test(ui), '可視ラベルを残さないでください');
  assert.ok(/projectActionsMenu\.append\([\s\S]{0,1200}importConversationButton[\s\S]{0,900}quickRequestManageButton/u.test(ui), '会話取込とQuick Requestをmenuへ置いてください');
  assert.ok(/\.project-context-menu\[popover\][\s\S]{0,1000}position:\s*fixed/su.test(css), 'Popoverを通常配置から分離してください');
  assert.ok(/projectActionsMenu\.addEventListener\('toggle',[\s\S]{0,180}projectActionsTrigger\.setAttribute\('aria-expanded'/u.test(ui), 'menuの開閉状態をアイコンへ反映してください');
});

test('Quick Request編集はmenu内のボタンからdialogとして開き、Expanderを使わない', async () => {
  const ui = await read('../../src/electron/project-ui.js');
  assert.ok(/createQuickRequestManager\(projectName,\s*openButton,\s*returnFocus\)/u.test(ui), '管理dialogを起動buttonへ関連付けてください');
  assert.ok(/document\.createElement\('dialog'\)[\s\S]{0,160}quick-request-manager/u.test(ui), 'Quick Request管理をdialogにしてください');
  assert.ok(/dialog\.id = `quick-request-manager-\$\{projectName\}`/u.test(ui), '管理dialogをアクセシビリティ監査で識別してください');
  assert.ok(!/document\.createElement\('details'\)[\s\S]{0,100}quick-request-manager/u.test(ui), 'Quick RequestにExpanderを使わないでください');
  assert.ok(/quickRequestManageButton\.textContent\s*=\s*translate\('クイックリクエストを管理'\)/u.test(ui), '明示的な管理buttonを設けてください');
  assert.ok(/openButton\?\.addEventListener\('click',[\s\S]{0,180}dialog\.showModal\(\)/u.test(ui), '管理buttonからmodalを開いてください');
});

test('プロフィール候補と継承条件を説明し、プロジェクト設定をセッション一覧より下へ置く', async () => {
  const ui = await read('../../src/electron/project-ui.js');
  assert.ok(/プロンプトに追加する作業上の指示[\s\S]{0,80}プロフィール管理で追加・取り込み済み/u.test(ui), '候補条件とプロフィールの内容を説明してください');
  assert.ok(/sessionsSection\.append\(sessionList,\s*archivedSessions,\s*projectProfileDetails\)/u.test(ui), 'Project既定をSession項目より下へ移動してください');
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
  assert.ok(/\.project-sessions button\[data-session-select\]\s*\{[^}]*justify-self:\s*stretch;[^}]*width:\s*100%/su.test(css), 'Session名buttonを行方向へ伸長してください');
  assert.ok(/\.emoji-picker-options button\s*\{[^}]*display:\s*grid;[^}]*padding:\s*0;[^}]*place-items:\s*center/su.test(css), '絵文字を矩形中央に揃えてください');
});

test('Projectのrenameはdetailsや行内フォームではなくdialogで完結する', async () => {
  const ui = await read('../../src/electron/project-ui.js');
  assert.ok(/const renameDialog = document\.createElement\('dialog'\)/u.test(ui), '名前変更dialogを生成してください');
  assert.ok(/renameDialog\.id = `project-rename-dialog-\$\{name\}`/u.test(ui), 'smoke・アクセシビリティ監査用にdialogを識別してください');
  assert.ok(/renameButton\.addEventListener\('click',[\s\S]{0,180}renameDialog\.showModal\(\)/u.test(ui), 'menu項目からmodalを開いてください');
  assert.ok(/renameDialog\.append\(renameTitle,\s*renameForm\)/u.test(ui), '入力フォームをdialogに帰属させてください');
  assert.doesNotMatch(ui, /item\.append\([^;]*renameForm/u, '名前変更フォームをProject行へ折りたたみ配置しないでください');
  assert.match(ui, /renameCancel\.addEventListener\('click',[\s\S]{0,100}renameDialog\.close/u);
});

test('GUI smokeのProject renameはdialogを開閉してから保存する', async () => {
  const main = await read('../../src/electron/main.js');
  const start = main.indexOf('const renameResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf("reportGuiSmokeStage('Project名称変更')", start);
  const flow = main.slice(start, end);
  assert.match(flow, /const renameDialog = row\.querySelector\('\.project-rename-dialog'\)/u);
  assert.match(flow, /renameButton\.click\(\)[\s\S]{0,400}renameDialog\?\.open/u);
  assert.match(flow, /renameCancel\?\.click\(\)[\s\S]{0,240}!renameDialog\.open/u);
  assert.doesNotMatch(flow, /form\.hidden/u, 'dialogの状態はhiddenではなくopenで検査してください');
});

test('プロジェクトmenu内の操作は枠線なしで中央揃えし、アイコンを読みやすい大きさにする', async () => {
  const css = await read('../../src/electron/styles.css');
  assert.match(css, /\.project-context-menu\[popover\] > button,\s*\.project-context-menu\[popover\] \.context-submenu-items > button,\s*\.project-context-menu\[popover\] \.session-menu-group > button,\s*\.project-context-menu\[popover\] \.session-flag-actions > button\s*\{[^}]*align-items:\s*center;[^}]*border:\s*0/su);
  assert.match(css, /\.project-context-menu button\[data-icon\]::before\s*\{[^}]*height:\s*1\.35rem;[^}]*width:\s*1\.35rem/su);
  assert.doesNotMatch(css, /\.project-context-menu[^\{]*details|\.project-context-menu[^\{]*summary/u,
    'menu階層にdisclosureを使わないでください');
});

test('Projectコンテキストメニューの操作は意味に合う左側SVGアイコンを持つ', async () => {
  const renderer = await read('../../src/electron/project-ui.js');
  for (const [control, icon] of [
    ['deleteProjectButton', 'trash'], ['renameButton', 'rename-project'], ['createSessionButton', 'new-session'],
    ['importConversationButton', 'import'], ['importPromptPresetsButton', 'import'],
    ['promptVersionsButton', 'side-chat'], ['importMstyButton', 'import'],
    ['editKnowledgeNotesButton', 'dialog-text'], ['importKnowledgeNotesButton', 'import'],
    ['quickRequestManageButton', 'session-prompt-button'],
  ]) {
    assert.match(renderer, new RegExp(`${control}\\.dataset\\.icon\\s*=\\s*'${icon}'`, 'u'), `${control}に${icon}アイコンを付与してください`);
  }
  assert.match(await read('../../src/electron/styles.css'), /project-context-menu button\[data-icon="session-prompt-button"\]::before[^}]*session-prompt-button\.svg/su);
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
  assert.match(main, /submit\.getAttribute\('aria-label'\)\s*===\s*'順番待ちに追加'/u,
    'Queue状態のsmokeは可視文字ではなくaccessible nameで確認してください');
  assert.doesNotMatch(main, /submit\.textContent\s*===\s*'順番待ちに追加'/u,
    'smokeからQueue操作名を可視ラベルへ依存させないでください');
});
