import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('テーマ保存待ちは現在の言語定義を使用する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const contrast = await readFile(new URL('../../src/electron/gui-smoke-color-contrast.js', import.meta.url), 'utf8');
  assert.match(contrast, /textContent === themeSavedMessage/u);
  assert.match(main, /JSON\.stringify\(uiMessages\.gui_theme_saved\)/u);
  assert.match(main, /JSON\.stringify\(interfaceLocale\.gui_theme_saved\)/u);
});

test('表示スモークは両テーマの設定タブのホバーと押下を検証する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /await inspectSettingsTabPointerThemes\(mainWindow\.webContents\)/u);
  assert.match(main, /assessSettingsTabPointerSamples\(settingsTabPointer\.light\)/u);
  assert.match(main, /assessSettingsTabPointerSamples\(settingsTabPointer\.dark\)/u);
  assert.match(main, /visibleTextContrastPasses: assessGuiColorContrast\(colorContrastAudit\) && settingsTabPointerPassed/u);
});

test('設定タブは透過を保ち押下時の文字装飾で状態を示す', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /#settings-navigation \[role="tab"\]:active:not\(\[aria-selected="true"\]\)\s*\{[^}]*background:\s*transparent;[^}]*text-decoration:\s*underline double/u);
  assert.match(css, /#settings-navigation \[role="tab"\]\[aria-selected="true"\]:active\s*\{[^}]*background:\s*transparent;[^}]*text-decoration:\s*underline double/u);
});

test('両テーマの設定タブ状態描画を表示・非表示で必須検査する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const contrast = await readFile(new URL('../../src/electron/gui-smoke-color-contrast.js', import.meta.url), 'utf8');
  assert.equal((main.match(/inspectGuiControlStateSamples\.toString\(\)/gu) ?? []).length, 2);
  assert.match(contrast, /lightStates = await inspectStates\(\)/u);
  assert.match(contrast, /darkStates = await inspectStates\(\)/u);
  assert.match(contrast, /assessGuiControlStateSamples\(audit\.lightStates\)/u);
  assert.match(contrast, /assessGuiControlStateSamples\(audit\.darkStates\)/u);
});

test('Electron smokeは実描画コントラストを表示版と非表示版で検査する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const contrast = await readFile(new URL('../../src/electron/gui-smoke-color-contrast.js', import.meta.url), 'utf8');
  assert.equal((main.match(/inspectGuiColorContrast\.toString\(\)/gu) ?? []).length, 2);
  assert.ok(main.includes('visibleTextContrastPasses: assessGuiColorContrast(colorContrastAudit)')
    && main.includes('assessGuiColorContrast(result.colorContrast)'));
  assert.ok(contrast.includes('contrastRatio') && contrast.includes('4.5'));
  assert.ok(contrast.includes("!element.matches('input[type=\"checkbox\"], input[type=\"radio\"]')")
    && contrast.includes('indicatorContrast.failures'));
  assert.ok(contrast.includes("selectTheme('light')") && contrast.includes("selectTheme('dark')")
    && contrast.includes('themeRestored'));
  const themeSelector = contrast.match(/const selectTheme = async \(theme\) => \{[\s\S]*?\n\s*\};/u)?.[0] ?? '';
  assert.match(themeSelector, /await waitForTheme\(theme\)/u);
  assert.match(themeSelector, /await settleThemeTransitions\(\)/u);
  assert.match(contrast, /Promise\.all\(transitions\.map\(\(animation\) => animation\.finished/u);
  assert.ok(contrast.includes('foreground: style.color') && contrast.includes('background: style.backgroundColor')
    && contrast.includes('resolvedTheme: document.documentElement.dataset.theme'));
  assert.ok(contrast.includes('backgroundLayers') && contrast.includes('colorScheme') && contrast.includes("getPropertyValue('--drawer')")
    && contrast.includes('authoredBackgrounds: authoredBackgrounds(element)'));
  assert.ok(contrast.includes('document.createTreeWalker') && contrast.includes('NodeFilter.SHOW_TEXT')
    && contrast.includes('visibleTextNodeCount') && contrast.includes('textFailures'));
  assert.doesNotMatch(contrast, /textContent:\s*node\.textContent/u);
  assert.ok(main.includes('systemThemeChangeAudit') && main.includes('systemThemeChangePassed')
    && main.includes('systemAppearance: document.documentElement.dataset.theme')
    && main.includes("setSyntheticSystemAppearance(oppositeAppearance === 'dark')")
    && main.includes('setSyntheticSystemAppearance: (isDark) =>')
    && main.includes("nativeTheme.emit('updated')")
    && main.includes('appearanceChanged') && main.includes('appearanceRestored'));
});
