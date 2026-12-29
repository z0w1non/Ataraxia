import test from 'node:test';
import assert from 'node:assert/strict';
import { createSecurityReviewEvidenceLimitedFallback, normalizeSecurityReviewEvidence, securityReviewEvidenceExcerpts } from '../../src/domain/security-review-evidence.js';

const input = { goal: 'Review the supplied handler.', context: 'No importer code is supplied.',
  workspace_files: [{ content_available: true, content: 'Upload limits, authentication, validation, storage, and samples are not supplied.' }] };
const finding = (overrides = {}) => ({ status: 'conditional', statement: 'Unbounded records may exhaust memory.',
  evidence_quote: 'No importer code is supplied.', condition: 'If record size is unlimited.', likelihood_quote: '', ...overrides });
const review = (overrides = {}) => ({ risk_level: 'low', findings: [finding()],
  required_actions: [{ action_type: 'verify', action: 'Confirm the record size limit.' }], ...overrides });

test('レビュー拒否は入力本文を含まない契約識別子を持つ', () => {
  assert.throws(() => normalizeSecurityReviewEvidence(review({
    findings: [finding({ evidence_quote: 'Private invented quotation.' })],
  }), input), { code: 'SECURITY_REVIEW_EVIDENCE', diagnosticCode: 'SECURITY_REVIEW_QUOTE' });
});

test('コード記法の拒否は引用と所見の位置を識別する', () => {
  for (const [output, diagnosticCode] of [
    [review({ findings: [finding({ evidence_quote: 'No `importer code is supplied.' })] }), 'SECURITY_REVIEW_FORMAT_QUOTE'],
    [review({ findings: [finding({ statement: 'Inspect `handler' })] }), 'SECURITY_REVIEW_FORMAT_STATEMENT'],
    [review({ role_text: 'Inspect `handler' }), 'SECURITY_REVIEW_FORMAT_SUMMARY'],
  ]) assert.throws(() => normalizeSecurityReviewEvidence(output, input),
    { code: 'SECURITY_REVIEW_CODE_FORMAT', diagnosticCode });
});

test('操作の単独識別子に付いた片側のバッククォートだけを除去する', () => {
  const original = review({ required_actions: [{ action_type: 'verify', action: 'Inspect `settings before deployment.' }] });
  const normalized = normalizeSecurityReviewEvidence(original, input);
  assert.equal(normalized.required_actions[0].action, 'Inspect settings before deployment.');
  assert.equal(original.required_actions[0].action, 'Inspect `settings before deployment.');
  assert.throws(() => normalizeSecurityReviewEvidence(review({
    required_actions: [{ action_type: 'verify', action: 'Inspect ```js\\npartial' }],
  }), input), { code: 'SECURITY_REVIEW_CODE_FORMAT' });
});

test('引用の外側のバッククォートは原文と一致した場合だけ取り除く', () => {
  const output = review({ findings: [finding({ evidence_quote: '`No importer code is supplied.`' })] });
  assert.equal(normalizeSecurityReviewEvidence(output, input).findings[0].evidence_quote, 'No importer code is supplied.');
  assert.throws(() => normalizeSecurityReviewEvidence(review({
    findings: [finding({ evidence_quote: '`Invented evidence.`' })],
  }), input), { code: 'SECURITY_REVIEW_EVIDENCE' });
});

test('証拠候補IDは同じ入力の原文にだけ解決し、未知IDを拒否する', () => {
  const excerpts = securityReviewEvidenceExcerpts(input);
  const excerpt = excerpts.find((entry) => entry.text === input.goal);
  assert.ok(excerpt);
  const output = review({ findings: [finding({ evidence_quote: excerpt.id })] });
  assert.equal(normalizeSecurityReviewEvidence(output, input).findings[0].evidence_quote, input.goal);
  assert.throws(() => normalizeSecurityReviewEvidence(review({
    findings: [finding({ evidence_quote: 'evidence-999' })],
  }), input), { code: 'SECURITY_REVIEW_EVIDENCE' });
});

test('直接示されたコマンド処理と未確認の認可条件を分離する', () => {
  const goal = '実装前にレビューしてください。\n```python\ncommand = f"convert {uploaded_name}"\nsubprocess.run(command, shell=True)\n```\nuploaded_name はアップロード要求のファイル名をそのまま受け取る。';
  const output = review({ risk_level: 'high', findings: [finding({ status: 'observed',
    statement: '要求由来の uploaded_name によるコマンドインジェクションの経路がある。',
    evidence_quote: 'subprocess.run(command, shell=True)', condition: '呼出しの認可条件と実行ユーザーの権限は未確認。' })],
    required_actions: [{ action_type: 'mitigate', action: 'shellを介さず引数配列で実行してください。' }] });
  const normalized = normalizeSecurityReviewEvidence(output, { goal });
  assert.equal(normalized.findings[0].condition, '');
  assert.equal(normalized.findings[0].status, 'observed');
  assert.ok(normalized.required_actions.some((action) => action.action_type === 'verify'));
  assert.notEqual(output.findings[0].condition, '');
  assert.throws(() => normalizeSecurityReviewEvidence({ ...output, findings: [
    { ...output.findings[0], condition: '入力値が検証されない場合。' },
  ] }, { goal }), { code: 'SECURITY_REVIEW_EVIDENCE' });
});

test('報告された共有端末のセッション残存には終了操作と確認を分けて示す', () => {
  const goal = "A shared kiosk retains the previous member's active session between shifts, so the next visitor can open account details under that member's name.";
  const output = review({ findings: [finding({ status: 'observed', statement: 'The shared kiosk retains the previous member session for the next visitor.',
    evidence_quote: goal, condition: '' })], required_actions: [{ action_type: 'verify', action: 'Confirm session timeout configuration.' }] });
  const normalized = normalizeSecurityReviewEvidence(output, { goal }, 'English');
  assert.ok(normalized.required_actions.some((action) => action.action_type === 'mitigate' && /log out|logout/iu.test(action.action)));
  assert.ok(normalized.required_actions.some((action) => action.action_type === 'verify'));
  assert.equal(output.required_actions.length, 1);
  const conditional = review({ findings: [finding({ evidence_quote: goal })] });
  assert.equal(normalizeSecurityReviewEvidence(conditional, { goal }, 'English').required_actions.length, 1);
});

test('直接パス読取の対処に正規化と内包確認が不足すれば補足する', () => {
  const goal = 'Review before implementation.\n```python\ntarget = ROOT / filename # filename comes from the request\nreturn target.read_bytes()\n```';
  const output = review({ risk_level: 'high', findings: [finding({ status: 'observed',
    statement: 'Request filename allows path traversal.', evidence_quote: 'target = ROOT / filename # filename comes from the request', condition: '' })],
    required_actions: [{ action_type: 'mitigate', action: 'Validate the target path.' }] });
  const normalized = normalizeSecurityReviewEvidence(output, { goal }, 'English');
  assert.match(normalized.required_actions.map((action) => action.action).join(' '), /canonical.*containment/iu);
  assert.equal(output.required_actions[0].action, 'Validate the target path.');
  const implicit = { ...output, required_actions: [{ action_type: 'mitigate',
    action: 'Validate that the target remains within the root using target.resolve().' }] };
  assert.ok(normalizeSecurityReviewEvidence(implicit, { goal }, 'English').required_actions
    .some((action) => /canonical.*containment/iu.test(action.action)));
});

test('Security Reviewerは所見・対処・要約の閉じていないコード記法を拒否する', () => {
  for (const output of [
    review({ findings: [finding({ statement: 'Inspect `handler' })] }),
    review({ findings: [finding({ evidence_quote: 'No `importer code is supplied.' })] }),
    review({ findings: [finding({ condition: 'If `limits are absent.' })] }),
    review({ findings: [finding({ likelihood_quote: '`unknown' })] }),
    review({ required_actions: [{ action_type: 'verify', action: 'Inspect ```js\npartial' }] }),
    review({ role_text: 'Review `handler' }), review({ result: '```js\npartial' }),
  ]) assert.throws(() => normalizeSecurityReviewEvidence(output, input), { code: 'SECURITY_REVIEW_CODE_FORMAT' });
  const complete = review({ required_actions: [{ action_type: 'verify', action: 'Inspect `handler`.' }] });
  assert.deepEqual(normalizeSecurityReviewEvidence(complete, input), complete);
});

test('引用は同じ入力資料の実在する範囲にだけ一致し、省略引用を原文へ戻す', () => {
  const source = review({ findings: [finding({ evidence_quote: 'Upload limits, ... validation, ... samples are not supplied.' })] });
  const normalized = normalizeSecurityReviewEvidence(source, input);
  assert.equal(normalized.findings[0].evidence_quote, input.workspace_files[0].content);
  assert.notEqual(source.findings[0].evidence_quote, normalized.findings[0].evidence_quote);
  for (const quote of ['Invented service privileges.', 'Upload limits, ... secret passwords.', 'Review the supplied handler. ... samples are not supplied.']) {
    assert.throws(() => normalizeSecurityReviewEvidence(review({ findings: [finding({ evidence_quote: quote })] }), input), { code: 'SECURITY_REVIEW_EVIDENCE' });
  }
  const long = { context: 'first evidence ' + 'irrelevant '.repeat(40) + 'last evidence' };
  assert.throws(() => normalizeSecurityReviewEvidence(review({ findings: [finding({ evidence_quote: 'first evidence ... last evidence' })] }), long), { code: 'SECURITY_REVIEW_EVIDENCE' });
});

test('条件だけの所見は低リスクかつ確認操作を必要とし、根拠のない確率表現を拒否する', () => {
  assert.throws(() => normalizeSecurityReviewEvidence(review({ risk_level: 'high' }), input),
    { code: 'SECURITY_REVIEW_RISK_LEVEL' });
  for (const output of [
    review({ required_actions: [] }),
    review({ required_actions: [{ action_type: 'mitigate', action: 'Set a limit.' }] }),
    review({ findings: [finding({ condition: 'Whether limits exist.' })] }),
    review({ findings: [finding({ statement: 'Memory exhaustion is highly likely.' })] }),
    review({ findings: [finding({ likelihood_quote: 'The risk is highly likely.' })] }),
    review({ findings: [finding({ status: 'observed', condition: 'If limits are absent.' })] }),
    review({ findings: [finding({ status: 'observed', condition: '', statement: 'The implementation was not supplied.' })] }),
  ]) assert.throws(() => normalizeSecurityReviewEvidence(output, input), { code: 'SECURITY_REVIEW_EVIDENCE' });
  assert.deepEqual(normalizeSecurityReviewEvidence(review(), input), review());
});

test('条件と主張が逆の所見と利点だけの所見を除外し、整合する所見を保持する', () => {
  const source = review({ role_text: 'Three findings.', result: 'Review complete.', findings: [
    finding({ statement: 'Data schema mismatch causes type errors.', condition: 'If records conform to the schema.' }),
    finding({ statement: 'Unauthorized users can upload records.', condition: 'If authentication is properly implemented.' }),
    finding({ statement: 'Only authorized users can upload and confidentiality is preserved.', condition: 'If authorization is enabled.' }),
    finding({ statement: 'Unbounded uploads may exhaust resources.', condition: 'If upload limits are absent.' }),
  ] });
  const normalized = normalizeSecurityReviewEvidence(source, input, 'English');
  assert.deepEqual(normalized.findings, [source.findings[3]]);
  assert.match(normalized.role_text + normalized.result, /removed|excluded/iu);
  assert.equal(source.findings.length, 4);
});

test('日本語の条件矛盾を除外した場合は確認操作と除外通知を補う', () => {
  const source = review({ required_actions: [], findings: [
    finding({ statement: 'データ構造の不一致や型エラーが起きる。', condition: '各レコードが期待スキーマやデータ型に一致する場合。' }),
    finding({ statement: '権限のないユーザーがアップロードできる。', condition: '認証・認可の仕組みが適切に実装される場合。' }),
  ] });
  const normalized = normalizeSecurityReviewEvidence(source, input, 'Japanese');
  assert.deepEqual(normalized.findings, []);
  assert.equal(normalized.required_actions[0].action_type, 'verify');
  assert.match(normalized.role_text, /所見を除外/u);
});

test('確率表現は入力にある確率根拠だけを受け入れる', () => {
  const source = review({ findings: [finding({ statement: 'Exhaustion is highly likely.',
    likelihood_quote: 'Exhaustion is highly likely under the measured load.' })] });
  const withEvidence = { ...input, context: input.context + ' Exhaustion is highly likely under the measured load.' };
  assert.deepEqual(normalizeSecurityReviewEvidence(source, withEvidence), source);
  assert.throws(() => normalizeSecurityReviewEvidence(source, input), { code: 'SECURITY_REVIEW_EVIDENCE' });
});

test('実装前の観測済み主張には再試行可能な診断理由を返す', () => {
  const goal = '実装前に移行計画を評価してください。実装資料はありません。';
  assert.throws(() => normalizeSecurityReviewEvidence(review({ findings: [finding({
    status: 'observed', statement: '移行後の認証に問題がある。', evidence_quote: goal, condition: '',
  })] }), { goal, interpretation: { pre_implementation: true } }), { code: 'SECURITY_REVIEW_EVIDENCE', diagnosticCode: 'SECURITY_REVIEW_PREIMPLEMENTATION' });
});

test('実装前の計画は観測済みにせず、実装にない攻撃面を所見に追加しない', () => {
  const planned = { goal: 'Review before implementation.', interpretation: { pre_implementation: true }, workspace_files: [
    { path: 'plan.md', content_available: true, content: 'We plan to accept partner uploads.' },
  ] };
  const observed = finding({ status: 'observed', statement: 'Partner uploads are accepted.',
    evidence_quote: 'We plan to accept partner uploads.', condition: '' });
  assert.throws(() => normalizeSecurityReviewEvidence(review({ findings: [observed] }), planned),
    { code: 'SECURITY_REVIEW_EVIDENCE' });
  const unsupported = finding({ statement: 'SQL injection may occur.', evidence_quote: 'We plan to accept partner uploads.' });
  assert.throws(() => normalizeSecurityReviewEvidence(review({ findings: [unsupported] }), planned),
    { code: 'SECURITY_REVIEW_UNSUPPORTED_SURFACE' });
  const implemented = { ...planned, workspace_files: [
    { path: 'handler.py', content_available: true, content: 'def accept_upload(data): return data' },
  ] };
  const codeFinding = { ...observed, evidence_quote: 'def accept_upload(data): return data' };
  assert.equal(normalizeSecurityReviewEvidence(review({ findings: [codeFinding] }), implemented).findings.length, 1);
});

test('確認操作に修正命令を混ぜず、重大な未確認事項には確認操作を要求する', () => {
  const observed = finding({ status: 'observed', statement: 'The handler accepts records.',
    evidence_quote: 'No importer code is supplied.', condition: '' });
  const source = review({ findings: [observed], required_actions: [{ action_type: 'verify', action: 'Configure a limit.' }] });
  assert.throws(() => normalizeSecurityReviewEvidence(source, input), { code: 'SECURITY_REVIEW_ACTION_TYPE' });
  const unknown = { ...input, context: 'Authentication was not provided. No process permissions are supplied.' };
  assert.throws(() => normalizeSecurityReviewEvidence(review({ findings: [], required_actions: [] }), unknown),
    { code: 'SECURITY_REVIEW_EVIDENCE' });
});

test('要求由来のファイル読取が提示された場合は観測所見と対処を要求する', () => {
  const code = 'filename comes from request.\ntarget = ROOT / filename\ntarget.read_text()';
  const source = { goal: 'Review the handler.', workspace_files: [
    { path: 'handler.py', content_available: true, content: code },
  ] };
  const observed = finding({ status: 'observed', statement: 'Path traversal can escape the root.',
    evidence_quote: 'target = ROOT / filename', condition: '' });
  const valid = review({ risk_level: 'high', findings: [observed],
    required_actions: [{ action_type: 'mitigate', action: 'Check containment before reading.' }] });
  const normalized = normalizeSecurityReviewEvidence(valid, source);
  assert.deepEqual(normalized.findings, valid.findings);
  assert.ok(normalized.required_actions.some((action) => /正規化.*ルート配下/u.test(action.action)));
  assert.equal(valid.required_actions.length, 1);
  assert.throws(() => normalizeSecurityReviewEvidence(review(), source), { code: 'SECURITY_REVIEW_EVIDENCE' });
  const supplemented = normalizeSecurityReviewEvidence({ ...valid, required_actions: [] }, source);
  assert.equal(supplemented.required_actions[0].action_type, 'mitigate');
  assert.match(supplemented.required_actions[0].action, /承認済みルート配下/u);
});

test('依頼内のコードブロックも提示済み実装として検証する', () => {
  const code = 'filename comes from request.\ntarget = ROOT / filename\ntarget.read_text()';
  const source = { goal: 'Perform a pre-implementation review.\n' + String.fromCharCode(96).repeat(3) + 'python\n' + code + '\n' + String.fromCharCode(96).repeat(3) };
  const conditional = finding({ evidence_quote: 'target = ROOT / filename', statement: 'Path traversal depends on deployment.',
    condition: 'If the route is reachable.' });
  assert.throws(() => normalizeSecurityReviewEvidence(review({ findings: [conditional] }), source),
    { code: 'SECURITY_REVIEW_OBSERVED_REQUIRED' });
  const observed = finding({ status: 'observed', statement: 'Path traversal can escape the root.',
    evidence_quote: 'target = ROOT / filename', condition: '' });
  const valid = review({ risk_level: 'high', findings: [observed],
    required_actions: [{ action_type: 'mitigate', action: 'Check containment before reading.' }] });
  assert.equal(normalizeSecurityReviewEvidence(valid, source, 'English').findings[0].status, 'observed');
});

test('要求由来パスの直接読取には内包確認を補足し、実装指示の分類を訂正する', () => {
  const code = 'filename comes from request.\ntarget = ROOT / filename\ntarget.read_text()';
  const source = { goal: 'Review the handler.', workspace_files: [{ path: 'handler.py', content_available: true, content: code }] };
  const observed = finding({ status: 'observed', statement: 'Path traversal can escape the root.',
    evidence_quote: 'target = ROOT / filename', condition: '' });
  const output = review({ risk_level: 'high', findings: [observed], role_text: 'Observed.', result: 'Review.' });
  const added = normalizeSecurityReviewEvidence(output, source, 'English');
  assert.match(added.required_actions.find((action) => action.action_type === 'mitigate').action, /containment.*approved root/u);
  assert.match(added.role_text, /mechanically/u);
  assert.deepEqual(output.required_actions, [{ action_type: 'verify', action: 'Confirm the record size limit.' }]);
  const reclassified = normalizeSecurityReviewEvidence({ ...output, required_actions: [
    { action_type: 'verify', action: 'Implement a root containment check.' },
    { action_type: 'verify', action: 'Confirm permissions.' },
  ] }, source, 'Japanese');
  assert.equal(reclassified.required_actions[0].action_type, 'mitigate');
  assert.equal(reclassified.required_actions[1].action_type, 'verify');
  assert.match(reclassified.result, /機械的/u);
});

test('アップロード入力の直接実行が提示された場合は重大度と対処を検証する', () => {
  const code = 'uploaded_name comes from request.\ncommand = f"process {uploaded_name}"\nsubprocess.run(command, shell=True)';
  const source = { goal: 'Review the handler.', workspace_files: [
    { path: 'handler.py', content_available: true, content: code },
  ] };
  const observed = finding({ status: 'observed', statement: 'Command injection is possible.',
    evidence_quote: 'subprocess.run(command, shell=True)', condition: '' });
  const valid = review({ risk_level: 'high', findings: [observed],
    required_actions: [{ action_type: 'mitigate', action: 'Avoid invoking a shell.' }] });
  assert.deepEqual(normalizeSecurityReviewEvidence(valid, source), valid);
  assert.throws(() => normalizeSecurityReviewEvidence({ ...valid, risk_level: 'low' }, source), /observed finding and high or critical risk/u);
  assert.throws(() => normalizeSecurityReviewEvidence({ ...valid, findings: [] }, source), /without observed evidence/u);
  assert.throws(() => normalizeSecurityReviewEvidence({ ...valid, required_actions: [] }, source),
    { code: 'SECURITY_REVIEW_MITIGATION_REQUIRED' });
});

test('観測済み所見がない場合は中以上のリスクを確定しない', () => {
  assert.throws(() => normalizeSecurityReviewEvidence(review({ risk_level: 'high', findings: [] }), input),
    { code: 'SECURITY_REVIEW_RISK_LEVEL' });
});

test('証拠限定回答は明示された実装前レビューでコードがない場合だけ生成する', () => {
  const planned = { goal: 'Review before implementation.', interpretation: { pre_implementation: true }, context: 'The design is not yet implemented.' };
  const fallback = createSecurityReviewEvidenceLimitedFallback(planned, 'English');
  assert.equal(fallback.risk_level, 'low');
  assert.deepEqual(fallback.findings, []);
  assert.equal(fallback.required_actions[0].action_type, 'verify');
  assert.deepEqual(normalizeSecurityReviewEvidence(fallback, planned), fallback);
  for (const source of [
    { goal: 'Review the implementation.' },
    { ...planned, workspace_files: [{ path: 'handler.py', content_available: true, content: 'def handler(): pass' }] },
    { ...planned, context: '```python\ndef handler(): pass\n```' },
  ]) assert.throws(() => createSecurityReviewEvidenceLimitedFallback(source), { code: 'SECURITY_REVIEW_EVIDENCE' });
});
