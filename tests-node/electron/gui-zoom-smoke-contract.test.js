import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('GUI smoke measures responsive regions and composer at 200 percent zoom', async () => {
  const [main, runner] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'tests-node', 'run-electron-gui-smoke.js'), 'utf8'),
  ]);
  assert.match(main, /mainWindow\.webContents\.setZoomFactor\(2\)/u);
  assert.match(main, /setZoomFactor\(2\);\s*await mainWindow\.webContents\.executeJavaScript\(['"]new Promise\(resolve => requestAnimationFrame\(\(\) => requestAnimationFrame\(resolve\)\)\)['"]\);/u,
    'zoom後にChromiumのlayout/reflowを2 frame待ってからDOM実測する必要があります');
  assert.match(main, /zoomEvaluation\.layoutMode\s*===\s*'stacked'/u);
  assert.match(main, /zoomEvaluation\.document\.scrollWidth\s*<=\s*zoomEvaluation\.document\.clientWidth/u);
  assert.match(main, /zoomEvaluation\.sidebar\.scrollHeight\s*>\s*zoomEvaluation\.sidebar\.clientHeight/u);
  assert.match(main, /zoomEvaluation\.sidebar\.overflowY/u);
  assert.match(main, /sessionControlElements\.map\(\(element\)\s*=>\s*\(\{\s*\.\.\.rect\(element\),\s*type:\s*element\.tagName\.toLowerCase\(\)/u,
    '200% zoom auditへ操作型を渡し、選択操作と折りたたみ導線の両方を確認してください');
  assert.match(main, /zoomEvaluation\.sidebar\.bottom\s*<=\s*zoomEvaluation\.primary\.top/u);
  assert.match(main, /zoomEvaluation\.projectList\.right\s*>\s*zoomEvaluation\.sidebar\.right/u);
  assert.match(main, /zoomEvaluation\.projectRow\.right\s*>\s*zoomEvaluation\.sidebar\.right/u);
  assert.match(main, /zoomEvaluation\.exportMenu\.right\s*>\s*zoomEvaluation\.projectRow\.right/u);
  assert.match(main, /const sessionRowElement = exportMenuElement\?\.closest\('li'\)/u,
    'expanded export disclosureの属するSession行を測定してください');
  assert.match(main, /sessionRowElement\.querySelectorAll\('button, select, summary'\)/u,
    '200%表示でSession行の実操作だけを採取してください');
  assert.match(main, /const sessionRow\s*=\s*sessionRowElement\s*\?\s*\{\s*\.\.\.rect\(sessionRowElement\),\s*controls:\s*sessionControls\s*\}\s*:\s*null/u);
  assert.match(main, /sessionRow\.scrollPath\s*=\s*\{\s*scrollport:\s*scrollportRect\(\),\s*scrollTop:\s*originalScrollTop,\s*maxScrollTop\s*\}/u,
    'sidebarの実scroll範囲とscrollportを回収してください');
  assert.match(main, /sessionRow\.reachability\.push\(\{\s*controlIndex,\s*scrollTop:\s*sidebarElement\.scrollTop,\s*maxScrollTop,[\s\S]{0,220}scrollport:\s*scrollportRect\(\),\s*control:/u,
    '先頭・末尾操作のscroll後の実矩形を回収してください');
  assert.match(main, /sidebarElement\.scrollTop\s*=\s*Math\.min\(maxScrollTop,\s*Math\.max\(0,\s*desiredScrollTop\)\)/u,
    '操作を実際にscrollportへ入れるため、計算した範囲内のscroll位置を適用してください');
  assert.match(main, /zoomEvaluation\.composerControlsOverlap\s*===\s*false/u);
  assert.match(main, /result\.zoomEvaluation\s*=\s*zoomEvaluation/u,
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
  assert.match(main, /observedSamples\.filter\(\(sample\) => sample\.dialogId === dialog\.id\s*&& sample\.viewport\?\.width <= 480 && sample\.viewport\?\.height <= 300/u,
    '同じdialog IDを200%の狭いviewport実測で観測したことを要求してください');
  assert.match(main, /samples\.push\(\.\.\.dialogSamples\)/u,
    'dialog単位で結び付けたsampleを高ズームprobe結果へ集約してください');
  assert.match(main, /zoomDialogOpenSamples:\s*zoomedDialogProbe\.samples/u,
    '高ズームprobeの実測sampleをElectron smoke結果へ渡してください');
  assert.match(runner, /result\.zoomDialogOpenSamples\s*=\s*result\.zoomedDialogProbe\.samples/u,
    '全dialog実測を集めた共有storeからviewportだけで抽出せず、probeが返すsampleを監査してください');
});
