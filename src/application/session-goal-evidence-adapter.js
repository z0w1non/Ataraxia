import { createSessionGoalState, validateSessionGoalState } from '../domain/session-goal.js';
import { evaluateSessionGoal } from '../domain/session-goal-evaluation.js';

const fail = code => Object.assign(new Error('Session goal evidence is unavailable or stale.'), { code: 'SESSION_GOAL_EVIDENCE_' + code });
const identifier = value => typeof value === 'string' && value.length > 0 && value.length <= 256 && !/[\u0000-\u001f\u007f]/u.test(value);
const copy = value => structuredClone(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// このポートは信頼済みの検証器だけに公開する。モデルの提案を証拠登録に渡さない。
// 証拠と進捗を同じ session_goal の更新キューで比較し、保存する。
export function createSessionGoalEvidenceAdapter({ getGoal, mutateSessionGoal, hashText, collectVerifiedEvidence, verifyCollectedEvidence } = {}) {
  if (![getGoal, mutateSessionGoal, hashText].every(port => typeof port === 'function')
      || [collectVerifiedEvidence, verifyCollectedEvidence].some(port => port !== undefined && typeof port !== 'function')) throw fail('INVALID');
  function digest(value) {
    const hash = hashText(JSON.stringify(value));
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/u.test(hash)) throw fail('INVALID');
    return hash;
  }
  function context(project, session, revision, signal) {
    if (!identifier(project) || !identifier(session) || !Number.isSafeInteger(revision) || revision < 0
        || (signal !== undefined && !(signal instanceof AbortSignal))) throw fail('INVALID');
    signal?.throwIfAborted();
  }
  function current(raw, revision) {
    const state = validateSessionGoalState(raw ?? createSessionGoalState());
    if (!state.mode_enabled || !state.goal || state.revision !== revision) throw fail('STALE');
    return state;
  }
  function validateBundle(state, bundle) {
    if (!bundle || !['instructions', 'evidence', 'work', 'blockers'].every(key => Array.isArray(bundle[key]))) throw fail('INVALID');
    const result = Object.fromEntries(['instructions', 'evidence', 'work', 'blockers'].map(key => [key, copy(bundle[key])]));
    // 評価契約で識別子、基準、結果、版を検証する。ここでは完了を宣言しない。
    evaluateSessionGoal({ ...result, goalState: state, goalRevision: state.revision },
      { revision: state.revision, status: 'paused', assessments: [] });
    if (result.evidence.some(item => item.revision !== state.revision)) throw fail('STALE');
    return result;
  }
  function stored(state, project, session) {
    const entry = state.progress?.goal_evidence;
    if (!entry || entry.revision !== state.revision) {
      const bundle = { instructions: [], evidence: [], work: [], blockers: [] };
      return { ...bundle, version: digest({ project, session, revision: state.revision, missing: true }) };
    }
    if (entry.schema_version !== 1 || !Number.isSafeInteger(entry.generation) || entry.generation < 1
        || !identifier(entry.source_version)) throw fail('INVALID');
    const bundle = validateBundle(state, entry);
    const version = digest({ project, session, revision: state.revision, generation: entry.generation,
      source_version: entry.source_version, ...bundle });
    if (entry.version !== version) throw fail('INVALID');
    return { ...bundle, version };
  }
  return Object.freeze({
    async verifyEvidence(project, session, revision, version, signal) {
      context(project, session, revision, signal);
      if (!verifyCollectedEvidence) throw fail('VERIFIER_UNAVAILABLE');
      const state = current(await getGoal(project, session), revision);
      const entry = state.progress?.goal_evidence;
      if (!entry || stored(state, project, session).version !== version) return false;
      const valid = await verifyCollectedEvidence({ project, session, goalRevision: revision, sourceVersion: entry.source_version },
        { project, session, goalState: copy(state), signal });
      signal?.throwIfAborted();
      const latest = current(await getGoal(project, session), revision);
      return valid === true && stored(latest, project, session).version === version;
    },
    async loadEvidence(project, session, revision, signal) {
      context(project, session, revision, signal);
      const state = current(await getGoal(project, session), revision);
      signal?.throwIfAborted();
      return { project, session, goalRevision: revision, ...stored(state, project, session) };
    },
    // 呼出元はモデル出力を渡せない。検証器が対象と版を独立に確かめる。
    async refreshEvidence(project, session, revision, { signal } = {}) {
      context(project, session, revision, signal);
      if (!collectVerifiedEvidence) throw fail('VERIFIER_UNAVAILABLE');
      const state = current(await getGoal(project, session), revision);
      const previousVersion = stored(state, project, session).version;
      signal?.throwIfAborted();
      const receipt = await collectVerifiedEvidence({ project, session, goalState: copy(state), signal });
      signal?.throwIfAborted();
      if (!receipt || receipt.project !== project || receipt.session !== session || receipt.goalRevision !== revision
          || !identifier(receipt.sourceVersion)) throw fail('INVALID');
      const bundle = validateBundle(state, receipt);
      return mutateSessionGoal(project, session, raw => {
        signal?.throwIfAborted();
        const latest = current(raw, revision);
        if (stored(latest, project, session).version !== previousVersion) throw fail('STALE');
        const previous = latest.progress?.goal_evidence;
        const generation = previous?.revision === revision ? previous.generation + 1 : 1;
        if (!Number.isSafeInteger(generation) || generation < 1) throw fail('INVALID');
        const source_version = receipt.sourceVersion;
        const version = digest({ project, session, revision, generation, source_version, ...bundle });
        const progress = { ...latest.progress, goal_evidence: { schema_version: 1, revision, generation,
          source_version, ...bundle, version } };
        delete progress.goal_assessment;
        return { state: validateSessionGoalState({ ...latest, progress }) };
      }, { workflow: true });
    },
    async commitAssessment(project, session, { goalRevision, evidenceVersion, assessment, signal } = {}) {
      context(project, session, goalRevision, signal);
      if (!identifier(evidenceVersion) || !assessment) throw fail('INVALID');
      const proposed = copy(assessment);
      return mutateSessionGoal(project, session, raw => {
        signal?.throwIfAborted();
        const state = current(raw, goalRevision);
        const evidence = stored(state, project, session);
        if (evidence.version !== evidenceVersion) throw fail('STALE');
        const expected = evaluateSessionGoal({ ...evidence, goalState: state, goalRevision }, {
          revision: goalRevision, status: proposed.status,
          assessments: Array.isArray(proposed.criteria) ? proposed.criteria.map(item => ({ criterion_id: item.id,
            status: item.status === 'satisfied' ? 'satisfied' : 'unmet', evidence_ids: item.evidence_ids })) : [],
        });
        if (!same(expected, proposed)) throw fail('INVALID');
        signal?.throwIfAborted();
        const entry = { evidence_version: evidenceVersion, assessment: expected };
        const previous = Array.isArray(state.progress?.goal_assessment_history) ? state.progress.goal_assessment_history : [];
        const progress = { ...state.progress, goal_assessment: entry,
          goal_assessment_history: [entry, ...previous].slice(0, 8) };
        // Keep the complete current assessment even when history would exceed the state limit.
        while (progress.goal_assessment_history.length && JSON.stringify(progress).length > 65536) {
          progress.goal_assessment_history.pop();
        }
        return { state: validateSessionGoalState({ ...state, progress }) };
      }, { workflow: true });
    },
  });
}
