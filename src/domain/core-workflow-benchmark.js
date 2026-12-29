
const normalizeCorpusText = (value) => typeof value === 'string'
  ? value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase() : '';

function canonicalReviewValue(value) {
  if (Array.isArray(value)) return value.map(canonicalReviewValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalReviewValue(value[key])]));
  }
  return value;
}

// Review metadata is checked separately; bind all input and scoring fields to the evidence.
export function coreWorkflowReviewPayload(item) {
  const { independent_review, ...reviewedCase } = item;
  return JSON.stringify(canonicalReviewValue(reviewedCase));
}

export function validateCoreWorkflowReviewEvidence(corpus, reviews, hashText) {
  const fail = () => { throw new TypeError('Invalid Core holdout review evidence.'); };
  if (!Array.isArray(reviews) || typeof hashText !== 'function') fail();
  const byId = new Map();
  for (const review of reviews) {
    const id = normalizeCorpusText(review?.id);
    if (!id || byId.has(id)) fail();
    byId.set(id, review);
  }
  const used = new Set();
  for (const item of corpus.flatMap(({ benchmark }) => benchmark.cases).filter(({ split }) => split === 'held_out')) {
    const reference = normalizeCorpusText(item.independent_review?.evidence);
    const review = byId.get(reference);
    const author = normalizeCorpusText(item.author);
    const reviewer = normalizeCorpusText(item.independent_review?.reviewer);
    if (!reference || used.has(reference) || !review || !author || !reviewer || author === reviewer
      || normalizeCorpusText(review.case_id) !== normalizeCorpusText(item.id)
      || normalizeCorpusText(review.author) !== author || normalizeCorpusText(review.reviewer) !== reviewer
      || review.decision !== 'approved' || typeof review.reviewed_at !== 'string'
      || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(review.reviewed_at)
      || !Number.isFinite(Date.parse(review.reviewed_at))
      || review.case_sha256 !== hashText(coreWorkflowReviewPayload(item))) fail();
    used.add(reference);
  }
}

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
  const holdout = benchmark.cases.filter(({ split }) => split === 'held_out');
  if (!holdout.length) return;
  const category = (item) => normalizeCorpusText(item.semantic_category);
  const development = benchmark.cases.filter(({ split }) => split === 'development');
  if ([...development, ...holdout].some((item) => !category(item))) {
    throw new TypeError('Core holdout requires a semantic category for every development and holdout case.');
  }
  const usedCategories = new Set(development.map(category));
  const usedGoals = new Set(development.map(({ goal }) => normalizeCorpusText(goal)));
  if (holdout.some((item) => usedCategories.has(category(item)) || usedGoals.has(normalizeCorpusText(item.goal)))) {
    throw new TypeError('Core holdout semantic category overlaps development data.');
  }
  for (const item of holdout) {
    const author = typeof item.author === 'string' ? item.author.trim().toLowerCase() : '';
    const reviewer = typeof item.independent_review?.reviewer === 'string' ? item.independent_review.reviewer.trim().toLowerCase() : '';
    const evidence = item.independent_review?.evidence;
    if (!author || !reviewer || author === reviewer || typeof evidence !== 'string' || !evidence.trim()) {
      throw new TypeError('Core holdout requires independent review with an author, reviewer and evidence reference.');
    }
  }
}

export function validateCoreWorkflowCorpus(corpus) {
  if (!Array.isArray(corpus) || !corpus.length
      || corpus.some((entry) => typeof entry?.name !== 'string' || !entry.name.trim())) {
    throw new TypeError('Core benchmark corpus must contain named benchmarks.');
  }
  if (new Set(corpus.map(({ name }) => normalizeCorpusText(name))).size !== corpus.length) {
    throw new TypeError('Core benchmark corpus has duplicate names.');
  }
  for (const { benchmark } of corpus) validateBenchmark(benchmark);
  const cases = corpus.flatMap(({ benchmark }) => benchmark.cases);
  if (new Set(cases.map(({ id }) => normalizeCorpusText(id))).size !== cases.length) {
    throw new TypeError('Core benchmark corpus has duplicate case IDs.');
  }
  if (cases.some(({ split }) => !['development', 'held_out'].includes(split))) {
    throw new TypeError('Core benchmark corpus split must be development or held_out.');
  }
  if (!cases.some(({ split }) => split === 'held_out')) return;
  const development = cases.filter(({ split }) => split === 'development');
  const holdout = cases.filter(({ split }) => split === 'held_out');
  if (!development.length) {
    throw new TypeError('Core holdout requires a development corpus for overlap checks.');
  }
  if ([...development, ...holdout].some((item) => !normalizeCorpusText(item.semantic_category))) {
    throw new TypeError('Core holdout requires a semantic category for every development and holdout case.');
  }
  const categories = new Set(development.map((item) => normalizeCorpusText(item.semantic_category)));
  const goals = new Set(development.map((item) => normalizeCorpusText(item.goal)));
  if (holdout.some((item) => categories.has(normalizeCorpusText(item.semantic_category))
      || goals.has(normalizeCorpusText(item.goal)))) {
    throw new TypeError('Core holdout semantic category overlaps development data across the corpus.');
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

export function measureCoreWorkflowBenchmark(benchmark, { availableRoles, classifyRoles } = {}) {
  validateBenchmark(benchmark);
  if (typeof classifyRoles !== 'function') throw new TypeError('Recorded model decisions are required.');
  if (!Array.isArray(availableRoles) || !availableRoles.length
      || availableRoles.some((role) => typeof role !== 'string' || !role.trim())
      || new Set(availableRoles).size !== availableRoles.length
      || benchmark.cases.some((item) => [...item.expected_roles, ...(item.hint_roles ?? [])]
        .some((role) => !availableRoles.includes(role)))) {
    throw new TypeError('Core benchmark requires the available workflow role catalog.');
  }
  const results = benchmark.cases.map((item) => {
    const expected = item.hint_roles ?? item.expected_roles;
    const delegated = expected.length === 0;
    const actual = classifyRoles(item.goal, availableRoles, item);
    if (!Array.isArray(actual) || actual.some((role) => !availableRoles.includes(role))) {
      throw new TypeError('Core benchmark classifier returned invalid workflow roles.');
    }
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

// 委譲ケースを一致率の分母から除き、ファイル別の出所を保持する。
export function measureCoreWorkflowCorpus(corpus, options) {
  validateCoreWorkflowCorpus(corpus);
  const reports = corpus.map(({ name, benchmark }) => ({
    name, report: measureCoreWorkflowBenchmark(benchmark, options),
  }));
  const cases = reports.flatMap(({ name, report }) => report.cases.map((item) => ({ ...item, benchmark: name })));
  const measured = cases.filter(({ hint_mode }) => hint_mode === 'mechanically_hinted');
  const delegated = cases.filter(({ hint_mode }) => hint_mode === 'delegated_to_core');
  const matched = measured.filter(({ matched: result }) => result).length;
  return {
    metric_scope: '開発・保留集合の決定的ヒント一致。Core委譲と実モデルの品質は別評価。',
    mechanical_hint_coverage: { matched, total: measured.length,
      accuracy_percent: measured.length ? percent(matched, measured.length) : null },
    delegated_to_core: { count: delegated.length, cases: delegated.map(({ benchmark, id, expected_roles }) =>
      ({ benchmark, id, expected_task_roles: expected_roles })) },
    by_split: groupResults(measured, 'split'),
    by_language: groupResults(measured, 'language'),
    by_intent: groupResults(measured, 'intent'),
    mismatches: measured.filter(({ matched: result }) => !result)
      .map(({ benchmark, id, split, language, intent, expected_hint_roles, actual_hint_roles }) =>
        ({ benchmark, id, split, language, intent, expected_hint_roles, actual_hint_roles })),
    benchmarks: reports.map(({ name, report }) => ({ name, case_count: report.cases.length,
      mechanical_hint_coverage: { ...report.mechanical_hint_coverage,
        accuracy_percent: report.mechanical_hint_coverage.total ? report.mechanical_hint_coverage.accuracy_percent : null },
      delegated_count: report.delegated_to_core.count })),
    cases,
  };
}
