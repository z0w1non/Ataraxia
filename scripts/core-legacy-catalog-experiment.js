// 責務説明の変更前を比較条件として再現する。依頼文には依存しない。
const previousPurposes = {
  reviewer: 'Review existing workspace documents on read-only requests, or inspect executed changes and results against completion criteria.',
  verifier: 'Verify requested outcomes against explicit criteria and available evidence.',
  impact_reviewer: "Assess the proposed change before the executor creates any requested file or implements it, including when the file is a plan or report; evaluate the change's effects, not the created artifact.",
};

export function withPreviousCorePurposes(input, ids = Object.keys(previousPurposes)) {
  return { ...input, available_roles: input.available_roles.map(role => ids.includes(role.id) && Object.hasOwn(previousPurposes, role.id)
    ? { ...role, purpose: previousPurposes[role.id] } : role) };
}
