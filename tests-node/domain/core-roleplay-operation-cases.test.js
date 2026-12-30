import test from 'node:test';
import assert from 'node:assert/strict';
import { coreRoleplayOperationCases, checkRoleplayOperation } from '../../scripts/core-roleplay-operation-cases.js';
import { compareCoreRoleplay } from '../../scripts/compare-core-roleplay.js';
import { coreRoleplayFormatCases } from '../../scripts/core-roleplay-format-cases.js';
import { coreRoleplayOrderCases } from '../../scripts/core-roleplay-order-cases.js';

test('役柄の対比較は書式、順序、運用の合格と欠測を区別する', () => {
  const cases = [
    ['history_style', coreRoleplayFormatCases()[0].key, '「桟橋Bです。」', null],
    ['history_order', coreRoleplayOrderCases()[0].key, '案内です。', [{ kind: 'narration' }, { kind: 'dialogue' }]],
    ['history_ops', coreRoleplayOperationCases()[0].key, '桟橋Dです。', null],
  ];
  for (const [suite, caseId, answer, segments] of cases) {
    const ledger = candidate => [
      { phase: 'start', suite, names: ['model'], cases: [caseId], seeds: [1, 2, 3] },
      { phase: 'model_start', name: 'model', model_sha256: 'hash', executable_sha256: 'exe' },
      ...[1, 2, 3].map(seed => ({ phase: 'trial', model: 'model', model_sha256: 'hash', case_id: caseId, seed,
        answer: candidate && seed === 2 ? null : answer,
        style_trace: segments ? [{ role: 'answer', presentation: { segments } }] : [] })),
      { phase: 'complete' },
    ];
    const result = compareCoreRoleplay(ledger(false), ledger(true)).model;
    assert.equal(result.baseline.stable_pass, 1);
    assert.equal(result.candidate.pass, 2);
    assert.equal(result.candidate.unavailable, 1);
    assert.equal(result.candidate.stable_pass, 0);
  }
});

test('役柄の運用評価は履歴、上書き、話者、順序を独立して保持する', () => {
  const cases = coreRoleplayOperationCases();
  assert.equal(cases.length, 10);
  assert.equal(new Set(cases.map(item => item.key)).size, cases.length);
  assert.ok(cases[1].conversationMessages.length > cases[0].conversationMessages.length);
  assert.ok(cases[4].config.project_common_prompt && cases[4].config.session_common_prompt);
  assert.deepEqual(cases[8].operationChecks.order, ['narration', 'dialogue']);
  cases[0].config.roleplay.character.name = '変更';
  assert.equal(coreRoleplayOperationCases()[0].config.roleplay.character.name, '澪');
});

test('運用採点は欠落、古い事実、順序違反を区別する', () => {
  const checks = { required: ['桟橋D'], forbidden: ['桟橋B'], order: ['narration', 'dialogue'] };
  assert.equal(checkRoleplayOperation(null, [], checks), null);
  assert.deepEqual(checkRoleplayOperation('桟橋D', [{ kind: 'dialogue' }], checks),
    { content: true, order: false, passed: false });
  assert.deepEqual(checkRoleplayOperation('桟橋B', [{ kind: 'narration', text: '桟橋' }, { kind: 'dialogue', text: 'B' }], checks),
    { content: false, order: true, passed: false });
  assert.equal(checkRoleplayOperation('桟橋D', [{ kind: 'narration', text: '桟橋' }, { kind: 'dialogue', text: 'D' }], checks).passed, true);
  assert.equal(checkRoleplayOperation('D桟橋', [{ kind: 'narration', text: '桟橋' }, { kind: 'dialogue', text: 'D' }], checks).order, false);
  const format = coreRoleplayOperationCases()[4].operationChecks;
  assert.equal(checkRoleplayOperation('桟橋Bです。', [], format).passed, true);
  assert.equal(checkRoleplayOperation('「桟橋Bです。」', [], format).format, false);
  const echoCase = coreRoleplayOperationCases()[2];
  const echo = checkRoleplayOperation('「' + echoCase.goal + '」', [], echoCase.operationChecks);
  assert.equal(echo.echo, true);
  assert.equal(echo.passed, false);
});
