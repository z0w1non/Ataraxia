import test from 'node:test';
import assert from 'node:assert/strict';
import { compareUiDesignAudits, evaluateUiDesignAudit, parseUiAuditArguments, UI_AUDIT_SURFACES, UI_DESIGN_RULES, UI_RULE_OBSERVATIONS } from '../../scripts/audit-ui-design.js';

const fingerprint = 'a'.repeat(64);
const report = () => ({ reviewed: '2026-12-18', next_review: '2027-01-18', source_fingerprint: fingerprint,
  checks: UI_DESIGN_RULES.map((rule) => ({ rule, status: '未確認', reason: '未測定', next_action: '測定' })),
  surface_checks: UI_AUDIT_SURFACES.flatMap((screen) => UI_DESIGN_RULES.map((rule) => ({
    screen, rule, status: '未確認', reason: '未測定', next_action: '測定',
  }))),
});

test('監査比較は変更・解消・未確認を区別し古い現行証拠を解消扱いしない', () => {
  const before = report();
  const after = report();
  after.surface_checks[0] = { ...after.surface_checks[0], status: '適合', evidence: '測定',
    observations: UI_RULE_OBSERVATIONS.layout.map((dimension) => ({ dimension, evidence: '測定' })) };
  after.surface_checks[1] = { ...after.surface_checks[1], status: '不適合' };
  const result = compareUiDesignAudits(before, after, '2026-12-20', fingerprint);
  assert.deepEqual(result.resolved, ['projects/layout']);
  assert.deepEqual(result.regressions, ['projects/theme']);
  assert.deepEqual(compareUiDesignAudits(before, after, '2026-12-20', 'b'.repeat(64)).resolved, []);
  assert.throws(() => compareUiDesignAudits({ ...before, surface_checks: [] }, after, '2026-12-20', fingerprint));
});

test('監査比較の指定は重複や欠落を拒否する', () => {
  assert.deepEqual(parseUiAuditArguments(['--compare', 'before.json']), { compare: 'before.json' });
  assert.deepEqual(parseUiAuditArguments(['--compare', 'before.json', '--render-evidence', 'render.json']),
    { compare: 'before.json', renderEvidence: 'render.json' });
  for (const args of [['--compare'], ['--compare', '--compare'], ['--compare', 'a', '--compare', 'b']]) {
    assert.throws(() => parseUiAuditArguments(args));
  }
});

test('UI例外は理由と再確認日を要求し期限超過を報告する', () => {
  const exception = { id: 'UIEX-001', surface: 'settings', rule: 'layout', reason: 'OS固有表示',
    impact: '設定画面の代表経路', review: '2026-12-19' };
  const result = evaluateUiDesignAudit({ ...report(), exceptions: [exception] }, '2026-12-20', fingerprint);
  assert.deepEqual(result.expired_exceptions, ['UIEX-001']);
  assert.throws(() => evaluateUiDesignAudit({ ...report(), exceptions: [{ ...exception, reason: '' }] }, '2026-12-20', fingerprint));
  assert.throws(() => evaluateUiDesignAudit({ ...report(), exceptions: [exception, exception] }, '2026-12-20', fingerprint));
});
