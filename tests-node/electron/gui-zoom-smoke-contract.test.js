import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('高倍率レイアウト検査を非表示経路でも実行し倍率を復元する', async () => {
  const [main, shared] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src/electron/gui-smoke-zoom-layout.js'), 'utf8'),
  ]);
  const hidden = main.slice(main.indexOf("=== 'hidden-smoke'"), main.indexOf("console.error('Hidden UI smoke failed"));
  assert.match(hidden, /await inspectZoomLayout\(mainWindow\)/u);
  assert.match(hidden, /!result\.zoomEvaluation/u);
  assert.match(shared, /finally\s*\{/u);
  assert.match(shared, /setZoomFactor\(previousZoom\)/u);
  assert.match(shared, /scrollWidth/u);
  assert.match(shared, /reachability/u);
});

test('英語の高倍率配置は非表示で実測し表示スモークの結果に結び付ける', async () => {
  const [main, runner] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src/electron/main.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'tests-node/run-electron-gui-smoke.js'), 'utf8'),
  ]);
  assert.match(main, /const priorDialogOpenSamples[\s\S]*?clearOpenedDialogs\(\)[\s\S]*?const originalDialogProbeBounds/u,
    '拡大表示前に観測を退避して記録領域を空けてください');
  assert.match(main, /--ataraxia-hidden-locale-zoom/u);
  assert.match(main, /GUI_HIDDEN_LOCALE_ZOOM_RESULT:/u);
  assert.match(main, /mainWindow\.once\('ready-to-show', async/u,
    '再読込で起動検査を再実行しない');
  assert.match(runner, /--ataraxia-hidden-locale-zoom/u);
  assert.match(runner, /localeSmokeResult\.zoomEvaluation = hiddenLocaleZoom/u);
  assert.match(main, /button\.scrollIntoView\(\{ block: 'center', behavior: 'instant' \}\)/u);
  const visibleLocale = main.slice(main.indexOf('async function runGuiLocaleSmoke()'), main.indexOf('GUI_LOCALE_SMOKE_RESULT:'));
  assert.doesNotMatch(visibleLocale, /await inspectZoomLayout\(mainWindow\)/u);
});

test('GUI smoke measures responsive regions and composer at 200 percent zoom', async () => {
  const [entry, runner, zoom] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'tests-node', 'run-electron-gui-smoke.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-zoom-layout.js'), 'utf8'),
  ]);
  const main = entry + '\n' + zoom;
  assert.match(main, /mainWindow\.webContents\.setZoomFactor\(2\)/u);
  assert.match(main, /setZoomFactor\(2\);\s*await waitForZoom\(2\);/u,
    '拡大率が実際に反映されてからDOMを実測してください');
  assert.match(main, /window\.devicePixelRatio[\s\S]{0,400}getBoundingClientRect/u);
  assert.match(main, /const sessionSearch = document\.querySelector\('#project-session-search'\)[\s\S]{0,220}sessionSearch\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u,
    'ズーム監査前に検索絞り込みを解除して通常Session一覧を描画してください');
  assert.match(main, /zoomEvaluation\.layoutMode\s*===\s*'stacked'/u);
  assert.match(main, /const primary = rect\(document\.querySelector\('#conversation-panel'\)\)/u,
    '200% zoomで上下に並ぶ会話paneの実領域を測ってください');
  assert.match(main, /const targetSessionSelect = document\.querySelector\('#project-list \.project-sessions:not\(\.archived-session-browser\) \[data-session-select\]\[aria-pressed="true"\]'\)/u,
    'Export submenuの実測対象は現在選択中のSession行から取得してください');
  assert.ok(main.includes('window.__ataraxiaGuiSmokeZoomTarget = { projectName, sessionId: currentSessionSelect.dataset.sessionId }')
    && main.includes("if (!projectName || !currentSessionSelect?.dataset.sessionId) throw new Error('English zoom session is unavailable.')"),
    'English locale操作で確認した実Sessionをズーム監査まで引き継いでください');
  assert.match(main, /let availableSessionSelect = document\.querySelector\('#project-list \.project-sessions:not\(\.archived-session-browser\) \[data-session-select\]'\)/u,
    '選択中Sessionがない場合は通常セッションから測定対象を選んでください');
  assert.match(main, /const zoomSessionSelect = targetSessionSelect \?\? availableSessionSelect/u,
    'ズーム測定がセッション未選択だけで失敗しないようにしてください');
  assert.match(main, /const sessions = await window\.ataraxia\.sessions\.list\(project\.dataset\.projectName\)/u,
    'セッションDOMが未展開なら合成smokeプロジェクトの保存済みsessionから行を展開してください');
  assert.match(main, /projectSessionInventory = await Promise\.all/u,
    'DOMにSessionがない場合も保存済み一覧との不整合をevidenceへ記録してください');
  assert.match(main, /sessionActionsTrigger\?\.click\(\);\s*await waitFor\(\(\) => sessionActions\.matches\(':popover-open'\)\);[\s\S]{0,300}exportTrigger\?\.dispatchEvent\(new PointerEvent\('pointerenter', \{ bubbles: false \}\)\);\s*await waitFor\(\(\) => closedExportMenu\.matches\(':popover-open'\)\)/u,
    'Popoverとpointerenter起動のsubmenuが開いてから実測してください');
  assert.match(main, /sessionMenuDiagnostics: \{ selectedId: zoomSessionSelect\?\.dataset\.sessionId/u,
    '選択行と各PopoverのDOM/open状態をGUI失敗evidenceに含めてください');
  assert.match(main, /zoomEvaluation\.document\.scrollWidth\s*<=\s*zoomEvaluation\.document\.clientWidth/u);
  assert.match(main, /zoomEvaluation\.sidebar\.scrollHeight\s*>\s*zoomEvaluation\.sidebar\.clientHeight/u);
  assert.match(main, /zoomEvaluation\.sidebar\.overflowY/u);
  assert.match(main, /querySelectorAll\('\[data-session-select\], \[data-session-actions-trigger\]'\)/u,
    '200% zoom row auditはinlineの選択と操作起点だけをpopover内actionから分離して計測してください');
  assert.match(main, /role: element\.matches\('\[data-session-select\]'\) \? 'session-selection' : 'session-actions-trigger'/u,
    '実ボタンの属性から選択・その他操作の意味的役割を測定値へ渡してください');
  assert.match(main, /zoomEvaluation\.sidebar\.bottom\s*<=\s*zoomEvaluation\.primary\.top/u);
  assert.match(main, /zoomEvaluation\.projectList\.right\s*>\s*zoomEvaluation\.sidebar\.right/u);
  assert.match(main, /zoomEvaluation\.projectRow\.right\s*>\s*zoomEvaluation\.sidebar\.right/u);
  assert.match(main, /zoomEvaluation\.exportMenu\.right\s*>\s*zoomEvaluation\.projectRow\.right/u);
  assert.match(main, /const sessionRowElement = exportMenuElement\?\.closest\('li'\)/u,
    '開いたexport submenuの属するSession行を測定してください');
  assert.match(main, /sessionRowElement\.querySelectorAll\('\[data-session-select\], \[data-session-actions-trigger\]'\)/u,
    'popover内の階層操作ではなく行内の操作起点だけを採取してください');
  assert.match(main, /const sessionRow\s*=\s*sessionRowElement\s*\?\s*\{\s*\.\.\.rect\(sessionRowElement\),\s*controls:\s*sessionControls\s*\}\s*:\s*null/u);
  assert.match(main, /sessionRow\.scrollPath\s*=\s*\{\s*scrollport:\s*scrollportRect\(\),\s*scrollTop:\s*originalScrollTop,\s*maxScrollTop\s*\}/u,
    'sidebarの実scroll範囲とscrollportを回収してください');
  assert.match(main, /sessionRow\.reachability\.push\(\{\s*controlIndex,\s*scrollTop:\s*sidebarElement\.scrollTop,\s*maxScrollTop,[\s\S]{0,220}scrollport:\s*scrollportRect\(\),\s*control:/u,
    '先頭・末尾操作のscroll後の実矩形を回収してください');
  assert.match(main, /sidebarElement\.scrollTop\s*=\s*Math\.min\(maxScrollTop,\s*Math\.max\(0,\s*desiredScrollTop\)\)/u,
    '操作を実際にscrollportへ入れるため、計算した範囲内のscroll位置を適用してください');
  assert.match(main, /zoomEvaluation\.composerControlsOverlap\s*===\s*false/u);
  assert.match(main, /result\.zoomEvaluation\s*=\s*await inspectZoomLayout\(mainWindow\)/u,
    '200%の実測値をlocale smoke結果へ保存する必要があります');
  assert.match(runner, /zoomEvaluation:\s*localeSmokeResult\?\.zoomEvaluation/u,
    '200%の実測値を一時evidenceへ保存する必要があります');
  assert.match(runner, /assessZoomSessionRow\(localeSmokeResult\.zoomEvaluation\)/u,
    '200% Session行の実測を含み/重なりauditへ渡す必要があります');
  assert.match(runner, /englishLocaleSmoke/u);
});

test('全dialogの200%配置auditは高ズーム中に開いた同一dialogの実測sampleを使う', async () => {
  const [main, runner] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'tests-node', 'run-electron-gui-smoke.js'), 'utf8'),
  ]);
  assert.match(main, /const observationStart = window\.ataraxiaGuiSmoke\?\.getOpenedDialogs\(\)\.length \?\? 0/u,
    '各dialogを開く直前の観測位置を保存してください');
  assert.match(main, /const observedSamples = window\.ataraxiaGuiSmoke\?\.getOpenedDialogs\(\)\.slice\(observationStart\) \?\? \[\]/u,
    'showModal後に追加された実DOM観測だけをdialogへ結び付けてください');
  assert.match(main, /observedSamples\.filter\(\(sample\) => sample\.dialogId === dialog\.id\s*&& sample\.viewport\?\.width <= 512 && sample\.viewport\?\.height <= 360/u,
    '同じdialog IDを200%の狭いviewport実測で観測したことを要求してください');
  assert.match(main, /samples\.push\(\.\.\.dialogSamples\)/u,
    'dialog単位で結び付けたsampleを高ズームprobe結果へ集約してください');
  assert.match(main, /zoomDialogOpenSamples:\s*zoomedDialogProbe\.samples/u,
    '高ズームprobeの実測sampleをElectron smoke結果へ渡してください');
  assert.match(runner, /result\.zoomDialogOpenSamples\s*=\s*result\.zoomedDialogProbe\.samples/u,
    '全dialog実測を集めた共有storeからviewportだけで抽出せず、probeが返すsampleを監査してください');
});

test('最大会話文字サイズのzoom監査は設定close操作で会話画面へ戻ってから測る', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const start = main.indexOf('const maximumConversationTextReached');
  const end = main.indexOf('const conversationTextProbe', start);
  assert.ok(start >= 0 && end > start);
  const transition = main.slice(start, end);
  assert.match(transition, /document\.querySelector\('#settings-close'\)\?\.click\(\)/u,
    'Settings viewへ移動するbuttonを再クリックせず専用のclose controlで会話表示へ戻してください');
  const cleanupStart = main.indexOf('} finally {', end);
  const cleanupEnd = main.indexOf('mainWindow.webContents.setZoomFactor(1)', cleanupStart);
  const cleanup = main.slice(cleanupStart, cleanupEnd);
  assert.match(cleanup, /document\.querySelector\('#settings-close'\)\?\.click\(\)/u,
    '測定後の設定復元でもsettings toggleを会話へ戻るbuttonとして誤用しないでください');
});
