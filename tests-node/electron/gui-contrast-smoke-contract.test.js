import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('可視Electron smokeは実描画コントロールの前景・背景コントラストを測る', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(source.includes('const colorContrastAudit = await mainWindow.webContents.executeJavaScript'),
    '実Rendererの計算済み色からコントラスト監査を実行してください');
  assert.ok(source.includes('contrastRatio') && source.includes('4.5'),
    '前景色と合成済み背景色のWCAG通常文字コントラストを評価してください');
  assert.ok(source.includes("!element.matches('input[type=\"checkbox\"], input[type=\"radio\"]')")
    && source.includes('indicatorContrast.failures'),
  'SVG maskのcheckbox/radioを文字色検査と区別し、背景との非テキストコントラストを監査してください');
  assert.ok(source.includes('visibleTextContrastPasses: colorContrastAudit.mainView.failures.length === 0')
    && source.includes('colorContrastAudit.mainView.textFailures.length === 0')
    && source.includes('colorContrastAudit.settingsView.textFailures.length === 0')
    && source.includes('colorContrastAudit.darkMainView.textFailures.length === 0')
    && source.includes('colorContrastAudit.darkSettingsView.textFailures.length === 0')
    && source.includes('colorContrastAudit.settingsView.failures.length === 0')
    && source.includes('colorContrastAudit.mainView.indicatorContrast.failures.length === 0')
    && source.includes('colorContrastAudit.settingsView.indicatorContrast.failures.length === 0')
    && source.includes('colorContrastAudit.darkMainView.indicatorContrast.failures.length === 0')
    && source.includes('colorContrastAudit.darkSettingsView.indicatorContrast.failures.length === 0')
    && source.includes('colorContrastAudit.darkMainView.failures.length === 0')
    && source.includes('colorContrastAudit.darkSettingsView.failures.length === 0'),
    '不足したコントラストがある場合はGUI smokeを失敗させてください');
  assert.ok(source.includes('themeRestored'), 'テーマ切替後にsmoke前の設定へ復元してください');
  assert.ok(source.includes('systemThemeChangeAudit') && source.includes('systemThemeChangePassed')
    && source.includes('systemAppearance: document.documentElement.dataset.theme')
    && source.includes('setSyntheticSystemAppearance(oppositeAppearance === \'dark\')')
    && source.includes('setSyntheticSystemAppearance: (isDark) =>')
    && source.includes("nativeTheme.emit('updated')")
    && source.includes('appearanceChanged') && source.includes('appearanceRestored'),
  '可視GUI smokeでsystem選択中のNativeTheme更新をRendererへ反映し、元の外観へ復元してください');
  assert.ok(source.includes('lightThemeApplied') && source.includes("selectTheme('light')")
    && source.includes("selectTheme('dark')"), 'lightとdarkを各々明示適用してから計測してください');
  const themeSelector = source.match(/const selectTheme = async \(theme\) => \{[\s\S]*?\n\s*\};/u)?.[0] ?? '';
  assert.match(themeSelector, /await new Promise\(\(resolve\) => requestAnimationFrame\(\(\) => requestAnimationFrame\(resolve\)\)\)/u,
    'テーマの保存完了後に2描画フレーム待ってから計算色を測定してください');
  assert.match(themeSelector, /await new Promise\(\(resolve\) => setTimeout\(resolve, 250\)\)/u,
    'ElectronのnativeTheme変更がRendererの計算色へ反映する時間を待ってください');
  assert.ok(source.includes('foreground: style.color') && source.includes('background: style.backgroundColor'),
    '不足判定では要素の計算済み前景色・背景色を診断へ保存してください');
  assert.ok(source.includes('resolvedTheme: document.documentElement.dataset.theme'),
    '計算色をアプリの選択テーマと対応付けて診断してください');
  assert.ok(source.includes('backgroundLayers') && source.includes('colorScheme') && source.includes("getPropertyValue('--drawer')"),
    'コントラスト不良の要素と祖先の計算背景・テーマ情報を記録してください');
  assert.ok(source.includes('authoredBackgrounds: authoredBackgrounds(element)'),
    'コントラスト不良時は適用された作成者CSSの背景規則を記録してください');
  assert.ok(source.includes('document.createTreeWalker') && source.includes('NodeFilter.SHOW_TEXT')
    && source.includes('visibleTextNodeCount') && source.includes('textFailures'),
  '可視操作controlだけでなく、画面内の表示テキストも監査してください');
  assert.doesNotMatch(source, /textContent:\s*node\.textContent/u,
    '利用者・合成入力本文をコントラスト診断へ記録しないでください');
});
