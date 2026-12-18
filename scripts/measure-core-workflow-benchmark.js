import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measureCoreWorkflowBenchmark, measureCoreWorkflowCorpus } from '../src/domain/core-workflow-benchmark.js';
import { isWorkflowWorkRoleId } from '../src/domain/workflow-model.js';
import { loadCoreWorkflowCorpus } from '../tests-node/support/core-workflow-corpus.js';

function parseArguments(args) {
  let json = false;
  let minimum = 100;
  let benchmarkFile = 'core-workflow-benchmark.json';
  let all = false;
  let explicitFile = false;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--json') json = true;
    else if (args[index] === '--all') all = true;
    else if (args[index] === '--benchmark-file') { benchmarkFile = args[++index]; explicitFile = true; }
    else if (args[index] === '--minimum-accuracy-percent') {
      const value = Number(args[++index]);
      if (!Number.isInteger(value) || value < 0 || value > 100) throw new Error('--minimum-accuracy-percent は0から100の整数を指定してください。');
      minimum = value;
    } else throw new Error(`不明な引数です: ${args[index]}`);
  }
  if (all && explicitFile) throw new Error('--all と --benchmark-file は同時に指定できません。');
  return { json, minimum, benchmarkFile, all };
}

export function resolveBenchmarkFilePath(repositoryRoot, fileName) {
  if (typeof repositoryRoot !== 'string' || !repositoryRoot.trim()
      || typeof fileName !== 'string' || !fileName.trim()
      || path.basename(fileName) !== fileName || path.extname(fileName).toLowerCase() !== '.json') {
    throw new TypeError('--benchmark-file は tests/data 直下にあるJSONファイル名を指定してください。');
  }
  const dataDirectory = path.resolve(repositoryRoot, 'tests', 'data');
  const benchmarkPath = path.resolve(dataDirectory, fileName);
  const relative = path.relative(dataDirectory, benchmarkPath);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new TypeError('benchmark file path escaped tests/data.');
  }
  return benchmarkPath;
}

try {
  const options = parseArguments(process.argv.slice(2));
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const contracts = JSON.parse((await readFile(new URL('../configs/role-contracts.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
  const availableRoles = contracts.generic_agent.roles.map(({ id }) => id).filter(isWorkflowWorkRoleId);
  let report;
  if (options.all) report = measureCoreWorkflowCorpus(await loadCoreWorkflowCorpus(), { availableRoles });
  else {
    const benchmarkPath = resolveBenchmarkFilePath(repositoryRoot, options.benchmarkFile);
    const source = await readFile(benchmarkPath, 'utf8');
    const benchmark = JSON.parse(source.replace(/^\uFEFF/u, ''));
    if (benchmark.cases?.some(({ split }) => split === 'held_out')) {
      const corpus = await loadCoreWorkflowCorpus();
      if (!corpus.some(({ name }) => name === options.benchmarkFile)) {
        throw new TypeError('保留集合は登録済みCore評価集合に含めてください。');
      }
    }
    report = measureCoreWorkflowBenchmark(benchmark, { availableRoles });
  }
  if (options.json) console.log(JSON.stringify(report, null, 2));
  else {
    const coverage = report.mechanical_hint_coverage;
    console.log(`機械ヒント契約の一致率: ${coverage.matched}/${coverage.total} ${coverage.total ? `(${coverage.accuracy_percent}%)` : '未採点'}`);
    console.log(`Core判断へ委譲する無ヒントケース: ${report.delegated_to_core.count}`);
    for (const item of report.benchmarks ?? []) {
      const hint = item.mechanical_hint_coverage;
      console.log(`集合 ${item.name}: ヒント ${hint.matched}/${hint.total}、委譲 ${item.delegated_count}`);
    }
    for (const [label, groups] of [['分割', report.by_split], ['言語', report.by_language], ['意図', report.by_intent]]) {
      for (const group of groups) console.log(`${label} ${group.name}: ${group.passed}/${group.total} (${group.accuracy_percent}%)`);
    }
    for (const item of report.mismatches) console.log(`不一致 ${item.id}: 期待ヒント=[${item.expected_hint_roles.join(' -> ')}] 実際=[${item.actual_hint_roles.join(' -> ')}]`);
  }
  if (!report.mechanical_hint_coverage.total) console.error('機械ヒント対象がないため一致率の受け入れ判定はできません。');
  if (!report.mechanical_hint_coverage.total || report.mechanical_hint_coverage.accuracy_percent < options.minimum) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
