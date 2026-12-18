// 表記上の重複だけを検出する。意味的な独立性には別の確認が必要となる。
export function auditRetrievalEvaluationSplits(development, holdout) {
  const normalize = (value) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
  const overlap = (left, right) => {
    const known = new Set(left.map(normalize));
    return new Set(right.map(normalize).filter((value) => known.has(value))).size;
  };
  const queries = overlap(development.cases.map((item) => item.query), holdout.cases.map((item) => item.query));
  const sources = overlap(development.files.map((item) => item.content), holdout.files.map((item) => item.content));
  const ids = overlap(development.cases.map((item) => item.id), holdout.cases.map((item) => item.id));
  return { exact_query_overlaps: queries, source_content_overlaps: sources, id_overlaps: ids,
    mechanically_separated: queries === 0 && sources === 0 && ids === 0, independent_review_verified: false };
}

// 検索器を差し替え、正解資料の到達順位と引用の原本一致を独立に評価する。
export async function evaluateWorkspaceRetrieval({ cases, files, k, hashText, retrieve } = {}) {
  if (!Array.isArray(cases) || !Array.isArray(files) || !Number.isSafeInteger(k) || k < 1 || k > 32
      || typeof hashText !== 'function' || typeof retrieve !== 'function') throw new TypeError('Invalid retrieval evaluation.');
  const sources = new Map();
  for (const file of files) {
    if (typeof file?.path !== 'string' || typeof file.content !== 'string' || sources.has(file.path)
        || typeof file.sha256 !== 'string' || file.sha256 !== hashText(file.content)) {
      throw new TypeError('Invalid evaluation source.');
    }
    sources.set(file.path, file);
  }
  const ids = new Set();
  for (const item of cases) {
    if (typeof item?.id !== 'string' || !item.id || ids.has(item.id) || typeof item.query !== 'string'
        || !item.query.trim() || !Array.isArray(item.relevant_paths)
        || new Set(item.relevant_paths).size !== item.relevant_paths.length
        || item.relevant_paths.some((path) => !sources.has(path))) throw new TypeError('Invalid evaluation case.');
    ids.add(item.id);
  }
  const results = [];
  for (const item of cases) {
    const retrieved = await retrieve(item.query, files, k);
    if (!Array.isArray(retrieved)) throw new TypeError('Invalid retrieval results.');
    const ranked = retrieved.slice(0, k);
    const relevant = new Set(item.relevant_paths);
    const found = new Set(ranked.map((entry) => entry.path).filter((path) => relevant.has(path)));
    const first = ranked.findIndex((entry) => relevant.has(entry.path));
    const citations = ranked.map((entry) => {
      const source = sources.get(entry.path);
      const lines = source?.content.split(/\r?\n/u);
      const valid = Boolean(source && entry.source_sha256 === source.sha256 && typeof entry.content === 'string'
        && entry.content.length && entry.content_sha256 === hashText(entry.content)
        && Number.isSafeInteger(entry.line_start) && Number.isSafeInteger(entry.line_end)
        && entry.line_start >= 1 && entry.line_end >= entry.line_start && entry.line_end <= lines.length
        && lines.slice(entry.line_start - 1, entry.line_end).join('\n').includes(entry.content));
      return { path: entry.path, valid };
    });
    results.push({ id: item.id, relevant_paths: [...relevant], ranked_paths: ranked.map((entry) => entry.path),
      no_answer_correct: relevant.size ? null : ranked.length === 0,
      recall: relevant.size ? found.size / relevant.size : null,
      reciprocal_rank: relevant.size ? (first < 0 ? 0 : 1 / (first + 1)) : null,
      citations_checked: citations.length, citations_valid: citations.filter((entry) => entry.valid).length, citations });
  }
  const scored = results.filter((item) => item.recall !== null);
  const checked = results.reduce((sum, item) => sum + item.citations_checked, 0);
  const valid = results.reduce((sum, item) => sum + item.citations_valid, 0);
  const noAnswer = results.filter((item) => item.no_answer_correct !== null);
  const noAnswerCorrect = noAnswer.filter((item) => item.no_answer_correct).length;
  const mean = (field) => scored.length ? scored.reduce((sum, item) => sum + item[field], 0) / scored.length : null;
  return { k, cases: results, mean_recall: mean('recall'), mean_reciprocal_rank: mean('reciprocal_rank'),
    no_answer_accuracy: { correct: noAnswerCorrect, total: noAnswer.length,
      accuracy: noAnswer.length ? noAnswerCorrect / noAnswer.length : null },
    citation_accuracy: checked ? valid / checked : null };
}
// 各質問の候補を一度取得し、同じスコア集合で閾値だけを比較する。
export async function diagnoseRetrievalThresholds({ cases, thresholds, retrieveScores } = {}) {
  if (!Array.isArray(cases) || !Array.isArray(thresholds) || !thresholds.length
      || thresholds.some((value) => !Number.isFinite(value) || value < 0 || value > 1)
      || new Set(thresholds).size !== thresholds.length || typeof retrieveScores !== 'function') {
    throw new TypeError('Invalid retrieval threshold diagnostic.');
  }
  const ids = new Set();
  for (const item of cases) {
    if (typeof item?.id !== 'string' || !item.id || ids.has(item.id) || typeof item.query !== 'string'
        || !item.query.trim() || !Array.isArray(item.relevant_paths)
        || item.relevant_paths.some((path) => typeof path !== 'string' || !path)) {
      throw new TypeError('Invalid threshold diagnostic case.');
    }
    ids.add(item.id);
  }
  const samples = [];
  for (const item of cases) {
    const scores = await retrieveScores(item.query);
    if (!Array.isArray(scores) || scores.some((entry) => typeof entry?.path !== 'string'
        || !Number.isFinite(entry.similarity) || entry.similarity < -1 || entry.similarity > 1)) {
      throw new TypeError('Invalid threshold diagnostic scores.');
    }
    samples.push({ id: item.id, relevant_paths: [...item.relevant_paths],
      scores: scores.map(({ path, similarity }) => ({ path, similarity })) });
  }
  return { independent_review_verified: false, samples, thresholds: thresholds.map((threshold) => {
    let false_rejections = 0; let false_acceptances = 0; let positives = 0; let negatives = 0;
    const results = samples.map((sample) => {
      const accepted = sample.scores.filter((entry) => entry.similarity >= threshold).map((entry) => entry.path);
      const relevant = new Set(sample.relevant_paths);
      const rejected = relevant.size > 0 && !accepted.some((path) => relevant.has(path));
      const acceptedWithoutAnswer = relevant.size === 0 && accepted.length > 0;
      if (relevant.size) positives++; else negatives++;
      if (rejected) false_rejections++;
      if (acceptedWithoutAnswer) false_acceptances++;
      return { id: sample.id, accepted_paths: accepted, false_rejection: rejected, false_acceptance: acceptedWithoutAnswer };
    });
    return { threshold, positives, negatives, false_rejections, false_acceptances, results };
  }) };
}

