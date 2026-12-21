import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

test('プロジェクトと両セッション一覧は共通の行外観と名前位置を使う', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [css, renderer] = await Promise.all(['styles.css', 'project-ui.js'].map((file) =>
    readFile(path.join(root, 'src/electron', file), 'utf8')));
  assert.match(renderer, /projectRow\.className = 'project-row sidebar-list-row'/u);
  assert.match(renderer, /item\.classList\.add\('session-row', 'sidebar-list-row'\)/u);
  assert.match(renderer, /title\.dataset\.sessionLabel = ''/u);
  assert.match(css, /\.sidebar-list-row\s*\{[^}]*border-radius:\s*var\(--sidebar-row-radius\)/su);
  assert.match(css, /\.sidebar-list-row:has\([^}]*aria-pressed="true"[^}]*background:/su);
  assert.match(css, /\.session-row[^{}]*\{[^}]*text-align:\s*left/su);
  assert.match(css, /\.session-row[^{}]*\{[^}]*padding-inline-start:\s*var\(--sidebar-label-inset\)/su);
});
import { fileURLToPath } from 'node:url';

test('セッション削除は共通メニュー行のアイコン配置を使う', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [renderer, css] = await Promise.all(['project-ui.js', 'styles.css']
    .map((file) => readFile(path.join(root, 'src/electron', file), 'utf8')));
  const deletion = renderer.match(/const deleteSessionButton = [\s\S]*?deleteSessionButton\.addEventListener/u)?.[0];
  assert.ok(deletion);
  assert.doesNotMatch(deletion, /button-with-icon/u);
  assert.match(renderer, /destructiveGroup\.append\(deleteSessionButton\)/u);
  assert.match(css, /\.project-context-menu\[popover\] \.session-menu-group > button[\s\S]{0,200}border:\s*0/u);
  assert.match(css, /\.project-context-menu button\[data-icon="trash"\]::before\s*\{[^}]*trash\.svg/u);
});

test('SessionメニューはProfile・Preset・Exportを横展開するPopover階層にする', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [css, renderer] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
  ]);
  assert.ok(/\.project-context-menu\[popover\]:popover-open\s*\{[^}]*position:\s*fixed/su.test(css), 'Session操作はProject共通の固定Popover配置を使ってください');
  assert.ok(/\.session-management-controls\s*\{[^}]*display:\s*grid\s*;/su.test(css), 'Popover内の操作を共有Gridにしてください');
  assert.match(renderer, /data-session-submenu-trigger/u, '階層遷移用のPopover起動buttonを使ってください');
  assert.match(renderer, /popover\.className = `project-context-menu context-submenu session-submenu[\s\S]{0,220}popover\.setAttribute\('popover', 'auto'\)/u, '各階層の内容を共通サブメニューPopoverにしてください');
  assert.doesNotMatch(renderer, /document\.createElement\('details'\)[\s\S]{0,120}session-(?:agent-profile|model-parameter-preset|export-menu)/u,
    'Profile、Preset、Exportの階層にdetailsを使わないでください');
  assert.doesNotMatch(css, /session-agent-profile:not\(\[open\]\)|session-model-parameter-preset:not\(\[open\]\)|session-export-menu:not\(\[open\]\)/u);
});

test('Session操作メニューはProjectと同じ共有メニュースタイルを使い、関連操作を順序付きグループにまとめる', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [css, renderer] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
  ]);
  assert.match(renderer, /sessionActions\.className\s*=\s*'project-context-menu session-management-menu'/u,
    'Projectと同じメニュー外観をSessionにも適用してください');
  assert.match(renderer, /identityGroup\.append\(renameSessionButton,[\s\S]*?conversationGroup\.append\(sessionSideChatButton, relatedConversationSearchButton,[\s\S]*?checkpointGroup\.append\(manageSnapshotsButton\)[\s\S]*?promptGroup\.append\(createCommonPromptButton\([\s\S]*?editPromptsButton, importPromptsButton,[\s\S]*?configurationGroup\.append\(managePersonalMemoriesButton,[\s\S]*?destructiveGroup\.append\(deleteSessionButton\)[\s\S]*?sessionActionControls\.append\(identityGroup, conversationGroup, checkpointGroup, promptGroup, configurationGroup, destructiveGroup\)[\s\S]*?configurationGroup\.append\(sessionCommandApprovalsButton\)/u,
    'メニュー項目は身元・会話・復帰点・プロンプト・設定・削除の順でグループ化してください');
  assert.match(css, /\.project-context-menu\.session-management-menu\[popover\]:popover-open\s*\{[^}]*max-inline-size:\s*min\(24rem/su,
    'Sessionの外枠をProjectと同じ寸法・パネル規則にしてください');
  assert.match(css, /\.project-context-menu\.session-management-menu\[popover\]:popover-open\s*\{[^}]*max-block-size:\s*min\(72vh,[^}]*overflow-y:\s*auto/su,
    '画面下端に開いたSessionコンテキストメニューは内部スクロールで全項目へ到達できるようにしてください');
  assert.match(css, /\.project-context-menu\[popover\]\s+\.session-menu-group\s*>\s*button/u,
    'グループ内操作にもProject共通の枠線なしボタン規則を適用してください');
});

test('Sessionサブメニューは共通の一列コントロールを使い、操作へ意味の合うSVGアイコンを付ける', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [css, renderer] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
  ]);
  assert.match(renderer, /items\.className\s*=\s*'context-submenu-items'/u,
    'プロフィール、生成設定、書き出しの内容を共通サブメニュー領域へ入れてください');
  assert.match(css, /\.context-submenu-items\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/su,
    '共通サブメニュー項目を縦一列に並べてください');
  assert.match(css, /\.project-context-menu\[popover\]\s+\.context-submenu-items\s*>\s*button/u,
    'サブメニューのボタンにコンテキストメニュー共通外観を適用してください');
  for (const [control, icon] of [
    ['renameSessionButton', 'rename-session'], ['deleteSessionButton', 'trash'],
    ['relatedConversationSearchButton', 'search'], ['manageSnapshotsButton', 'save-as'],
    ['importPromptsButton', 'import'], ['sessionCommandApprovalsButton', 'checkbox-checked'],
  ]) {
    assert.match(renderer, new RegExp(`${control}\\.dataset\\.icon\\s*=\\s*'${icon}'`, 'u'), `${control}に${icon}アイコンを付与してください`);
  }
  assert.match(renderer, /trigger\.dataset\.icon\s*=\s*kind === 'export' \? 'save-as' : 'settings'/u,
    'サブメニュー種別に対応したアイコンを表示してください');
  assert.match(renderer, /statusLabel\.dataset\.icon\s*=\s*'dialog-info'[\s\S]*?priorityLabel\.dataset\.icon\s*=\s*'dialog-warning'/u,
    '状態と優先度にもラベル左側の意味アイコンを付けてください');
  assert.match(css, /button\[data-icon="search"\]::before\s*\{[^}]*mask-image:\s*url\([^)]*search\.svg/u,
    '検索アイコンを共通SVGルールへ登録してください');
});

test('Sessionのその他操作はアイコンと即時ツールチップで示し、Project操作群はProjectメニューへ置く', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [css, renderer] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
  ]);
  assert.match(renderer, /sessionActionsSummary\.dataset\.icon\s*=\s*'more'/u);
  assert.match(renderer, /sessionActionsSummary\.dataset\.tooltip\s*=\s*translate\('その他の操作'\)/u);
  assert.doesNotMatch(renderer, /sessionActionsSummary\.textContent\s*=\s*translate\('その他の操作'\)/u);
  assert.ok(/\.icon-button\[data-icon="more"\][\s\S]{0,180}mask-image:\s*url\(["']?\.\.\/\.\.\/assets\/ui-icons\/more\.svg/u.test(css), '共有SVGアイコンを描画してください');
  assert.match(renderer, /const projectMenuGroups = \[([\s\S]*?)\[deleteProjectButton\]/u);
  assert.match(renderer, /\[renameButton, createSessionButton\]/u);
  assert.match(renderer, /\[projectCommonPromptButton, editPromptComponentsButton, importPromptPresetsButton, promptVersionsButton\]/u);
  assert.match(renderer, /projectActionsMenu\.replaceChildren\(\.\.\.projectMenuGroups/u);
  assert.match(renderer, /sessionsSection\.append\(sessionList\)/u);
  assert.match(renderer, /dialogLayer\.append\(projectProfileDialog\)/u);
  assert.match(renderer, /archivedSessionsDialog\.classList\.add\('archived-session-dialog'\)/u);
  assert.match(renderer, /archivedSessionsButton\.dataset\.viewArchivedSessions\s*=\s*''/u);
});
