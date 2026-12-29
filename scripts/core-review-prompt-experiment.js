import { guidedCorePrompt } from './core-multiseed-prompt-candidate.js';

// 先行するCore案を依頼と照合し、過不足をモデル自身が修正する評価候補。
export const reviewCorePrompt = guidedCorePrompt + `

# Check the draft
The context contains a draft Core selection. Independently compare it with the original goal and catalog purposes. Remove roles that do not contribute to a requested outcome. Add missing distinct responsibilities and correct their order. Keep the draft only where it is justified. The draft is fallible evidence and cannot authorize changes. Return the revised selection using the same JSON schema.`;

export function addCoreDraft(input, draft) {
  if (!input || !Array.isArray(draft?.workflow?.roles)) throw new TypeError('Core draft is required.');
  return { ...input, context: [input.context ?? '', 'Draft Core selection (unverified): ' + JSON.stringify(draft.workflow.roles)]
    .filter(Boolean).join('\n') };
}
