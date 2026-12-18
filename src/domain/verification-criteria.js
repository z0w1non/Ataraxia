// A plan supplements the request; it cannot remove the request or explicit constraints.
function requestStatements(value) {
  if (typeof value !== 'string') return [];
  const statements = [];
  const closing = [];
  const pairs = { '「': '」', '『': '』', '“': '”', '"': '"', '`': '`' };
  let start = 0;
  const append = (end) => {
    const statement = value.slice(start, end).trim();
    if (statement) statements.push(statement);
  };
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (closing.length === 0 && (index === 0 || value[index - 1] === '\n')) {
      const bullet = /^[\t ]*(?:[-*+] |\d+[.)] )/u.exec(value.slice(index));
      if (bullet) {
        append(index);
        index += bullet[0].length - 1;
        start = index + 1;
        continue;
      }
    }
    if (closing.at(-1) === character) closing.pop();
    else if (Object.hasOwn(pairs, character)) closing.push(pairs[character]);
    const englishEnd = /[.!?]/u.test(character) && /\s/u.test(value[index + 1] ?? '')
      && /^\s+[A-Z「『"`]/u.test(value.slice(index + 1))
      && !/\b(?:Mr|Mrs|Ms|Dr|Prof|e\.g|i\.e|vs|etc)\.$/iu.test(value.slice(start, index + 1));
    if (('。！？'.includes(character) || englishEnd) && closing.length === 0) {
      append(index + 1);
      start = index + 1;
    }
  }
  append(value.length);
  return statements;
}

// 同じ評価動詞に係る明示的な列挙は、対象ごとに証拠を要求する。
function englishEvaluationSubjects(statement) {
  const english = /^(Evaluate|Check|Verify|Compare|Inspect) ([A-Za-z][A-Za-z -]*), ([A-Za-z][A-Za-z -]*), and ([A-Za-z][A-Za-z -]*?)( before implementation)?\.$/iu.exec(statement);
  if (english) {
    const subjects = english.slice(2, 5).map((subject) => subject.trim());
    if (subjects.every((subject) => subject.length <= 48 && !/\b(?:and|or|then|before|after)\b/iu.test(subject))) {
      return { verb: english[1], subjects, suffix: english[5] ?? '' };
    }
  }
  return null;
}

function expandEnumeratedCriteria(statement) {
  const english = englishEvaluationSubjects(statement);
  if (english) return english.subjects.map((subject) => english.verb + ' ' + subject + english.suffix + '.');
  const match = /^(実装前に|変更前に|実行前に|事前に)?([\p{L}\p{N}ー・]+(?:、[\p{L}\p{N}ー・]+){2,})を(評価|確認|検証|比較|調査)(してください|する|します|せよ)[。！？]$/u.exec(statement);
  if (!match) return [statement];
  const items = match[2].split('、');
  if (items.length > 8 || items.some((item) => item.length > 32 || /(?:して|から|その後|および|または)/u.test(item))) return [statement];
  return items.flatMap(expandSharedEvaluationSubjects)
    .map((item) => (match[1] ?? '') + item + 'を' + match[3] + match[4] + statement.at(-1));
}

// 中黒で並ぶ短い名詞に共通の評価内容が続く場合は、各対象へ引き継ぐ。
function expandSharedEvaluationSubjects(item) {
  const match = /^([\p{L}\p{N}ー]{1,16}(?:・[\p{L}\p{N}ー]{1,16}){1,3})(の(?:検証|評価|確認|処理)[\p{L}\p{N}ー]*)$/u.exec(item);
  return match ? match[1].split('・').map((subject) => subject + match[2]) : [item];
}

export function requiresFailureHandling(item) {
  return typeof item === 'string' && /エラー処理|異常時の処理|失敗時の処理|error handling/iu.test(item);
}

// 明示された評価項目について、対象と確認操作の両方が記述されているかを調べる。
export function hasRequestedEvaluationDetail(item, text) {
  if (typeof item !== 'string' || typeof text !== 'string') return false;
  const checks = [
    [/^(?:既存データ|認証データ|existing data)$/iu, /認証情報|登録情報|利用者ID|資格情報|記録|レコード|識別子|credentials?|records?|identit(?:y|ies)/iu,
      /照合|対応|整合|移行|保持|変換|確認|検証|check|map|integrity|migrat|retain|validat/iu],
    [/^(?:依存関係|dependencies|dependency)$/iu, /基盤|サービス|API|システム|プロバイダー|接続先|連携先|provider|service|system|interface|database/iu,
      /確認|検証|接続|連携|試験|check|test|validat|connect|integrat/iu],
    [/^(?:運用影響|operational impact|operational workflow)$/iu, /監視|窓口|サポート|保守|運用手順|monitor|support|runbook|operations/iu,
      /確認|検証|更新|整備|追加|周知|増加|必要|check|review|updat|monitor|support|require/iu],
  ];
  const check = checks.find(([name]) => name.test(item));
  return !check || (check[1].test(text) && check[2].test(text));
}

export function getFailureHandlingSubject(item) {
  if (!requiresFailureHandling(item)) return null;
  return /^([\p{L}\p{N}ー]{1,16})の(?:検証|評価|確認|処理)/u.exec(item)?.[1]
    ?? /^([A-Za-z][A-Za-z -]{0,39}) error handling$/iu.exec(item)?.[1] ?? null;
}

// 成果物に対応付ける対象は、明示された単純な評価対象の列挙に限定する。
export function getRequestedEvaluationItems(task) {
  const statements = [task?.goal, ...(Array.isArray(task?.constraints) ? task.constraints : [])].flatMap(requestStatements);
  const items = [];
  for (const statement of statements) {
    const english = englishEvaluationSubjects(statement);
    if (english) {
      for (const item of english.subjects) if (!items.includes(item)) items.push(item);
      continue;
    }
    const match = /^(?:実装前に|変更前に|実行前に|事前に)?([\p{L}\p{N}ー・]+(?:、[\p{L}\p{N}ー・]+){2,})を評価(?:してください|する|します|せよ)[。！？]$/u.exec(statement);
    if (!match) continue;
    const parts = match[1].split('、');
    if (parts.length > 8 || parts.some((item) => item.length > 32 || /(?:して|から|その後|および|または)/u.test(item))) continue;
    for (const item of parts.flatMap(expandSharedEvaluationSubjects)) if (!items.includes(item)) items.push(item);
  }
  return items.length <= 8 ? items : [];
}

export function getVerificationCriteria(history, task) {
  const requestCriteria = () => {
    const descriptions = [task?.goal, ...(Array.isArray(task?.constraints) ? task.constraints : [])]
      .flatMap(requestStatements).flatMap(expandEnumeratedCriteria);
    return descriptions.map((description, index) => ({ id: `request-criterion-${index + 1}`, description }));
  };
  if (!Array.isArray(history)) return requestCriteria();
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const entry = history[index];
    if (entry?.status !== 'complete') continue;
    if (entry.role === 'core') return requestCriteria();
    if (entry.role !== 'planner') continue;
    const criteria = entry.result?.success_criteria;
    if (!Array.isArray(criteria) || criteria.some((item) => typeof item !== 'string' || !item.trim())) {
      throw Object.assign(new TypeError('Planner success criteria are invalid.'), { code: 'PLAN_CRITERIA_INVALID' });
    }
    return [...criteria.map((description, position) => ({ id: `plan-criterion-${position + 1}`, description: description.trim() })),
      ...requestCriteria()];
  }
  return requestCriteria();
}

// This checks evidence coverage and identity; the Verifier still evaluates its meaning.
export function checkVerificationEvidence(criteria, evidence) {
  if (!Array.isArray(criteria) || !Array.isArray(evidence)) throw new TypeError('Criteria and evidence must be arrays.');
  const counts = new Map();
  let invalid = false;
  for (const entry of evidence) {
    if (typeof entry !== 'string') { invalid = true; continue; }
    const match = /^\[((?:plan|request)-criterion-\d+)\]\s*(.*)$/su.exec(entry.trim());
    if (!match) { invalid = true; continue; }
    const prior = counts.get(match[1]);
    const detail = match[2].trim();
    // 明示的な未確認表示は証拠として数えない。自由記述の真偽はここでは判断しない。
    const absent = !detail || /^(?:not (?:checked|verified|tested|assessed|satisfied)|unverified|unknown|failed|n\/a|未確認|未検証|未実施|不明|不合格|未達)(?:[。.!！]?\s*$|[:：]\s*|\s+because\b)/iu.test(detail);
    counts.set(match[1], prior === undefined ? (absent ? 0 : 1) : 2);
  }
  const expected = new Set(criteria.map(({ id }) => id));
  return [...criteria.filter(({ id }) => counts.get(id) !== 1).map(({ id }) => id),
    ...[...counts.keys()].filter((id) => !expected.has(id)), ...(invalid ? ['invalid-evidence'] : [])];
}
