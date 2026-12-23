import { evaluateWorkflowPreflight } from '../domain/workflow-preflight.js';
import { getTaskApprovedCommandIds } from '../domain/command-policy.js';

// 承認済みコマンドも現在の方針と照合する。観測は承認を追加しない。
export function createTaskCommandPermissionObserver({ getSettings, task, commandId, hashText } = {}) {
  if (typeof getSettings !== 'function' || !task || typeof task !== 'object' || Array.isArray(task)
      || typeof commandId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(commandId)
      || typeof hashText !== 'function') throw new TypeError('Command permission observation requires a task and policy ports.');
  return async ({ id, kind }, { signal } = {}) => {
    signal?.throwIfAborted();
    if (id !== 'command_permission' || kind !== 'permission') return 'unknown';
    const settings = await getSettings();
    signal?.throwIfAborted();
    try {
      return getTaskApprovedCommandIds(settings, task, hashText).includes(commandId) ? 'available' : 'unavailable';
    } catch (error) {
      if (['COMMAND_APPROVAL_INVALID', 'COMMAND_APPROVAL_STALE', 'COMMAND_POLICY_INVALID'].includes(error?.code)) return 'unavailable';
      throw error;
    }
  };
}

// observe は読み取り専用の観測ポートであり、操作の許可を変更しない。
export function createWorkflowPreflight({ observe } = {}) {
  if (typeof observe !== 'function') throw new TypeError('A read-only observation port is required.');
  return async (checks, { signal } = {}) => {
    if (!Array.isArray(checks)) throw new TypeError('Preflight checks are required.');
    const planned = checks.map((check) => ({ id: check?.id, kind: check?.kind, required: check?.required, status: 'unknown' }));
    evaluateWorkflowPreflight(planned);
    const observed = [];
    for (const check of planned) {
      signal?.throwIfAborted();
      let status;
      try { status = await observe({ id: check.id, kind: check.kind, required: check.required }, { signal }); }
      catch { status = 'unknown'; }
      signal?.throwIfAborted();
      observed.push({ ...check, status: ['available', 'unavailable', 'unknown'].includes(status) ? status : 'unknown' });
    }
    return evaluateWorkflowPreflight(observed);
  };
}
