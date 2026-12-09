import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');

test('Session一覧は既存project row規則を上書きするgrid specificityで状態欄を2列に配置する', () => {
  assert.match(styles, /#project-list\s+\.project-sessions\s*>\s*ul\s*>\s*li\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/su);
  assert.match(styles, /#project-list\s+\.project-sessions\s*>\s*ul\s*>\s*li\s*>\s*\[data-session-select\][\s\S]{0,180}grid-column:\s*1\s*\/\s*-1/su);
});
