import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

async function sourceFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(target));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(target);
  }
  return files;
}

test('Application layer does not import Node built-ins or use Node Buffer', async () => {
  const root = fileURLToPath(new URL('../../src/application/', import.meta.url));
  for (const file of await sourceFiles(root)) {
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, /from\s+['"]node:/u, `${path.basename(file)} must receive platform behavior through Ports`);
    assert.doesNotMatch(source, /\bBuffer\b/u, `${path.basename(file)} must use Web byte APIs`);
  }
});
