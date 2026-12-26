import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';

async function discover(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('型付きテストのリンクは使用できません。');
    if (entry.isDirectory()) files.push(...await discover(target));
    else if (entry.isFile() && entry.name.endsWith('.test.ts')) files.push(target);
  }
  return files.sort();
}
const files = await discover('tests-node/types');
if (!files.length) throw new Error('型付きテストがありません。');
const result = spawnSync(process.execPath, ['--experimental-strip-types', '--test', ...files], { stdio: 'inherit', windowsHide: true });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
