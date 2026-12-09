import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

test('閉じたSession操作detailsは管理操作を隠し、開くと共有flex配置へ戻す', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const css = await readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8');
  assert.match(css, /\.session-management-actions:not\(\[open\]\)\s*>\s*\.session-management-controls\s*\{[^}]*display:\s*none\s*;/su);
  for (const disclosure of ['session-agent-profile', 'session-model-parameter-preset', 'session-export-menu']) {
    assert.match(css, new RegExp(`\\.${disclosure}:not\\(\\[open\\]\\)[^\\{]*\\{[^}]*display:\\s*none\\s*;`, 'su'));
  }
  assert.match(css, /\.session-management-controls\s*\{[^}]*display:\s*flex\s*;/su);
});
