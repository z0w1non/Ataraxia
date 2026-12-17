// Require a separate observation for each criterion in the model's structured response.
export function createVerifierOutputSchema(outputSchema, criteria) {
  if (!outputSchema?.properties || !Array.isArray(criteria)) {
    throw new TypeError('Verifier schema and criteria are required.');
  }
  if (!outputSchema.properties.evidence) return outputSchema;
  const ids = criteria.map((criterion) => criterion.id);
  if (ids.some((id) => typeof id !== 'string' || !/^(?:plan|request)-criterion-\d+$/u.test(id))
      || new Set(ids).size !== ids.length) throw new TypeError('Verifier criterion IDs must be unique.');
  if (!ids.length) return outputSchema;
  const schema = structuredClone(outputSchema);
  schema.properties.evidence = { type: 'object', required: ids,
    properties: Object.fromEntries(ids.map((id) => [id, { type: 'string' }])), additionalProperties: false };
  return schema;
}

export function normalizeVerifierCriterionEvidence(result) {
  if (!result?.evidence || Array.isArray(result.evidence) || typeof result.evidence !== 'object') return result;
  return { ...result, evidence: Object.entries(result.evidence).map(([id, observation]) => {
    if (typeof observation !== 'string') throw new TypeError('Verifier criterion evidence must be text.');
    let text = observation.trim();
    let prefix;
    while ((prefix = /^\[((?:plan|request)-criterion-\d+)\]\s*/u.exec(text))) {
      if (prefix[1] !== id) throw new TypeError('Verifier evidence contains a conflicting criterion ID.');
      text = text.slice(prefix[0].length);
    }
    return `[${id}] ${text}`;
  }) };
}
