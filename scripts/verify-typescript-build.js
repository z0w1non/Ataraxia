import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';

const isolated = createTestUserDataEnvironment(process.cwd());
async function fingerprint(directory) {
  const hash = createHash('sha256');
  let count = 0;
  async function visit(current) {
    const entries = (await readdir(current, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
    for (const entry of entries) {
      const file = path.join(current, entry.name);
      if (entry.isSymbolicLink()) throw new Error('型出力にリンクがあります。');
      if (entry.isDirectory()) await visit(file);
      else {
        hash.update(path.relative(directory, file).split(path.sep).join('/')).update('\0').update(await readFile(file));
        count++;
      }
    }
  }
  await visit(directory);
  return { count, sha256: hash.digest('hex') };
}

try {
  const samples = [];
  for (const mode of ['incremental', 'incremental', 'clean']) {
    const directory = path.join(isolated.root, mode);
    const start = performance.now();
    const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--project', 'tsconfig.build.json',
      '--outDir', directory, '--tsBuildInfoFile', path.join(isolated.root, mode + '.tsbuildinfo')],
    { encoding: 'utf8', windowsHide: true });
    if (result.status !== 0) throw new Error(result.stdout || result.stderr || '型ビルドが失敗しました。');
    samples.push({ mode, ms: Math.round(performance.now() - start), ...await fingerprint(directory) });
  }
  if (!samples[0].count || samples.some(sample => sample.sha256 !== samples[0].sha256)) {
    throw new Error('差分ビルドとクリーンビルドの型出力が一致しません。');
  }
  console.log(JSON.stringify(samples, null, 2));
} finally { isolated.cleanup(); }
