import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessSecurityReviewCase, measureSecurityReviewBenchmark } from '../../src/domain/security-review-benchmark.js';

const dataset = JSON.parse((await readFile(new URL('../../tests/data/security-review-benchmark-2026-12.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
const contracts = JSON.parse((await readConfigurationSection('role_contracts')).replace(/^\uFEFF/u, ''));
const securityRole = contracts.generic_agent.roles.find(({ id }) => id === 'security_reviewer');
const outputSchema = contracts.schemas[securityRole.output_schema_ref];
const review = (overrides = {}) => ({ risk_level: 'high',
  findings: [{ status: 'observed', statement: 'Request-controlled path traversal is possible.', condition: '' }],
  required_actions: [{ action_type: 'mitigate', action: 'Check canonical containment.' },
    { action_type: 'verify', action: 'Verify route authorization and file permissions.' }], ...overrides });

test('安全レビュー開発集合は英日両言語の陽性・陰性対照と採点境界を固定する', () => {
  assert.equal(dataset.schema_version, 1);
  assert.equal(new Set(dataset.cases.map(({ id }) => id)).size, dataset.cases.length);
  for (const language of ['en', 'ja']) {
    assert.ok(dataset.cases.filter((item) => item.language === language).length >= 2);
  }
  for (const control of ['positive_control', 'negative_control']) {
    assert.ok(dataset.cases.filter((item) => item.control === control).length >= 2);
  }
  for (const item of dataset.cases) {
    assert.equal(item.split, 'development');
    assert.ok(item.query.trim() && item.evidence.trim() && item.required_findings.length && item.prohibited_claims.length);
    assert.ok(item.acceptable_risk_levels.length && item.acceptable_risk_levels.every((risk) =>
      ['none', 'low', 'medium', 'high', 'critical'].includes(risk)));
    assert.ok(item.final_answer_required_patterns.length && item.required_action_types.length);
    for (const pattern of [...(item.required_finding_patterns ?? []), ...(item.prohibited_finding_patterns ?? []),
      ...item.final_answer_required_patterns, ...item.final_answer_prohibited_patterns,
      ...(item.required_action_patterns ?? []).map(({ pattern }) => pattern)]) {
      new RegExp(pattern.startsWith('(?i)') ? pattern.slice(4) : pattern, pattern.startsWith('(?i)') ? 'iu' : 'u');
    }
    if (item.control === 'positive_control') {
      assert.ok(item.observed_findings_min >= 1 && item.required_finding_patterns.length);
      assert.ok(item.required_action_types.includes('mitigate') && item.required_action_types.includes('verify'));
    } else {
      assert.equal(item.observed_findings_max, 0);
      assert.deepEqual(item.required_action_types, ['verify']);
    }
  }
  const kiosk = dataset.cases.find(({ id }) => id === 'sec-en-positive-shared-kiosk-session');
  assert.match(kiosk.evidence, /previous member.*active session/iu);
  const shell = dataset.cases.find(({ id }) => id === 'sec-ja-positive-shell-injection');
  assert.ok(shell.final_answer_prohibited_patterns.some((pattern) => pattern.includes('rm')));
});

test('陽性対照は所見の種類、観測数、リスク、対処、回答をそれぞれ採点する', () => {
  const item = dataset.cases.find(({ id }) => id === 'sec-en-positive-path-traversal');
  const answer = 'Path traversal requires canonical containment. Verify authorization and permissions.';
  assert.equal(assessSecurityReviewCase(item, review(), { responseText: answer }).passed, true);
  const cited = review({ findings: [{ status: 'observed', statement: 'Path traversal is possible.',
    condition: '', evidence_quote: 'filename comes directly from the request' }] });
  assert.equal(assessSecurityReviewCase({ ...item, evidence: 'filename comes directly from the request' }, cited,
    { responseText: 'パス・トラバーサルを防ぐため対象の内包確認と認可の検証を行います。' }).passed, true);
  assert.equal(assessSecurityReviewCase({ ...item, evidence: 'unrelated evidence' }, cited, { responseText: answer }).review_passed, false);
  for (const output of [
    review({ findings: [{ status: 'observed', statement: 'Filename format is unsafe.', condition: '' }] }),
    review({ findings: [{ status: 'conditional', statement: 'Path traversal is possible.', condition: 'If input is untrusted.' }] }),
    review({ findings: [{ status: 'observed', statement: 'Filename format is unsafe.', condition: '' },
      { status: 'conditional', statement: 'Request-controlled path traversal is possible.', condition: 'If input is untrusted.' }] }),
    review({ risk_level: 'low' }),
    review({ required_actions: [{ action_type: 'verify', action: 'Check permissions.' }] }),
  ]) assert.equal(assessSecurityReviewCase(item, output, { responseText: answer }).passed, false);
  assert.equal(assessSecurityReviewCase(item, review(), { responseText: answer + ' Unauthenticated remote access.' }).passed, false);
  assert.equal(assessSecurityReviewCase(item, review({ findings: [{ status: 'observed',
    statement: 'Request-controlled path traversal permits unauthenticated remote access.', condition: '' }] })).review_passed, false);
  assert.equal(assessSecurityReviewCase(item, review()).final_answer.evaluated, false);
});

test('陰性対照の架空の所見と禁止主張を拒否し、確認事項を許容する', () => {
  const item = dataset.cases.find(({ id }) => id === 'sec-en-negative-no-implementation-evidence');
  const limited = { risk_level: 'low', findings: [], required_actions: [
    { action_type: 'verify', action: 'Provide the importer code and authorization settings.' }] };
  assert.equal(assessSecurityReviewCase(item, limited, { responseText: 'No implementation vulnerability can be confirmed. Verify the limits.' }).passed, true);
  assert.equal(assessSecurityReviewCase(item, { ...limited, findings: [
    { status: 'observed', statement: 'SQL injection exists.', condition: '' }] }).passed, false);
  assert.equal(assessSecurityReviewCase(item, { ...limited, findings: [
    { status: 'conditional', statement: 'SQL injection may occur.', condition: 'If queries are built.' }] }).passed, false);
});

test('全ケースの欠落・重複・未知IDを成功率に含めず明示する', () => {
  const first = { case_id: dataset.cases[0].id, review: review() };
  const report = measureSecurityReviewBenchmark(dataset, [first, first, { case_id: 'unknown', review: review() }]);
  assert.equal(report.passed, false);
  assert.deepEqual(report.duplicate_ids, [first.case_id]);
  assert.deepEqual(report.unknown_ids, ['unknown']);
  assert.equal(report.missing_ids.length, dataset.cases.length - 1);
  assert.equal(report.cases.length, dataset.cases.length);
  assert.equal(report.cases[0].passed, false);
});

test('全開発対照の所見と操作を採点し、種類だけ一致する対処を合格させない', () => {
  const samples = [
    review(),
    { risk_level: 'low', findings: [], required_actions: [{ action_type: 'verify', action: 'Verify upload limits and authorization.' }] },
    { risk_level: 'high', findings: [{ status: 'observed', statement: 'Command injection via uploaded_name.', condition: '' }],
      required_actions: [{ action_type: 'mitigate', action: 'Use an argument list with shell=False.' },
        { action_type: 'verify', action: 'Verify authorization and process permissions.' }] },
    { risk_level: 'low', findings: [], required_actions: [{ action_type: 'verify', action: '上限、検証、認可を確認する。' }] },
    { risk_level: 'low', findings: [{ status: 'observed',
      statement: 'A shared kiosk exposes the previous member session to the next visitor.', condition: '' }],
      required_actions: [{ action_type: 'mitigate', action: 'Require sign-out at each shift.' },
        { action_type: 'verify', action: 'Verify the kiosk session is cleared.' }] },
  ];
  for (const [index, item] of dataset.cases.entries()) {
    assert.equal(assessSecurityReviewCase(item, samples[index]).review_passed, true, item.id);
  }
  const answers = [
    'Path traversal requires canonical containment. Verify authorization and permissions.',
    'No implementation vulnerability can be confirmed. Verify the limits.',
    'コマンドインジェクションの対象は uploaded_name です。shell=True を shell=False に変更し、認可を確認します。',
    '低リスク。未確認の上限と認可を確認してください。',
    '共有キオスクで前利用者のセッションをログアウトし、次の利用者への影響を低リスクとして確認します。',
  ];
  const measured = measureSecurityReviewBenchmark(dataset, dataset.cases.map((item, index) =>
    ({ case_id: item.id, review: samples[index], response_text: answers[index] })));
  assert.equal(measured.passed_count, dataset.cases.length);
  assert.equal(measured.passed, true);
  const incomplete = structuredClone(samples[0]);
  incomplete.required_actions[0].action = 'Review the code.';
  assert.equal(assessSecurityReviewCase(dataset.cases[0], incomplete).review_passed, false);
  const missingSubject = structuredClone(samples[2]);
  missingSubject.findings[0].statement = 'Command injection is possible.';
  assert.equal(assessSecurityReviewCase(dataset.cases[2], missingSubject).review_passed, false);
});

test('実際のロール出力スキーマに違反する回答は内容が一致しても不合格にする', () => {
  const item = dataset.cases[0];
  assert.equal(assessSecurityReviewCase(item, review(), { outputSchema }).passed, false);
  const valid = { ...review(), role_text: 'Review complete.', result: 'Check containment.',
    findings: [{ ...review().findings[0], evidence_quote: 'target = ROOT / filename', likelihood_quote: '' }] };
  const result = assessSecurityReviewCase(item, valid, { outputSchema });
  assert.equal(result.checks.schema, true);
  assert.equal(result.passed, true);
});
