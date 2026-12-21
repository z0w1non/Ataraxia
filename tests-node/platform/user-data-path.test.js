import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { migrateDesktopData } from '../../src/platform/migrate-desktop-data.js';
import { resolveDesktopDataPaths } from '../../src/platform/user-data-path.js';

test('配布版のプロジェクトと画像は利用者データ領域に置き、合成検証は専用領域を使う', () => {
  const input = { platform: 'win32', packaged: true, executablePath: 'C:\\Apps\\Ataraxia\\Ataraxia.exe',
    userDataRoot: 'C:\\Users\\sample\\AppData\\Local\\Ataraxia' };
  assert.deepEqual(resolveDesktopDataPaths(input), { projects: 'C:\\Users\\sample\\AppData\\Local\\Ataraxia\\projects', data: 'C:\\Users\\sample\\AppData\\Local\\Ataraxia\\data' });
  assert.deepEqual(resolveDesktopDataPaths({ ...input, smokeRoot: 'C:\\Temp\\owned' }),
    { projects: 'C:\\Temp\\owned\\projects', data: 'C:\\Temp\\owned\\data' });
  assert.deepEqual(resolveDesktopDataPaths({ ...input, executablePath: 'relative.exe' }), resolveDesktopDataPaths(input));
  assert.throws(() => resolveDesktopDataPaths({ ...input, userDataRoot: 'relative' }));
});

test('共有Node path Adapterを使用する', async () => {
  const source = await readFile(new URL('../../src/platform/user-data-path.js', import.meta.url), 'utf8');
  assert.match(source, /createNodePathAdapter\(\{ platform \}\)/u);
  assert.doesNotMatch(source, /node:path|path\.(?:win32|posix)/u);
});
