import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [renderer, styles] = await Promise.all([
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
]);
const has = (source, pattern, message) => assert.ok(pattern.test(source), message);

test('プロジェクトとセッションの動的行ボタンは共通ui-buttonを保つ', () => {
  for (const [control, className] of [
    ['projectAccordion', 'project-accordion-trigger'],
    ['projectActionsTrigger', 'icon-button project-actions-trigger'],
    ['sessionActionsSummary', 'icon-button session-actions-trigger'],
  ]) {
    assert.ok(renderer.includes(`${control}.classList.add('${className.split(' ').join("', '")}')`),
      `${control}は共通ui-buttonを残して表示専用classを追加してください`);
    assert.ok(!new RegExp(`${control}\\.className\\s*=`).test(renderer),
      `${control}のclassName代入でcreateUiControlElementのui-buttonを消さないでください`);
  }
  assert.match(renderer, /button\.replaceChildren\(title,\s*stateLabel,\s*tags,\s*workflowStatus\)/u,
    'セッション選択button内に名称と補助情報をまとめてください');
  assert.match(renderer, /projectRow\.append\(projectAccordion,\s*actions\)/u,
    'プロジェクト行の直下に全幅アコーディオンbuttonと操作群を置いてください');
});

test('プロジェクト行がhover面を持ち、全幅アコーディオンとhover表示の操作buttonを配置する', () => {
  has(styles, /#project-list li\s*\{[^}]*background:\s*transparent;[^}]*border:\s*0/su, 'project liは透過・枠線なしにする');
  has(styles, /\.project-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);[^}]*position:\s*relative;[^}]*width:\s*100%/su, 'project rowを単一の全幅列にする');
  has(styles, /\.project-row:hover\s*\{[^}]*background:\s*var\(--icon-hover/su, 'hover面をproject rowが受ける');
  has(styles, /\.project-accordion-trigger\s*\{[^}]*background:\s*transparent;[^}]*[\s\S]*?width:\s*100%/su, 'project accordionを透過・全幅にする');
  has(styles, /\.project-accordion-trigger\[aria-expanded="false"\]::before[^}]*dialog-folder\.svg/su, '閉じたprojectは閉じたfolder iconを使う');
  has(styles, /\.project-accordion-trigger\[aria-expanded="true"\]::before[^}]*folder-open\.svg/su, '開いたprojectは開いたfolder iconを使う');
  has(styles, /\.project-row \.project-actions-trigger\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/su, 'project操作は通常時に隠す');
  has(styles, /\.project-row:hover \.project-actions-trigger\s*\{[^}]*opacity:\s*1;[^}]*pointer-events:\s*auto/su, 'project hover時に操作を表示する');
  has(styles, /\.project-actions\s*\{[^}]*position:\s*absolute;/su, '操作ボタンを全幅アコーディオン上へ重ねる');
  has(styles, /\.icon-button\s*\{[^}]*border:\s*0;/su, '共通アイコンbuttonから枠線を除去する');
  has(styles, /button\.ui-button\.icon-button:hover\s*\{[^}]*background:\s*var\(--icon-hover/su, 'アイコンbuttonのhoverは共通背景色で示す');
  assert.ok(!/\.project-actions-trigger\[aria-expanded="true"\]\s*\{[^}]*opacity:\s*1/u.test(styles), 'menuを開いてもhoverなしで操作を常時表示しない');
});

test('セッション選択buttonが行幅全体を占め、選択状態と補助表示を継承する', () => {
  has(styles, /#project-list \.project-sessions\s*>\s*ul\s*>\s*li\s*\{[^}]*display:\s*grid;[\s\S]{0,180}gap:\s*0;[\s\S]{0,180}grid-template-columns:\s*minmax\(0,\s*1fr\);[\s\S]{0,180}padding:\s*0;[\s\S]{0,180}width:\s*100%/su, 'session rowは内側余白なしの1fr gridにする');
  has(styles, /\.project-sessions button\.ui-button\[data-session-select\]\s*\{[^}]*background:\s*transparent;[^}]*display:\s*flex;[^}]*width:\s*100%/su, '選択buttonを透過・全幅にする');
  has(styles, /\.project-sessions button\.ui-button\[data-session-select\]:hover\s*\{[^}]*background:\s*var\(--icon-hover/su, 'hover時にsession全体をハイライトする');
  has(styles, /\.project-sessions button\.ui-button\[data-session-select\]\[aria-pressed="true"\]\s*\{[^}]*background:\s*var\(--accent-icon-hover[^}]*color:\s*var\(--accent-text/su, '選択中のsessionに読める選択色を設定する');
  has(styles, /\.project-sessions button\.ui-button\[data-session-select\]\[aria-pressed="true"\]:hover\s*\{[^}]*background:\s*var\(--accent-pressed/su, '選択中hoverにも完成色を使う');
  has(styles, /button\.ui-button\[data-session-select\]\s*>\s*span,[\s\S]{0,160}background:\s*transparent/su, 'session名の子要素は透過する');
  has(styles, /button\.ui-button\[data-session-select\]\s+small\s*\{[^}]*color:\s*var\(--secondary-text/su, '補助情報はsecondary textを使う');
  has(styles, /button\.ui-button\[data-session-select\]\[aria-pressed="true"\] small\s*\{[^}]*color:\s*inherit/su, '選択中の補助情報は選択前景色を継承する');
});

test('セッションの「…」buttonは行上に重ね、通常は隠してhover・focusで表示する', () => {
  has(styles, /#project-list \.project-sessions\s*>\s*ul\s*>\s*li\s*>\s*\.session-actions-trigger\s*\{[^}]*grid-column:\s*1;[^}]*grid-row:\s*1;[^}]*justify-self:\s*end/su, 'session操作を同じgrid cell右上へ重ねる');
  has(styles, /\.project-row \.project-actions-trigger\s*\{[^}]*min-height:\s*2\.75rem;[^}]*min-width:\s*2\.75rem/su, 'プロジェクト操作アイコンに44 CSS px以上の操作領域を確保する');
  has(styles, /\.session-actions-trigger\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/su, 'session操作は通常時に隠す');
  has(styles, /\.project-sessions li:hover\s*>\s*\.session-actions-trigger,[\s\S]{0,240}\.session-actions-trigger:focus-visible[\s\S]{0,100}opacity:\s*1/su, 'hoverまたはfocusでsession操作を表示する');
  has(styles, /\.session-actions-trigger\s*\{[^}]*background:\s*transparent;[^}]*color:\s*inherit/su, 'session操作の通常面を透過し前景色を継承する');
  has(styles, /button\.ui-button\.icon-button:hover\s*\{[^}]*background:\s*var\(--icon-hover/su, 'session操作iconのhover背景は共通icon規則を使う');
});

test('プロジェクトとセッション一覧の縦余白を詰めつつ文字サイズを維持する', () => {
  has(styles, /#project-list li\s*\{[^}]*gap:\s*0;/su, 'プロジェクト項目内の不要な縦gapをなくす');
  has(styles, /\.project-row \.project-accordion-trigger\s*\{[^}]*min-height:\s*2\.75rem;[^}]*padding:\s*0\.25rem 3\.5rem 0\.25rem 0\.75rem/su, '全幅アコーディオン内に操作アイコン領域と44 CSS px以上の高さを確保する');
  has(styles, /\.project-row \.project-actions-trigger\s*\{[^}]*min-height:\s*2\.75rem;[^}]*min-width:\s*2\.75rem/su, 'プロジェクト操作アイコンに44 CSS px以上の操作領域を確保する');
  has(styles, /\.project-sessions\s*\{[^}]*row-gap:\s*0\.25rem;[^}]*padding-top:\s*0\.25rem/su, 'プロジェクト名からセッション一覧までの間隔を詰める');
  has(styles, /\.project-sessions ul\s*\{[^}]*row-gap:\s*0\.2rem/su, 'セッション項目間の縦間隔を小さくする');
  has(styles, /\.project-sessions button\.ui-button\[data-session-select\]\s*\{[^}]*gap:\s*0\.1rem;[^}]*min-height:\s*2\.35rem;[^}]*padding:\s*0\.35rem 3\.4rem 0\.35rem 1\.75rem/su, 'セッション名と補助情報の文字サイズを変えず余白を抑える');
  has(styles, /\.session-actions-trigger\s*\{[^}]*min-height:\s*2\.75rem;[^}]*min-width:\s*2\.75rem/su, 'セッション操作アイコンに44 CSS px以上の操作領域を確保する');
  const sessionButton = styles.match(/\.project-sessions button\.ui-button\[data-session-select\]\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.doesNotMatch(sessionButton, /font-size\s*:/u, '密度調整でセッション名の文字サイズを縮小しない');
});

test('アーカイブ済みセッションは通常一覧の外に置き、プロジェクト操作からだけ参照する', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const renderProjects = ui.match(/async function renderProjects\(names, refreshRevision\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  has(ui, /const archivedSessionsDialog = document\.getElementById\(`archived-sessions-dialog-\$\{projectName\}`\)[\s\S]{0,140}const archivedList = archivedSessionsDialog\?\.querySelector\('\[data-archived-session-list\]'\)/u,
    '共有dialog layerへ移したアーカイブ一覧をProject IDから解決する');
  has(ui, /const showArchived = includeArchived \|\| archivedSessionsDialog\?\.open === true/u,
    'アーカイブ一覧は明示参照または表示中のdialogからだけ描画する');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  has(main, /const activeListHasNoArchivedSession = !row\.querySelector\(':scope > \.project-sessions > ul \[data-session-select="' \+ sessionButton\.dataset\.sessionId \+ '"\]'/u,
    'アーカイブ専用dialog内の一覧を通常Session一覧と誤認しないでください');
  has(ui, /const targetList = session\.archived === true[\s\S]{0,100}targetList\?\.append\(item\)/u,
    'アーカイブ状態に応じて描画先を明示的に分ける');
  has(ui, /item\.dataset\.projectRow\s*=\s*''/u, '描画先を所属プロジェクトに結び付ける');
  has(renderProjects, /sessionsSection\.append\(sessionList\)/u,
    'Project配下の通常セッション領域には通常一覧だけを置く');
  has(renderProjects, /projectActionsMenu\.insertBefore\(projectProfileButton,\s*archivedSessionsButton\)/u,
    '既定プロフィール操作をProjectコンテキストメニュー上部へ置く');
  assert.doesNotMatch(renderProjects, /sessionsSection\.append\(sessionList,\s*projectProfileDetails\)/u,
    'Project panel内にプロフィール操作を常設しない');
  has(renderProjects, /archivedSessionList\.dataset\.archivedSessionList\s*=\s*''/u,
    'アーカイブ参照先を別の識別可能な一覧にする');
  has(renderProjects, /archivedSessionsContent\.append\(archivedSessionList\)/u,
    'アーカイブ一覧を専用dialogのスクロール領域へ置く');
  assert.ok(renderProjects.indexOf("const archivedSessionList = document.createElement('ul')")
    < renderProjects.indexOf('archivedSessionsContent.append(archivedSessionList)'), 'アーカイブ一覧を表示前に生成する');
  has(renderProjects, /archivedSessionsDialog\.append\(archivedSessionsHeader,\s*archivedSessionsContent\)/u,
    'アーカイブ済み一覧は専用dialogへ移す');
  assert.doesNotMatch(renderProjects, /const archivedSessions = createUiControlElement\(document,\s*'details'\)/u,
    'アーカイブ一覧を折りたたみコントロールとして保持しない');
  has(renderProjects, /projectActionsMenu\.append\([\s\S]{0,600}archivedSessionsButton/u,
    'プロジェクト操作menuからアーカイブ一覧を開けるようにする');
  has(renderProjects, /archivedSessionsButton\.addEventListener\('click',[\s\S]{0,320}refreshSessions\(name,\s*sessionList,\s*\{\s*includeArchived:\s*true\s*\}\)[\s\S]{0,240}archivedSessionsDialog\.showModal\(\)/u,
    '利用者が明示的に選択したときだけアーカイブ一覧を表示する');
  assert.ok(!renderProjects.includes('sessionsSection.append(sessionList, archivedSessions'),
    'アーカイブ一覧をProject行の配下へ配置しない');
});
