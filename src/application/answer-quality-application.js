import { applyAnswerQualityPatches, bindAnswerRequirements, createAnswerQualityRole, createAnswerRequirementsRole, renderRoleplayQualityPatches, segmentAnswer, validateAnswerQualityReview } from '../domain/answer-quality.js';
import { assertUserVisibleLanguage } from '../domain/user-visible-language.js';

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
  const batchSize = options.reviewBatchSize ?? 1;
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 4) throw new RangeError('Invalid answer review batch size.');
  const plan = options.plan.prepared ? options.plan : await prepareAnswerQualityPlan(options);
  const history = JSON.stringify(conversationMessages ?? []);
  const common = qualityOptions(options);
  const presentation = options.roleplayFormat ? JSON.stringify(options.roleplayFormat) : '';
  let current = answer;
  let currentSegments = Array.isArray(options.initialSegments) && options.initialSegments.length <= 128
    && options.initialSegments.map(segment => segment.text).join('') === answer ? structuredClone(options.initialSegments) : undefined;
  const preservedText = new Set();
  for (let attempt = 0; attempt <= 2; attempt++) {
    signal?.throwIfAborted();
    const attemptOptions = attempt ? { ...common, config: { ...common.config,
      generation_seed_offset: ((common.config.generation_seed_offset ?? 0) + attempt * 1009) % 2_147_483_648 } } : common;
    const segments = currentSegments ?? segmentAnswer(current);
    const failures = [], protectedSegmentIds = [], outcomes = [];
    // 既定は個別判定。実験時の複数項目も各項目の根拠を独立して検査する。
    for (let index = 0; index < plan.checks.length; index += batchSize) {
      const checks = plan.checks.slice(index, index + batchSize);
      const context = { request, answer: current, segments, evidence, history, checks, roleplay: plan.roleplay,
        conditions: plan.conditions, presentation };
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
      roleplay: plan.roleplay, conditions: plan.conditions, presentation,
      failures: selected, protected_segment_ids: [...new Set(protectedSegmentIds)] };
    const format = currentSegments?.every(segment => segment.kind) ? options.roleplayFormat : undefined;
    const normalizePatch = (value, targets) => {
      if (!format) return { patches: value.patches };
      const rendered = renderRoleplayQualityPatches(value, targets, segments, format);
      const firstAppend = targets.find(target => !target.segment_id);
      if (firstAppend && format.separator && !current.endsWith(format.separator)) {
        rendered.patches[firstAppend.id] = format.separator + rendered.patches[firstAppend.id];
      }
      return rendered;
    };
    const validatePatch = (value, targets, preserved) => {
      const { patches } = normalizePatch(value, targets);
      const patched = applyAnswerQualityPatches(current, patches, targets, preserved, segments, format?.separator ?? '\n');
      assertUserVisibleLanguage({ response_text: patched }, config.user_output_language ?? 'Japanese', 'answer');
      return patched;
    };
    let repair, updated, applied = selected;
    try {
      repair = await executeRole({ ...attemptOptions, role: createAnswerQualityRole('repair', selected, segments, format), input,
        validateResult: value => validatePatch(value, selected, protectedSegmentIds) });
      updated = validatePatch(repair, selected, protectedSegmentIds);
    } catch (error) {
      signal?.throwIfAborted();
      if (error?.code !== 'ANSWER_QUALITY_PATCH_INVALID' || !selected.some(item => item.segment_id)) throw error;
      // 局所置換を作れない場合は原文を保持して不足や訂正を追記し、全項目を再検査する。
      const additions = selected.map(item => ({ ...item, segment_id: '',
        feedback: item.feedback + ' Preserve the complete answer and append the needed correction or missing result.' }));
      applied = additions;
      const preserved = segments.map(segment => segment.id);
      const retryOptions = { ...attemptOptions, config: { ...attemptOptions.config,
        generation_seed_offset: ((attemptOptions.config.generation_seed_offset ?? 0) + 2017) % 2_147_483_648 } };
      repair = await executeRole({ ...retryOptions, role: createAnswerQualityRole('repair', additions, segments, format),
        input: { ...input, failures: additions, protected_segment_ids: preserved },
        validateResult: value => validatePatch(value, additions, preserved) });
      updated = validatePatch(repair, additions, preserved);
    }
    // 未変更の区間の種別を保持し、修復後も句読点で再分割しない。
    const normalized = normalizePatch(repair, applied);
    const next = segments.map(segment => {
      const edit = applied.find(item => item.segment_id === segment.id);
      return edit ? { ...segment, text: normalized.patches[edit.id] } : segment;
    });
    const appended = applied.filter(item => !item.segment_id);
    if (format) {
      for (const item of appended) next.push({ id: 'S' + (next.length + 1), kind: normalized.kinds[item.id], text: normalized.patches[item.id] });
    } else if (appended.length) {
      next.push({ id: 'S' + (next.length + 1), text: appended.map(item => normalized.patches[item.id]).join('\n') });
    }
    currentSegments = next.length <= 128 && next.map(segment => segment.text).join('') === updated ? next : undefined;
    if ([...preservedText].some(text => !updated.includes(text))) {
      throw Object.assign(new Error('Repair changed previously accepted content.'), { code: 'ANSWER_QUALITY_PATCH_INVALID' });
    }
    current = updated;
  }
  throw Object.assign(new Error('Answer quality checks remain unresolved after targeted repair.'), { code: 'ANSWER_QUALITY_UNRESOLVED' });
}
