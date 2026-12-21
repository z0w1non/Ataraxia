import { findDependentPaths } from '../tests-node/test-infrastructure/changed-module-dependencies.js';
import { findNonLiteralModuleLoads, findRuntimeLoaderBoundaries } from '../tests-node/test-infrastructure/source-dependency-audit.js';

// 渡された範囲だけで識別子の候補参照とモジュール逆依存を追跡する。
export function traceWorkflowImpact({ sources, changedPath, symbols } = {}) {
  if (!(sources instanceof Map) || !sources.has(changedPath) || !Array.isArray(symbols) || !symbols.length
      || symbols.some((symbol) => typeof symbol !== 'string' || !/^[A-Za-z_$][\w$]{0,127}$/u.test(symbol))
      || [...sources.values()].some((source) => typeof source !== 'string')) {
    throw new TypeError('Impact tracing requires a known source and valid identifiers.');
  }
  const patterns = [...new Set(symbols)].map((symbol) => [symbol,
    new RegExp(`(?<![\\w$])${symbol.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![\\w$])`, 'u')]);
  const references = [];
  const unresolved = [];
  for (const [path, source] of sources) {
    for (const [symbol, pattern] of patterns) if (pattern.test(source)) references.push({ path, symbol });
    if (findNonLiteralModuleLoads(source).length || findRuntimeLoaderBoundaries(source).length
        || /\b[A-Za-z_$][\w$]*\s*\[\s*[A-Za-z_$][\w$]*\s*\]/u.test(source)) {
      unresolved.push(path);
    }
  }
  const seeds = [...new Set([changedPath, ...references.map(({ path }) => path)])];
  const dependent = findDependentPaths({ sources, changedPaths: seeds });
  const missingSymbols = patterns.filter(([, pattern]) => !pattern.test(sources.get(changedPath))).map(([symbol]) => symbol);
  return { references: references.sort((a, b) => a.path.localeCompare(b.path) || a.symbol.localeCompare(b.symbol)),
    tests: [...dependent].filter((file) => file.startsWith('tests-node/') && file.endsWith('.test.js')).sort(),
    unresolved: unresolved.sort(), missing_symbols: missingSymbols, complete: unresolved.length === 0 && missingSymbols.length === 0 };
}
