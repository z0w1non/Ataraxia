// 現行Coreの解釈契約を保持したまま工程分割の指示を比較する。
export const decompositionInstruction = `
# Outcome decomposition
Identify each independently requested outcome and the evidence or action needed to deliver it. Separate a request to explain, propose or assess a change from a request to apply it. For each outcome, compare the responsibility needed with the available role purposes. Combine outcomes handled by the same responsibility when dependencies permit. Order distinct responsibilities by their evidence dependencies, including assessment before an authorized change and verification after it when requested. Use no work roles when a direct response can satisfy the outcomes. Preserve the interpretation and permission boundaries described above. Never add a role solely because a topic or phrase appears in the request.
`;

export const responsibilityInstruction = `
# Responsibility boundaries
For each proposed role, identify the specific requested outcome it uniquely supplies. A review judges the quality or clarity of supplied material. A security review assesses exposure or safety. Verification checks a result against evidence or explicit criteria. Impact assessment considers consequences for affected parties. Planning produces an ordered plan when requested or needed as a separate deliverable. Execution changes the workspace. Research gathers information that needs separate investigation. Match these responsibilities to the actual catalog, including custom roles. Do not select verification as a substitute for review, or planning for every multi-step request. Before returning, remove any role without a distinct requested outcome and check that no requested outcome is uncovered.
`;
