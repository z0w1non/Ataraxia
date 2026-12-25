import { parseSessionGoalUserRequest } from '../domain/session-goal-user-request.js';

const denied = () => Object.assign(new Error('Untrusted session goal request.'), { code: 'SESSION_GOAL_INTENT_DENIED' });

// The authority exists only in Main. An intent is valid during one confirmed IPC call.
export function createSessionGoalIntentAuthority({ createId }) {
  if (typeof createId !== 'function') throw denied();
  const intents = new Map(), pending = new Map();
  return Object.freeze({
    issue({ project, session, action, goal, revision, original }) {
      const parsed = parseSessionGoalUserRequest(original);
      if (!parsed || (parsed.action !== action && !(parsed.action === 'enable' && action === 'set-and-enable' && goal))) throw denied();
      const now = Date.now();
      for (const [key, item] of pending) if (item.expires <= now) pending.delete(key);
      const key = JSON.stringify({ project, session, action, goal, revision, original });
      let requestId = pending.get(key)?.requestId;
      if (!requestId) {
        requestId = createId();
        if (pending.size >= 100) pending.delete(pending.keys().next().value);
        pending.set(key, { requestId, expires: now + 300_000 });
      }
      const intentId = createId();
      if (typeof requestId !== 'string' || !requestId || typeof intentId !== 'string' || !intentId || intents.has(intentId)) throw denied();
      const envelope = structuredClone({ project, session, requestId, intentId, action, revision, ...(goal ? { goal } : {}) });
      intents.set(intentId, { envelope, key, original: goal?.original ?? original });
      return structuredClone(envelope);
    },
    verify(input) {
      const entry = intents.get(input?.intentId);
      if (!entry || ['project', 'session', 'requestId', 'intentId', 'action', 'revision'].some(key => entry.envelope[key] !== input[key])
          || JSON.stringify(entry.envelope.goal) !== JSON.stringify(input.goal)) throw denied();
      return structuredClone({ ...entry.envelope, source: 'user', original: entry.original });
    },
    revoke(intentId, keepPending = false) {
      const entry = intents.get(intentId);
      if (entry && !keepPending) pending.delete(entry.key);
      intents.delete(intentId);
    },
  });
}

export function registerSessionGoalIpc({ ipcMain, application, control, authority, getMainWindow, startEnabledGoal, resumeGoal }) {
  if ((startEnabledGoal !== undefined && typeof startEnabledGoal !== 'function')
      || (resumeGoal !== undefined && typeof resumeGoal !== 'function')) throw denied();
  async function startIfEnabled(project, session, state) {
    if (state?.mode_enabled === true && startEnabledGoal) await startEnabledGoal(project, session);
    return state;
  }
  const operations = {
    get: (project, session) => application.get(project, session),
    set: (project, session, goal, revision) => application.setGoal(project, session, goal, revision),
    edit: (project, session, goal, revision) => application.editGoal(project, session, goal, revision),
    clear: (project, session, revision) => application.clearGoal(project, session, revision),
    mode: async (project, session, enabled, revision) =>
      startIfEnabled(project, session, await application.setMode(project, session, enabled, revision)),
    async request(project, session, { action, goal, revision, original } = {}) {
      if (parseSessionGoalUserRequest(original)?.action === 'enable' && action === 'set-and-enable') {
        const state = await application.get(project, session);
        if (state.goal !== null || state.revision !== revision) throw denied();
      }
      const envelope = authority.issue({ project, session, action, goal, revision, original });
      let keepPending = false;
      try {
        const { requestId, intentId } = envelope;
        const state = await application.applyUserRequest(project, session, { requestId, intentId, action, revision, ...(goal ? { goal } : {}) });
        return ['enable', 'set-and-enable'].includes(action) ? await startIfEnabled(project, session, state) : state;
      } catch (error) {
        keepPending = error?.code === 'AGENT_PERMISSION_CONFIRM';
        if (keepPending) throw Object.assign(new Error('AGENT_PERMISSION_CONFIRM'), { code: 'AGENT_PERMISSION_CONFIRM' });
        throw error;
      } finally { authority.revoke(envelope.intentId, keepPending); }
    },
  };
  if (control) Object.assign(operations, {
    'control-get': (project, session) => control.get(project, session),
    'control-configure': (project, session, settings, expected) => control.configureUser(project, session, settings, expected),
    'control-stop': (project, session, expected) => control.stop(project, session, expected),
    'control-resume': (project, session, expected) => resumeGoal
      ? resumeGoal(project, session, expected) : control.resume(project, session, expected),
  });
  for (const [name, operation] of Object.entries(operations)) {
    ipcMain.handle('ataraxia:session-goal:' + name, (event, ...args) => {
      const window = getMainWindow();
      if (!window || event?.sender?.id !== window.webContents.id
          || event?.senderFrame?.url !== window.webContents.getURL() || event?.senderFrame?.parent !== null) throw denied();
      return operation(...args);
    });
  }
  return () => { for (const name of Object.keys(operations)) ipcMain.removeHandler('ataraxia:session-goal:' + name); };
}
