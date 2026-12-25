import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionGoalInstructionsApplication } from '../../src/application/session-goal-instructions-application.js';
import { createSessionGoalEvidenceBindingsApplication } from '../../src/application/session-goal-evidence-bindings-application.js';
import { readGoalInstructions } from '../../src/domain/session-goal-instructions.js';
import { applySessionGoalChange } from '../../src/domain/session-goal.js';
import { evaluateSessionGoal } from '../../src/domain/session-goal-evaluation.js';

const hashText = text => createHash('sha256').update(text).digest('hex');
function fixture() {
  let state = { schema_version: 1, revision: 2, mode_enabled: true,
    goal: { original: 'Report', conditions: ['Check'], constraints: [] },
    progress: { goal_control: { status: 'stopped' }, goal_evidence: { revision: 2 }, goal_assessment: {}, goal_assessment_history: [{}] } };
  let stopped = 0, duringStop = () => {};
  const ports = { getGoal: async () => structuredClone(state), hashText,
    mutateSessionGoal: async (_p, _s, change) => { state = change(structuredClone(state)).state; return structuredClone(state); },
    beforeChange: async () => { stopped++; duringStop(); } };
  return { app: createSessionGoalInstructionsApplication(ports), bindings: createSessionGoalEvidenceBindingsApplication(ports),
    state: () => state, stopped: () => stopped, onStop: fn => { duringStop = fn; }, change: fn => { state = fn(state); } };
}

test('明示確定した追加指示は版付きで保存し評価と作業に含め旧証拠を無効化する', async () => {
  const f = fixture(), initial = await f.app.get('p', 's');
  const saved = await f.app.save('p', 's', { ...initial, instructions: ['表を検証する'] });
  assert.equal(f.stopped(), 1); assert.equal(saved.revision, 3);
  assert.equal(f.state().progress.goal_evidence, undefined);
  assert.equal(f.state().progress.goal_assessment_history, undefined);
  assert.deepEqual(f.state().progress.goal_control, { status: 'stopped' });
  const [instruction] = readGoalInstructions(f.state());
  const plan = await f.bindings.loadBindings({ project: 'p', session: 's', revision: 3, goal: f.state().goal });
  assert.deepEqual(plan.instructions, [instruction]);
  assert.ok(plan.work.some(item => item.criterion_id === 'instruction:' + instruction.id));
  const assessment = evaluateSessionGoal({ goalState: f.state(), goalRevision: 3, ...plan, evidence: [] },
    { revision: 3, status: 'complete', assessments: [] });
  assert.ok(assessment.remaining.includes('instruction:' + instruction.id));
  const binding = { id: 'report', criterionId: 'instruction:' + instruction.id, kind: 'artifact', path: 'report.md', sha256: 'a'.repeat(64) };
  const b = await f.bindings.get('p', 's');
  await f.bindings.save('p', 's', { ...b, bindings: [binding] });
  await f.app.save('p', 's', { ...saved, instructions: [] });
  assert.deepEqual((await f.bindings.get('p', 's')).bindings, []);
});

test('目標原文の編集は追加指示を保持し解除では破棄する', async () => {
  const f = fixture(), initial = await f.app.get('p', 's');
  await f.app.save('p', 's', { ...initial, instructions: ['確認'] });
  const edited = applySessionGoalChange(f.state(), { action: 'edit', goal: { ...f.state().goal, original: 'New' } }, 3);
  assert.equal(readGoalInstructions(edited)[0].text, '確認');
  assert.deepEqual(readGoalInstructions(applySessionGoalChange(edited, { action: 'clear' }, 4)), []);
});

test('変更なしは停止せず、不正入力、古い版、停止中の競合を拒否する', async () => {
  const f = fixture(), initial = await f.app.get('p', 's');
  await f.app.save('p', 's', { ...initial, instructions: [] });
  assert.equal(f.stopped(), 0);
  for (const instructions of [[''], ['重複', '重複'], ['a\nb'], Array(21).fill('a')]) {
    await assert.rejects(f.app.save('p', 's', { ...initial, instructions }));
  }
  f.onStop(() => f.change(state => ({ ...state, revision: state.revision + 1 })));
  await assert.rejects(f.app.save('p', 's', { ...initial, instructions: ['確認'] }), { code: 'GOAL_INSTRUCTIONS_STALE' });
  assert.deepEqual(readGoalInstructions(f.state()), []);
  await assert.rejects(f.app.save('p', 's', { ...initial, instructions: ['確認'] }), { code: 'GOAL_INSTRUCTIONS_STALE' });
});
