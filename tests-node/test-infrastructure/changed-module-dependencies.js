import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { collectRelativeModuleSpecifiers, collectRelativeFileUrlReferences, collectHtmlAssetReferences, collectCssAssetReferences, resolveLocalAssetPath, resolveLocalModulePath, findNonLiteralModuleLoads, findRuntimeLoaderBoundaries } from './source-dependency-audit.js';

// 同じソース内容の import 解析を一回の選択処理内で共有する。
export function createModuleSpecifierReader(parse = collectRelativeModuleSpecifiers) {
  const parsed = new Map();
  return (source) => {
    if (!parsed.has(source)) parsed.set(source, parse(source));
    return parsed.get(source);
  };
}

// 外部パッケージ専用ローダーと固定のワーカー本文を監査した内容。
// 内容が変われば監査をやり直すまで全件へ戻す。
const auditedRuntimeBoundaries = new Map([
  // bridgeは固定のelectron応答を返すVM内の偽require、評価テストの動的importは文字列fixture。
  ['tests-node/electron/project-bridge.test.js', '7470cafa520b7dc7f9b26add78f94cfa4c44a2e1abba53841a3eb58aebbf8d53'],
  ['tests-node/test-infrastructure/test-detection-evaluation.test.js', '6c88d084454a46413fc51a2f260d98f362b98d02aa4e5561ba4d1e3e07fca5ec'],
  // 表示・非表示スモークのcreateRequireは固定のelectronだけを読み込む。
  ['tests-node/run-electron-gui-smoke.js', '9f217383595ef64cb663fe5aeefd92883398d3efde802b24d03b42333f4ee7b1'],
  ['tests-node/run-electron-hidden-ui-smoke.js', 'ef87b5b0d578478f664cb0a4399bf0bd3df2a1e00a8746c16150c081828e9eda'],
  ['scripts/ensure-electron-windows-sandbox-access.js', 'b7651115b799261397abf6b3eee311fbbb91f602101814021920587952914390'],
  ['src/platform/lmstudio-sdk-tokenizer-adapter.js', '8bffd68f0526296bb6d1f67077c1bb61a9c0526e769497a168e807e09e868195'],
  ['src/platform/node-command-regex-matcher.js', '9a74e27c045113f13ed92898f160157b7d4193a823cc36a7851da12874974af0'],
  ['tests-node/test-infrastructure/legacy-source-classification.test.js', '70c2614d9a24aeb974f2f92de79879317663a9858d16ce45aa2605a166eed49a'],
  // 固定のelectronパッケージと固定引数のGitだけを読み込む。変更時は再監査する。
  ['tests-node/run-electron-node-suite.js', 'cb678e523d206fb4f87e192403a5d0f8afe6c374390e2dbd163f9bf8b5295826'],
  ['tests-node/run-electron-runtime-smoke.js', 'e7abeff9eb07db88c9f17212360e2485c34dda44d129b5038446d31dd7bb0f33'],
  ['tests-node/run-electron-safe-storage-smoke.js', '96534e89a42d5463f311e78720f7edaf5e1dd29228fa4757663d48133b465096'],
  ['tests-node/run-native-picker-smoke.js', '8625dcbeb34cbe87b5bf443af90c577878f77a4c2f7f8ba0d23b189fe12581fa'],
  // 比較器は所有マーカーを検証した試験領域のアプリと固定パッケージだけを起動する。
  ['tests-node/react-migration-electron.cjs', '06964f013f40ca31822bb1bbfdb4ce666afb63f952a5a87281c82ff4c834a89d'],
  ['tests-node/run-react-migration-comparison.js', '82dbcb67ec392058377271b92a92007fe60b6ea635aec43a3533675523b0d9ca'],
  ['tests-node/run-vite-trial.js', 'd54c25d23db29f27b49a08d4ed15ec27eee466f93687811fc2083bac28f88788'],
  ['tests-node/vite-trial-electron.cjs', 'ce02a963ca015b23e4928e6b1c73a9ea9d742dbc3f596e8c75f770fd9628b197'],
]);

// 通常テストと補助モジュールの未確定ローダーは、逆依存を限定できない。
export function findUnboundedRuntimeImports(sources) {
  return [...sources].filter(([file, source]) => /^(?:src|scripts|tests-node)\/[^\r\n]*\.(?:js|mjs|cjs)$/u.test(file)
    && (findNonLiteralModuleLoads(source).length || findRuntimeLoaderBoundaries(source).length)
    && auditedRuntimeBoundaries.get(file) !== createHash('sha256').update(source.replace(/\r\n/gu, '\n')).digest('hex'))
    .map(([file]) => file).sort();
}

export function widenForUnboundedRuntimeImports(selection, testFiles, unboundedImports) {
  return unboundedImports.length ? { suites: ['all'], files: [...testFiles], fallback: true } : selection;
}

// 共有資源と複数の製品モジュールから直接参照される変更は全件へ広げる。
// この検査補助は全体スモークと機能別スモークの両方からだけ利用される。
const auditedGuiSmokeConsumers = new Map([
  'settings-drawers', 'command-policy', 'display-settings', 'model-parameters',
  'model-presets', 'model-profiles', 'media', 'mcp-tools',
].map((name) => [`src/electron/gui-smoke-${name}.js`, ['src/electron/gui-smoke-feature-port.js', 'src/electron/main.js']]));

export function findSharedChangedDependencies({ sources, changedPaths, moduleSpecifiers = collectRelativeModuleSpecifiers }) {
  const changed = new Set(changedPaths);
  const shared = new Set(changedPaths.filter((file) => /^locales\//u.test(file)
    || /^src\/.+\.css$/u.test(file) || /^src\/.+-ipc\.js$/u.test(file)));
  const modules = [...changed].filter((file) => file.startsWith('src/') && file.endsWith('.js') && !shared.has(file));
  if (!modules.length) return [...shared].sort();
  const available = new Set([...sources.keys(), ...changed]);
  const importers = new Map(modules.map((file) => [file, new Set()]));
  for (const [file, source] of sources) {
    if (!file.startsWith('src/') || !/\.(?:js|mjs|cjs)$/u.test(file)) continue;
    for (const specifier of moduleSpecifiers(source)) {
      const target = resolveLocalModulePath(file, specifier, available);
      const consumers = importers.get(target);
      if (consumers && file !== target) {
        consumers.add(file);
      }
    }
  }
  for (const [target, consumers] of importers) {
    if (consumers.size <= 1) continue;
    const audited = auditedGuiSmokeConsumers.get(target);
    if (!audited || consumers.size !== audited.length || !audited.every((file) => consumers.has(file))) shared.add(target);
  }
  return [...shared].sort();
}

export function widenForSharedChangedDependencies(selection, testFiles, shared) {
  return shared.length ? { suites: ['all'], files: [...testFiles], fallback: true } : selection;
}

export function describeTestSelection(mappedTests, dependentTests) {
  const mapped = new Set(mappedTests);
  const dependent = new Set(dependentTests);
  return [...new Set([...mapped, ...dependent])].sort().map((file) => ({
    file, reasons: [...(mapped.has(file) ? ['明示対応'] : []), ...(dependent.has(file) ? ['逆依存'] : [])],
  }));
}

export function assessTestSelection({ selected, expected, inventoryCount }) {
  const files = new Set(selected);
  const missing = [...new Set(expected)].filter((file) => !files.has(file)).sort();
  return { selected_count: files.size, inventory_count: inventoryCount, missing, passed: missing.length === 0 };
}

export function dependencyCacheKey({ sources, changedPaths }) {
  const hash = createHash('sha256').update('ataraxia-dependency-selection-v1\n');
  for (const [file, source] of [...sources].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    hash.update(JSON.stringify([file, source])).update('\n');
  }
  return hash.update(JSON.stringify([...new Set(changedPaths)].sort())).digest('hex');
}

function selectionDigest(key, files) {
  return createHash('sha256').update(JSON.stringify([key, files])).digest('hex');
}

export async function findDependentTestsWithCache({ sources, changedPaths, cache, moduleSpecifiers,
  findFiles = findDependentTests }) {
  const key = dependencyCacheKey({ sources, changedPaths });
  let saved;
  try { saved = await cache.read(); } catch { /* 再解析する */ }
  if (saved?.key === key && Array.isArray(saved.files)
      && saved.files.every((file) => typeof file === 'string' && file.endsWith('.test.js')
        && sources.has(`tests-node/${file}`))
      && saved.digest === selectionDigest(key, saved.files)) {
    return { files: saved.files, cacheHit: true };
  }
  const files = await findFiles({ sources, changedPaths, moduleSpecifiers });
  try { await cache.write({ key, files, digest: selectionDigest(key, files) }); } catch { /* キャッシュは任意 */ }
  return { files, cacheHit: false };
}

export function createDependencySelectionCache(repositoryRoot) {
  const directory = path.join(repositoryRoot, 'node_modules', '.cache', 'ataraxia');
  const file = path.join(directory, 'dependency-selection.json');
  return {
    async read() { return JSON.parse(await readFile(file, 'utf8')); },
    async write(entry) {
      await mkdir(directory, { recursive: true });
      const temporary = path.join(directory, `dependency-selection-${randomUUID()}.tmp`);
      await writeFile(temporary, JSON.stringify(entry), { flag: 'wx' });
      try { await rename(temporary, file); }
      finally { await rm(temporary, { force: true }); }
    },
  };
}

// 補間がファイル名だけの場合、固定されたディレクトリ内を保守的に選ぶ。
function collectDynamicUrlReferences(file, source, available) {
  const references = [];
  const pattern = /\bnew\s+URL\s*\(\s*\x60(\.{1,2}\/[^\x60$\r\n]*\/|\.{1,2}\/)\$\{[\w$]+\}(\.[a-zA-Z0-9]+)?\x60\s*,\s*import\.meta\.url\s*\)/gu;
  for (const match of source.matchAll(pattern)) {
    const directory = path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1])).replace(/\/$/u, '');
    if (directory === '..' || directory.startsWith('../') || path.posix.isAbsolute(directory)) continue;
    for (const candidate of available) {
      if (path.posix.dirname(candidate) === directory && (!match[2] || path.posix.extname(candidate) === match[2])) {
        references.push(candidate);
      }
    }
  }
  // 固定ディレクトリと変数を文字列連結するURLも同じ範囲で追跡する。
  const concatenated = /\bnew\s+URL\s*\(\s*(['"])(\.{1,2}\/[^'"\r\n]*\/|\.{1,2}\/)\1\s*\+\s*[\w$]+(?:\.[\w$]+)*(?:\s*\+\s*(['"])(\.[a-zA-Z0-9]+)\3)?\s*,\s*(import\.meta\.url|document\.baseURI)\s*\)/gu;
  for (const match of source.matchAll(concatenated)) {
    // mainWindow.loadFile が指定する文書を基準にする。任意の文書の基準URLは推測しない。
    const baseFile = match[5] === 'import.meta.url' ? file
      : file === 'src/electron/main.js' ? 'src/electron/index.html' : null;
    if (!baseFile) continue;
    const directory = path.posix.normalize(path.posix.join(path.posix.dirname(baseFile), match[2])).replace(/\/$/u, '');
    if (directory === '..' || directory.startsWith('../') || path.posix.isAbsolute(directory)) continue;
    for (const candidate of available) {
      if (path.posix.dirname(candidate) === directory && (!match[4] || path.posix.extname(candidate) === match[4])) {
        references.push(candidate);
      }
    }
  }
  return references;
}

// ディレクトリ列挙による検査は、直下の追加・変更・削除にも依存する。
function collectDirectoryReadReferences(file, source, available) {
  const references = [];
  const declarations = /\b(?:const|let|var)\s+([\w$]+)\s*=\s*fileURLToPath\s*\(\s*new\s+URL\s*\(\s*(['"])(\.{1,2}\/[^'"]*\/)\2\s*,\s*import\.meta\.url\s*\)\s*\)/gu;
  for (const [, variable, , reference] of source.matchAll(declarations)) {
    const escaped = variable.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    if (!new RegExp(`\\breaddir(?:Sync)?\\s*\\(\\s*${escaped}\\s*[,)]`, 'u').test(source)) continue;
    const directory = path.posix.normalize(path.posix.join(path.posix.dirname(file), reference)).replace(/\/$/u, '');
    if (directory === '..' || directory.startsWith('../') || path.posix.isAbsolute(directory)) continue;
    for (const candidate of available) if (path.posix.dirname(candidate) === directory) references.push(candidate);
  }
  return references;
}

// import.meta.url からリポジトリルートまでの移動を確認できる定数だけを使う。
function collectRepositoryRootReferences(file, source, available) {
  const roots = new Set();
  const declarations = /\bconst\s+([\w$]+)\s*=\s*path\.resolve\s*\(\s*path\.dirname\s*\(\s*fileURLToPath\s*\(\s*import\.meta\.url\s*\)\s*\)((?:\s*,\s*(['"])(?:\.\.?\/?)+\3)+)\s*\)/gu;
  for (const match of source.matchAll(declarations)) {
    const segments = [...match[2].matchAll(/(['"])([^'"]+)\1/gu)].map((part) => part[2]);
    if (path.posix.normalize(path.posix.join(path.posix.dirname(file), ...segments)) === '.') roots.add(match[1]);
  }
  const urlDeclarations = /\bconst\s+([\w$]+)\s*=\s*new\s+URL\s*\(\s*(['"])(\.\.?\/(?:\.\.\/|\.\/)*?)\2\s*,\s*import\.meta\.url\s*\)/gu;
  for (const match of source.matchAll(urlDeclarations)) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), match[3])).replace(/\/$/u, '');
    if (target === '.') roots.add(match[1]);
  }
  const references = [];
  const calls = /\bpath\.(?:join|resolve)\s*\(\s*([\w$]+)((?:\s*,\s*(['"])[^'"\r\n]+\3)+)\s*\)/gu;
  for (const match of source.matchAll(calls)) {
    if (!roots.has(match[1])) continue;
    const segments = [...match[2].matchAll(/,\s*(['"])([^'"\r\n]+)\1/gu)].map((part) => part[2]);
    if (segments.some((part) => path.posix.isAbsolute(part) || part.includes('\\'))) continue;
    const target = resolveLocalAssetPath('repository-root.js', segments.join('/'), available);
    if (target) references.push(target);
  }
  // ファイル名だけが補間される参照は、同じディレクトリ・拡張子の候補を選ぶ。
  const dynamicFiles = /\bpath\.(?:join|resolve)\s*\(\s*([\w$]+)\s*,\s*(['"])([^'"\r\n]+)\2\s*,\s*\x60\$\{[\w$]+\}(\.[a-zA-Z0-9]+)\x60\s*\)/gu;
  for (const match of source.matchAll(dynamicFiles)) {
    if (!roots.has(match[1])) continue;
    const directory = match[3];
    if (path.posix.isAbsolute(directory) || directory.includes('\\')
        || directory.split('/').some((part) => !part || part === '.' || part === '..')) continue;
    for (const candidate of available) {
      if (path.posix.dirname(candidate) === directory && path.posix.extname(candidate) === match[4]) {
        references.push(candidate);
      }
    }
  }
  // 読取APIへ直接渡す可変ファイル名は、確認済みルートの直下候補を選ぶ。
  const readDynamicFiles = /\breadFile(?:Sync)?\s*\(\s*path\.(?:join|resolve)\s*\(\s*([\w$]+)((?:\s*,\s*(['"])[^'"\r\n]+\3)+)\s*,\s*[\w$]+(?:\.[\w$]+)*\s*\)/gu;
  for (const match of source.matchAll(readDynamicFiles)) {
    if (!roots.has(match[1])) continue;
    const segments = [...match[2].matchAll(/,\s*(['"])([^'"\r\n]+)\1/gu)].map((part) => part[2]);
    if (segments.some((part) => path.posix.isAbsolute(part) || part.includes('\\')
        || part.split('/').some((segment) => !segment || segment === '.' || segment === '..'))) continue;
    const directory = segments.join('/');
    for (const candidate of available) if (path.posix.dirname(candidate) === directory) references.push(candidate);
  }
  const urls = /\bnew\s+URL\s*\(\s*(['"])([^'"\r\n]+)\1\s*,\s*([\w$]+)\s*\)/gu;
  for (const match of source.matchAll(urls)) {
    if (!roots.has(match[3])) continue;
    const reference = match[2];
    if (reference.endsWith('/')) {
      const directory = path.posix.normalize(reference).replace(/\/$/u, '');
      if (directory === '..' || directory.startsWith('../') || path.posix.isAbsolute(directory)) continue;
      for (const candidate of available) if (candidate.startsWith(`${directory}/`)) references.push(candidate);
    } else {
      const target = resolveLocalAssetPath('repository-root.js', reference, available);
      if (target) references.push(target);
    }
  }
  return references;
}

// 相対 import と import.meta.url 基準のファイル参照を逆依存表にまとめる。
export function collectModuleDependencies(file, source, available, moduleSpecifiers = collectRelativeModuleSpecifiers) {
  const dependencies = file.endsWith('.html') ? collectHtmlAssetReferences(source).map((reference) => resolveLocalAssetPath(file, reference, available))
    : file.endsWith('.css') ? collectCssAssetReferences(source).map((reference) => resolveLocalAssetPath(file, reference, available))
    : [
      ...moduleSpecifiers(source).map((specifier) => resolveLocalModulePath(file, specifier, available)),
      ...collectRelativeFileUrlReferences(source).map((reference) => resolveLocalAssetPath(file, reference, available)),
      ...collectDynamicUrlReferences(file, source, available),
      ...collectDirectoryReadReferences(file, source, available),
      ...collectRepositoryRootReferences(file, source, available),
    ];
  return [...new Set(dependencies.filter(Boolean))].sort();
}

export function buildModuleImporters({ sources, changedPaths = [], moduleSpecifiers = collectRelativeModuleSpecifiers }) {
  const available = new Set([...sources.keys(), ...changedPaths]);
  const importers = new Map();
  for (const [file, source] of sources) {
    const dependencies = collectModuleDependencies(file, source, available, moduleSpecifiers);
    for (const dependency of dependencies) {
      if (!dependency) continue;
      if (!importers.has(dependency)) importers.set(dependency, new Set());
      importers.get(dependency).add(file);
    }
  }
  return importers;
}

export function findDependentPaths({ sources, changedPaths, moduleSpecifiers, importers = buildModuleImporters({ sources, changedPaths, moduleSpecifiers }) }) {
  const visited = new Set(changedPaths);
  const pending = [...visited];
  while (pending.length) {
    for (const importer of importers.get(pending.pop()) ?? []) {
      if (!visited.has(importer)) { visited.add(importer); pending.push(importer); }
    }
  }
  return visited;
}

export function findDependentTests(options) {
  return [...findDependentPaths(options)].filter((file) => file.startsWith('tests-node/') && file.endsWith('.test.js'))
    .map((file) => file.slice('tests-node/'.length)).sort();
}

export async function discoverModuleSources(repositoryRoot) {
  const sources = new Map();
  async function visit(relative) {
    const entries = await readdir(path.join(repositoryRoot, relative), { withFileTypes: true });
    for (const entry of entries) {
      const name = `${relative}/${entry.name}`;
      if (entry.isDirectory() && !entry.name.startsWith('.') && !['node_modules', 'evidence'].includes(entry.name)) await visit(name);
      else if (entry.isFile() && /\.(?:js|mjs|cjs|ts|tsx|html|css)$/iu.test(entry.name)) {
        sources.set(name, await readFile(path.join(repositoryRoot, name), 'utf8'));
      }
    }
  }
  for (const root of ['src', 'scripts', 'tests-node']) await visit(root);
  return sources;
}
