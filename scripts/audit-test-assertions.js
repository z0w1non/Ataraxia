import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// ソース文字列を保持することの多い識別子を候補抽出に使う。型や重複は別途確認する。
const sourceIdentifier = /\b(?:source|sources|html|css|markup|script|contents|stylesheet|rendererSource|mainSource|moduleSource|main|renderer|styles|ui|flow|probe)\b/iu;

// 行単位の候補を列挙する。削除の可否は実行経路と検出対象を確認して判断する。
export function inventorySourceAssertions(file, source) {
  const found = [];
  for (const [index, line] of source.split(/\r?\n/u).entries()) {
    const text = line.trim();
    if (/^(?:\/\/|\/\*|\*)/u.test(text) || !/\bassert\.(?:match|doesNotMatch|equal|strictEqual|ok)\s*\(/u.test(text)
        || !/\);\s*(?:\/\/.*)?$/u.test(text) || !sourceIdentifier.test(text)) continue;
    const kind = /permission|sandbox|authorization|security|traversal|secret|policy|allowlist/iu.test(text)
      ? 'safety-review' : /(?:querySelector|aria-|role=|class=|<|data-)/iu.test(text) ? 'structure-review' : 'behavior-review';
    found.push({ file, line: index + 1, kind, assertion: text });
  }
  return found;
}

// 複数行の候補は字句上の範囲として記録し、同一の検査とは判定しない。
export function inventoryMultilineSourceAssertions(file, source) {
  const lines = source.split(/\r?\n/u);
  const entries = [];
  for (let index = 0; index < lines.length; index++) {
    if (!/^\s*assert\.(?:match|doesNotMatch|equal|strictEqual|ok)\s*\(/u.test(lines[index])
        || /\);\s*$/u.test(lines[index])) continue;
    const parts = [lines[index].trim()];
    let complete = false;
    for (let next = index + 1; next < Math.min(lines.length, index + 32); next++) {
      if (/^\s*(?:assert\.|test\()/u.test(lines[next])) break;
      parts.push(lines[next].trim());
      if (/\);\s*(?:\/\/.*)?$/u.test(lines[next])) { complete = true; break; }
    }
    const assertion = parts.join('\n');
    if (!sourceIdentifier.test(assertion)) continue;
    const kind = /permission|sandbox|authorization|security|traversal|secret|policy|allowlist/iu.test(assertion)
      ? 'safety-review' : /(?:querySelector|aria-|role=|class=|<|data-)/iu.test(assertion) ? 'structure-review' : 'behavior-review';
    entries.push({ file, line: index + 1, kind, complete, assertion });
  }
  return entries;
}

export function groupMultilineAssertionCandidates(entries) {
  const groups = new Map();
  for (const { file, line, complete, assertion } of entries) {
    if (!complete) continue;
    const key = assertion.split('\n').map((part) => part.trim()).join(' ')
      .replace(/,\s*(?:'[^'\\]*'|"[^"\\]*")\s*\);$/u, ');');
    const locations = groups.get(key) ?? [];
    locations.push({ file, line });
    groups.set(key, locations);
  }
  return [...groups.values()].filter((locations) => locations.length > 1);
}

// 同じファイル内の表記一致を列挙する。変数の指す値や実行経路は人が照合する。
export function groupSameFileAssertionCandidates(entries) {
  const groups = new Map();
  for (const { file, line, assertion, complete = true } of entries) {
    if (!complete) continue;
    const normalized = assertion.split('\n').map((part) => part.trim()).join(' ')
      .replace(/(\/[a-z]*),\s*(?:'[^'\\]*'|"[^"\\]*")\s*\);$/u, '$1);');
    const key = JSON.stringify([file, normalized]);
    const locations = groups.get(key) ?? [];
    if (!locations.some((entry) => entry.line === line)) locations.push({ file, line });
    groups.set(key, locations);
  }
  return [...groups.values()].filter((locations) => locations.length > 1);
}

async function scan(directory) {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true });
  const result = { single: [], multiline: [] };
  for (const entry of entries) {
    const file = directory + '/' + entry.name;
    if (entry.isDirectory()) {
      const nested = await scan(file);
      result.single.push(...nested.single); result.multiline.push(...nested.multiline);
    }
    else if (entry.isFile() && file.endsWith('.test.js')) {
      const source = await readFile(path.join(root, file), 'utf8');
      result.single.push(...inventorySourceAssertions(file, source));
      result.multiline.push(...inventoryMultilineSourceAssertions(file, source));
    }
  }
  return result;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--details')) throw new TypeError('指定できる引数は --details です。');
  const { single: entries, multiline } = await scan('tests-node');
  const counts = {};
  const groups = new Map();
  for (const entry of entries) {
    counts[entry.kind] = (counts[entry.kind] ?? 0) + 1;
    // 複数行の先頭一致は重複と判定しない。変数の意味も手動確認する。
    if (!entry.assertion.endsWith(');') || entry.assertion.includes('`')) continue;
    const locations = groups.get(entry.assertion) ?? [];
    locations.push({ file: entry.file, line: entry.line });
    groups.set(entry.assertion, locations);
  }
  const duplicates = [...groups.values()].filter((locations) => locations.length > 1);
  const multilineCounts = {};
  for (const entry of multiline) multilineCounts[entry.kind] = (multilineCounts[entry.kind] ?? 0) + 1;
  const multilineGroups = groupMultilineAssertionCandidates(multiline);
  const sameFileGroups = groupSameFileAssertionCandidates([...entries, ...multiline]);
  process.stdout.write(JSON.stringify({ candidates: entries.length, counts, duplicate_groups: duplicates.length,
    multiline: { candidates: multiline.length, counts: multilineCounts, incomplete: multiline.filter((entry) => !entry.complete).length,
      duplicate_groups: multilineGroups.length }, same_file_duplicate_groups: sameFileGroups.length,
    review_required: true, ...(args.includes('--details') ? { duplicate_locations: duplicates.slice(0, 50),
      multiline_duplicate_locations: multilineGroups.slice(0, 50), same_file_duplicate_locations: sameFileGroups.slice(0, 50),
      multiline_locations: multiline.slice(0, 50).map(({ file, line, kind, complete }) => ({ file, line, kind, complete })) } : {}) }) + '\n');
}
