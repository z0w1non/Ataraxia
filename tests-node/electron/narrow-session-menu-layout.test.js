import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('expanded Session controls can shrink within the sidebar at narrow viewport widths', async () => {
  const source = await readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8');
  const rules = [
    ['#project-list', /#project-list\s*\{[^}]*min-width:\s*0/u],
    ['Project row', /#project-list\s+li\s*\{[^}]*min-width:\s*0/u],
    ['Project Session section', /\.project-sessions\s*\{[^}]*min-width:\s*0/u],
    ['Project Session list', /\.project-sessions\s+ul\s*\{[^}]*min-width:\s*0/u],
    ['Session export menu', /\.session-export-menu\s*\{[^}]*max-width:\s*100%/u],
    ['Session export menu', /\.session-export-menu\s*\{[^}]*min-width:\s*0/u],
  ];
  for (const [region, expression] of rules) assert.match(source, expression, `${region} must shrink inside its assigned region`);
});
