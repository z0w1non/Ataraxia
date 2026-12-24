import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// ソース文字列を保持することの多い識別子を候補抽出に使う。型や重複は別途確認する。
const sourceIdentifier = /\b(?:source|sources|html|css|markup|script|contents|stylesheet|rendererSource|mainSource|moduleSource|main|renderer|styles|ui|flow|probe)\b/iu;

// 同一関数の断片検査を候補として列挙し、実行条件は別途確認する。
export function inventoryRepeatedFlowFragments(file, source) {
  const groups = new Map();
  for (const block of source.split(/\n(?=test\()/u)) {
    const targets = [...block.matchAll(/const flow = (\w+)\.toString\(\)/gu)];
    if (targets.length !== 1) continue;
    const target = targets[0][1];
    const offset = source.indexOf(block);
    for (const loop of block.matchAll(/for \(const fragment of \[([\s\S]*?)\]\)\s*(?:\{\s*)?assert\.ok\(flow\.includes\(fragment\)/gu)) {
      const line = source.slice(0, offset + loop.index).split('\n').length;
      for (const literal of loop[1].matchAll(/'[^'\\\n]*'|"[^"\\\n]*"/gu)) {
        const key = JSON.stringify([target, literal[0]]);
        const group = groups.get(key) ?? { file, target, literal: literal[0], lines: [] };
        if (!group.lines.includes(line)) group.lines.push(line);
        groups.set(key, group);
      }
    }
  }
  return [...groups.values()].filter(({ lines }) => lines.length > 1);
}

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

// 単純な includes とリテラル正規表現の表記差を候補にする。変数の状態は別途照合する。
export function groupEquivalentAssertionForms(source) {
  const groups = new Map();
  let scope = null;
  const includes = /^assert\.(ok|equal|strictEqual)\(\s*(!?)(\w+)\.includes\(\s*(['"])([A-Za-z0-9_-]+)\4\s*\)\s*(?:,\s*(true|false))?\s*(?:,\s*(?:'[^'\\]*'|"[^"\\]*"))?\s*\);$/u;
  const match = /^assert\.(match|doesNotMatch)\(\s*(\w+)\s*,\s*\/([A-Za-z0-9_-]+)\/u?\s*(?:,\s*(?:'[^'\\]*'|"[^"\\]*"))?\s*\);$/u;
  for (const [index, raw] of source.split(/\r?\n/u).entries()) {
    const line = raw.trim();
    if (/^\}/u.test(raw)) scope = null;
    if (/^test\(/u.test(raw)) scope = index;
    if (scope === null) continue;
    let subject, literal, expected, form;
    const inc = line.match(includes);
    const regex = line.match(match);
    if (inc) {
      if (inc[1] === 'ok' ? inc[6] !== undefined : inc[6] === undefined || inc[2]) continue;
      [, form, , subject, , literal] = inc;
      expected = inc[1] === 'ok' ? !inc[2] : inc[6] === 'true';
      form += inc[2] ? ':negated' : '';
    } else if (regex) {
      [, form, subject, literal] = regex;
      expected = form === 'match';
    } else continue;
    if (!sourceIdentifier.test(subject)) continue;
    const key = JSON.stringify([scope, subject, literal, expected]);
    const group = groups.get(key) ?? { subject, literal, expected, lines: [], forms: new Set() };
    group.lines.push(index + 1);
    group.forms.add(form);
    groups.set(key, group);
  }
  return [...groups.values()].filter(({ forms }) => forms.size > 1)
    .map(({ forms, ...group }) => ({ ...group, forms: [...forms] }));
}

// 最上位の単純な test 宣言だけに所属名を付ける。判別できない場合は空にする。
export function assertionTestNames(source) {
  let current = null;
  return source.split(/\r?\n/u).map((line) => {
    if (/^\}/u.test(line)) current = null;
    const declaration = line.match(/^test\(\s*(['"])([^'"]+)\1\s*,/u);
    if (declaration) current = declaration[2];
    else if (/^test\(/u.test(line)) current = null;
    return current;
  });
}

// 同じ表記でも別テストの入力や状態は異なるため、宣言位置で候補を分ける。
export function partitionAssertionCandidateScopes(groups, sources) {
  const scopes = new Map();
  for (const [file, source] of sources) {
    let current = null;
    scopes.set(file, source.split(/\r?\n/u).map((line, index) => {
      if (/^\}/u.test(line)) current = null;
      if (/^test\(\s*(['"])([^'"]+)\1\s*,/u.test(line)) current = index + 1;
      else if (/^test\(/u.test(line)) current = null;
      return current;
    }));
  }
  const counts = { same_test: 0, cross_test: 0, unknown: 0 };
  for (const group of groups) {
    const locations = group.map(({ file, line }) => scopes.get(file)?.[line - 1] ?? null);
    const kind = locations.some((line) => line === null) ? 'unknown'
      : new Set(locations).size === 1 && new Set(group.map(({ file }) => file)).size === 1 ? 'same_test' : 'cross_test';
    counts[kind]++;
  }
  return counts;
}

// 判定は対象ファイルの指紋が一致する間だけ再利用する。変更後は再確認へ戻す。
export function summarizeAssertionReview(entries, sources, decisions, candidateGroups) {
  const reviewed = new Set();
  const stale = [];
  const digest = (source) => createHash('sha256').update(source.replace(/\r\n/gu, '\n')).digest('hex');
  const locations = new Set(entries.map(({ file, line }) => `${file}:${line}`));
  for (const decision of decisions) {
    const source = sources.get(decision.file);
    if (!source || digest(source) !== decision.sha256 || !decision.target || !decision.reason
        || !Array.isArray(decision.lines) || !decision.lines.length
        || decision.lines.some((line) => !locations.has(`${decision.file}:${line}`))) {
      stale.push(decision.file);
      continue;
    }
    for (const line of decision.lines) reviewed.add(`${decision.file}:${line}`);
  }
  const remainingByTarget = {};
  let single = 0, multiline = 0;
  for (const entry of entries) {
    if (reviewed.has(`${entry.file}:${entry.line}`)) continue;
    if (entry.assertion.includes('\n')) multiline++; else single++;
    const text = entry.assertion;
    const target = entry.kind === 'safety-review' ? '安全境界'
      : /(?:layout|width|height|rect|scroll|bounds|focus)/iu.test(text) ? '配置とフォーカス'
        : /(?:locale|translat|language|label)/iu.test(text) ? '翻訳と表示名'
          : /(?:save|persist|file|store|readFile)/iu.test(text) ? '保存と読取'
            : entry.kind === 'structure-review' ? '画面構造' : '動作とその他';
    remainingByTarget[target] = (remainingByTarget[target] ?? 0) + 1;
  }
  const groupReview = candidateGroups && Object.fromEntries(Object.entries(candidateGroups).map(([kind, groups]) => {
    const pending = groups.filter((group) => group.some(({ file, line }) => !reviewed.has(`${file}:${line}`)));
    return [kind, { total: groups.length, reviewed: groups.length - pending.length, pending: pending.length }];
  }));
  return { reviewed: reviewed.size, remaining: { single, multiline, byTarget: remainingByTarget }, stale,
    ...(groupReview ? { groups: groupReview } : {}) };
}

export async function scanAssertionSources(directory, reviewFiles, io = { readdir, readFile }) {
  const entries = await io.readdir(path.join(root, directory), { withFileTypes: true });
  const result = { single: [], multiline: [], repeatedFlow: [], equivalentForms: [], sources: new Map() };
  for (const entry of entries) {
    const file = directory + '/' + entry.name;
    if (entry.isDirectory()) {
      const nested = await scanAssertionSources(file, reviewFiles, io);
      result.single.push(...nested.single); result.multiline.push(...nested.multiline); result.repeatedFlow.push(...nested.repeatedFlow);
      result.equivalentForms.push(...nested.equivalentForms);
      for (const [name, source] of nested.sources) result.sources.set(name, source);
    }
    else if (entry.isFile() && file.endsWith('.test.js')) {
      const source = await io.readFile(path.join(root, file), 'utf8');
      const single = inventorySourceAssertions(file, source);
      const multiline = inventoryMultilineSourceAssertions(file, source);
      result.single.push(...single);
      result.multiline.push(...multiline);
      if (reviewFiles.has(file) || groupSameFileAssertionCandidates([...single, ...multiline]).length) {
        result.sources.set(file, source);
      }
      result.repeatedFlow.push(...inventoryRepeatedFlowFragments(file, source));
      result.equivalentForms.push(...groupEquivalentAssertionForms(source).map((group) => ({ file, ...group })));
    }
  }
  return result;
}

// 指定したテストだけを行順に確認する。表記一致は候補として返す。
export async function reviewAssertionFile(file, { offset = 0, limit = 40, read } = {}) {
  if (typeof file !== 'string' || !/^tests-node\/(?:[\w-]+\/)*[\w.-]+\.test\.js$/u.test(file)
      || file.split('/').some((part) => part === '.' || part === '..')
      || !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 200) {
    throw new TypeError('テストのパスまたは取得範囲が不正です。');
  }
  let source;
  if (read) source = await read(file);
  else {
    const target = await realpath(path.join(root, file));
    if (path.relative(path.resolve(root, file), target) !== '') throw new Error('テストの実パスが対象外です。');
    const info = await stat(target);
    if (!info.isFile() || info.size > 2 * 1024 * 1024) throw new Error('テストの読取上限を超えています。');
    source = await readFile(target, 'utf8');
  }
  if (typeof source !== 'string') throw new TypeError('テストを読み取れません。');
  const single = inventorySourceAssertions(file, source);
  const multiline = inventoryMultilineSourceAssertions(file, source);
  const entries = [...single, ...multiline].sort((a, b) => a.line - b.line);
  const groups = groupSameFileAssertionCandidates(entries);
  const testNames = assertionTestNames(source);
  const page = entries.slice(offset, offset + limit).map(({ line, kind, assertion, complete = true }) => ({
    line, kind, complete, test_name: testNames[line - 1] ?? null,
    assertion: assertion.slice(0, 1024), truncated: assertion.length > 1024,
  }));
  const next = offset + page.length;
  return { file, total: entries.length, next_offset: next < entries.length ? next : null, entries: page,
    equivalent_form_groups: groupEquivalentAssertionForms(source),
    same_file_scope_counts: partitionAssertionCandidateScopes(groups, new Map([[file, source]])),
    same_file_groups: groups.slice(0, 200), omitted_groups: Math.max(0, groups.length - 200) };
}

function parseAuditArguments(args) {
  const options = {};
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    if (flag === '--details' && !options.details) { options.details = true; continue; }
    const key = { '--file': 'file', '--offset': 'offset', '--limit': 'limit' }[flag];
    const value = args[++index];
    if (!key || Object.hasOwn(options, key) || !value || (key !== 'file' && !/^\d+$/u.test(value))) {
      throw new TypeError('引数は --details または --file と --offset、--limit です。');
    }
    options[key] = key === 'file' ? value : Number(value);
  }
  if (!options.file && (options.offset !== undefined || options.limit !== undefined)) throw new TypeError('範囲指定には --file が必要です。');
  return options;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const options = parseAuditArguments(process.argv.slice(2));
  if (options.file) {
    process.stdout.write(JSON.stringify(await reviewAssertionFile(options.file, options)) + '\n');
  } else {
    const decisions = JSON.parse(await readFile(path.join(root, 'tests-node/test-infrastructure/assertion-review-decisions.json'), 'utf8'));
    const { single: entries, multiline, repeatedFlow, equivalentForms, sources } =
      await scanAssertionSources('tests-node', new Set(decisions.map(({ file }) => file)));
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
  const review = summarizeAssertionReview([...entries, ...multiline], sources, decisions, {
    sameFile: sameFileGroups, crossFile: duplicates.filter((group) => new Set(group.map(({ file }) => file)).size > 1),
    multiline: multilineGroups,
  });
  process.stdout.write(JSON.stringify({ candidates: entries.length, counts, duplicate_groups: duplicates.length,
    multiline: { candidates: multiline.length, counts: multilineCounts, incomplete: multiline.filter((entry) => !entry.complete).length,
      duplicate_groups: multilineGroups.length }, same_file_duplicate_groups: sameFileGroups.length,
    repeated_flow_candidates: repeatedFlow.length, equivalent_form_candidates: equivalentForms.length,
    same_file_scope_counts: partitionAssertionCandidateScopes(sameFileGroups, sources),
    review, review_required: Boolean(review.remaining.single || review.remaining.multiline || review.stale.length),
    ...(options.details ? { equivalent_form_locations: equivalentForms.slice(0, 50),
      repeated_flow_locations: repeatedFlow.slice(0, 50), duplicate_locations: duplicates.slice(0, 50),
      multiline_duplicate_locations: multilineGroups.slice(0, 50), same_file_duplicate_locations: sameFileGroups.slice(0, 50),
      multiline_locations: multiline.slice(0, 50).map(({ file, line, kind, complete }) => ({ file, line, kind, complete })) } : {}) }) + '\n');
  }
}
