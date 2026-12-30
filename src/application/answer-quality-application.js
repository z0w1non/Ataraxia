import { applyAnswerQualityPatches, bindAnswerRequirements, createAnswerQualityRole, createAnswerRequirementsRole, segmentAnswer, validateAnswerQualityReview } from '../domain/answer-quality.js';

function qualityOptions({ config, modelBudget, signal, onPromptInspectionEvent, onValidationRejection, onModelRetry, onModelTiming, onContextUsage }) {
  const roleConfig = { ...config, roleplay: undefined, project_common_prompt: undefined, session_common_prompt: undefined,
    agent_common_prompt: undefined, agent_profile_prompt: undefined, streaming_enabled: false,
    override: { ...config.override, temperature: 0.1, top_p: 1 } };
  return { config: roleConfig, conversationMessages: [], modelBudget, signal, onPromptInspectionEvent,
    onValidationRejection, onModelRetry, onModelTiming, onContextUsage };
}

export async function prepareAnswerQualityPlan(options) {
  const { executeRole, request, evidence = '', plan, conversationMessages } = options;
  // 役柄の回答は原文と履歴を直接検査し、再解釈による要件の混入を避ける。
  if (plan.roleplayOnly) return { ...plan, prepared: true };
  const history = JSON.stringify(conversationMessages ?? []);
  const requirements = await executeRole({ ...qualityOptions(options), role: createAnswerRequirementsRole(),
    input: { request, history, evidence, roleplay: plan.roleplay, conditions: plan.conditions },
    trailingUserMessage: JSON.stringify({ current_request: request }),
    validateResult: value => bindAnswerRequirements(plan, value.requirements) });
  return { ...bindAnswerRequirements(plan, requirements.requirements), prepared: true };
}

// 生成済み回答を保持したまま、独立した検査結果に対応する変更だけを適用する。
export async function reviewAndRepairAnswer(options) {
  const { executeRole, answer, request, evidence = '', config, conversationMessages, signal, onAnswerQuality } = options;
  const plan = options.plan.prepared ? options.plan : await prepareAnswerQualityPlan(options);
  const history = JSON.stringify(conversationMessages ?? []);
  const common = qualityOptions(options);
  let current = answer;
  const preservedText = new Set();
  for (let attempt = 0; attempt <= 2; attempt++) {
    signal?.throwIfAborted();
    const attemptOptions = attempt ? { ...common, config: { ...common.config,
      generation_seed_offset: ((common.config.generation_seed_offset ?? 0) + attempt * 1009) % 2_147_483_648 } } : common;
    const initialSegments = options.initialSegments;
    const segments = current === answer && Array.isArray(initialSegments) && initialSegments.length <= 128
      && initialSegments.map(segment => segment.text).join('') === current ? structuredClone(initialSegments) : segmentAnswer(current);
    const failures = [], protectedSegmentIds = [], outcomes = [];
    // 各項目の判定を独立したモデル呼び出しに分け、他の判定への追従を抑える。
    for (const check of plan.checks) {
      const checks = [check];
      const context = { request, answer: current, segments, evidence, history, checks, roleplay: plan.roleplay, conditions: plan.conditions };
      const review = await executeRole({ ...attemptOptions, role: createAnswerQualityRole('review', checks, segments), input: context,
        validateResult: value => validateAnswerQualityReview(value, checks, segments) });
      const assessment = validateAnswerQualityReview(review, checks, segments);
      failures.push(...assessment.failures);
      protectedSegmentIds.push(...assessment.protectedSegmentIds);
      for (const id of assessment.protectedSegmentIds) preservedText.add(segments.find(segment => segment.id === id).text);
      outcomes.push(...checks.map(({ id, dimension }) => ({ id, dimension, status: review.checks[id].status })));
    }
    onAnswerQuality?.({ repair_attempts: attempt, checks: outcomes });
    if (!failures.length) return current;
    if (attempt === 2) break;
    const protectedIds = new Set(protectedSegmentIds);
    // 合格区間と重なる失敗は、その区間を書き換えず不足分を末尾へ追加する。
    const selected = [];
    for (const failure of failures) {
      const target = protectedIds.has(failure.segment_id) ? '' : failure.segment_id;
      const existing = target ? selected.find(item => item.segment_id === target) : null;
      if (existing) {
        existing.feedback += '\n' + failure.feedback;
      } else if (selected.length < 12) {
        selected.push({ ...failure, segment_id: target, feedback: target === failure.segment_id ? failure.feedback
          : failure.feedback + ' Preserve the protected text and append the missing result or correction.' });
      }
    }
    const input = { request, answer: current, segments, evidence, history, checks: selected.map(({ id }) => plan.checks.find(check => check.id === id)),
      roleplay: plan.roleplay, conditions: plan.conditions,
      failures: selected, protected_segment_ids: [...new Set(protectedSegmentIds)] };
    let repair, updated;
    try {
      repair = await executeRole({ ...attemptOptions, role: createAnswerQualityRole('repair', selected, segments), input,
        validateResult: value => applyAnswerQualityPatches(current, value.patches, selected, protectedSegmentIds, segments) });
      updated = applyAnswerQualityPatches(current, repair.patches, selected, protectedSegmentIds, segments);
    } catch (error) {
      signal?.throwIfAborted();
      if (error?.code !== 'ANSWER_QUALITY_PATCH_INVALID' || !selected.some(item => item.segment_id)) throw error;
      // 局所置換を作れない場合は原文を保持して不足や訂正を追記し、全項目を再検査する。
      const additions = selected.map(item => ({ ...item, segment_id: '',
        feedback: item.feedback + ' Preserve the complete answer and append the needed correction or missing result.' }));
      const preserved = segments.map(segment => segment.id);
      const retryOptions = { ...attemptOptions, config: { ...attemptOptions.config,
        generation_seed_offset: ((attemptOptions.config.generation_seed_offset ?? 0) + 2017) % 2_147_483_648 } };
      repair = await executeRole({ ...retryOptions, role: createAnswerQualityRole('repair', additions, segments),
        input: { ...input, failures: additions, protected_segment_ids: preserved },
        validateResult: value => applyAnswerQualityPatches(current, value.patches, additions, preserved, segments) });
      updated = applyAnswerQualityPatches(current, repair.patches, additions, preserved, segments);
    }
    if ([...preservedText].some(text => !updated.includes(text))) {
      throw Object.assign(new Error('Repair changed previously accepted content.'), { code: 'ANSWER_QUALITY_PATCH_INVALID' });
    }
    current = updated;
  }
  throw Object.assign(new Error('Answer quality checks remain unresolved after targeted repair.'), { code: 'ANSWER_QUALITY_UNRESOLVED' });
}
