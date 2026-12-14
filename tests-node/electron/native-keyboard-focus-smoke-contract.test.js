import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('実Electron入力でのTab順・focus-visibleと到達矩形をGUI smokeの受入れ条件にする', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(/sendInputEvent\(\{\s*type:\s*'keyDown',\s*keyCode:\s*'TAB'/u.test(main),
    'KeyboardEventの手動dispatchでなくElectronから実キー入力を送ってください');
  assert.ok(/nativeKeyboardFocusResult/u.test(main), 'Tab移動の実Window結果をGUI smokeへ接続してください');
  assert.ok(/nativeKeyboardFocusWorks/u.test(main), '順序・focus-visible・矩形をGUI smokeの受入れ条件にしてください');
  assert.ok(/nativeTabSecond\?\.focusVisible/u.test(main), 'Tabイベント欠落時もfocus-visibleの結果を安全に記録してください');
  assert.match(main, /nativeTabBack\?\.id === nativeTabFirst\?\.id && nativeTabBack\?\.tag === nativeTabFirst\?\.tag/u,
    '逆方向Tabが直前の実focus対象へ戻ることを確認してください');
  assert.doesNotMatch(main, /nativeTabFirst\?\.id === 'project-create-open'[\s\S]{0,120}nativeTabSecond\?\.id === 'project-session-search'/u,
    'DOM順序に根拠のない固定IDの並びを要求しないでください');
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  assert.ok(/nativeKeyboardFocus/u.test(report), '実キー入力とfocus-visibleの結果を要約レポートへ保存してください');
});

 test('実入力列の各focusin状態を同一renderer turnで記録する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(/focusHistory/u.test(main), '逐次 executeJavaScript の介入を避け、focusinごとの実表示状態を同期記録してください');
  assert.ok(main.includes('if (nativeTabBack) nativeTabBack.events = nativeFocusSequence.events;')
    && main.includes('secondId: nativeTabSecond?.id ?? null'),
  'Tabイベント欠落時にもGUI smoke自身が例外終了せず、失敗状態を証跡へ記録してください');
});

test('skip navigationをElectronの実Enter入力で操作し、主作業領域へfocusを移す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(/skipNavigationResult/u.test(main), 'skip linkの実操作結果を測定してください');
  assert.ok(/sendInputEvent\(\{\s*type:\s*'keyDown',\s*keyCode:\s*'ENTER'/u.test(main),
    'DOM clickやKeyboardEventでなくElectronからEnterを入力してください');
  assert.ok(/skipNavigationWorks:\s*nativeKeyboardFocusResult\.skipNavigation\.passed/u.test(main),
    'skip linkのEnter activationと#primary-viewへのfocusをGUI smoke合否へ含めてください');
  assert.match(main, /document\.body\.setAttribute\('tabindex', '-1'\);\s*document\.body\.focus\(\{\s*preventScroll:\s*true\s*\}\)/u,
    'テスト前のfocus要素の続きではなく、document先頭から最初のTabを検証してください');
  assert.match(main, /previousBodyTabIndex === null\) document\.body\.removeAttribute\('tabindex'\)/u,
    'skip navigation検査後は一時的なbody tabindexを復元してください');
});

test('実Tabのリンクfocusを確認してからのみEnterを送る', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf("mainWindow.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'TAB' });");
  const end = main.indexOf("const skipNavigationResult =", start);
  const sequence = main.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.ok(sequence.includes('await mainWindow.webContents.executeJavaScript(`(async () => {')
    && sequence.includes('document.activeElement !== state?.link') && sequence.includes('setTimeout(resolve, 20)'),
    'Tab後にskip linkの実focus到達を待ってからEnterを判断してください');
  assert.ok(sequence.includes('if (skipLinkFocused) {') && sequence.includes("keyCode: 'ENTER'"),
    'Tabが別要素へ移動した場合にEnterで誤操作しないでください');
});

test('Tab入力前のElectronウィンドウfocusinを最初のTab移動として誤認しない', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const onFocus = (event) => {', main.indexOf('const capture = { previousFocus'));
  const end = main.indexOf('window.__ataraxiaSkipNavigationCapture', start);
  const capture = main.slice(start, end);
  assert.ok(capture.includes("if (capture.tabStarted) capture.focusHistory.push(event.target.id || event.target.tagName.toLowerCase());"),
    'Tab keydownより前にElectronが発生させるfocusinをskip linkの順序判定へ混入させないでください');
  assert.ok(capture.includes("if (event.key === 'Tab') capture.tabStarted = true;"),
    '実際のTab入力を受信してからfocus遷移を採取してください');
});

