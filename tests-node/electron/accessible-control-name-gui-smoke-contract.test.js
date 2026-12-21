import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Electron smokeは実DOMとChromiumの監査を合否判定へ接続する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(source, /visibleControlsHaveAccessibleNames:\s*assessGuiAccessibleNames\(accessibleNameAudit, chromiumAccessibilityAudit\)/u);
  assert.match(source, /captureGuiAccessibilityAudit\(mainWindow\.webContents\)/u);
  assert.match(source, /inspectGuiViewTransitions\.toString\(\)/u);
  const capture = await readFile(new URL('../../src/electron/gui-smoke-accessibility.js', import.meta.url), 'utf8');
  assert.match(capture, /sendCommand\('Accessibility\.getFullAXTree'\)/u);
});
