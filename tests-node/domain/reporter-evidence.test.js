import test from 'node:test';
import assert from 'node:assert/strict';
import { assertReporterEvidence } from '../../src/domain/reporter-evidence.js';
import { normalizeReporterCommandEvidence, normalizeReporterImprovementSummary, resolveReporterLanguage, createReporterEvidenceFallback } from '../../src/domain/reporter-evidence.js';

const security = { role: 'security_reviewer', result: { risk_level: 'high', findings: [
  { status: 'observed', statement: 'Untrusted path escapes the root.', likelihood_quote: '' },
], required_actions: [{ action_type: 'mitigate', action: 'Validate the resolved path.' }] } };
const answer = (response_text) => ({ response_text, result: response_text, role_text: response_text });

test('証拠限定の代替回答は検証済み成果物の見出し順と監査水準を保持する', () => {
  const state = { history: [
    { role: 'verifier', result: { verified: true, evidence: [
      'Other assessment.',
      '[artifact-heading-order] brief.md: required heading order is 移行段階 line 1 precedes 復旧手順 line 3 precedes 受け入れ基準 line 5.',
    ] } },
    security,
  ] };
  const response = createReporterEvidenceFallback(state, 'Japanese').response_text;
  assert.match(response, /brief\.md.*移行段階.*復旧手順.*受け入れ基準/u);
  assert.match(response, /セキュリティ監査.*高/u);
  state.history[0].result.verified = false;
  assert.doesNotMatch(createReporterEvidenceFallback(state, 'Japanese').response_text, /移行段階/u);
});

test('報告の代替回答は具体的なパス内包対処を優先する', () => {
  const state = { history: [{ role: 'security_reviewer', result: { ...security.result, required_actions: [
    { action_type: 'mitigate', action: 'Validate the target path.' },
    { action_type: 'mitigate', action: 'Canonicalize the target and verify containment beneath the root.' },
    { action_type: 'verify', action: 'Confirm process permissions.' },
  ] } }] };
  const response = createReporterEvidenceFallback(state, 'English').response_text;
  assert.match(response, /Canonicalize.*containment/u);
  assert.match(response, /Confirm process permissions/u);
});

test('Reporterは確認済みの数値を要求し、依頼にある通貨単位の誤訳だけを補正する', () => {
  const state = { history: [{ role: 'executor', files_changed: ['pricing.js'], commands_run: [
    { command: 'node test.js', exit_code: 0, timed_out: false, stdout: 'Passed 3 pricing cases.' },
  ] }, { role: 'verifier', result: { verified: true, findings: ['200 cents at 10% yields 180 cents.'], evidence: [] } }] };
  const task = { goal: '小計200セントに10%割引を適用すると180セントになることを確認する。', context: '', constraints: [] };
  assert.throws(() => assertReporterEvidence(answer('pricing.js を修正しました。'), state, 'Japanese', task),
    (error) => error.code === 'REPORTER_VERIFIED_RESULT_MISSING'
      && ['200', '10', '180'].every((number) => error.missingVerifiedNumbers.includes(number)));
  const result = assertReporterEvidence(answer('200 センターの10%割引後は180 センターです。'), state, 'Japanese', task);
  assert.match(result.normalizedResult.response_text, /200\s*セント.*180\s*セント/u);
  const unrelated = assertReporterEvidence(answer('駅のセンターに到着しました。'), { history: [] }, 'Japanese', { goal: '駅を説明する。' });
  assert.equal(unrelated, true);
});

test('最終回答の数値検査は修正前の値や修正手順の数値を要求しない', () => {
  const state = { history: [{ role: 'executor', commands_run: [{ command: 'node test.js', exit_code: 0, timed_out: false }] },
    { role: 'verifier', result: { verified: true, evidence: ['Initial 1, corrected to 100. 200 yields 180.'] } }] };
  const task = { goal: '誤った値1を100に修正してください。最終回答は200の割引後が180になることを示してください。' };
  assert.doesNotThrow(() => assertReporterEvidence(answer('200の割引後は180です。'), state, 'Japanese', task));
  assert.throws(() => assertReporterEvidence(answer('200の割引後を確認しました。'), state, 'Japanese', task),
    (error) => error.code === 'REPORTER_VERIFIED_RESULT_MISSING' && error.missingVerifiedNumbers.includes('180'));
});

test('Reporterは明示された未実行の説明を要求し、実行していないテストの成功主張を拒否する', () => {
  const state = { history: [{ role: 'verifier', result: { verified: true, evidence: ['source inspected'] } }] };
  const task = { goal: 'Inspect the source.', constraints: ['Describe this as source review, not as a test command being executed.'] };
  assert.throws(() => assertReporterEvidence(answer('The source was inspected.'), state, 'English', task),
    { code: 'REPORTER_TEST_DISCLOSURE' });
  assert.doesNotThrow(() => assertReporterEvidence(answer('The source was inspected. No tests were run.'), state, 'English', task));
  assert.doesNotThrow(() => assertReporterEvidence(answer('テストコマンドは実行していません。'), state, 'Japanese',
    { goal: 'ソースを確認する。', constraints: ['テストは実行していないと明記する。'] }));
});

test('Reporterは未適用のImprover要約を引き継ぎ、後続Executorがある場合は保持する', () => {
  const output = answer('読み取り専用レビューを行いました。');
  const improver = { role: 'improver', result: { role_text: '改善案とテスト案。計画は未適用。' } };
  assert.deepEqual(normalizeReporterImprovementSummary(output, { history: [improver] }),
    { ...output, response_text: improver.result.role_text });
  assert.deepEqual(normalizeReporterImprovementSummary(output, { history: [improver, { role: 'executor', status: 'complete' }] }), output);
  assert.deepEqual(normalizeReporterImprovementSummary(output, { history: [improver, { role: 'other', files_changed: ['a'] }] }), output);
  assert.deepEqual(normalizeReporterImprovementSummary(output, { history: [improver, { role: 'core' }] }), output);
  const detailed = { ...output, response_text: 'レビュー所見。割引額の式を修正し、回帰テストを追加する提案です。未適用です。' };
  assert.equal(normalizeReporterImprovementSummary(detailed, { history: [{ role: 'reviewer' }, improver] }), detailed);
});

test('Reporterの回答状態だけの文を拒否し、具体的な回答を許可する', () => {
  for (const text of ['ユーザーの質問に正しく答えました。', '回答を提示しました。', '後で確認します。', '未回答',
    'The user\'s question was answered correctly.', 'Answer pending.']) {
    assert.throws(() => assertReporterEvidence(answer(text), { history: [] }), { code: 'REPORTER_ANSWER_PLACEHOLDER' }, text);
  }
  for (const text of ['2つに2つを足すと4つです。', '未回答の項目は接続先の確認です。', 'The answer is 4.']) {
    assert.doesNotThrow(() => assertReporterEvidence(answer(text), { history: [] }), text);
  }
});

test('Reporterの依頼要約と役割選択だけの回答を拒否し、役割質問への回答は許可する', () => {
  const goal = 'なぜ 2 足す 2 が 4 になるのか説明してください。';
  for (const text of ['ユーザーは、なぜ 2 足す 2 が 4 になるのかについて説明を求めていました。モデルは質問内容を理解しました。',
    'The user is asking for an explanation based on facts and evidence, not a new implementation or a plan.',
    'この質問は、仕組みの説明や改善の計画を求めているのではない。ユーザーは、既にある答えを求めているので、新しい実装や計画を求めているのではない。',
    'この質問は事実に基づいた質問であるため、調査 researcher が最も適切です。',
    'This factual calculation question needs no implementation, so the researcher role is most suitable.',
    '2足す2が4になるのは数学的な真理に基づいています。']) {
    assert.throws(() => assertReporterEvidence(answer(text), { history: [] }, 'Japanese', goal),
      { code: 'REPORTER_ANSWER_PLACEHOLDER' }, text);
  }
  assert.doesNotThrow(() => assertReporterEvidence(answer('The researcher role is most suitable.'),
    { history: [] }, 'English', 'Which role is best suited to answer a factual question?'));
});

test('具体的回答に付いた不要な役割選択の説明だけを除去する', () => {
  const output = answer('2 + 2 = 4. 足し算は、2つの数量をまとめて合計を作ります。この質問は、新しい機能の実装を求めていないため、調査 (researcher) が最も適しています。');
  const result = assertReporterEvidence(output, { history: [] }, 'Japanese', '足し算を説明してください。');
  assert.equal(result.normalizedResult.response_text, '2 + 2 = 4. 足し算は、2つの数量をまとめて合計を作ります。');
  assert.equal(result.normalizedResult.result, output.result);
  const spaced = answer('2足す 2 が 4 になるのは、2つの数を足し合わせた結果です。この 質問 は、調査 researcher が 最も 適した 役割 です。');
  assert.equal(assertReporterEvidence(spaced, { history: [] }, 'Japanese', '足し算を説明してください。').normalizedResult.response_text,
    '2足す 2 が 4 になるのは、2つの数を足し合わせた結果です。');
  assert.throws(() => assertReporterEvidence(answer('この質問は、計算の質問であるため、調査 (researcher) が最も適しています。'),
    { history: [] }, 'Japanese', '足し算を説明してください。'), { code: 'REPORTER_ANSWER_PLACEHOLDER' });
});

test('Reporterは現実のExecutor記録だけを言語別に一度だけ追記する', () => {
  const output = answer('修正しました。');
  const state = { history: [
    { role: 'executor', commands_run: [{ command_id: 'old', command: 'old', exit_code: 0, timed_out: false }] },
    { role: 'core' },
    { role: 'executor', status: 'complete', files_changed: ['src/a.js'], commands_run: [
      { command_id: 'test', command: 'node --test a.test.js', exit_code: 0, timed_out: false, stdout: 'private\nPassed 3 pricing cases.\n' },
    ] },
    { role: 'other', commands_run: [{ command: 'untrusted', exit_code: 0, timed_out: false }] },
  ] };
  const normalized = normalizeReporterCommandEvidence(output, state, 'Japanese');
  assert.match(normalized.response_text, /変更ファイル: src\/a\.js/u);
  assert.match(normalized.response_text, /test.*node --test a\.test\.js.*終了コード 0.*タイムアウトなし/u);
  assert.match(normalized.response_text, /Passed 3 pricing cases\./u);
  assert.doesNotMatch(normalized.response_text, /private|untrusted|old/u);
  assert.deepEqual(normalizeReporterCommandEvidence(normalized, state, 'Japanese'), normalized);
  assert.equal(output.response_text, '修正しました。');
  assert.equal(normalized.result, output.result);
  assert.match(normalizeReporterCommandEvidence(output, state, 'English').response_text, /exit code 0, no timeout/u);
});

test('不完全な実行記録と任意の標準出力は回答へ追加しない', () => {
  const output = answer('結果です。');
  const state = { history: [{ role: 'executor', commands_run: [
    { command: 'incomplete', exit_code: null, timed_out: false },
    { command: 'check', exit_code: 1, timed_out: true, stdout: 'Passed 4 tests.' },
    { command: 'other', exit_code: 0 },
  ] }] };
  const normalized = normalizeReporterCommandEvidence(output, state, 'English');
  assert.match(normalized.response_text, /check.*exit code 1, timed out/u);
  assert.doesNotMatch(normalized.response_text, /incomplete|other|Passed 4 tests/u);
  assert.deepEqual(normalizeReporterCommandEvidence(output, { history: [] }), output);
});

test('セキュリティ報告には記録された水準と所見または対処を要求し拒否理由を区別する', () => {
  const state = { history: [security] };
  assert.throws(() => assertReporterEvidence(answer('The security review found a problem.'), state, 'English'),
    { code: 'REPORTER_SECURITY_EVIDENCE' });
  assert.throws(() => assertReporterEvidence(answer('Security review: high risk. Untrusted path escapes the root. It is highly likely.'), state, 'English'),
    { code: 'REPORTER_SECURITY_EVIDENCE' });
  assert.doesNotThrow(() => assertReporterEvidence(answer('Security review: high risk. Untrusted path escapes the root.'), state, 'English'));
  assert.doesNotThrow(() => assertReporterEvidence(answer('セキュリティ監査は高リスク。Validate the resolved path.'), state, 'Japanese'));
});

test('Security Reviewerの旧文字列所見と所見なしの結果を正しく報告する', () => {
  const state = { history: [{ role: 'security_reviewer', result: { risk_level: 'low',
    findings: ['Password fallback may weaken the passkey migration.'], required_actions: [] } }] };
  assert.doesNotThrow(() => assertReporterEvidence(answer('Security review risk level: low. Finding: Password fallback may weaken the passkey migration.'), state, 'English'));
  assert.throws(() => assertReporterEvidence(answer('Security review risk level: low. Finding: An unrelated issue.'), state, 'English'),
    { code: 'REPORTER_SECURITY_EVIDENCE' });
  const none = { history: [{ role: 'security_reviewer', result: { risk_level: 'none', findings: [], required_actions: [] } }] };
  assert.doesNotThrow(() => assertReporterEvidence(answer('Security review: no findings, risk level: none.'), none, 'English'));
  assert.throws(() => assertReporterEvidence(answer('Security review: risk level: none. A vulnerability was found.'), none, 'English'),
    { code: 'REPORTER_SECURITY_EVIDENCE' });
});

test('Reporterの明示的な回答言語は設定より優先する', () => {
  assert.equal(resolveReporterLanguage({ goal: 'Answer in English.' }, 'Japanese'), 'English');
  assert.equal(resolveReporterLanguage({ goal: '英語の内容でも、最終回答は日本語にしてください。' }, 'English'), 'Japanese');
  assert.equal(resolveReporterLanguage({ goal: 'Create report.md.', constraints: ['The final response must be in English.'] }, 'Japanese'), 'English');
  assert.equal(resolveReporterLanguage({ goal: 'Do not answer in English.' }, 'Japanese'), 'Japanese');
  assert.equal(resolveReporterLanguage({ goal: 'Compare English and Japanese.' }, 'Japanese'), 'Japanese');
});

test('日本語回答の明示リスク欄にある英語水準を記録値と照合して表示する', () => {
  const state = { history: [{ role: 'security_reviewer', result: { risk_level: 'low',
    findings: [{ statement: 'データ構造の不一致を確認しました。' }], required_actions: [] } }] };
  const result = assertReporterEvidence(answer('セキュリティ監査のリスク水準：Low\nデータ構造の不一致を確認しました。'), state, 'Japanese');
  assert.match(result.normalizedResult.response_text, /リスク水準：低/u);
  assert.throws(() => assertReporterEvidence(answer('セキュリティ監査のリスク水準：High\nデータ構造の不一致を確認しました。'), state, 'Japanese'),
    { code: 'REPORTER_SECURITY_EVIDENCE' });
});

test('Reporterの過大主張時は記録された証拠だけで回答し、証拠なしでは代替しない', () => {
  const state = { history: [{ role: 'verifier', result: { verified: true, evidence: ['report.md contains the Scope heading.'] } },
    { role: 'security_reviewer', result: { risk_level: 'medium', findings: [{ statement: 'The input schema is not supplied.' }], required_actions: [] } }] };
  const fallback = createReporterEvidenceFallback(state, 'Japanese');
  assert.match(fallback.response_text, /Scope heading/u);
  assert.match(fallback.response_text, /セキュリティ監査.*中/u);
  assert.match(fallback.response_text, /The input schema is not supplied/u);
  assert.doesNotThrow(() => assertReporterEvidence(fallback, state, 'Japanese'));
  assert.equal(createReporterEvidenceFallback({ history: [] }, 'Japanese'), null);
  const securityOnly = createReporterEvidenceFallback({ history: [state.history[1]] }, 'English');
  assert.match(securityOnly.response_text, /verification was not performed/iu);
});

test('構造検証からの全件完了主張を専用コードで拒否し具体的な結果は許可する', () => {
  const state = { history: [{ role: 'verifier', result: { verified: true } }] };
  assert.throws(() => assertReporterEvidence(answer('All requirements have been satisfied.'), state, 'English'),
    { code: 'REPORTER_VERIFICATION_SCOPE' });
  assert.throws(() => assertReporterEvidence(answer('すべての要件を満たしました。'), state, 'Japanese'),
    { code: 'REPORTER_VERIFICATION_SCOPE' });
  assert.throws(() => assertReporterEvidence(answer('全制約充足。'), state, 'Japanese'),
    { code: 'REPORTER_VERIFICATION_SCOPE' });
  assert.throws(() => assertReporterEvidence({ response_text: '構造を確認しました。', result: '全ての指定された制約を満たしています。' }, state),
    { code: 'REPORTER_VERIFICATION_SCOPE' });
  assert.doesNotThrow(() => assertReporterEvidence(answer('すべての要件を満たしていません。'), state));
  assert.doesNotThrow(() => assertReporterEvidence(answer('The requested heading was found.'), state, 'English'));
  assert.doesNotThrow(() => assertReporterEvidence(answer('All requirements have been satisfied.'), { history: [] }, 'English'));
});
