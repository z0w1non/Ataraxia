import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';

// 引き継ぎ検証で常に照合する規則と実行器のファイル。
export const checkpointPolicyFiles = Object.freeze(['AGENTS.md', 'docs/REQUIREMENTS.md', 'docs/DESIGN_PRINCIPLES.md',
  'package.json', 'package-lock.json', 'scripts/development-checkpoint.js', 'tests-node/test-suites.json',
  'tests-node/run-test-and-prune.js', 'tests-node/node-test-suite-selection.js',
  'tests-node/test-infrastructure/incremental-test-reuse.js', 'tests-node/test-infrastructure/test-source-evidence.js']);

function allowed(file) {
  return typeof file === 'string' && !file.includes('\\') && !file.split('/').some((part) => !part || part === '.' || part === '..')
    && (/^(?:src|scripts|tests-node|docs|configs|locales|assets|data\/default-user|\.agents\/skills)\/[\w./-]+$/u.test(file)
      || ['package.json', 'package-lock.json', 'AGENTS.md'].includes(file));
}

export function parseTestSourceEvidenceArguments(args) {
  const rest = [], files = [];
  for (let index = 0; index < args.length; index++) {
    if (args[index] !== '--evidence-file') { rest.push(args[index]); continue; }
    const file = args[++index];
    if (!allowed(file) || files.includes(file) || files.length >= 50) throw new TypeError('証拠対象のパスが不正です。');
    files.push(file);
  }
  return { args: rest, files };
}

export async function snapshotTestSourceEvidence(root, files) {
  if (!Array.isArray(files) || files.length > 70 || files.some((file) => !allowed(file))
      || new Set(files).size !== files.length) throw new TypeError('証拠対象の範囲が不正です。');
  const base = await realpath(root), evidence = {};
  for (const file of [...files].sort()) {
    const target = path.join(base, file);
    try {
      const info = await lstat(target);
      if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || info.size > 8 * 1024 * 1024
          || path.relative(base, await realpath(target)).split(path.sep).join('/') !== file) {
        throw new Error('証拠対象の実パスまたはサイズが不正です。');
      }
      evidence[file] = createHash('sha256').update(await readFile(target)).digest('hex');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      evidence[file] = null;
    }
  }
  return evidence;
}
