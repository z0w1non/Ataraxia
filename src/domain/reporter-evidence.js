import { formatSecurityFindingForReport, formatSecurityActionForReport } from './security-review-report.js';

const blanketClaim = /\b(?:all|every)\s+(?:of\s+the\s+)?(?:requirements|constraints|criteria)\s+(?:are|were|have been|has been)\s+(?:met|satisfied|fulfilled|completed)\b|\b(?:all|every)\s+(?:requirements|constraints|criteria|items)\s+(?:met|verified|passed|complete|completed)\b|(?:全て|すべて|全(?=要件|制約|条件|項目))[^。！？\r\n]{0,80}(?:要件|制約|条件|項目)[^。！？\r\n]{0,120}(?:満た|適合|充足|達成|検証|確認|完了|成功)/iu;
const executionClaim = /\b(?:tests?|test cases?|test suite)\s+(?:passed|succeeded|ran|were run|were executed|work(?:s)? as expected)\b|\b(?:passed|ran|executed)\s+(?:the\s+)?(?:tests?|test suite)\b|テスト[^。！？\r\n]{0,50}(?:実行しました|実行されました|走らせました|成功|通過|合格|正しく機能)/iu;
const likelihoodClaim = /\b(?:highly likely|high probability|very likely|probable|probability is high)\b|可能性が高|高い可能性|高確率/iu;
const japaneseRisk = { none: 'なし', low: '低', medium: '中', high: '高', critical: '重大' };

// 日本語の明示的なリスク欄に出た英語水準だけを翻訳する。
function normalizeReporterRiskLabel(output, language) {
  if (!/^(?:ja|japanese|日本語)$/iu.test(language) || typeof output?.response_text !== 'string') return output;
  const response = output.response_text.replace(/(リスク(?:水準|レベル)?\s*[：:]\s*)(none|low|medium|high|critical)\b/giu,
    (_, prefix, risk) => prefix + japaneseRisk[risk.toLowerCase()]);
  return response === output.response_text ? output : { ...output, response_text: response };
}

function reject(code, message) { throw Object.assign(new Error(message), { code }); }

function hasBlanketClaim(text) {
  return text.split(/[。！？\r\n]|(?<=[.!?])\s+/u).some((sentence) => blanketClaim.test(sentence)
    && !/\bnot all\b|\b(?:are|were|have been|has been) not\b|(?:していません|していない|満たしていません|満たしていない|未確認|未検証|未達成|未完了|未充足)/iu.test(sentence));
}

function taskText(task) {
  return [task?.goal, task?.context, ...(Array.isArray(task?.constraints) ? task.constraints : [])]
    .filter((value) => typeof value === 'string').join('\n');
}

export function resolveReporterLanguage(task, configured = 'Japanese') {
  const text = taskText(task);
  const directives = [
    ['English', /\b(?:answer|respond|write|final response|final answer|response)\b[^\r\n.!?。！？]{0,60}?\b(?:in|using)\s+English\b/giu],
    ['Japanese', /\b(?:answer|respond|write|final response|final answer|response)\b[^\r\n.!?。！？]{0,60}?\b(?:in|using)\s+Japanese\b|(?:最終)?回答(?:は|を)[^\r\n。！？]{0,24}?日本語(?:で|に)|日本語で(?:回答|返答|記述|作成|書く)/giu],
  ];
  const matches = directives.flatMap(([language, pattern]) => [...text.matchAll(pattern)]
    .filter((match) => !/(?:\b(?:do not|don't|must not|never)\s*|(?:しないで|するな|避けて)\s*)$/iu.test(text.slice(Math.max(0, match.index - 24), match.index)))
    .map((match) => ({ language, index: match.index })));
  return matches.sort((a, b) => a.index - b.index).at(-1)?.language ?? configured;
}

export function createReporterEvidenceFallback(state, language = 'Japanese') {
  const history = Array.isArray(state?.history) ? state.history : [];
  const current = history.slice(Math.max(0, history.findLastIndex((entry) => entry?.role === 'core')))
    .filter((entry) => entry?.status !== 'failed');
  const verifier = current.findLast((entry) => entry?.role === 'verifier')?.result;
  const security = current.findLast((entry) => entry?.role === 'security_reviewer')?.result;
  const english = /^(?:en|english|英語)$/iu.test(language);
  const lines = [];
  if (verifier?.verified === true) {
    const evidence = [...(Array.isArray(verifier.evidence) ? verifier.evidence : []),
      ...(Array.isArray(verifier.findings) ? verifier.findings : [])].filter((value) => typeof value === 'string'
        && value.trim() && value.length <= 500 && !hasBlanketClaim(value) && !executionClaim.test(value));
    const headingOrder = evidence.find((value) => /^\[artifact-heading-order\] [^\r\n:]+: required heading order is .+ line \d+ precedes .+ line \d+\.$/u.test(value));
    const headingSummary = headingOrder?.match(/^\[artifact-heading-order\] ([^\r\n:]+): required heading order is (.+)\.$/u);
    if (headingSummary && !english) {
      const headings = headingSummary[2].replace(/ line \d+/gu, '').split(' precedes ');
      lines.push(`${headingSummary[1]} の見出し順を確認しました（${headings.join(' → ')}）。`);
    }
    const selected = evidence.filter((value) => value !== headingOrder).slice(0, headingSummary && !english ? 2 : 3);
    if (selected.length) lines.push(english ? 'Verifier evidence (limited to the checked criteria):' : 'Verifierの確認証拠（確認した条件の範囲）',
      ...selected.map((value) => `- ${value.trim()}`));
  }
  if (security && Object.hasOwn(japaneseRisk, security.risk_level)) {
    const risk = english ? security.risk_level : japaneseRisk[security.risk_level];
    const rawFindings = Array.isArray(security.findings) ? security.findings : [];
    const actions = Array.isArray(security.required_actions) ? security.required_actions : [];
    const usable = (value) => typeof value === 'string' && value.trim().length >= 12 && value.length <= 1000;
    const findings = [...rawFindings.filter((item) => item?.status === 'observed'),
      ...rawFindings.filter((item) => item?.status !== 'observed')]
      .map((value) => formatSecurityFindingForReport(value, language)).filter(usable).slice(0, 2);
    const mitigations = actions.filter((action) => action?.action_type === 'mitigate');
    const containment = mitigations.find((action) => /canonical|正規化/iu.test(action.action ?? '')
      && /containment|beneath|内包|ルート配下/iu.test(action.action ?? ''));
    const selectedActions = [...(containment ? [containment] : mitigations.slice(0, 1)),
      ...actions.filter((action) => action?.action_type === 'verify').slice(0, 1)];
    if (!selectedActions.length) selectedActions.push(...actions.slice(0, 2));
    findings.push(...selectedActions.map((value) => formatSecurityActionForReport(value, language)).filter(usable));
    if (findings.length || (security.risk_level === 'none' && !security.findings?.length && !security.required_actions?.length)) {
      lines.push(english ? `Security review risk level: ${risk}.` : `セキュリティ監査のリスク水準は${risk}です。`);
      lines.push(...findings.map((value) => `- ${value.trim()}`));
      if (!findings.length) lines.push(english ? 'No findings.' : '所見はありません。');
    }
  }
  if (!lines.length) return null;
  if (verifier?.verified !== true) lines.push(english ? 'Verification was not performed or did not pass.' : 'Verifierの検証は未実施または未確認です。');
  else lines.push(english ? 'Other criteria and semantic correctness remain unverified.' : 'その他の条件と意味的な正しさは未評価です。');
  const summary = english ? 'Reporting the available recorded evidence.' : '記録された確認結果を報告します。';
  return { response_text: lines.join('\n'), role_text: summary, result: summary };
}

export function normalizeReporterUnitTerminology(output, task, language) {
  if (!/^(?:ja|japanese|日本語)$/iu.test(language) || !/\bcents?\b|セント/iu.test(taskText(task))
      || typeof output?.response_text !== 'string') return output;
  const response_text = output.response_text.replace(/(\d+(?:[.,]\d+)?)\s*センター/gu, '$1セント');
  return response_text === output.response_text ? output : { ...output, response_text };
}

function assertVerifiedCommandResult(response, current, task) {
  const successful = current.some((entry) => entry.role === 'executor' && Array.isArray(entry.commands_run)
    && entry.commands_run.some((command) => command?.exit_code === 0 && command.timed_out === false));
  const verifier = current.findLast((entry) => entry.role === 'verifier' && entry.result?.verified === true);
  if (!successful || !verifier) return;
  const numbers = (text) => [...new Set(text.match(/(?<![\p{N}_])\d+(?:[.,]\d+)?(?![\p{N}_])/gu) ?? [])];
  const evidence = [...(Array.isArray(verifier.result.findings) ? verifier.result.findings : []),
    ...(Array.isArray(verifier.result.evidence) ? verifier.result.evidence : [])].filter((value) => typeof value === 'string').join(' ');
  const requestedAnswer = taskText(task).match(/(?:最終回答(?:は|に|で|を)|\b(?:in (?:the|your) final (?:answer|response)|final (?:answer|response) (?:must|should|to)))[^。！？\r\n.!?]*/iu)?.[0];
  const verified = numbers(requestedAnswer ?? taskText(task)).filter((number) => numbers(evidence).includes(number));
  const missing = verified.filter((number) => !numbers(response).includes(number));
  if (verified.length > 0 && verified.length <= 5 && missing.length) {
    throw Object.assign(new Error('Include the verified numeric results from the task and verifier evidence in the final answer.'),
      { code: 'REPORTER_VERIFIED_RESULT_MISSING', missingVerifiedNumbers: missing });
  }
}

function asksAboutRoles(goal) { return /\b(?:roles?|workflow|agent)\b|ロール|役割|ワークフロー|エージェント/iu.test(goal); }

function isRoleRecap(text) {
  return /(?:この質問|ユーザーの質問|ユーザーは).{0,240}(?:調査|researcher|planner|reviewer|executor|verifier|役割|ロール).{0,160}(?:必要|適切|最も|担当)/iu.test(text.replace(/\s/gu, ''))
    || /(?:this|the).{0,80}question.{0,180}(?:researcher|planner|reviewer|executor|verifier).{0,120}(?:role|appropriate|most suitable|best suited)/iu.test(text);
}

export function normalizeReporterRoleRecap(output, goal) {
  if (asksAboutRoles(goal) || typeof output?.response_text !== 'string') return output;
  const match = output.response_text.trim().match(/^(.*[。！？.!?])\s*([^。！？.!?]+[。！？.!?])$/su);
  if (!match || !match[1].trim() || !isRoleRecap(match[2])) return output;
  return { ...output, response_text: match[1].trim() };
}

export function normalizeReporterImprovementSummary(output, state) {
  const history = Array.isArray(state?.history) ? state.history : [];
  const current = history.slice(Math.max(0, history.findLastIndex((entry) => entry?.role === 'core')));
  const index = current.findLastIndex((entry) => entry?.role === 'improver' && entry.status !== 'failed');
  if (index < 0 || typeof output?.response_text !== 'string') return output;
  if (current.some((entry) => entry.status !== 'failed' && ['verifier', 'security_reviewer'].includes(entry?.role))) return output;
  if (current.slice(0, index).some((entry) => entry?.role === 'reviewer' && entry.status !== 'failed')) return output;
  if (current.slice(index + 1).some((entry) => entry?.role === 'executor'
      || (Array.isArray(entry?.files_changed) && entry.files_changed.length)
      || (Array.isArray(entry?.commands_run) && entry.commands_run.length))) return output;
  const summary = current[index].result?.role_text;
  if (typeof summary !== 'string' || !summary.trim() || output.response_text.includes(summary.trim())) return output;
  return { ...output, response_text: summary.trim() };
}

export function normalizeReporterCommandEvidence(output, state, language = 'Japanese') {
  if (typeof output?.response_text !== 'string') return output;
  const history = Array.isArray(state?.history) ? state.history : [];
  const current = history.slice(Math.max(0, history.findLastIndex((entry) => entry?.role === 'core')));
  const executors = current.filter((entry) => entry?.role === 'executor' && entry.status !== 'failed');
  const paths = [...new Set(executors.flatMap((entry) => Array.isArray(entry.files_changed) ? entry.files_changed : [])
    .filter((path) => typeof path === 'string' && path.trim()))];
  const english = /^(?:en|english|英語)$/iu.test(language);
  const lines = paths.length ? [english ? `Changed files: ${paths.join(', ')}` : `変更ファイル: ${paths.join('、')}`] : [];
  for (const record of executors.flatMap((entry) => Array.isArray(entry.commands_run) ? entry.commands_run : [])) {
    if (typeof record?.command !== 'string' || !record.command.trim() || !Number.isInteger(record.exit_code)
        || typeof record.timed_out !== 'boolean') continue;
    const command = record.command.trim().replace(/\s+/gu, ' ');
    const id = typeof record.command_id === 'string' && /^[\w.-]{1,80}$/u.test(record.command_id) ? ` [${record.command_id}]` : '';
    const timeout = english ? (record.timed_out ? 'timed out' : 'no timeout') : (record.timed_out ? 'タイムアウトあり' : 'タイムアウトなし');
    let line = english ? `Executed command${id}: ${command} (exit code ${record.exit_code}, ${timeout}).`
      : `実行記録${id}: ${command}（終了コード ${record.exit_code}、${timeout}）。`;
    const success = record.exit_code === 0 && !record.timed_out && typeof record.stdout === 'string'
      ? record.stdout.split(/\r?\n/u).map((value) => value.trim()).find((value) =>
        value.length <= 160 && /^Passed\s+\d+\s+[\w -]{1,50}\bcases?\.?$/iu.test(value)) : null;
    if (success) line += english ? ` Verified output: ${success}` : ` 確認済み出力: ${success}`;
    lines.push(line);
  }
  if (!lines.length) return output;
  const evidence = lines.join('\n');
  const response = output.response_text.trim();
  if (response.endsWith(evidence)) return output;
  return { ...output, response_text: `${response}\n\n${evidence}` };
}

export function assertReporterEvidence(output, state, language = 'Japanese', task = '') {
  const original = output;
  if (typeof task === 'string') task = { goal: task };
  const goal = typeof task?.goal === 'string' ? task.goal : '';
  output = normalizeReporterRiskLabel(normalizeReporterRoleRecap(normalizeReporterUnitTerminology(output, task, language), goal), language);
  const history = Array.isArray(state?.history) ? state.history : [];
  const lastCore = history.findLastIndex((entry) => entry?.role === 'core');
  const current = history.slice(Math.max(0, lastCore)).filter((entry) => entry?.status !== 'failed');
  const response = typeof output?.response_text === 'string' ? output.response_text : '';
  const compact = response.trim().replace(/\s+/gu, ' ');
  const statusOnly = /^(?:(?:the )?user(?:'s)? question (?:was|has been) answered (?:correctly|accurately)|(?:the )?(?:correct|accurate) answer (?:was|has been) provided|(?:answer|response) (?:pending|unavailable)|unanswered|(?:the )?answer (?:will be|is to be) (?:provided|checked) later)[.!]?$/iu;
  const japaneseStatusOnly = /^(?:(?:ユーザーの)?質問に(?:対して[、,]?)?(?:正しく|正確に)(?:答えました|回答しました|お答えしました)|(?:正確な)?回答を(?:提示|報告|提供|作成)しました|後で(?:確認|回答|報告)します|未回答|回答待ち)[。.!！]?$/u;
  const compactJapanese = compact.replace(/\s/gu, '');
  const processRecap = /^ユーザーは.{0,240}(?:求めていました|質問でした)[。.!！？]?モデルは.{0,180}(?:理解(?:しました|しています)|把握しました)[。.!！？]?$/u.test(compactJapanese)
    || /^この(?:質問|依頼).{0,240}(?:求めているのではない|求めていません|必要はない).{0,160}(?:ユーザー|依頼者).{0,220}(?:求めているので|求めているため).{0,100}(?:新しい|実装|計画|手順).{0,120}$/u.test(compactJapanese)
    || /^the user is asking for .{0,240},? not a new (?:implementation|plan).{0,60}$/iu.test(compact)
    || /^(?:the )?user (?:asked|wanted) .{0,240}(?:the )?(?:model|workflow).{0,180}(?:understood|recognized|selected)[.?!]?$/iu.test(compact);
  const roleRecap = !asksAboutRoles(goal) && isRoleRecap(compact);
  const circular = /because (?:it is )?(?:a )?(?:fact|truth)\b|(?:数学的な)?(?:真理|事実)に基づいています|それが真理だからです|事実だからです/iu.test(compact);
  if (statusOnly.test(compact) || japaneseStatusOnly.test(compactJapanese) || processRecap || roleRecap || circular) {
    reject('REPORTER_ANSWER_PLACEHOLDER', 'Provide the concrete answer to the user instead of reporting answer status only.');
  }
  const security = current.findLast((entry) => entry?.role === 'security_reviewer' && entry.result)?.result;
  if (security) {
    const risk = security.risk_level;
    const label = /^(?:en|english|英語)$/iu.test(language) ? risk : japaneseRisk[risk];
    const mentioned = /security.{0,40}(?:review|risk)|セキュリティ.{0,35}(?:リスク|監査|所見)/iu.test(response);
    const recorded = [...(Array.isArray(security.findings) ? security.findings.flatMap((finding) => [
      typeof finding === 'string' ? finding : finding?.statement, formatSecurityFindingForReport(finding, language)]) : []),
      ...(Array.isArray(security.required_actions) ? security.required_actions.flatMap((action) => [
        action?.action ?? action, formatSecurityActionForReport(action, language)]) : [])];
    const includes = (value) => typeof value === 'string' && value.trim().length >= 12
      && response.toLowerCase().includes(value.trim().toLowerCase());
    const likelihoodSupported = (Array.isArray(security.findings) ? security.findings : []).some((finding) =>
      includes(finding?.likelihood_quote) && /likely|probab|可能性|確率/iu.test(finding.likelihood_quote));
    const noFindings = risk === 'none' && recorded.length === 0
      && /\bno (?:security )?(?:findings|risks|vulnerabilities|issues)\b|(?:所見|リスク|問題|脆弱性)(?:は|が)?(?:なし|ありません|検出されません)/iu.test(response)
      && !/\b(?:a|an) (?:vulnerability|security issue|risk) (?:was|is|has been) (?:found|identified|detected)\b/iu.test(response);
    const securityReason = !label || !mentioned ? 'REPORTER_SECURITY_LABEL'
      : !response.toLowerCase().includes(label.toLowerCase()) ? 'REPORTER_SECURITY_RISK'
        : !recorded.some(includes) && !noFindings ? 'REPORTER_SECURITY_FINDING'
          : likelihoodClaim.test(response) && !likelihoodSupported ? 'REPORTER_SECURITY_LIKELIHOOD' : null;
    if (securityReason) {
      throw Object.assign(new Error('Include the recorded Security Reviewer risk level and an exact finding or action; avoid unsupported likelihood claims.'),
        { code: 'REPORTER_SECURITY_EVIDENCE', diagnosticCode: securityReason });
    }
  }
  if (current.some((entry) => entry?.role === 'verifier' && entry.result?.verified === true)) {
    const texts = [output?.response_text, output?.result, output?.role_text].filter((value) => typeof value === 'string');
    const commandsRun = current.some((entry) => Array.isArray(entry?.commands_run) && entry.commands_run.length > 0);
    const withoutDenials = (value) => value.replace(/\b(?:no|zero)\s+tests?\s+(?:were|was)\s+(?:run|executed)\b|テスト[^。！？\r\n]{0,30}実行していません/giu, '');
    if (texts.some(hasBlanketClaim) || (!commandsRun && texts.some((value) => executionClaim.test(withoutDenials(value))))) {
      reject('REPORTER_VERIFICATION_SCOPE', 'Describe only the criteria supported by verifier evidence; do not claim all requirements or unexecuted tests passed.');
    }
    const requestedDisclosure = /(?:describe|report|disclose).{0,100}(?:not as a test command|no tests? (?:were|was) (?:run|executed))|テスト.{0,30}(?:実行していない|未実行).{0,20}(?:明記|説明|報告)/iu.test(taskText(task));
    const disclosed = /\b(?:no tests? (?:were|was) (?:run|executed)|tests? (?:were|was) not (?:run|executed))\b|テスト[^。！？\r\n]{0,30}(?:実行していません|実行されていません|未実行)/iu.test(response);
    if (!commandsRun && requestedDisclosure && !disclosed) {
      reject('REPORTER_TEST_DISCLOSURE', 'State explicitly that test commands were not run, as requested.');
    }
  }
  const normalizedResult = normalizeReporterCommandEvidence(normalizeReporterImprovementSummary(output, state), state, language);
  assertVerifiedCommandResult(normalizedResult?.response_text ?? '', current, task);
  return normalizedResult === original ? true : { normalizedResult };
}
