import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { collectModuleDependencies, discoverModuleSources } from './changed-module-dependencies.js';
import { findNonLiteralModuleLoads, findRuntimeLoaderBoundaries } from './source-dependency-audit.js';

const digest = (value) => createHash('sha256').update(value).digest('hex');
const safePath = (name) => typeof name === 'string' && /^(?:tests-node|tests\/data|scripts)\/[^\\:]+$/u.test(name)
  && name.split('/').every((part) => part && part !== '.' && part !== '..') && !/[\u0000-\u001f]/u.test(name);
const validHash = (hash) => typeof hash === 'string' && /^[a-f0-9]{64}$/u.test(hash);
const fixedFiles = ['package.json', 'package-lock.json'];
// Gitの改行変換だけを許容する。各ルートの実バイト指紋も別途保持する。
function canonical(name, value) {
  if (!Buffer.isBuffer(value) || !/\.(?:js|mjs|cjs|json|cs|md|html|css|txt)$/iu.test(name)) return value;
  const text = value.toString('utf8');
  return Buffer.from(text).equals(value) ? Buffer.from(text.replace(/\r\n/gu, '\n')) : value;
}

// 製品コードの変更を許容し、テスト定義と共有補助・fixtureは同一に限定する。
export function selectCommonProfileCorpus(left, right, dependencies, unsafe = new Set(), fixtures = []) {
  const same = (name) => {
    if (!left.has(name) || !right.has(name)) return false;
    const a = canonical(name, left.get(name)), b = canonical(name, right.get(name));
    return Buffer.isBuffer(a) ? Buffer.isBuffer(b) && a.equals(b) : a === b;
  };
  const changedFixtures = fixtures.filter((name) => !same(name));
  if (changedFixtures.length) throw new Error('共有テスト入力が一致しません。 ' + changedFixtures.join(', '));
  const candidates = [...left.keys()].filter((name) => name.startsWith('tests-node/') && name.endsWith('.test.js')).sort();
  const selected = [], inputs = new Set(fixtures);
  for (const name of candidates) {
    if (!same(name)) continue;
    const seen = new Set(), pending = [name];
    let valid = true;
    while (pending.length && valid) {
      const file = pending.pop();
      if (seen.has(file)) continue;
      seen.add(file);
      if (file.startsWith('src/')) {
        if (!left.has(file) || !right.has(file)) valid = false;
        continue;
      }
      if (!same(file) || unsafe.has(file)) { valid = false; break; }
      for (const dep of dependencies(file, left)) pending.push(dep);
      const other = [...dependencies(file, right)].sort();
      if (JSON.stringify([...dependencies(file, left)].sort()) !== JSON.stringify(other)) valid = false;
    }
    if (!valid) continue;
    selected.push(name.slice('tests-node/'.length));
    for (const file of seen) if (!file.startsWith('src/')) inputs.add(file);
  }
  if (!selected.length) throw new Error('同一の通常テストがありません。');
  const manifest = { version: 1, tests: selected, inputs: [...inputs].sort().map((name) =>
    [name, digest(left.get(name)), digest(right.get(name))]),
    baseline_test_count: candidates.length,
    current_test_count: [...right.keys()].filter((name) => name.startsWith('tests-node/') && name.endsWith('.test.js')).length };
  return { ...manifest, sha256: digest(JSON.stringify(manifest)) };
}

export async function createCommonProfileCorpus(baselineRoot, currentRoot) {
  async function snapshot(root) {
    const sources = await discoverModuleSources(root);
    const fixtures = new Set(fixedFiles);
    async function visit(relative) {
      const info = await lstat(path.join(root, relative));
      if (info.isSymbolicLink()) throw new Error('テスト入力にリンクがあります。');
      if (info.isDirectory()) {
        for (const entry of await readdir(path.join(root, relative))) {
          if (entry === 'evidence' || entry === 'node_modules' || entry.startsWith('.')) continue;
          await visit(relative + '/' + entry);
        }
      } else if (info.isFile() && (relative.startsWith('tests/data/') || !/\.(?:js|mjs|cjs|html|css)$/iu.test(relative))
          && relative !== 'tests-node/test-suites.json') fixtures.add(relative);
    }
    await visit('tests-node');
    await visit('tests/data');
    for (const name of fixtures) sources.set(name, await readFile(path.join(root, name)));
    sources.set('tests-node/test-suites.json', await readFile(path.join(root, 'tests-node/test-suites.json')));
    // ファイルの実バイトを比較できるよう、ソースの UTF-8 表現を揃える。
    for (const [name, value] of sources) if (typeof value === 'string') sources.set(name, Buffer.from(value));
    return { sources, fixtures };
  }
  const a = await snapshot(baselineRoot), b = await snapshot(currentRoot);
  const fixtureNames = new Set([...a.fixtures, ...b.fixtures]);
  const fixtureChanges = [...fixtureNames].some((name) => !a.sources.has(name) || !b.sources.has(name)
    || !canonical(name, a.sources.get(name)).equals(canonical(name, b.sources.get(name))));
  const unsafe = new Set();
  for (const map of [a.sources, b.sources]) {
    for (const [name, bytes] of map) {
      if (!/^(?:tests-node|scripts)\/.*\.(?:js|mjs|cjs)$/u.test(name)) continue;
      const source = bytes.toString('utf8');
      if (findNonLiteralModuleLoads(source).length || findRuntimeLoaderBoundaries(source).length
          || fixtureChanges && /(?:['"](?:node:)?fs(?:\/promises)?['"]|\b(?:readFile|readdir|readFileSync|readdirSync)\b)/u.test(source)) unsafe.add(name);
    }
  }
  const cache = new Map();
  const availableA = new Set(a.sources.keys()), availableB = new Set(b.sources.keys());
  function dependencies(file, map) {
    if (!/\.(?:js|mjs|cjs|html|css)$/iu.test(file)) return [];
    const key = map === a.sources ? 'a:' + file : 'b:' + file;
    if (!cache.has(key)) cache.set(key, collectModuleDependencies(file, map.get(file).toString('utf8'),
      map === a.sources ? availableA : availableB));
    return cache.get(key);
  }
  return selectCommonProfileCorpus(a.sources, b.sources, dependencies, unsafe, fixedFiles);
}

export function validateCommonProfileCorpus(manifest) {
  if (!manifest || manifest.version !== 1 || !validHash(manifest.sha256)
      || !Array.isArray(manifest.tests) || !manifest.tests.length || !Array.isArray(manifest.inputs)
      || !Number.isSafeInteger(manifest.baseline_test_count) || !Number.isSafeInteger(manifest.current_test_count)) return false;
  const { sha256, ...body } = manifest;
  if (digest(JSON.stringify(body)) !== sha256) return false;
  if (manifest.inputs.some((entry) => !Array.isArray(entry) || entry.length !== 3
      || !validHash(entry[1]) || !validHash(entry[2]))) return false;
  const names = manifest.inputs.map((entry) => entry[0]);
  if (names.some((name) => !safePath(name) && !fixedFiles.includes(name))
      || new Set(names).size !== names.length || manifest.inputs.some((entry) => !validHash(entry[1]))) return false;
  return new Set(manifest.tests).size === manifest.tests.length && manifest.tests.every((name) =>
    typeof name === 'string' && safePath('tests-node/' + name) && name.endsWith('.test.js') && names.includes('tests-node/' + name))
    && manifest.tests.length <= Math.min(manifest.baseline_test_count, manifest.current_test_count);
}

export async function verifyCommonProfileCorpus(root, manifest, side) {
  if (!validateCommonProfileCorpus(manifest) || !['baseline', 'current'].includes(side)) throw new Error('共通コーパスの定義が不正です。');
  const base = await realpath(root);
  for (const [name, baselineHash, currentHash] of manifest.inputs) {
    const target = path.join(base, name);
    const info = await lstat(target);
    if (!info.isFile() || info.isSymbolicLink() || await realpath(target) !== target
        || digest(await readFile(target)) !== (side === 'baseline' ? baselineHash : currentHash)) {
      throw new Error('共通テスト入力が変化しました: ' + name);
    }
  }
  return manifest;
}
