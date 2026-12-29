import { parseCoreBenchmarkArguments, resolveBenchmarkFilePath } from './core-workflow-benchmark-arguments.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measureCoreWorkflowBenchmark, measureCoreWorkflowCorpus } from '../src/domain/core-workflow-benchmark.js';
import { isWorkflowWorkRoleId } from '../src/domain/workflow-model.js';
import { loadCoreWorkflowCorpus } from '../tests-node/support/core-workflow-corpus.js';

try {
  const options = parseCoreBenchmarkArguments(process.argv.slice(2));
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const contracts = JSON.parse((await readFile(new URL('../config.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, '')).role_contracts;
  const availableRoles = contracts.generic_agent.roles.map(({ id }) => id).filter(isWorkflowWorkRoleId);
  if (!options.decisionsStdin) throw new Error('実モデルの記録を --decisions-stdin で指定してください。');
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const decisions = JSON.parse(input);
  if (!Array.isArray(decisions)) throw new TypeError('モデルの記録は配列で指定してください。');
  const byGoal = new Map(decisions.map(item => [item.goal, item.roles]));
  if (byGoal.size !== decisions.length) throw new TypeError('モデルの記録に重複があります。');
  const classifyRoles = goal => {
    if (!byGoal.has(goal)) throw new Error('モデルの記録が不足しています。');
    return byGoal.get(goal);
  };
  let report;
  if (options.all) report = measureCoreWorkflowCorpus(await loadCoreWorkflowCorpus(), { availableRoles, classifyRoles });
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
    report = measureCoreWorkflowBenchmark(benchmark, { availableRoles, classifyRoles });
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
