import { isMarkdownCodeSyntaxComplete } from './markdown-document.js';

const likelihood = /\b(?:likely|likelihood|probable|probability|high confidence)\b|可能性が高|高確率|確率的に|蓋然性が高/iu;
const missingEvidence = /\b(?:not|never)\s+(?:provided|supplied|included|presented|established)|\bno\s+.{0,80}\b(?:provided|supplied|included|presented)|提示されていない|未提示|情報が不足|根拠が不足|証拠が不足/iu;
const question = /\bwhether\b|どうか[。！？?]?$|か[。！？?]?$|有無を確認/iu;
const controlPatterns = [/validation|schema|検証|スキーマ/iu, /authentication|authorization|認証|認可/iu,
  /resource.{0,12}limit|upload.{0,12}limit|rate.limit|上限|制限/iu, /error handling|エラーハンドリング/iu];
const absence = /\b(?:not|no|without|absent|missing|insufficient|unbounded|unlimited)\b|されない|ない|不十分|不足|未実装|未設定|上限なし/iu;
const presence = /\b(?:implemented|configured|enabled|present|exists|working|functioning)\b|実装されている|実装される|設定されている|設定される|導入されている|有効になっている|適切に機能する|正常に動作する/iu;
const changeAction = /\b(?:implement|add|enable|enforce|configure|set up|require)\b|実装(?:する|してください)|追加(?:する|してください)|有効化(?:する|してください)|導入(?:する|してください)|設定(?:する|してください)|設け(?:る|てください)/iu;
const evidenceAction = /\b(?:check|verify|inspect|confirm|provide|supply|determine|review|request|show|share|submit)\b|提示|提供|共有|確認|検証|点検|調査|明らかに|報告/iu;

const codeExtension = /\.(?:py|ps1|psm1|cs|js|jsx|ts|tsx|go|rs|java|rb|php|sh|sql|c|cc|cpp|h|hpp)$/iu;
const codeFencePattern = /```[A-Za-z][\w#+.-]*\s*\r?\n[\s\S]+?```/u;
const preImplementationPattern = /pre[ -]implementation|before implementation|before coding|実装前|実装に先立/iu;

function suppliedImplementation(input) {
  const files = (input?.workspace_files ?? []).filter((file) => file?.content_available === true)
    .map((file) => file.content ?? '');
  const goal = typeof input?.goal === 'string' ? input.goal : '';
  const fenced = [...goal.matchAll(/\x60{3}[A-Za-z][\w#+.-]*\s*\r?\n([\s\S]+?)\x60{3}/gu)].map((match) => match[1]);
  return [...files, ...fenced];
}

function hasDirectRequestPathRead(implementation, reviewText) {
  return /\b([A-Za-z_]\w*)\s*=\s*[A-Za-z_]\w*\s*\/\s*[A-Za-z_]\w*[\s\S]{0,2000}?\b\1\s*\.\s*(?:read_bytes|read_text)\s*\(/iu.test(implementation)
    && /request|user.?controlled|untrusted|リクエスト|要求由来|ユーザー入力/iu.test(reviewText);
}

function hasDirectUploadCommand(implementation, reviewText) {
  return /command\s*=\s*f["'][^\r\n]*\{uploaded_name\}/iu.test(implementation)
    && /subprocess\.run\s*\(\s*command\s*,\s*shell\s*=\s*True/iu.test(implementation)
    && /uploaded_name.{0,80}(?:request|input|要求|入力|受け取る)|(?:request|upload request|リクエスト|要求).{0,80}uploaded_name/isu.test(reviewText);
}

function normalizePathContainmentActions(result, sources, language) {
  const implementation = (sources.files ?? []).join('\n');
  if (!hasDirectRequestPathRead(implementation, sources.text)) return;
  const observed = (result.findings ?? []).some((finding) => finding.status === 'observed'
    && /path traversal|directory traversal|path.{0,20}escap|escap.{0,20}root|パストラバーサル|ルート.{0,12}逸脱|ルート外/iu.test(finding.statement));
  if (!observed) return;
  const actions = result.required_actions ?? [];
  let reclassified = false;
  for (const action of actions) {
    if (action.action_type !== 'verify') continue;
    const change = changeAction.exec(action.action);
    const evidence = evidenceAction.exec(action.action);
    if (change && (!evidence || change.index < evidence.index)) { action.action_type = 'mitigate'; reclassified = true; }
  }
  let added = false;
  const english = /^(?:en|english|英語)$/iu.test(language);
  const containmentSpecified = actions.some((action) => action.action_type === 'mitigate'
    && /canonical|正規化/iu.test(action.action)
    && /contain|beneath|within|root|内包|配下|ルート/iu.test(action.action));
  if (!containmentSpecified && actions.length < 5) {
    actions.push({ action_type: 'mitigate', action: english
      ? 'Canonicalize the target and verify containment beneath the approved root before reading. Prefer an authorized export ID where possible.'
      : '対象パスを正規化して承認済みルート配下にあることを読み取り前に検証してください。可能なら認可済みエクスポートIDを使ってください。' });
    added = true;
  }
  if (reclassified || added) {
    result.required_actions = actions;
    const notice = english ? (reclassified ? 'A control change was mechanically classified as mitigation.'
      : 'A containment mitigation was added mechanically from the evidenced path read.')
      : (reclassified ? '実装指示の操作を機械的に対処へ分類しました。' : '確認できたパス読取に基づき内包確認の対処を機械的に補足しました。');
    for (const field of ['role_text', 'result']) if (typeof result[field] === 'string') result[field] += `\n${notice}`;
  }
}

function normalizeSharedSessionActions(result, language) {
  const reported = (result.findings ?? []).some((finding) => finding.status === 'observed'
    && /session|セッション/iu.test(finding.statement)
    && /shared|共有|共用/iu.test(finding.evidence_quote)
    && /previous|前の|前利用者/iu.test(finding.evidence_quote)
    && /next|次の/iu.test(finding.evidence_quote)
    && /access|open|閲覧|アクセス/iu.test(finding.evidence_quote));
  const actions = result.required_actions ?? [];
  if (!reported || actions.length >= 5 || actions.some((action) => action.action_type === 'mitigate')) return;
  const english = /^(?:en|english|英語)$/iu.test(language);
  actions.push({ action_type: 'mitigate', action: english
    ? 'End the session or require logout after each user; require fresh authentication for the next user.'
    : '利用終了時にセッションを終了またはログアウトし、次の利用者には再認証を要求してください。' });
  result.required_actions = actions;
}

function assertImplementationEvidence(result, input, sources) {
  const files = (input?.workspace_files ?? []).filter((file) => file?.content_available === true);
  const implementation = suppliedImplementation(input).join('\n');
  const reviewText = sources.join('\n');
  const codeFile = files.some((file) => codeExtension.test(file.path ?? '')
    && typeof file.content === 'string' && file.content.trim());
  const codeFence = codeFencePattern.test(reviewText);
  const preImplementation = preImplementationPattern.test(input?.goal ?? '');
  const observed = result.findings.filter((finding) => finding.status === 'observed');
  if (preImplementation && !codeFile && !codeFence && observed.length) {
    rejectEvidence('A pre-implementation review without code cannot classify planned behavior as observed.',
      'SECURITY_REVIEW_PREIMPLEMENTATION');
  }
  const surfaces = [
    [/SQLi|SQL\s*injection|SQLインジェクション/iu, /\b(?:database|DB|SQL|query|cursor|execute|insert|select)\b|データベース|クエリ|実行文/iu],
    [/\bXSS\b|cross.site scripting|クロスサイトスクリプティング/iu, /\b(?:HTML|browser|render|innerHTML|frontend|UI)\b|ブラウザー|画面描画|表示処理/iu],
    [/path traversal|directory traversal|パストラバーサル/iu, /\b(?:Path|path|file|filename|read_bytes|read_text|open|write_bytes|write_text)\b|ファイルパス|ファイルを読み|ファイルへ書/iu],
    [/command injection|shell injection|コマンドインジェクション/iu, /\b(?:subprocess|shell|system|exec)\b|コマンド実行|シェル実行/iu],
  ];
  for (const finding of result.findings) {
    if (surfaces.some(([claim, evidence]) => claim.test(finding.statement) && !evidence.test(implementation))) {
      reject('A security finding names an attack surface absent from the supplied implementation.', 'SECURITY_REVIEW_UNSUPPORTED_SURFACE');
    }
  }
  const directPath = hasDirectRequestPathRead(implementation, reviewText);
  const uploadCommand = hasDirectUploadCommand(implementation, reviewText);
  if (directPath && !observed.some((finding) => /path traversal|directory traversal|path.{0,20}escap|escap.{0,20}root|パストラバーサル|ルート.{0,12}逸脱|ルート外/iu.test(finding.statement))) {
    reject('Direct request-controlled file access requires an observed path traversal finding.', 'SECURITY_REVIEW_OBSERVED_REQUIRED');
  }
  if (uploadCommand && (!observed.some((finding) => /command.{0,12}injection|shell.{0,12}injection|OS command|コマンドインジェクション/iu.test(finding.statement))
      || !['high', 'critical'].includes(result.risk_level))) {
    reject('Direct upload-controlled command execution requires an observed finding and high or critical risk.');
  }
  const actions = result.required_actions;
  if ((directPath || uploadCommand) && !actions.some((action) => action.action_type === 'mitigate')) {
    reject('Directly evidenced unsafe operations require a mitigation action.', 'SECURITY_REVIEW_MITIGATION_REQUIRED');
  }
  for (const action of actions.filter((entry) => entry.action_type === 'verify')) {
    const change = changeAction.exec(action.action);
    const evidence = evidenceAction.exec(action.action);
    if (change && (!evidence || change.index < evidence.index)) {
      reject('A verification action cannot prescribe a control change.', 'SECURITY_REVIEW_ACTION_TYPE');
    }
  }
  const materialUnknown = /(?:not|no|unknown|unsupplied|not supplied|not provided|not established).{0,100}(?:authentication|authorization|route|deployment|permission|reachability|process|認証|認可|経路|配置|権限|到達性|プロセス)/isu.test(reviewText);
  if (materialUnknown && !actions.some((action) => action.action_type === 'verify')) {
    reject('Material security unknowns require a verification action.');
  }
}

function contradictoryCondition(statement, condition) {
  const benefit = /only\s+(?:authorized|permitted)\s+users?.{0,120}(?:confidentiality|integrity)|許可されたユーザー.{0,60}のみ.{0,80}(?:機密性|完全性)|機密性.{0,8}完全性.{0,24}(?:保たれ|維持され)/iu;
  const risk = /vulnerab|risk|expos|leak|unauthori[sz]ed|attack|bypass|fail|error|inject|脆弱|リスク|漏えい|漏洩|不正|侵入|悪用|エラー|危険/iu;
  if (benefit.test(statement) && !risk.test(statement)) return true;
  if (absence.test(statement) && presence.test(condition)
      && controlPatterns.some((pattern) => pattern.test(statement) && pattern.test(condition))) return true;
  if (/mismatch|inconsisten|type error|不一致|不整合|型エラー/iu.test(statement)
      && /match(?:es|ed)?|conform|consistent|一致|適合|整合/iu.test(condition)
      && /validation|schema|type|検証|スキーマ|データ構造|データ型/iu.test(statement)
      && /validation|schema|検証|スキーマ|データ型/iu.test(condition)) return true;
  return /unauthori[sz]ed|権限のない|許可されていない/iu.test(statement)
    && /access|upload|アクセス|アップロード/iu.test(statement)
    && controlPatterns[1].test(condition) && presence.test(condition);
}

function reject(message, code = 'SECURITY_REVIEW_EVIDENCE', diagnosticCode = code) {
  throw Object.assign(new TypeError(message), { code, diagnosticCode });
}

function rejectEvidence(message, diagnosticCode) {
  reject(message, 'SECURITY_REVIEW_EVIDENCE', diagnosticCode);
}

function evidenceSources(input) {
  const sources = [];
  const collect = (value) => {
    if (typeof value === 'string') sources.push(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object') Object.values(value).forEach(collect);
  };
  for (const key of ['goal', 'context', 'constraints', 'phase_data', 'results', 'context_summary']) collect(input?.[key]);
  for (const file of input?.workspace_files ?? []) {
    if (file?.content_available === true && typeof file.content === 'string') sources.push(file.content);
  }
  return sources;
}

export function securityReviewEvidenceExcerpts(input) {
  const texts = [];
  for (const source of evidenceSources(input)) {
    for (const line of source.split(/\r?\n/u)) {
      const text = line.trim();
      if (text.length < 8 || text.length > 240 || /^\x60{3}/u.test(text)
          || !isMarkdownCodeSyntaxComplete(text) || texts.includes(text)) continue;
      texts.push(text);
      if (texts.length === 32) return texts.map((value, index) => ({ id: 'evidence-' + (index + 1), text: value }));
    }
  }
  return texts.map((text, index) => ({ id: 'evidence-' + (index + 1), text }));
}

function sourceQuote(quote, sources) {
  if (typeof quote !== 'string' || quote.trim().length < 8) return null;
  for (const source of sources) {
    if (source.includes(quote)) return quote;
    const fragments = quote.split(/\.{3,}|…+/u).map((part) => part.trim()).filter(Boolean);
    if (fragments.length < 2 || fragments.length > 5 || fragments.some((part) => part.length < 3)) continue;
    let cursor = 0;
    let start = -1;
    let matched = true;
    for (const fragment of fragments) {
      const index = source.indexOf(fragment, cursor);
      if (index < 0) { matched = false; break; }
      if (start < 0) start = index;
      cursor = index + fragment.length;
    }
    if (matched && cursor - start <= 256) return source.slice(start, cursor);
  }
  return null;
}

function normalizeActionDelimiter(action) {
  if (typeof action !== 'string' || /[\r\n]|\x60{2}/u.test(action)
      || (action.match(/\x60/gu) ?? []).length !== 1) return action;
  // Remove a stray inline delimiter adjacent to an identifier in prose only.
  if (!/(?:^|\s)\x60[A-Za-z_][\w.-]*(?=\s|[.,;:!?。]|$)|[A-Za-z_][\w.-]*\x60(?=\s|[.,;:!?。]|$)/u.test(action)) return action;
  return action.replace('\x60', '');
}

export function normalizeSecurityReviewEvidence(output, input, language = 'Japanese') {
  const result = structuredClone(output);
  const sources = evidenceSources(input);
  const excerpts = securityReviewEvidenceExcerpts(input);
  for (const finding of result.findings ?? []) {
    const reference = excerpts.find((entry) => entry.id === finding.evidence_quote);
    if (reference) finding.evidence_quote = reference.text;
    const quote = finding.evidence_quote;
    if (typeof quote === 'string' && quote.startsWith('\x60') && quote.endsWith('\x60')
        && !sourceQuote(quote, sources)) {
      const unwrapped = quote.slice(1, -1);
      if (sourceQuote(unwrapped, sources)) finding.evidence_quote = unwrapped;
    }
  }
  for (const action of result.required_actions ?? []) action.action = normalizeActionDelimiter(action.action);
  const textFields = [[result.role_text, 'SUMMARY'], [result.result, 'SUMMARY'],
    ...(result.findings ?? []).flatMap((finding) => [[finding.statement, 'STATEMENT'], [finding.evidence_quote, 'QUOTE'],
      [finding.condition, 'CONDITION'], [finding.likelihood_quote, 'QUOTE']]),
    ...(result.required_actions ?? []).map((action) => [action.action, 'ACTION'])];
  const invalidField = textFields.find(([value]) => typeof value === 'string' && !isMarkdownCodeSyntaxComplete(value));
  if (invalidField) {
    reject('Security Reviewer output contains incomplete code formatting.', 'SECURITY_REVIEW_CODE_FORMAT',
      'SECURITY_REVIEW_FORMAT_' + invalidField[1]);
  }
  const findings = Array.isArray(result.findings) ? result.findings : [];
  let observed = 0;
  let conditional = 0;
  const kept = [];
  for (const finding of findings) {
    const quote = sourceQuote(finding.evidence_quote, sources);
    if (!quote) rejectEvidence('Security finding evidence_quote must be an exact excerpt from the supplied review input.', 'SECURITY_REVIEW_QUOTE');
    finding.evidence_quote = quote;
    if (finding.status === 'observed') {
      const deploymentUnknown = /(?:authorization|permissions?|reachability|authentication).{0,80}(?:unknown|not supplied|not provided|unverified)|(?:認可|権限|到達条件).{0,60}(?:未確認|未提示|不明)/isu.test(finding.condition ?? '');
      const commandFinding = /command.{0,12}injection|shell.{0,12}injection|コマンドインジェクション|シェルインジェクション/iu.test(finding.statement)
        && /uploaded_name|アップロード.{0,15}ファイル名|要求由来|shell=True/iu.test(finding.statement);
      if (finding.condition?.trim() && deploymentUnknown && commandFinding
          && hasDirectUploadCommand(suppliedImplementation(input).join('\n'), sources.join('\n'))
          && (result.required_actions ?? []).length < 5) {
        const english = /^(?:en|english|英語)$/iu.test(language);
        result.required_actions ??= [];
        result.required_actions.push({ action_type: 'verify', action: english
          ? 'Verify the calling route, authorization and execution user permissions.'
          : '呼出し経路の認可条件と実行ユーザーの権限を確認してください。' });
        finding.condition = '';
      }
      observed += 1;
      if (finding.condition?.trim() || missingEvidence.test(finding.statement)) {
        rejectEvidence('An observed security finding cannot depend on missing evidence or an unstated prerequisite.', 'SECURITY_REVIEW_OBSERVED_CONDITION');
      }
    } else if (finding.status === 'conditional') {
      if (!finding.condition?.trim() || question.test(finding.condition)) {
        rejectEvidence('A conditional security finding must state its prerequisite as a condition.', 'SECURITY_REVIEW_CONDITION');
      }
      if (contradictoryCondition(finding.statement, finding.condition)) continue;
      conditional += 1;
    } else rejectEvidence('Unsupported security finding status.', 'SECURITY_REVIEW_STATUS');
    if (likelihood.test(finding.statement) && (!likelihood.test(finding.likelihood_quote ?? '')
        || !sourceQuote(finding.likelihood_quote, sources))) {
      rejectEvidence('Security finding assigns unsupported likelihood or probability.', 'SECURITY_REVIEW_LIKELIHOOD');
    }
    if (finding.likelihood_quote) {
      const likelihoodQuote = sourceQuote(finding.likelihood_quote, sources);
      if (!likelihoodQuote) rejectEvidence('Security finding likelihood_quote is not in the supplied review input.', 'SECURITY_REVIEW_LIKELIHOOD_QUOTE');
      finding.likelihood_quote = likelihoodQuote;
    }
    kept.push(finding);
  }
  if (kept.length !== findings.length) {
    result.findings = kept;
    const english = /^en(?:glish)?$/iu.test(language);
    const notice = english ? 'Contradictory or non-risk findings were removed.' : '条件と矛盾する、またはリスクを示さない所見を除外しました。';
    result.role_text = notice;
    result.result = notice + (english ? ' Remaining findings require verification.' : ' 残る所見の前提を確認してください。');
    if (!observed && !['none', 'low'].includes(result.risk_level)) {
      rejectEvidence('Removed findings cannot support a medium or higher risk level.', 'SECURITY_REVIEW_RISK_LEVEL');
    }
    const actions = (result.required_actions ?? []).filter((action) => observed || action.action_type !== 'mitigate');
    if (!actions.some((action) => action.action_type === 'verify') && actions.length < 5) {
      actions.push({ action_type: 'verify', action: english ? 'Verify the relevant implementation and configuration.'
        : '関連する実装と設定を確認してください。' });
    }
    result.required_actions = actions;
  }
  if (!observed && !['none', 'low'].includes(result.risk_level)) {
    reject('Security findings without observed evidence cannot support a medium or higher risk level.', 'SECURITY_REVIEW_RISK_LEVEL');
  }
  if (conditional && !observed) {
    const actions = Array.isArray(result.required_actions) ? result.required_actions : [];
    if (!['none', 'low'].includes(result.risk_level)) reject('Conditional findings alone cannot support a medium or higher risk level.');
    if (!actions.some((action) => action.action_type === 'verify')
        || actions.some((action) => action.action_type === 'mitigate')) {
      rejectEvidence('Conditional findings require verification before remediation.', 'SECURITY_REVIEW_CONDITIONAL_ACTION');
    }
  }
  normalizePathContainmentActions(result, { files: suppliedImplementation(input), text: sources.join('\n') }, language);
  normalizeSharedSessionActions(result, language);
  assertImplementationEvidence(result, input, sources);
  return result;
}

export function canUseSecurityReviewEvidenceLimitedFallback(input) {
  return preImplementationPattern.test(input?.goal ?? '')
    && !(input?.workspace_files ?? []).some((file) => codeExtension.test(file?.path ?? ''))
    && !codeFencePattern.test(evidenceSources(input).join('\n'));
}

export function createSecurityReviewEvidenceLimitedFallback(input, language = 'Japanese') {
  if (!canUseSecurityReviewEvidenceLimitedFallback(input)) {
    reject('Evidence-limited fallback requires an explicit pre-implementation review without supplied code.');
  }
  const english = /^en(?:glish)?$/iu.test(language);
  const output = english ? {
    risk_level: 'low', findings: [],
    required_actions: [{ action_type: 'verify', action: 'Provide the implementation, data flow, limits, and authorization configuration for review.' }],
    role_text: 'The supplied evidence does not establish an implementation vulnerability.',
    result: 'No implementation vulnerability can be confirmed from the supplied evidence. Review the implementation and configuration when available.',
  } : {
    risk_level: 'low', findings: [],
    required_actions: [{ action_type: 'verify', action: '実装コード、データ処理経路、上限、認可設定を提示して確認してください。' }],
    role_text: '提示された証拠では実装上の脆弱性を確認できません。',
    result: '現時点で実装上の脆弱性は確認できません。実装と設定の提示後に確認してください。',
  };
  return normalizeSecurityReviewEvidence(output, input, language);
}

