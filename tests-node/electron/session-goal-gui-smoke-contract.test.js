import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('目標GUI smokeは保存・編集・モード・解除の実操作と保存結果を要求する', async () => {
  const [probe, main, runner, ui] = await Promise.all([
    '../../src/electron/gui-smoke-session-goal.js', '../../src/electron/main.js',
    '../run-electron-hidden-ui-smoke.js', '../../src/electron/session-goal-ui.js',
  ].map(file => readFile(new URL(file, import.meta.url), 'utf8')));
  for (const operation of ["click('save')", "click('mode')", "click('clear')", "write('original'", 'saved.goal', 'cleared.goal',
    "click('control-save')", "click('stop')", "click('resume')", 'configured.limits.requests.enabled',
    "!document.querySelector('#session-goal-resume').disabled", 'value.revision > stopped.revision']) {
    assert.ok(probe.includes(operation), operation);
  }
  assert.ok(main.includes('inspectSessionGoalRoundTrip.toString()'));
  for (const field of ['saved', 'edited', 'enabled', 'cleared', 'instructionDiscarded', 'instructionDraftBlocked',
    'instructionSaved', 'instructionRestored']) {
    assert.ok((main.includes('result.sessionGoal.' + field) || main.includes('result.sessionGoal?.' + field))
      && (runner.includes('result.sessionGoal.' + field) || runner.includes('result.sessionGoal?.' + field)), field);
  }
  assert.match(ui, /aria-labelledby/u);
  assert.match(ui, /aria-describedby/u);
});

test('追加指示のGUI smokeは取消・未保存の拒否・明示確定と再表示を検証する', async () => {
  const probe = await readFile(new URL('../../src/electron/gui-smoke-session-goal.js', import.meta.url), 'utf8');
  for (const operation of ['sessions.goal.instructions', '#session-goal-instructions-text',
    "click('close')", "write('original', 'Unsaved synthetic goal')", "panel.querySelector('button').click()",
    'afterCancel.version === initialInstructions.version', 'afterBlocked.version === initialInstructions.version',
    'savedInstructions.revision > initialInstructions.revision', 'updatedGoal.revision === savedInstructions.revision',
    'input.value === savedInstructions.instructions.join']) assert.ok(probe.includes(operation), operation);
});
