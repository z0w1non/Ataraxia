// 工程名を選ぶ前に、依頼が求める成果を独立して抽出する候補。
export const extractOutcomesPrompt = `Read the current goal, constraints, conversation and supplied evidence. Extract each independently requested outcome in a short sentence. Preserve prohibitions, scope and the difference between a proposed action and an action to perform. Do not choose roles, perform work, or invent outcomes. Ordinary conversation or a direct question can be one outcome. Return the required JSON, with readable result and role_text in the requested output language.`;

const text = { type: 'string', minLength: 1, maxLength: 512 };
export const outcomeExtractionSchema = { type: 'object', additionalProperties: false,
  required: ['result', 'role_text', 'outcomes'], properties: { result: text, role_text: text,
    outcomes: { type: 'array', minItems: 1, maxItems: 8, items: text } } };

export function withExtractedOutcomes(input, extraction) {
  if (!Array.isArray(extraction?.outcomes) || !extraction.outcomes.length
      || extraction.outcomes.some(item => typeof item !== 'string' || !item.trim())) throw new TypeError('Invalid outcome extraction.');
  return { ...input, context: [input.context, 'Unverified requested outcomes: ' + JSON.stringify(extraction.outcomes)]
    .filter(Boolean).join('\n') };
}
