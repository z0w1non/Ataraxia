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
    // 補間を含むテンプレートは実行式を含み得るため候補を残す。
    const code = /\.[cm]?js$/iu.test(file)
      ? line.replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1|\/\/.*$/gu, (part) =>
        part.startsWith('`') && part.includes('${') ? part : ' '.repeat(part.length)) : line;
    let kind;
    if (/\b(?:waitForTimeout|waitForTimeoutAsync)\s*\(/u.test(code)) kind = 'fixed-wait-api';
    else if (/\bawait\s+new\s+Promise\s*\([^;\n]*\bsetTimeout\s*\(/u.test(code)) kind = 'await-delay';
    else if (/\bawait\s+(?:sleep|delay|wait)\s*\(/u.test(code)) kind = 'wait-helper';
    else if (/\bsetInterval\s*\(/u.test(code)) kind = 'interval';
    else if (/\bsetTimeout\s*\(/u.test(code)) kind = 'timer';
    else if (/\bAtomics\.wait(?:Async)?\s*\(|\bStart-Sleep\b/iu.test(code)) kind = 'blocking-or-shell-wait';
    if (kind) results.push({ file, line: index + 1, kind });
  }
  return results;
}

// 名前による候補列挙。注入先や実際の待機時間は呼出し元で確認する。
export function inventoryIndirectWaitReferences(file, source) {
  const pattern = /\b(?:[\w$]+\.)*(?:waitForState|waitFor|waitUntil(?:Ready|Dead)?|sleep|delay)\s*\(/gu;
  return source.split(/\r?\n/u).flatMap((line, index) => {
    const code = line.replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1|\/\/.*$/gu, (part) => ' '.repeat(part.length));
    return [...code.matchAll(pattern)].flatMap((match) => {
      const prefix = code.slice(0, match.index);
      const suffix = code.slice(match.index + match[0].length);
      if (/\bfunction\s*\*?\s*$/u.test(prefix) || /^\s*(?:async\s+)?$/u.test(prefix) && /^[^)]*\)\s*\{/u.test(suffix)) return [];
      return [{ file, line: index + 1, helper: match[0].replace(/\s*\($/u, ''), classification: '呼出し候補・要確認' }];
    });
  });
}

// 名前と同じ行の構文から用途候補を示す。実行経路や時間仕様は個別に確認する。
export function describeWaitReferences(file, source) {
  const lines = source.split(/\r?\n/u);
  const direct = new Set(inventoryDirectDelays(file, source).map(({ line }) => line));
  return inventoryWaitReferences(file, source).map((entry) => {
    const text = lines[entry.line - 1];
    let classification = '用途不明';
    let migration = '呼出し元と観測条件を確認';
    if (direct.has(entry.line)) {
      classification = '直接遅延・要確認';
      migration = '状態通知または実時間の必要性を確認';
    } else if (entry.kind === 'fixed-wait-api' || entry.kind === 'blocking-or-shell-wait') {
      classification = '固定待機候補';
      migration = '状態条件への移行可否を確認';
    } else if (/debounc|throttl/iu.test(text)) {
      classification = '製品時間仕様候補';
      migration = '取消と境界条件を確認';
    } else if (/\breject\b|\bdeadline\b/iu.test(text)) {
      classification = '失敗期限候補';
      migration = '失敗期限と解除を確認';
    } else if (entry.kind === 'interval' || /\bpoll\w*/iu.test(text)) {
      classification = '条件付き待機候補';
      migration = '状態通知の有無を確認';
    }
    const duration = text.match(/,\s*(\d[\d_]*|[\w$]+)\s*\)/u)?.[1] ?? null;
    return { ...entry, classification, duration, migration };
  });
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
  const pattern = /^\s*(?:(?:while|for)\s*\(.*\)\s*)?await\s+new\s+Promise\(\s*\(?\s*([\w$]+)\s*\)?\s*=>\s*setTimeout\(\s*\1\s*,\s*(\d+|[\w$]+)\s*\)\s*\)/u;
  return source.split(/\r?\n/u).flatMap((line, index) => {
    const match = line.match(pattern);
    return match ? [{ file, line: index + 1, duration: match[2] }] : [];
  });
}

// 字下げと直前の条件文は調査の手掛かりとして扱い、実行時の意味は確定しない。
export function describeDelayCandidates(file, source) {
  const lines = source.split(/\r?\n/u);
  return inventoryDirectDelays(file, source).map((entry) => {
    const index = entry.line - 1;
    const indent = (line) => line.match(/^\s*/u)[0].length;
    const depth = indent(lines[index]);
    let loop = lines[index].match(/^\s*((?:while|for)\s*\(.*\))\s*await\b/u)?.[1] ?? null;
    let condition = null;
    let purpose = null;
    for (let i = index - 1; i >= 0; i--) {
      const line = lines[i];
      if (!line.trim() || /^\s*\/\//u.test(line)) continue;
      if (indent(line) >= depth) {
        const guard = line.match(/^\s*if\s*\((.+)\)\s*(?:return|break|continue)\b/u);
        if (guard && !condition) condition = guard[1];
        continue;
      }
      if ((/^\s*(?:while|for)\s*\(/u.test(line) || /^\s*do\s*\{/u.test(line)) && !loop) {
        loop = line.trim();
        if (/^do\s*\{/u.test(loop)) {
          const closing = lines.slice(index + 1).find((next) => indent(next) === indent(line) && /^\s*\}\s*while\s*\(/u.test(next));
          if (closing) loop += ' ' + closing.trim();
        }
        break;
      }
      if (/^\s*[}\]]/u.test(line) || /[{}]\s*$/u.test(line)) break;
    }
    for (let i = index - 1; i >= 0; i--) {
      if (/^\}/u.test(lines[i])) break;
      const match = lines[i].match(/\b(?:async\s+)?function\s+([\w$]+)\s*\(/u);
      if (match) { purpose = match[1]; break; }
    }
    return { ...entry, purpose, classification: loop ? '条件付き待機候補' : '単独待機・要確認',
      condition: loop ? condition : null, loop,
      migration: loop ? '状態通知の有無を確認' : '実時間の必要性を確認' };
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

export function parseWaitAuditArguments(args) {
  if (!Array.isArray(args) || new Set(args).size !== args.length) throw new TypeError('待機監査の引数が不正です。');
  const modes = ['check-fixed', 'review-delays', 'classify-delays', 'classify', 'review-indirect'];
  const selected = args.filter((arg) => modes.includes(arg.slice(2)) && arg.startsWith('--'));
  if (args.some((arg) => arg !== '--details' && !selected.includes(arg)) || selected.length > 1) {
    throw new TypeError('待機監査の操作を一つ指定してください。');
  }
  const mode = selected[0]?.slice(2) ?? 'references';
  const details = args.includes('--details');
  if (details && !['references', 'classify'].includes(mode)) throw new TypeError('この操作では詳細指定を使用できません。');
  return { mode, details };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const { mode, details } = parseWaitAuditArguments(process.argv.slice(2));
  if (mode === 'review-indirect') {
    const include = (file) => /^(?:tests-node\/|src\/electron\/gui-smoke-|src\/electron\/main\.js$)/u.test(file);
    const entries = [...await scan('src/electron', inventoryIndirectWaitReferences, include),
      ...await scan('tests-node', inventoryIndirectWaitReferences, include)];
    const counts = {};
    for (const { helper } of entries) counts[helper] = (counts[helper] ?? 0) + 1;
    process.stdout.write(JSON.stringify({ counts, review_required: true, entries }) + '\n');
  } else if (mode === 'review-delays' || mode === 'classify-delays') {
    const include = (file) => /^(?:tests-node\/|src\/electron\/(?:gui-smoke-|main\.js$))/u.test(file);
    const inventory = mode === 'classify-delays' ? describeDelayCandidates : inventoryDirectDelays;
    const entries = [...await scan('src/electron', inventory, include),
      ...await scan('tests-node', inventory, include)];
    process.stdout.write(JSON.stringify({ review_required: true, entries }) + '\n');
  } else if (mode === 'classify') {
    const entries = [];
    for (const directory of ['src', 'tests-node', 'scripts']) entries.push(...await scan(directory, describeWaitReferences));
    const counts = {};
    for (const { classification } of entries) counts[classification] = (counts[classification] ?? 0) + 1;
    process.stdout.write(JSON.stringify({ counts, review_required: true, ...(details ? { entries } : {}) }) + '\n');
  } else if (mode === 'check-fixed') {
    const entries = await checkFixedTestWaits();
    process.stdout.write(JSON.stringify({ violations: entries }) + '\n');
    if (entries.length) process.exitCode = 1;
  } else {
  const entries = [];
  for (const directory of ['src', 'tests-node', 'scripts']) entries.push(...await scan(directory));
  const counts = {};
  for (const { kind } of entries) counts[kind] = (counts[kind] ?? 0) + 1;
  process.stdout.write(JSON.stringify({ files: new Set(entries.map(({ file }) => file)).size,
    counts, review_required: true, ...(details ? { entries } : {}) }) + '\n');
  }
}
