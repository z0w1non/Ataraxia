import { readFile } from 'node:fs/promises';
import path from 'node:path';

const states = new Set(['unreviewed', 'partial', 'covered', 'retired']);

// 台帳の証拠は実際にその入口から実行される検査に結び付ける。
const smokeRoutes = {
  'smoke:electron': {
    script: 'node tests-node/run-smoke-and-prune.js run-electron-gui-smoke.js',
    sources: ['src/electron/main.js', 'tests-node/electron/gui-smoke-report.js'],
  },
  'smoke:packaged-electron': {
    script: 'node tests-node/run-smoke-and-prune.js run-packaged-electron-smoke.js',
    sources: ['src/electron/main.js', 'tests-node/run-packaged-electron-smoke.js'],
  },
  'smoke:audio-transcription-loopback': {
    script: 'node tests-node/run-smoke-and-prune.js run-audio-transcription-loopback-smoke.js',
    sources: ['tests-node/run-audio-transcription-loopback-smoke.js'],
  },
  'smoke:node-cli-workflow-loopback': {
    script: 'node tests-node/run-smoke-and-prune.js run-node-cli-workflow-loopback-smoke.js',
    sources: ['tests-node/run-node-cli-workflow-loopback-smoke.js'],
  },
  'integration:native-picker': {
    script: 'node tests-node/run-isolated-integration.js run-native-picker-smoke.js',
    sources: ['tests-node/native-picker-probe.js'],
  },
  'integration:native-confirmation': {
    script: 'node tests-node/run-isolated-integration.js run-native-picker-smoke.js --confirmation',
    sources: ['tests-node/native-picker-evidence.js'],
  },
};

export function isRegisteredLegacySmokeRoute(scripts, command, source) {
  const route = Object.hasOwn(smokeRoutes, command) ? smokeRoutes[command] : null;
  return Boolean(route && scripts?.[command] === route.script && route.sources.includes(source));
}

// 宣言位置だけを調べるため、コメントと文字列内の文字を同じ長さの空白に置き換える。
function maskNonCode(source) {
  let result = '';
  let state = 'code';
  let regexClass = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];
    const blank = (value) => value === '\n' || value === '\r' ? value : ' ';
    if (state === 'code') {
      if (char === '/' && next === '/') { state = 'line'; result += '  '; index += 1; }
      else if (char === '/' && next === '*') { state = 'block'; result += '  '; index += 1; }
      else if (char === '/' && /(?:^|[=(:,!\[\{;?&|>]|\b(?:return|throw|case))\s*$/u.test(result.slice(-40))) {
        state = 'regex'; regexClass = false; result += ' ';
      }
      else if (char === "'" || char === '"' || char === '`') { state = char; result += ' '; }
      else result += char;
    } else if (state === 'line') {
      result += blank(char);
      if (char === '\n' || char === '\r') state = 'code';
    } else if (state === 'block') {
      if (char === '*' && next === '/') { result += '  '; index += 1; state = 'code'; }
      else result += blank(char);
    } else if (state === 'regex') {
      result += blank(char);
      if (char === '\\' && next !== undefined) { result += blank(next); index += 1; }
      else if (char === '[') regexClass = true;
      else if (char === ']') regexClass = false;
      else if (char === '/' && !regexClass) state = 'code';
      else if (char === '\n' || char === '\r') state = 'code';
    } else if (char === '\\') {
      result += blank(char);
      if (next !== undefined) { result += blank(next); index += 1; }
    } else {
      result += blank(char);
      if (char === state) state = 'code';
    }
  }
  return result;
}

export function hasActiveLegacyTestDeclaration(source, title, maskedCode) {
  if (typeof source !== 'string' || typeof title !== 'string' || !title) return false;
  const code = maskedCode ?? maskNonCode(source);
  const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const declaration = new RegExp(`^test\\(\\s*(['"])${escapedTitle}\\1\\s*,\\s*`, 'u');
  for (const match of code.matchAll(/^[\t ]*test\(/gmu)) {
    const start = match.index + match[0].indexOf('test(');
    const found = declaration.exec(source.slice(start));
    if (!found) continue;
    const options = /^\{([^{}]*)\}/u.exec(source.slice(start + found[0].length));
    if (options && /\b(?:skip|todo)\s*:\s*(?:true\b|['"])/u.test(options[1])) continue;
    return true;
  }
  return false;
}

// 同じファイルの宣言は一度だけ走査し、台帳の複数参照で共有する。
export function indexActiveLegacyTestDeclarations(source) {
  if (typeof source !== 'string') throw new TypeError('Legacy test source must be text.');
  const code = maskNonCode(source);
  const titles = new Set();
  for (const match of code.matchAll(/^[\t ]*test\(/gmu)) {
    const start = match.index + match[0].indexOf('test(');
    const declaration = /^test\(\s*(['"])((?:\\.|(?!\1)[^\r\n])*)\1\s*,\s*/u.exec(source.slice(start));
    if (!declaration) continue;
    const options = /^\{([^{}]*)\}/u.exec(source.slice(start + declaration[0].length));
    if (options && /\b(?:skip|todo)\s*:\s*(?:true\b|['"])/u.test(options[1])) continue;
    titles.add(declaration[2]);
  }
  return titles;
}

export function readLegacyCases(source) {
  if (typeof source !== 'string') throw new TypeError('Legacy test source must be text.');
  const cases = [];
  const lines = source.split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^\s*Test-Case\s+'((?:[^']|'')*)'\s*\{/iu.exec(lines[index]);
    if (match) cases.push({ line: index + 1, title: match[1].replaceAll("''", "'") });
  }
  return cases;
}

// 一つの監査時点に限り、読取結果と宣言索引を共有する。
export function createLegacySourceSnapshot(readSource = (file) => readFile(file, 'utf8')) {
  const sources = new Map();
  const declarations = new Map();
  const sourceAt = (file) => {
    if (!sources.has(file)) sources.set(file, Promise.resolve().then(() => readSource(file)));
    return sources.get(file);
  };
  const declarationsAt = (file) => {
    if (!declarations.has(file)) declarations.set(file, sourceAt(file).then(indexActiveLegacyTestDeclarations));
    return declarations.get(file);
  };
  return Object.freeze({ sourceAt, declarationsAt });
}

export async function validateLegacyTestCrosswalk(cases, crosswalk, repositoryRoot,
  { readSource, sourceSnapshot = createLegacySourceSnapshot(readSource) } = {}) {
  if (!Array.isArray(cases) || !crosswalk || crosswalk.schema_version !== 1 || !Array.isArray(crosswalk.cases)) {
    throw new TypeError('Legacy test crosswalk is malformed.');
  }
  if (cases.length !== crosswalk.cases.length) throw new TypeError('Legacy test crosswalk does not cover the current source inventory.');
  const counts = { total: cases.length, unreviewed: 0, partial: 0, covered: 0, retired: 0 };
  const resolvedRoot = path.resolve(repositoryRoot);
  const { sourceAt, declarationsAt } = sourceSnapshot;
  for (let index = 0; index < cases.length; index += 1) {
    const actual = cases[index];
    const entry = crosswalk.cases[index];
    const expectedId = `LTC-${String(index + 1).padStart(4, '0')}`;
    if (!entry || entry.id !== expectedId || entry.source_line !== actual.line || entry.legacy_title !== actual.title
        || !states.has(entry.audit_state)) {
      throw new TypeError(`Legacy test crosswalk entry is missing, out of order, or stale: ${expectedId}`);
    }
    counts[entry.audit_state] += 1;
    const testReferences = entry.test_refs ?? [];
    const smokeReferences = entry.smoke_refs ?? [];
    if (!Array.isArray(testReferences) || !Array.isArray(smokeReferences)) {
      throw new TypeError(`${expectedId} test or smoke references must be arrays.`);
    }
    if (entry.audit_state === 'unreviewed') {
      if (testReferences.length || smokeReferences.length || entry.gap) {
        throw new TypeError(`${expectedId} must not imply an unreviewed mapping.`);
      }
      continue;
    }
    if (entry.audit_state !== 'retired' && testReferences.length + smokeReferences.length === 0) {
      throw new TypeError(`${expectedId} requires at least one reviewed test or smoke reference.`);
    }
    if ((entry.audit_state === 'partial' || entry.audit_state === 'retired')
        && (typeof entry.gap !== 'string' || entry.gap.trim().length === 0)) {
      throw new TypeError(`${expectedId} requires an explicit gap or retirement reason.`);
    }
    if (entry.audit_state === 'covered' && entry.gap !== undefined) {
      throw new TypeError(`${expectedId} cannot be marked covered while retaining a gap.`);
    }
    for (const reference of testReferences) {
      if (!reference || typeof reference.path !== 'string' || !reference.path.startsWith('tests-node/')) {
        throw new TypeError(`${expectedId} has an invalid target test path.`);
      }
      const absolutePath = path.resolve(resolvedRoot, reference.path);
      if (!absolutePath.startsWith(`${resolvedRoot}${path.sep}`)) {
        throw new TypeError(`${expectedId} target test path escapes the repository.`);
      }
      const titles = await declarationsAt(absolutePath);
      if (!titles.has(reference.title)) {
        throw new TypeError(`${expectedId} target test declaration is absent or disabled: ${reference.title}`);
      }
    }
    for (const reference of smokeReferences) {
      const command = typeof reference?.command === 'string'
        ? /^npm run (smoke:[a-z0-9-]+|integration:native-(?:picker|confirmation))$/u.exec(reference.command) : null;
      if (!command || typeof reference.path !== 'string' || reference.path.startsWith('/')
          || reference.path.includes('\\') || typeof reference.gate !== 'string' || !reference.gate.trim()) {
        throw new TypeError(`${expectedId} has an invalid integration smoke reference.`);
      }
      const absolutePath = path.resolve(resolvedRoot, reference.path);
      if (!absolutePath.startsWith(`${resolvedRoot}${path.sep}`)) {
        throw new TypeError(`${expectedId} smoke reference escapes the repository.`);
      }
      const [packageText, smokeSource] = await Promise.all([
        sourceAt(path.join(resolvedRoot, 'package.json')), sourceAt(absolutePath),
      ]);
      const packageJson = JSON.parse(packageText);
      if (!isRegisteredLegacySmokeRoute(packageJson.scripts, command[1], reference.path) || !smokeSource.includes(reference.gate)) {
        throw new TypeError(`${expectedId} smoke command or gate is not registered in the current source.`);
      }
    }
  }
  return counts;
}
