const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const digestPattern = /^[0-9a-f]{64}$/u;

export function validateGoalRequestIdentity(identity) {
  if (!identity || typeof identity !== 'object' || Array.isArray(identity)
      || typeof identity.requestId !== 'string' || !uuidPattern.test(identity.requestId)
      || !Number.isSafeInteger(identity.goalRevision) || identity.goalRevision < 0
      || typeof identity.expectedHead !== 'string' || !digestPattern.test(identity.expectedHead)) {
    throw Object.assign(new TypeError('Goal request identity is invalid.'), { code: 'GOAL_REQUEST_INVALID' });
  }
  return { requestId: identity.requestId, goalRevision: identity.goalRevision, expectedHead: identity.expectedHead };
}

export function isGoalRequest(entry) {
  return entry?.kind === 'user_query' && entry.metadata?.request_origin === 'goal';
}

export function assertNotGoalReplay(entry) {
  if (isGoalRequest(entry)) {
    throw Object.assign(new Error('A goal request cannot be replayed through the user workflow.'), { code: 'GOAL_REQUEST_REPLAY_FORBIDDEN' });
  }
}
