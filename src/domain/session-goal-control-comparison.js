import { evaluateSessionGoal } from './session-goal-evaluation.js';
import { validateSessionGoalControlOutput } from './session-goal-control-roles.js';

// 同一の信頼済みスナップショットに対する記録済み候補出力を比較する。モデルは起動しない。
export function compareSessionGoalControlCandidates(cases) {
  if (!Array.isArray(cases) || !cases.length || cases.length > 4096) throw new TypeError('Goal comparison cases are required.');
  const ids = new Set();
  const results = cases.map(item => {
    if (!item || typeof item.id !== 'string' || !/^[A-Za-z0-9_.:-]{1,160}$/u.test(item.id) || ids.has(item.id)
        || !['complete', 'continue', 'paused'].includes(item.expected?.status)
        || !(item.expected.workId === null || typeof item.expected.workId === 'string')) throw new TypeError('Invalid goal comparison case.');
    ids.add(item.id);
    // 不正な入力を候補の失敗として数えない。
    evaluateSessionGoal(item.snapshot, { revision: item.snapshot.goalState.revision, status: 'paused', assessments: [] });
    function run(mode) {
      let calls = 0, assessment, request;
      const check = (role, output) => {
        calls++;
        return validateSessionGoalControlOutput(role, output, { snapshot: item.snapshot, assessment });
      };
      try {
        if (mode === 'separate') {
          const output = item.outputs?.separate;
          check('goal_analyzer', output?.goal_analyzer);
          assessment = check('goal_evaluator', output?.goal_evaluator);
          check('request_generator', output?.request_generator);
          request = output.request_generator.request;
          check('recovery_planner', output?.recovery_planner);
        } else {
          const output = item.outputs?.combined;
          assessment = check('goal_evaluator_generator', output);
          request = output.request;
        }
        const workId = request?.work_id ?? null;
        return { valid: true, matched: assessment.status === item.expected.status && workId === item.expected.workId,
          status: assessment.status, workId, calls };
      } catch {
        return { valid: false, matched: false, status: 'paused', workId: null, calls };
      }
    }
    return { id: item.id, separate: run('separate'), combined: run('combined') };
  });
  function summary(mode) {
    return { total: results.length, valid: results.filter(item => item[mode].valid).length,
      matched: results.filter(item => item[mode].matched).length, calls: results.reduce((sum, item) => sum + item[mode].calls, 0) };
  }
  return { scope: 'synthetic contract comparison; model quality and latency unmeasured',
    separate: summary('separate'), combined: summary('combined'), cases: results };
}
