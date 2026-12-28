import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const stylesPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/electron/styles.css');
const styles = fs.readFileSync(stylesPath, 'utf8');
const html = fs.readFileSync(path.resolve(path.dirname(stylesPath), 'index.html'), 'utf8');
const projectUi = fs.readFileSync(path.resolve(path.dirname(stylesPath), 'project-ui.js'), 'utf8');

test('画面内の全ダイアログに幅・高さの上限と内容スクロール経路がある', () => {
  assert.match(styles, /dialog\.ui-dialog:not\(#expanded-composer-dialog\)\s*\{[^}]*max-width:\s*calc\(100vw\s*-\s*2rem\);[^}]*max-height:\s*min\(82vh,\s*50rem\);[^}]*overflow:\s*auto;/s);
});

test('レビュー用ダイアログが画面高さ制限を解除しない', () => {
  const rule = styles.match(/\.review-dialog\s*\{([^}]*)\}/s)?.[1] ?? '';
  assert.doesNotMatch(rule, /max-height:\s*none/);
  assert.match(rule, /max-height:\s*min\(82vh,\s*50rem\)/);
  assert.match(rule, /overflow:\s*auto/);
});

test('全てのnative dialogは共有surface・枠線・余白・scrimを引き継ぐ', () => {
  const base = styles.match(/(?:^|\n)dialog\.ui-dialog\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(base, /box-sizing:\s*border-box/u);
  assert.match(base, /padding:\s*var\(--control-dialog-padding\)/u);
  assert.match(base, /border-radius:\s*var\(--panel-radius\)/u);
  assert.match(base, /background:\s*var\(--surface/u);
  assert.match(base, /color:\s*var\(--primary-text/u);
  assert.match(base, /font:\s*inherit/u);
  assert.match(styles, /(?:^|\n)dialog\.ui-dialog::backdrop\s*\{[^}]*background:\s*var\(--dialog-backdrop/u,
    '全dialogへ同じ背景scrimを適用してください');
  assert.equal([...html.matchAll(/<dialog\b/giu)].length, 55,
    '固定dialogの全件に共通基底が継承される状態を監査してください');
});

test('実DOMのdialog smokeは共有Styleのcomputed surfaceとbackdropを採取する', () => {
  assert.match(projectUi, /const surfaceStyle = getComputedStyle\(dialog\)/u);
  assert.match(projectUi, /const backdropStyle = getComputedStyle\(dialog, '::backdrop'\)/u);
  for (const field of ['backgroundColor', 'color', 'borderTopColor', 'borderTopWidth', 'borderTopLeftRadius',
    'boxSizing', 'padding', 'backdropBackgroundColor']) {
    assert.ok(projectUi.includes(`${field}:`), `実computed styleの${field}を証拠に含めてください`);
  }
});

test('dialog smokeはshowModal直後のfocus containmentを実測する', () => {
  assert.match(projectUi, /const activeElementOnOpen = document\.activeElement/u);
  assert.match(projectUi, /const focusedElementInDialog = activeElementOnOpen === dialog \|\| dialog\.contains\(activeElementOnOpen\)/u);
  assert.match(projectUi, /recordOpenedDialog\(\{ dialogId: dialog\.id,[\s\S]{0,160}focusedElementInDialog,/u);
});

test('dialog操作標的のscroll経路は水平と垂直のclip・位置・到達範囲を測定する', () => {
  assert.match(projectUi, /const clipsX = \/\(auto\|scroll\|overlay\|hidden\|clip\)\/u\.test\(style\.overflowX\)/u);
  assert.match(projectUi, /const clipsY = \/\(auto\|scroll\|overlay\|hidden\|clip\)\/u\.test\(style\.overflowY\)/u);
  for (const field of ['overflowX', 'clientLeft', 'clientWidth', 'scrollWidth', 'scrollLeft',
    'overflowY', 'clientTop', 'clientHeight', 'scrollHeight', 'scrollTop']) {
    assert.ok(projectUi.includes(`${field}:`), `横・縦scroll経路の${field}を測定してください`);
  }
  assert.match(projectUi, /scrollAncestors\.push\(\{ rect: rect\(ancestor\),/u);
});

test('scroll余地がないoverflow祖先も操作標的のclip境界として測定する', () => {
  assert.ok(/if\s*\(clipsX\s*\|\|\s*clipsY\)\s*\{\s*scrollAncestors\.push\(/u.test(projectUi),
    '現在scroll量が0でもoverflow auto等の祖先は操作標的をclipするため観測経路に含めてください');
});
