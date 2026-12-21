import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 候補の位置を列挙する。ループや文字列内のコードの意味は手動確認が必要。
export function inventoryWaitReferences(file, source) {
  const results = [];
  const lines = source.split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (/^\s*(?:\/\/|#|\*)/u.test(line)) continue;
    let kind;
    if (/\b(?:waitForTimeout|waitForTimeoutAsync)\s*\(/u.test(line)) kind = 'fixed-wait-api';
    else if (/\bawait\s+new\s+Promise\s*\([^;\n]*\bsetTimeout\s*\(/u.test(line)) kind = 'await-delay';
    else if (/\bawait\s+(?:sleep|delay|wait)\s*\(/u.test(line)) kind = 'wait-helper';
    else if (/\bsetInterval\s*\(/u.test(line)) kind = 'interval';
    else if (/\bsetTimeout\s*\(/u.test(line)) kind = 'timer';
    else if (/\bAtomics\.wait(?:Async)?\s*\(|\bStart-Sleep\b/iu.test(line)) kind = 'blocking-or-shell-wait';
    if (kind) results.push({ file, line: index + 1, kind });
  }
  return results;
}

// 実行文の先頭にある固定待機 API と同期待機を検出する。期限タイマーは対象外とする。
export function findDisallowedFixedTestWaits(file, source) {
  return source.split(/\r?\n/u).flatMap((line, index) => {
    if (/^\s*(?:await\s+)?(?:[\w.]+\.)?waitForTimeout(?:Async)?\s*\(/u.test(line)) {
      return [{ file, line: index + 1, kind: 'fixed-wait-api' }];
    }
    if (/^\s*(?:await\s+)?Atomics\.wait(?:Async)?\s*\(/u.test(line)) {
      return [{ file, line: index + 1, kind: 'blocking-wait' }];
    }
    return [];
  });
}

// 直接待機の候補を示す。ループ内の状態確認間隔かどうかは呼び出し元で確認する。
export function inventoryDirectDelays(file, source) {
  const pattern = /^\s*await\s+new\s+Promise\(\s*\(?\s*([\w$]+)\s*\)?\s*=>\s*setTimeout\(\s*\1\s*,\s*(\d+|[\w$]+)\s*\)\s*\)/u;
  return source.split(/\r?\n/u).flatMap((line, index) => {
    const match = line.match(pattern);
    return match ? [{ file, line: index + 1, duration: match[2] }] : [];
  });
}

async function scan(directory, inventory = inventoryWaitReferences, include = () => true) {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true });
  const found = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const file = directory + '/' + entry.name;
    if (entry.isDirectory()) found.push(...await scan(file, inventory, include));
    else if (entry.isFile() && /\.(?:js|mjs|cjs|ps1)$/iu.test(file) && file !== 'scripts/audit-test-waits.js' && include(file)) {
      found.push(...inventory(file, await readFile(path.join(root, file), 'utf8')));
    }
  }
  return found;
}

export async function checkFixedTestWaits() {
  const include = (file) => /^(?:tests-node\/|src\/electron\/gui-smoke-)/u.test(file);
  return [...await scan('src/electron', findDisallowedFixedTestWaits, include),
    ...await scan('tests-node', findDisallowedFixedTestWaits, include)];
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.some((arg) => !['--details', '--check-fixed', '--review-delays'].includes(arg))) throw new Error('指定できる引数は --details、--check-fixed、--review-delays です。');
  const checkFixed = args.includes('--check-fixed');
  if (args.includes('--review-delays')) {
    const include = (file) => /^(?:tests-node\/|src\/electron\/(?:gui-smoke-|main\.js$))/u.test(file);
    const entries = [...await scan('src/electron', inventoryDirectDelays, include),
      ...await scan('tests-node', inventoryDirectDelays, include)];
    process.stdout.write(JSON.stringify({ review_required: true, entries }) + '\n');
  } else if (checkFixed) {
    const entries = await checkFixedTestWaits();
    process.stdout.write(JSON.stringify({ violations: entries }) + '\n');
    if (entries.length) process.exitCode = 1;
  } else {
  const entries = [];
  for (const directory of ['src', 'tests-node', 'scripts']) entries.push(...await scan(directory));
  const counts = {};
  for (const { kind } of entries) counts[kind] = (counts[kind] ?? 0) + 1;
  process.stdout.write(JSON.stringify({ files: new Set(entries.map(({ file }) => file)).size,
    counts, review_required: true, ...(args.includes('--details') ? { entries } : {}) }) + '\n');
  }
}
