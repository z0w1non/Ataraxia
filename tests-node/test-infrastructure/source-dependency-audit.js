import path from 'node:path';
import { isBuiltin } from 'node:module';

export function collectExternalModuleSpecifiers(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const found = new Set();
  const patterns = [
    /^\s*(?:import|export)\s+(?:[^;'"`]*?\s+from\s*)?(['"])([^'"\r\n]+)\1/gmu,
    /\b(?:import|require)\s*\(\s*(['"])([^'"\r\n]+)\1\s*\)/gu,
  ];
  for (const pattern of patterns) for (const match of source.matchAll(pattern)) {
    if (!match[2].startsWith('.')) found.add(match[2]);
  }
  return [...found].sort();
}

export function packageNameForSpecifier(specifier) {
  if (typeof specifier !== 'string' || !specifier) throw new TypeError('Module specifier is required.');
  if (specifier.startsWith('.') || isBuiltin(specifier)) return null;
  if (specifier.startsWith('node:') || /^[./]|^[a-z][a-z\d+.-]*:/iu.test(specifier)) {
    throw new TypeError(`Unknown module specifier: ${specifier}`);
  }
  const parts = specifier.split('/');
  if (specifier.startsWith('@')) {
    if (parts.length < 2 || !parts[0].slice(1) || !parts[1]) throw new TypeError('Invalid scoped package.');
    return parts.slice(0, 2).join('/');
  }
  return parts[0];
}

function collectBuiltinImports(source, modulePattern) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const builtin = String.raw`["'](?:node:)?${modulePattern}["']`;
  const patterns = [
    ['import', new RegExp(String.raw`\bimport\s+(?:[^;'"]*?\bfrom\s*)?${builtin}`, 'u')],
    ['require', new RegExp(String.raw`\brequire\s*\(\s*${builtin}\s*\)`, 'u')],
    ['dynamic-import', new RegExp(String.raw`\bimport\s*\(\s*${builtin}\s*\)`, 'u')],
    ['re-export', new RegExp(String.raw`\bexport\s+[^;'"]*?\bfrom\s*${builtin}`, 'u')],
  ];
  return patterns.filter(([, pattern]) => pattern.test(source)).map(([kind]) => kind);
}

export function collectChildProcessImports(source) {
  return collectBuiltinImports(source, 'child_process');
}

// Electron の shell が OS に委譲する直接呼び出しを分類する。
export function collectElectronShellBoundaries(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  return [...new Set([...source.matchAll(/\bshell\.(openExternal|openPath|showItemInFolder|trashItem)\s*\(/gu)]
    .map((match) => match[1]))].sort();
}

export function collectFileSystemImports(source) {
  return collectBuiltinImports(source, 'fs(?:/promises)?');
}

export function collectNetworkBoundaries(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const modules = ['http', 'https', 'dns', 'net', 'tls', 'dgram'];
  const boundaries = modules.filter((name) => collectBuiltinImports(source,
    name === 'dns' ? 'dns(?:/promises)?' : name).length > 0);
  if (/\bglobalThis\.fetch\b|(?<![\w.])fetch\s*\(/u.test(source)) boundaries.push('fetch');
  return boundaries;
}

function isLocalAssetReference(reference) {
  const value = reference.trim();
  return value.length > 0
    && !value.startsWith('#')
    && !value.startsWith('/')
    && !value.startsWith('//')
    && !/^[a-z][a-z\d+.-]*:/iu.test(value);
}

export function collectHtmlAssetReferences(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const references = [];
  const pattern = /\b(?:src|href)\s*=\s*(["'])(.*?)\1/giu;
  for (const match of source.matchAll(pattern)) {
    if (isLocalAssetReference(match[2])) references.push(match[2].trim());
  }
  return [...new Set(references)];
}

export function collectCssAssetReferences(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const references = [];
  const pattern = /url\(\s*(?:(["'])(.*?)\1|([^)]*?))\s*\)/giu;
  for (const match of source.matchAll(pattern)) {
    const reference = (match[2] ?? match[3] ?? '').trim();
    if (isLocalAssetReference(reference)) references.push(reference);
  }
  for (const match of source.matchAll(/@import\s+(["'])([^"'\r\n]+)\1/giu)) {
    if (isLocalAssetReference(match[2])) references.push(match[2].trim());
  }
  return [...new Set(references)];
}

export function collectJsonPathReferences(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const document = JSON.parse(source.replace(/^\uFEFF/u, ''));
  const references = [];
  function visit(value, key = '', insidePaths = false) {
    if (typeof value === 'string' && (/_path$/iu.test(key) || key === 'executable' || (insidePaths && /_directory$/iu.test(key))
        || (/_directory$/iu.test(key) && /[\\/]/u.test(value)))
        && (!/_directory$/iu.test(key) || insidePaths || /[\\/]/u.test(value))
        && (!(/_path$/iu.test(key) || key === 'executable') || /\.[a-z\d]{1,8}$/iu.test(value.trim()))
        && isLocalAssetReference(value)) references.push(value.trim());
    else if (Array.isArray(value)) value.forEach((item) => visit(item, '', insidePaths));
    else if (value && typeof value === 'object') {
      for (const [childKey, childValue] of Object.entries(value)) visit(childValue, childKey, insidePaths || childKey === 'paths');
    }
  }
  visit(document);
  return [...new Set(references)];
}

export function collectJsonExistingFileReferences(source, importerPath, availablePaths) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  if (typeof importerPath !== 'string' || !(availablePaths instanceof Set)) {
    throw new TypeError('Importer path and tracked file paths are required.');
  }
  const document = JSON.parse(source.replace(/^\uFEFF/u, ''));
  const references = [];
  function visit(value, key = '') {
    if (typeof value === 'string') {
      const candidate = value.trim();
      const pathLikeKey = /(?:path|file|prompt|schema|contract|template|script|asset)/iu.test(key);
      const pathLikeValue = candidate.length > 0 && !/\s/u.test(candidate)
        && !/^[a-z][a-z\d+.-]*:/iu.test(candidate);
      if (pathLikeKey && pathLikeValue && resolveLocalAssetPath(importerPath, candidate, availablePaths)) {
        references.push(candidate);
      }
    } else if (Array.isArray(value)) value.forEach((item) => visit(item, key));
    else if (value && typeof value === 'object') {
      for (const [childKey, childValue] of Object.entries(value)) visit(childValue, childKey);
    }
  }
  visit(document);
  return [...new Set(references)];
}

export function resolveLocalAssetPath(importerPath, reference, availablePaths) {
  if (typeof importerPath !== 'string' || typeof reference !== 'string' || !isLocalAssetReference(reference)) return null;
  let decoded;
  try { decoded = decodeURIComponent(reference.split(/[?#]/u, 1)[0]); } catch { return null; }
  if (!decoded || path.posix.isAbsolute(decoded) || decoded.includes('\\')) return null;
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(importerPath), decoded));
  if (target === '..' || target.startsWith('../')) return null;
  return availablePaths.has(target) ? target : null;
}

export function collectRelativeModuleSpecifiers(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const matches = [];
  const patterns = [
    /\b(?:import|export)\s+(?:[^;]*?\s+from\s+)?(['"])(\.{1,2}\/[^'"]+)\1/gu,
    /\bimport\s*\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/gu,
    /\brequire\s*\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/gu,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) matches.push({ index: match.index, specifier: match[2] });
  }
  matches.sort((left, right) => left.index - right.index);
  return [...new Set(matches.map(({ specifier }) => specifier))];
}

export function collectRelativeFileUrlReferences(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const pattern = /\bnew\s+URL\s*\(\s*(['"])(\.{1,2}\/[^'"\r\n]+)\1\s*,\s*import\.meta\.url\s*\)/gu;
  return [...new Set([...source.matchAll(pattern)].map((match) => match[2]))];
}

function readCallArgument(source, start) {
  let depth = 1;
  let quote = '';
  let index = start;
  for (; index < source.length && depth > 0; index += 1) {
    const character = source[index];
    if (quote) {
      if (character === '\\') index += 1;
      else if (character === quote) quote = '';
    } else if (character === "'" || character === '"' || character === '`') quote = character;
    else if (character === '(') depth += 1;
    else if (character === ')') depth -= 1;
  }
  return source.slice(start, depth === 0 ? index - 1 : index).trim();
}

export function findNonLiteralModuleLoads(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const computed = [];
  const callPattern = /\b(import|require)\s*\(/gu;
  const literalPattern = /^(['"])(?:\\.|(?!\1)[^\\])*\1$/u;
  for (const match of source.matchAll(callPattern)) {
    const start = match.index + match[0].length;
    const expression = readCallArgument(source, start);
    if (!literalPattern.test(expression)) computed.push({ loader: match[1], expression });
  }
  return computed;
}

export function findRuntimeLoaderBoundaries(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const boundaries = [];
  if (/\bcreateRequire\s*\(/u.test(source)) boundaries.push('createRequire');
  if (/\bnew\s+Worker\s*\([^;]*?\beval\s*:\s*true\b/u.test(source)) boundaries.push('evalWorker');
  return boundaries;
}

// createRequireの戻り値を別名で呼ぶ経路とresolveも依存監査に含める。
export function findRuntimeRequireCalls(source) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  const aliases = new Set(['require']);
  for (const match of source.matchAll(/\b(?:const|let)\s+([\w$]+)\s*=\s*[^;]*?\bcreateRequire\s*\(/gu)) {
    aliases.add(match[1]);
  }
  const calls = [];
  const pattern = /\b([\w$]+)(\.resolve)?\s*\(/gu;
  for (const match of source.matchAll(pattern)) {
    if (!aliases.has(match[1])) continue;
    const argument = readCallArgument(source, match.index + match[0].length);
    calls.push({ loader: match[1], operation: match[2] ? 'resolve' : 'load', argument,
      literal: /^(['"])[^'"\r\n]*\1$/u.test(argument) });
  }
  return calls;
}

export function collectRuntimeGlobalBoundaries(source, { includeClock = true } = {}) {
  if (typeof source !== 'string') throw new TypeError('Source text is required.');
  // 固定文字列の角括弧アクセスも通常のプロパティ参照と同じ境界として検査する。
  source = source.replace(/\b(process|os|globalThis|performance|Date)\s*\[\s*(['"])([A-Za-z_$][\w$]*)\2\s*\]/gu, '$1.$3');
  const found = new Set();
  const patterns = [
    ['process.env', /\bprocess\.env\b/gu], ['process.argv', /\bprocess\.argv\b/gu],
    ['process.cwd', /\bprocess\.cwd\b/gu], ['process.execPath', /\bprocess\.execPath\b/gu],
    ['process.platform', /\bprocess\.platform\b/gu], ['process.arch', /\bprocess\.arch\b/gu],
    ['process.versions', /\bprocess\.versions\b/gu], ['os.platform', /\bos\.platform\s*\(/gu],
    ['os.arch', /\bos\.arch\s*\(/gu], ['os.homedir', /\bos\.homedir\s*\(/gu],
    ['os.tmpdir', /\bos\.tmpdir\s*\(/gu], ['os.hostname', /\bos\.hostname\s*\(/gu],
    ['performance.now', /\bperformance\.now\s*\(/gu],
    ['globalThis.fetch', /\bglobalThis\.fetch\b/gu],
  ];
  if (includeClock) patterns.push(['Date.now', /\bDate\.now\s*\(/gu], ['new Date()', /\bnew\s+Date\s*\(\s*\)/gu]);
  for (const [name, pattern] of patterns) if (pattern.test(source)) found.add(name);
  return [...found].sort((left, right) => left.localeCompare(right, 'en'));
}

export function resolveLocalModulePath(importerPath, specifier, availablePaths) {
  if (typeof importerPath !== 'string' || typeof specifier !== 'string' || !specifier.startsWith('.')) return null;
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(importerPath), specifier));
  const candidates = path.posix.extname(target)
    ? [target, ...(target.endsWith('.js') ? [target.slice(0, -3) + '.ts', target.slice(0, -3) + '.tsx'] : [])]
    : [target, `${target}.js`, `${target}.ts`, `${target}.tsx`, `${target}.mjs`, `${target}.cjs`, `${target}.json`, `${target}/index.js`, `${target}/index.ts`];
  return candidates.find((candidate) => availablePaths.has(candidate)) ?? null;
}
