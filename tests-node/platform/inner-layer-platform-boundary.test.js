import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const platformSpecificBuiltins = /\b(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"]node:(?:fs(?:\/promises)?|path|os|child_process|process|worker_threads|crypto|zlib|buffer|util)(?:['"]|\/)|\bpath\.(?:win32|posix)\b/u;
const runtimePlatformInspection = /\bprocess\.(?:platform|env)\b/u;

test('recognizes Node runtime imports and platform inspection as inner-layer boundary violations', () => {
  for (const source of [
    "import path from 'node:path';",
    'path.win32.resolve(root, child);',
    'path.posix.resolve(root, child);',
    "const fs = require('node:fs/promises');",
    "const os = await import('node:os');",
  ]) assert.match(source, platformSpecificBuiltins);
  assert.match('const selectedPlatform = process.platform;', runtimePlatformInspection);
  assert.match('const settings = process.env;', runtimePlatformInspection);
  assert.match("import { createHash } from 'node:crypto';", platformSpecificBuiltins);
  for (const builtin of ['crypto', 'zlib', 'buffer', 'util']) {
    assert.match(`import value from 'node:${builtin}';`, platformSpecificBuiltins);
  }
  assert.doesNotMatch('const message = "the platform is provided by the adapter";', runtimePlatformInspection);
});

async function listJavaScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listJavaScriptFiles(entryPath));
    else if (/\.(?:c|m)?js$/u.test(entry.name)) files.push(entryPath);
  }
  return files;
}

test('Domain and Application leave Node runtime APIs to Platform and Composition', async () => {
  const violations = [];
  for (const layer of ['src/domain', 'src/application']) {
    for (const file of await listJavaScriptFiles(path.join(repositoryRoot, layer))) {
      const source = await readFile(file, 'utf8');
      if (platformSpecificBuiltins.test(source)) violations.push(`${path.relative(repositoryRoot, file)} imports a Node runtime builtin`);
      if (runtimePlatformInspection.test(source)) violations.push(`${path.relative(repositoryRoot, file)} inspects process.platform or process.env`);
    }
  }
  assert.deepEqual(violations, [], violations.join('\n'));
});
