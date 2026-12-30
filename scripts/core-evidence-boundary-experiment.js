// 証拠が依頼内に揃う場合と独立した作業が必要な場合の境界を比較する。
export const evidenceBoundaryInstruction = `
# Evidence and work boundary
Identify the requested results and the evidence needed for each. When the request supplies all information needed to answer, compute, compare, transform, or check it directly if ordinary reasoning suffices. A request to check supplied values can be answered with the actual comparison and verdict. Do not create a separate work stage merely because the request uses the word verification.
Select work roles when a distinct responsibility is needed to obtain missing evidence, assess a separate deliverable, produce a requested plan, or perform an authorized action. Preserve dependencies between requested results. A proposed action is not permission to perform it. If essential evidence is absent, identify the gap or ask for it. A work role cannot grant permissions.
Choose the smallest sufficient workflow and keep all requested results and constraints. Return the normal Core contract.
`;
