import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, renderer] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
]);

test('全modal dialogを画面・detailsのhidden祖先から分離したroot layerへ移す', () => {
  assert.match(html, /<div id="dialog-layer"><\/div>\s*<script type="module"/u,
    'body直下にdialog hostを設けてください');
  const moveDialogs = renderer.match(/const dialogLayer[\s\S]{0,260}?document\.querySelectorAll\('dialog'\)[\s\S]{0,180}?append\(dialog\)/u)?.[0] ?? '';
  assert.ok(moveDialogs, 'Renderer初期化の最初に全dialogをroot hostへ移してください');
  assert.ok(renderer.indexOf(moveDialogs) < renderer.indexOf('const localeData'),
    'locale/UIイベント初期化より前にdialogを移してください');
});

test('同期的に閉じられるdialogもshowModal直後に実矩形を採取する', () => {
  const showModal = renderer.indexOf('HTMLDialogElement.prototype.showModal = function showModalWithLayoutObservation');
  const observer = renderer.match(/const observeOpenedDialog = \(\) => \{([\s\S]*?)\n\s*\};\s*observeOpenedDialog\(\);\s*requestAnimationFrame\(observeOpenedDialog\)/u);
  assert.ok(showModal >= 0 && observer,
    'showModal直後と次frameの両方で表示矩形を観測してください');
  assert.ok(observer[1].includes('if (!dialog.open) return;'),
    '次frame標本はdialogがまだ開いている場合だけ記録してください');
});

test('GUI smokeは全dialogの200%実配置を操作後に計測する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('mainWindow.webContents.setZoomFactor(2);');
  const end = main.indexOf('if (zoomedDialogProbe.viewport.width', start);
  const probe = main.slice(start, end);
  assert.match(probe, /mainWindow\.setSize\(1024, 720\);[\s\S]{0,900}?document\.querySelectorAll\('dialog'\)[\s\S]{0,900}?dialog\.showModal\(\)/u);
  assert.match(probe, /const hiddenBefore = dialog\.hidden[\s\S]{0,80}?dialog\.hidden = false[\s\S]{0,1300}?dialog\.close\(\)[\s\S]{0,120}?dialog\.hidden = hiddenBefore/u,
    'hiddenなdialogも拡大検証し、終了時にはhidden状態を復元してください');
});
