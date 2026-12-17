import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSecurityFindingForReport, formatSecurityActionForReport } from '../../src/domain/security-review-report.js';
import { assertReporterEvidence, createReporterEvidenceFallback } from '../../src/domain/reporter-evidence.js';

test('日本語の監査報告はシェル解釈の所見と対処を訳し根拠の原文を保持する', () => {
  const finding = { status: 'observed', statement: 'The use of shell=True combined with the direct interpolation of uploaded_name into the command string makes the process vulnerable to shell command injection.',
    evidence_quote: 'subprocess.run(command, shell=True, check=True)' };
  const text = formatSecurityFindingForReport(finding, 'Japanese');
  assert.match(text, /コマンドインジェクション/u);
  assert.match(text, /アップロード/u);
  assert.ok(text.includes(finding.evidence_quote));
  const mitigation = formatSecurityActionForReport({ action: 'Pass the command as a list of arguments and set shell=True to False (or remove it) to prevent shell interpretation of the filename.' }, 'Japanese');
  assert.match(mitigation, /引数配列.*shell=True.*無効化/u);
  const verification = formatSecurityActionForReport({ action: 'Provide the execution user\'s permissions and the authorization logic that determines which users can trigger the `convert_image` function.' }, 'Japanese');
  assert.match(verification, /実行ユーザーの権限.*認可.*convert_image/u);
  assert.equal(formatSecurityActionForReport({ action: 'Inspect the unknown configuration.' }, 'Japanese'), 'Inspect the unknown configuration.');
  assert.ok(formatSecurityFindingForReport(finding, 'English').includes(finding.statement));
  const state = { history: [{ role: 'security_reviewer', result: { risk_level: 'high', findings: [finding],
    required_actions: [{ action: 'Pass the command as a list of arguments and set shell=True to False (or remove it) to prevent shell interpretation of the filename.' }] } }] };
  const fallback = createReporterEvidenceFallback(state, 'Japanese');
  assert.match(fallback.response_text, /コマンドインジェクション/u);
  assert.match(fallback.response_text, /未実施または未確認/u);
  assert.ok(fallback.response_text.includes(finding.evidence_quote));
  assert.doesNotThrow(() => assertReporterEvidence(fallback, state, 'Japanese'));
});

test('監査所見が多い場合も代替回答に対処と未確認事項の確認を含める', () => {
  const state = { history: [{ role: 'security_reviewer', result: { risk_level: 'high',
    findings: Array.from({ length: 5 }, (_, index) => ({ status: 'observed', statement: `Recorded finding number ${index}.` })),
    required_actions: [{ action_type: 'mitigate', action: 'Restrict the permitted operation.' },
      { action_type: 'verify', action: 'Confirm the configured access rules.' }] } }] };
  const fallback = createReporterEvidenceFallback(state, 'English');
  assert.match(fallback.response_text, /Restrict the permitted operation/u);
  assert.match(fallback.response_text, /Confirm the configured access rules/u);
  assert.doesNotThrow(() => assertReporterEvidence(fallback, state, 'English'));
});
