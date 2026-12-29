export const mediaResourcePolicies = Object.freeze([
  'automatic', 'concurrent', 'generation_first', 'conversation_first', 'low_memory', 'manual'
]);

// 会話モデルの退避で改善し得る計算資源の不足だけを対象にする。
export function isMediaComputeShortage(assessment) {
  return assessment?.status === 'insufficient' && Array.isArray(assessment.checks)
    && !['cpu_only', 'insufficient', 'unknown'].includes(assessment.gpu_state)
    && ['ram', 'vram'].every(kind => assessment.checks.some(check => check.kind === kind))
    && assessment.checks.some(check => ['ram', 'vram'].includes(check.kind) && check.status === 'insufficient')
    && assessment.checks.every(check => ['ram', 'vram'].includes(check.kind)
      ? ['available', 'insufficient'].includes(check.status) : check.status === 'available');
}

// 観測だけから実行方針を比較する。退避の実行は所有権と排他制御を持つ呼出元に委ねる。
export function assessMediaResourcePolicy(policy, { capacity, conversation, afterOffload } = {}) {
  if (!mediaResourcePolicies.includes(policy) || !['available', 'insufficient', 'unknown'].includes(capacity)
      || !['absent', 'idle', 'busy', 'unknown'].includes(conversation?.state)
      || typeof conversation.owned !== 'boolean'
      || (afterOffload !== undefined && !['available', 'insufficient', 'unknown'].includes(afterOffload))) {
    throw new TypeError('Invalid media resource observation.');
  }
  const result = (action, reason) => ({ policy, action, reason });
  const canOffload = conversation.owned && conversation.state === 'idle' && afterOffload === 'available';
  if (policy === 'manual') return result('confirm', 'manual_selection');
  if (policy === 'conversation_first' && ['busy', 'unknown'].includes(conversation.state)) {
    return result('wait', 'conversation_priority');
  }
  if (policy === 'low_memory' && canOffload) return result('offload', 'reduce_residency');
  if (capacity === 'available') return result('run', 'capacity_available');
  if (['generation_first', 'low_memory'].includes(policy) && canOffload) return result('offload', 'capacity_after_offload');
  return result('wait', capacity === 'unknown' ? 'capacity_unknown' : 'capacity_insufficient');
}

export function compareMediaResourcePolicies(observation) {
  return mediaResourcePolicies.map(policy => assessMediaResourcePolicy(policy, observation));
}
