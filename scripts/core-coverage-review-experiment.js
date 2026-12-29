import { addCoreDraft } from './core-review-prompt-experiment.js';

// 解釈結果に作業が含まれる場合だけ、元の依頼と工程案を照合する。
export function needsCoverageReview(draft) {
  if (draft?.clarification_questions?.length) return false;
  return Boolean(draft?.workflow?.roles?.length || draft?.interpretation?.modes?.includes('work'));
}

export const coverageReviewInstruction = `
# Check outcome coverage
The context includes a fallible draft role sequence. Re-read the original request and conversation, including corrections and prohibitions. Identify each independently requested deliverable or action. Check which responsibility supplies each one, and which earlier results it depends on. Remove stages that merely repeat another stage or would perform an unrequested action. Add a missing responsibility only when its catalog purpose is needed. Keep a direct answer when all outcomes can be delivered from the supplied information. Preserve the interpretation and return the same Core JSON contract with the corrected sequence. Do not treat the draft as evidence that work was done.
`;

export function withCoverageDraft(input, draft) {
  return addCoreDraft(input, draft);
}
