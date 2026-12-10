import { getExpectedCoreWorkflowRoles } from './core-workflow-intent.js';

function validateBenchmark(benchmark) {
  if (benchmark?.schema_version !== 1 || !Array.isArray(benchmark.cases) || benchmark.cases.length === 0) {
    throw new TypeError('Core benchmark must use schema_version 1 and contain cases.');
  }
  for (const [index, item] of benchmark.cases.entries()) {
    if (!item || ['id', 'split', 'language', 'intent', 'goal'].some((key) => typeof item[key] !== 'string' || !item[key].trim()) ||
      !Array.isArray(item.expected_roles) || item.expected_roles.some((role) => typeof role !== 'string') ||
      (item.hint_roles !== undefined && (!Array.isArray(item.hint_roles) || item.hint_roles.some((role) => typeof role !== 'string')))) {
      throw new TypeError(`Invalid Core benchmark case at index ${index}.`);
    }
  }
}

const percent = (passed, total) => total ? Math.round(passed * 1000 / total) / 10 : 0;

function groupResults(cases, key) {
  const groups = new Map();
  for (const item of cases) {
    const name = item[key];
    const group = groups.get(name) ?? { name, passed: 0, total: 0 };
    group.total += 1;
    if (item.matched) group.passed += 1;
    groups.set(name, group);
  }
  return [...groups.values()].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0).map((group) => ({
    ...group, accuracy_percent: percent(group.passed, group.total),
  }));
}

export function measureCoreWorkflowBenchmark(benchmark, { classifyRoles = getExpectedCoreWorkflowRoles } = {}) {
  validateBenchmark(benchmark);
  const availableRoles = [...new Set(benchmark.cases.flatMap((item) => item.expected_roles))];
  const results = benchmark.cases.map((item) => {
    const expected = item.hint_roles ?? item.expected_roles;
    const delegated = expected.length === 0;
    const actual = classifyRoles(item.goal, availableRoles);
    const matched = !delegated && Array.isArray(actual) && expected.length === actual.length && expected.every((role, index) => role === actual[index]);
    return { ...item, hint_mode: delegated ? 'delegated_to_core' : 'mechanically_hinted', expected_hint_roles: expected, actual_hint_roles: actual, matched, matches: matched };
  });
  const measured = results.filter((item) => item.hint_mode === 'mechanically_hinted');
  const matched = measured.filter((item) => item.matched).length;
  const delegated = results.filter((item) => item.hint_mode === 'delegated_to_core');
  return {
    benchmark: 'core-workflow-v1',
    metric_scope: '決定的ヒント生成の一致率。Coreへ委譲したケースは実モデル評価で別途確認する。',
    mechanical_hint_coverage: { matched, total: measured.length, accuracy_percent: percent(matched, measured.length) },
    delegated_to_core: { count: delegated.length, cases: delegated.map(({ id, expected_roles }) => ({ id, expected_task_roles: expected_roles })) },
    by_split: groupResults(measured, 'split'),
    by_language: groupResults(measured, 'language'),
    by_intent: groupResults(measured, 'intent'),
    mismatches: measured.filter((item) => !item.matched).map(({ id, split, language, intent, expected_hint_roles, actual_hint_roles }) => ({ id, split, language, intent, expected_hint_roles, actual_hint_roles })),
    cases: results,
  };
}
