import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { collectRelativeModuleSpecifiers, collectRelativeFileUrlReferences, collectHtmlAssetReferences, collectCssAssetReferences, resolveLocalAssetPath, resolveLocalModulePath } from './source-dependency-audit.js';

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

// 相対 import と import.meta.url 基準のファイル参照を逆向きにたどる。
export function findDependentTests({ sources, changedPaths }) {
  const available = new Set([...sources.keys(), ...changedPaths]);
  const importers = new Map();
  for (const [file, source] of sources) {
    const dependencies = file.endsWith('.html') ? collectHtmlAssetReferences(source).map((reference) => resolveLocalAssetPath(file, reference, available))
      : file.endsWith('.css') ? collectCssAssetReferences(source).map((reference) => resolveLocalAssetPath(file, reference, available))
      : [
      ...collectRelativeModuleSpecifiers(source).map((specifier) => resolveLocalModulePath(file, specifier, available)),
      ...collectRelativeFileUrlReferences(source).map((reference) => resolveLocalAssetPath(file, reference, available)),
      ...collectDynamicUrlReferences(file, source, available),
      ...collectRepositoryRootReferences(file, source, available),
    ];
    for (const dependency of dependencies) {
      if (!dependency) continue;
      if (!importers.has(dependency)) importers.set(dependency, new Set());
      importers.get(dependency).add(file);
    }
  }
  const visited = new Set(changedPaths);
  const pending = [...visited];
  while (pending.length) {
    for (const importer of importers.get(pending.pop()) ?? []) {
      if (!visited.has(importer)) { visited.add(importer); pending.push(importer); }
    }
  }
  return [...visited].filter((file) => file.startsWith('tests-node/') && file.endsWith('.test.js'))
    .map((file) => file.slice('tests-node/'.length)).sort();
}

export async function discoverModuleSources(repositoryRoot) {
  const sources = new Map();
  async function visit(relative) {
    const entries = await readdir(path.join(repositoryRoot, relative), { withFileTypes: true });
    for (const entry of entries) {
      const name = `${relative}/${entry.name}`;
      if (entry.isDirectory() && !entry.name.startsWith('.') && !['node_modules', 'evidence'].includes(entry.name)) await visit(name);
      else if (entry.isFile() && /\.(?:js|mjs|cjs|html|css)$/iu.test(entry.name)) {
        sources.set(name, await readFile(path.join(repositoryRoot, name), 'utf8'));
      }
    }
  }
  for (const root of ['src', 'scripts', 'tests-node']) await visit(root);
  return sources;
}
