import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createWindows7zExtractor } from '../src/platform/windows-7z-extraction.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';

if (process.platform !== 'win32' || process.argv.slice(2).join(' ') !== '--synthetic') throw new Error('明示実行が必要です。');
const isolated = createTestUserDataEnvironment(process.cwd());
try {
  const source = path.join(isolated.root, 'fixture'), destination = path.join(isolated.root, 'expanded');
  await mkdir(source); await mkdir(destination);
  await writeFile(path.join(source, 'example file.txt'), 'synthetic');
  const archive = path.join(isolated.root, 'fixture.7z');
  const tar = path.join(process.env.SystemRoot, 'System32', 'tar.exe');
  await promisify(execFile)(tar, ['-acf', archive, '-C', isolated.root, 'fixture'], { windowsHide: true, timeout: 30000 });
  const result = await createWindows7zExtractor()(archive, destination, 1024);
  if (await readFile(path.join(destination, 'fixture', 'example file.txt'), 'utf8') !== 'synthetic') throw new Error('展開結果が不正です。');
  console.log(JSON.stringify({ ...result, synthetic: true }));
} finally { isolated.cleanup(); }
