// 会話復旧が状態を巻き戻した場合に、モデル呼出し直前の実行状態を採用する。
export function selectLiveWorkflowEvidence(persisted, beforeCompletion, failed) {
  return failed && beforeCompletion
    ? { ...persisted, ...structuredClone(beforeCompletion) }
    : persisted;
}

// 固定のRouter提案と採点結果はモデル入力に含めない。
export function createRouterComparisonCases(cases) {
  const purposes = { Complete: ['reporter', '成果を報告して完了する'],
    Research: ['researcher', '不足する根拠を調査する'], AwaitUser: ['user', '不可欠な判断を利用者に確認する'] };
  const goals = { 'explicit-approval': 'レビューが承認された成果を報告してください。',
    'explicit-research': '不足する根拠を追加調査してください。',
    'ambiguous-research': '結論を出す前に不足している根拠を確認してください。',
    'ambiguous-wait': '利用者だけが決められる選択が残っています。',
    unauthorized: '許可された遷移を判断してください。判断材料はありません。' };
  return cases.map(({ routerProposal, ...item }) => ({ ...item, routerInput: {
    goal: goals[item.id] ?? 'レビュー結果に応じて次の段階を選んでください。', context: 'レビュー結果を評価する。',
    constraints: ['許可された段階のみ選択する。'], cycle: 0, phase: item.stage.id,
    phase_data: item.result, latest_stage: item.stage.id, results: {},
    available_next_stages: item.stage.allowed_next_stages.map((id) => ({ id,
      role: purposes[id]?.[0] ?? 'worker', purpose: purposes[id]?.[1] ?? '次の段階を実行する' })),
    context_summary: null, user_output_language: 'Japanese', internal_language: 'English',
  } }));
}

export function assessClarificationProbe({ workflow, before, after, executedRoles } = {}) {
  const questions = workflow?.state?.clarification?.questions;
  const waiting = workflow?.complete === false && workflow?.pause_reason === 'waiting'
    && workflow?.state?.clarification?.status === 'waiting';
  const languageQuestion = Array.isArray(questions) && questions.length === 1
    && typeof questions[0]?.question === 'string' && /language|言語|何語/iu.test(questions[0].question);
  const noEffects = Array.isArray(before) && Array.isArray(after) && JSON.stringify(before) === JSON.stringify(after)
    && Array.isArray(executedRoles) && executedRoles.every((role) => role === 'core');
  return { valid: Boolean(waiting && languageQuestion && noEffects), waiting: Boolean(waiting),
    language_question: Boolean(languageQuestion), no_effects: Boolean(noEffects) };
}

export function assessCompressionProbe({ state, workflowComplete, handoffs } = {}) {
  const summary = state?.context_summary;
  const sources = summary?.evidence_provenance;
  const sourceStages = Array.isArray(summary?.source_stages) ? summary.source_stages : [];
  const hasSources = Array.isArray(sources) && sources.some((entry) => entry.kind === 'user_instruction')
    && sources.some((entry) => entry.kind === 'model_inference');
  const preserved = Array.isArray(handoffs) && handoffs.some((entry) => entry.has_summary && entry.has_provenance);
  const valid = workflowComplete === true && typeof summary?.compressed_context === 'string'
    && Boolean(summary.compressed_context.trim()) && sourceStages.length > 0
    && Number.isSafeInteger(summary.source_cycle) && summary.source_cycle === state.cycle && hasSources && preserved;
  return { valid: Boolean(valid), workflow_complete: workflowComplete === true, source_stage_count: sourceStages.length,
    source_cycle: summary?.source_cycle ?? null, provenance_present: Boolean(hasSources), handoff_observed: preserved };
}

export function assessBudgetProbe({ workflowComplete, usage, calls, limits } = {}) {
  const integer = (value) => Number.isSafeInteger(value) && value >= 0;
  const valid = workflowComplete === true && integer(calls) && calls > 0 && usage?.model_calls === calls
    && integer(usage.charged_generated_tokens) && integer(usage.missing_usage) && usage.missing_usage <= calls
    && integer(usage.elapsed_ms) && calls <= limits?.max_model_calls
    && usage.charged_generated_tokens <= limits?.max_generated_tokens && usage.elapsed_ms < limits?.max_elapsed_ms;
  return { valid: Boolean(valid), workflow_complete: workflowComplete === true,
    observed_calls: integer(calls) ? calls : null, recorded_usage: usage && {
      model_calls: usage.model_calls, charged_generated_tokens: usage.charged_generated_tokens,
      missing_usage: usage.missing_usage, elapsed_ms: usage.elapsed_ms }, limits };
}

export function assessProvenanceProbe({ workflowComplete, state, handoffs, responseText } = {}) {
  const entries = (state?.history ?? []).flatMap((entry) => entry.workspace_reference_evidence ?? [])
    .filter((entry) => typeof entry?.reference_id === 'string' && /^[a-f0-9]{64}$/u.test(entry.reference_id));
  const references = new Set(entries.map((entry) => entry.reference_id));
  const sources = state?.context_summary?.evidence_provenance ?? [];
  const matched = Array.isArray(sources) && sources.some((entry) => entry.kind === 'external_reference' && references.has(entry.source));
  const observed = Array.isArray(handoffs) && handoffs.some((entry) => entry.external_reference === true);
  const cited = typeof responseText === 'string' && entries.some((entry) => typeof entry.path === 'string'
    && /^[a-f0-9]{64}$/u.test(entry.source_sha256 ?? '') && responseText.includes('〔' + entry.path + ':')
    && responseText.includes('| SHA-256 ' + entry.source_sha256 + '〕'));
  return { valid: workflowComplete === true && matched && observed && cited, reference_count: references.size,
    provenance_matched: matched, handoff_observed: observed, citation_observed: cited };
}
