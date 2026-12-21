import { pathToFileURL } from 'node:url';
import { assertWorkflowStageTransitions, resolveWorkflowTransition } from '../src/domain/workflow-model.js';

// Routerの提案は記録済みの値を使い、実行やモデル呼出しは行わない。
export function evaluateWorkflowTransitions(cases) {
  if (!Array.isArray(cases) || !cases.length) throw new TypeError('Transition cases are required.');
  const ids = new Set();
  const deterministic = { evaluated: 0, correct: 0, rejected: 0, simulated_calls: 0 };
  const router = { evaluated: 0, correct: 0, rejected: 0, simulated_calls: 0, missing: 0, invalid_proposals: 0 };
  const resolve = (workflow, stage, result) => {
    try { return { target: resolveWorkflowTransition(workflow, stage, result), rejected: false }; }
    catch (error) {
      if (!error.message.startsWith('Workflow transition')) throw error;
      return { target: null, rejected: true };
    }
  };
  const records = cases.map((item) => {
    const { id, workflow, stage, result, expected, routerProposal } = item ?? {};
    if (typeof id !== 'string' || !/^[a-z\d][a-z\d._-]*$/iu.test(id) || ids.has(id)
        || !workflow || !Array.isArray(workflow.stages) || !stage || typeof stage.id !== 'string' || !stage.id
        || !Array.isArray(stage.allowed_next_stages) || !stage.allowed_next_stages.length
        || !result || typeof result !== 'object' || Array.isArray(result)
        || (expected !== null && typeof expected !== 'string')
        || (routerProposal !== undefined && routerProposal !== null && typeof routerProposal !== 'string')) {
      throw new TypeError('Invalid or duplicate transition case.');
    }
    ids.add(id);
    assertWorkflowStageTransitions(workflow, stage);
    const proposalStage = { id: stage.id, dynamic_transition_field: 'next_stage', allowed_next_stages: stage.allowed_next_stages };
    assertWorkflowStageTransitions(workflow, proposalStage);
    if (expected !== null && resolve(workflow, proposalStage, { next_stage: expected }).rejected) {
      throw new TypeError('Expected transition is outside the allowed targets.');
    }
    const decision = resolve(workflow, stage, result);
    deterministic.evaluated++;
    if (decision.target === expected) deterministic.correct++;
    if (decision.rejected) deterministic.rejected++;
    if (routerProposal === undefined) {
      router.missing++;
      return { id, expected, deterministic: decision, router: null };
    }
    const proposal = routerProposal === null ? { target: null, rejected: true }
      : resolve(workflow, proposalStage, { next_stage: routerProposal });
    router.evaluated++;
    router.simulated_calls++;
    if (proposal.target === expected) router.correct++;
    if (proposal.rejected) router.rejected++;
    if (routerProposal !== null && proposal.rejected) router.invalid_proposals++;
    return { id, expected, deterministic: decision, router: proposal };
  });
  return { deterministic, router, cases: records };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  process.stdout.write(JSON.stringify(evaluateWorkflowTransitions(JSON.parse(input))) + '\n');
}
