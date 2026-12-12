import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');

test('Session行は名称とアイコンを横並びにし、Popover内の状態欄は別レイアウトにする', () => {
  const row = styles.match(/#project-list\s+\.project-sessions\s*>\s*ul\s*>\s*li\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(row, /display:\s*grid;/u);
  assert.match(row, /grid-template-columns:\s*minmax\(0,\s*1fr\);/u);
  assert.match(row, /flex:\s*1\s+1\s+100%;/u);
  assert.match(row, /gap:\s*0;/u);
  assert.match(row, /padding:\s*0;/u);
  assert.match(styles, /\.project-sessions ul\s*\{[^}]*display:\s*flex/su);
  assert.match(styles, /#project-list\s+\.project-sessions\s*>\s*ul\s*>\s*li\s*>\s*\[data-session-select\][\s\S]{0,120}grid-column:\s*1\s*;/su);
  assert.match(styles, /\.session-actions-trigger\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/su);
  assert.match(styles, /\.project-sessions li:hover\s*>\s*\.session-actions-trigger[\s\S]{0,250}opacity:\s*1/su);
  assert.match(styles, /\.project-sessions button\[data-session-select\]\s*\{[^}]*background:\s*var\(--surface/u);
  assert.match(styles, /button\[data-session-select\]\s*>\s*span,[\s\S]{0,160}background:\s*transparent/su);
  assert.match(styles, /\.session-management-menu\[popover\][\s\S]{0,1000}position:\s*fixed/su);
});

test('共有tooltipは通常buttonより丸みを強くして吹き出しとして識別する', () => {
  assert.match(styles, /\.help-tooltip\s*\{[^}]*border-radius:\s*1rem/su);
  assert.match(styles, /input,[\s\S]{0,80}button,[\s\S]{0,100}border-radius:\s*0\.4rem/su);
});
