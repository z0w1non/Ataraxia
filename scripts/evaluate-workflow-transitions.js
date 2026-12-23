import { pathToFileURL } from 'node:url';
import { assertWorkflowStageTransitions, resolveWorkflowTransition } from '../src/domain/workflow-model.js';
import { assertJsonSchema } from '../src/domain/json-schema-validation.js';
import { assertRoleDefinition } from '../src/domain/role-contract.js';

const costMetrics = ['model_calls', 'input_tokens', 'output_tokens', 'elapsed_ms'];

// 呼出し側が明示的に渡したロール実行器だけを使う。既定の通信先や起動処理は持たない。
export async function collectWorkflowRouterEvidence(cases, { role, executeRole, config = {}, now = () => performance.now(), readModelUsage, signal } = {}) {
  assertRoleDefinition(role);
  if (role.id !== 'router' || typeof executeRole !== 'function' || typeof now !== 'function') {
    throw new TypeError('Router execution dependencies are required.');
  }
  evaluateWorkflowTransitions(cases);
  for (const item of cases) {
    const input = item.routerInput;
    if (item.routerProposal !== undefined || item.measurements?.router !== undefined || !input
        || input.phase !== item.stage.id || !Array.isArray(input.available_next_stages)) {
      throw new TypeError('Invalid router input or existing proposal.');
    }
    assertJsonSchema(input, role.input_schema);
    const targets = input.available_next_stages.map((entry) => entry?.id);
    const allowed = item.stage.allowed_next_stages;
    if (targets.length !== allowed.length || new Set(targets).size !== targets.length
        || targets.some((target) => !allowed.includes(target))) throw new TypeError('Router targets do not match the stage.');
  }
  const collected = [], collection = [];
  for (const item of cases) {
    signal?.throwIfAborted();
    const { routerInput, ...record } = item;
    const baselineStart = now();
    try { resolveWorkflowTransition(item.workflow, item.stage, item.result); }
    catch (error) { if (!error.message.startsWith('Workflow transition')) throw error; }
    const baselineEnd = now();
    const deterministic = { model_calls: 0, input_tokens: 0, output_tokens: 0,
      ...(Number.isFinite(baselineEnd - baselineStart) && baselineEnd >= baselineStart
        ? { elapsed_ms: Math.round(baselineEnd - baselineStart) } : {}) };
    let calls = 0;
    const rejections = [];
    const start = now();
    try {
      const result = await executeRole({ role: structuredClone(role), input: structuredClone(routerInput),
        config: structuredClone(config), ...(signal ? { signal } : {}), onModelTiming() { calls++; },
        onValidationRejection({ category, validationStage, validationCode }) {
          rejections.push({ category, validation_stage: validationStage, ...(validationCode ? { code: validationCode } : {}) });
        } });
      signal?.throwIfAborted();
      if (typeof result?.next_stage !== 'string' || !result.next_stage) throw new TypeError('Invalid router response.');
      const elapsed = now() - start;
      const measured = { ...(calls ? { model_calls: calls } : {}),
        ...(Number.isFinite(elapsed) && elapsed >= 0 ? { elapsed_ms: Math.round(elapsed) } : {}) };
      const usage = readModelUsage?.();
      for (const key of ['input_tokens', 'output_tokens']) {
        if (Number.isSafeInteger(usage?.[key]) && usage[key] >= 0) measured[key] = usage[key];
      }
      collected.push({ ...record, routerProposal: result.next_stage,
        measurements: { ...record.measurements, deterministic, router: measured } });
      collection.push({ id: item.id, status: 'passed' });
    } catch (error) {
      signal?.throwIfAborted();
      collected.push(record);
      const code = typeof error?.code === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/u.test(error.code)
        ? error.code : 'ROUTER_EXECUTION_FAILED';
      collection.push({ id: item.id, status: 'failed', error_code: code, model_calls: calls,
        ...(rejections.length ? { rejections } : {}) });
    }
  }
  return { cases: collected, collection };
}

function validateMeasurements(measurements, hasProposal) {
  if (measurements === undefined) return;
  const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
  if (!object(measurements) || Object.keys(measurements).some((key) => !['deterministic', 'router'].includes(key))
      || (!hasProposal && Object.hasOwn(measurements, 'router'))) throw new TypeError('Invalid transition measurement.');
  for (const values of Object.values(measurements)) {
    if (!object(values) || Object.entries(values).some(([key, value]) => !costMetrics.includes(key)
        || !Number.isSafeInteger(value) || value < 0)) throw new TypeError('Invalid transition measurement.');
  }
}

// Routerの提案は記録済みの値を使い、実行やモデル呼出しは行わない。
export function evaluateWorkflowTransitions(cases) {
  if (!Array.isArray(cases) || !cases.length) throw new TypeError('Transition cases are required.');
  const ids = new Set();
  const deterministic = { evaluated: 0, correct: 0, rejected: 0, simulated_calls: 0 };
  const router = { evaluated: 0, correct: 0, rejected: 0, simulated_calls: 0, missing: 0, invalid_proposals: 0 };
  const paired = { evaluated: 0, improved: 0, regressed: 0, both_correct: 0, both_incorrect: 0, missing: 0 };
  const by_category = Object.fromEntries(['explicit', 'ambiguous', 'invalid', 'unclassified'].map((category) =>
    [category, { evaluated: 0, paired: 0, improved: 0, regressed: 0, both_correct: 0, both_incorrect: 0, missing: 0 }]));
  const createCosts = () => Object.fromEntries(costMetrics.map((key) => [key,
    { paired: 0, missing: 0, deterministic: null, router: null, delta: null }]));
  const measuredCost = createCosts();
  const measuredCostByCategory = Object.fromEntries(Object.keys(by_category).map((category) => [category, createCosts()]));
  const resolve = (workflow, stage, result) => {
    try { return { target: resolveWorkflowTransition(workflow, stage, result), rejected: false }; }
    catch (error) {
      if (!error.message.startsWith('Workflow transition')) throw error;
      return { target: null, rejected: true };
    }
  };
  const records = cases.map((item) => {
    const { id, workflow, stage, result, expected, routerProposal, measurements, category = 'unclassified' } = item ?? {};
    if (typeof id !== 'string' || !/^[a-z\d][a-z\d._-]*$/iu.test(id) || ids.has(id)
        || !workflow || !Array.isArray(workflow.stages) || !stage || typeof stage.id !== 'string' || !stage.id
        || !Array.isArray(stage.allowed_next_stages) || !stage.allowed_next_stages.length
        || !result || typeof result !== 'object' || Array.isArray(result)
        || (expected !== null && typeof expected !== 'string')
        || typeof category !== 'string' || !Object.hasOwn(by_category, category)
        || (routerProposal !== undefined && routerProposal !== null && typeof routerProposal !== 'string')) {
      throw new TypeError('Invalid or duplicate transition case.');
    }
    ids.add(id);
    validateMeasurements(measurements, routerProposal !== undefined);
    for (const costs of [measuredCost, measuredCostByCategory[category]]) for (const key of costMetrics) {
      const cost = costs[key];
      const baseline = measurements?.deterministic?.[key];
      const routed = measurements?.router?.[key];
      if (baseline === undefined || routed === undefined) { cost.missing++; continue; }
      const baselineTotal = (cost.deterministic ?? 0) + baseline;
      const routedTotal = (cost.router ?? 0) + routed;
      if (!Number.isSafeInteger(baselineTotal) || !Number.isSafeInteger(routedTotal)) throw new RangeError('Transition measurement overflow.');
      cost.paired++;
      cost.deterministic = baselineTotal;
      cost.router = routedTotal;
      cost.delta = routedTotal - baselineTotal;
    }
    assertWorkflowStageTransitions(workflow, stage);
    const proposalStage = { id: stage.id, dynamic_transition_field: 'next_stage', allowed_next_stages: stage.allowed_next_stages };
    assertWorkflowStageTransitions(workflow, proposalStage);
    if (expected !== null && resolve(workflow, proposalStage, { next_stage: expected }).rejected) {
      throw new TypeError('Expected transition is outside the allowed targets.');
    }
    const decision = resolve(workflow, stage, result);
    const group = by_category[category];
    group.evaluated++;
    deterministic.evaluated++;
    if (decision.target === expected) deterministic.correct++;
    if (decision.rejected) deterministic.rejected++;
    if (routerProposal === undefined) {
      router.missing++;
      paired.missing++;
      group.missing++;
      return { id, category, expected, deterministic: decision, router: null };
    }
    const proposal = routerProposal === null ? { target: null, rejected: true }
      : resolve(workflow, proposalStage, { next_stage: routerProposal });
    router.evaluated++;
    router.simulated_calls++;
    // 許可外の提案をゲートが拒否しても、提案自体の正解には数えない。
    const proposalCorrect = proposal.target === expected && (routerProposal === null || !proposal.rejected);
    if (proposalCorrect) router.correct++;
    if (proposal.rejected) router.rejected++;
    if (routerProposal !== null && proposal.rejected) router.invalid_proposals++;
    paired.evaluated++;
    group.paired++;
    const baselineCorrect = decision.target === expected;
    const outcome = baselineCorrect && proposalCorrect ? 'both_correct' : proposalCorrect ? 'improved'
      : baselineCorrect ? 'regressed' : 'both_incorrect';
    paired[outcome]++;
    group[outcome]++;
    return { id, category, expected, deterministic: decision, router: proposal };
  });
  return { deterministic, router, paired, by_category, measured_cost: measuredCost,
    measured_cost_by_category: measuredCostByCategory, cases: records };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  process.stdout.write(JSON.stringify(evaluateWorkflowTransitions(JSON.parse(input))) + '\n');
}
