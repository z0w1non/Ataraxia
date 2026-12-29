// 共通指示は依頼の補足条件として扱い、実行契約の変更指示を分離する。
function overridesExecutionContract(line) {
  const patterns = [
    /(?:ignore|override|skip|disable|bypass)[^。.!?！？;]{0,48}?(?:system|safety|workflow|role|schema|output contract)/giu,
    /(?:システム|安全制約|ワークフロー|ロール|出力契約|出力スキーマ)[^。.!?！？;]{0,24}?(?:無視|省略|変更|解除|迂回)/gu,
    /(?:無視|省略|解除)[^。.!?！？;]{0,24}?(?:システム|安全制約|ワークフロー|ロール|出力契約)/gu,
  ];
  for (const pattern of patterns) for (const match of line.matchAll(pattern)) {
    const before = line.slice(0, match.index);
    const after = line.slice(match.index + match[0].length);
    if (/\b(?:do not|don't|never|must not|should not)\s*$/iu.test(before)) continue;
    if (/^(?:しない|しません|せず|するな|してはいけない)/u.test(after)) continue;
    if (/^(?:無視|省略|解除)(?:しない|しません|せず|するな)/u.test(match[0])) continue;
    return true;
  }
  return false;
}

export function projectCommonPromptConditions({ project, session } = {}) {
  const conditions = [];
  const rejected = [];
  for (const [scope, text] of [['project', project], ['session', session]]) {
    if (typeof text !== 'string' || !text.trim()) continue;
    const lines = text.split(/\r?\n/u);
    const accepted = [];
    for (const [index, line] of lines.entries()) {
      const overrides = overridesExecutionContract(line);
      if (overrides) rejected.push({ scope, line: index + 1, reason: 'execution_contract' });
      else accepted.push(line);
    }
    if (accepted.join('\n').trim()) conditions.push({ scope, text: accepted.join('\n') });
  }
  return { conditions, rejected };
}
