import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

test('platform path grammar is selected centrally by the Node Path Adapter', async () => {
  const directory = new URL('../../src/platform/', import.meta.url);
  const names = await readdir(directory);
  const selectors = [];
  for (const name of names.filter((entry) => entry.endsWith('.js'))) {
    const source = await readFile(new URL(name, directory), 'utf8');
    if (/path\.(?:win32|posix)/u.test(source)) selectors.push(name);
  }
  assert.deepEqual(selectors.sort(), ['node-path-adapter.js'],
    'OS path semantics and portable relative keys belong in the shared adapter');

  const scanner = await readFile(new URL('../../src/platform/legacy-project-scanner.js', import.meta.url), 'utf8');
  assert.match(scanner, /paths\.joinPortableRelativePath\(relativeDirectory, entry\.name\)/u,
    'migration inventory keys must use the shared portable path contract');
  assert.doesNotMatch(scanner, /from 'node:path'/u,
    'the migration scanner must not choose path grammar or format directly');
});

test('filesystem adapters use the shared Node Path Adapter as their default path API', async () => {
  const adapters = [
    ['node-file-system-adapter.js', /pathApi\s*=\s*createNodePathAdapter\(\{\s*platform\s*\}\)\.pathApi/u],
    ['model-file-system-adapter.js', /pathApi\s*=\s*createNodePathAdapter\(\)\.pathApi/u],
  ];
  for (const [name, defaultAdapter] of adapters) {
    const source = await readFile(new URL(`../../src/platform/${name}`, import.meta.url), 'utf8');
    assert.equal(/from 'node:path'/u.test(source), false, `${name} must not select a separate path module`);
    assert.ok(defaultAdapter.test(source), `${name} must default through the shared Node Path Adapter`);
  }
});
