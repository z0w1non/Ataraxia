import { isFinalAnswerRole } from '../../src/domain/workflow-model.js';

const checks = Object.freeze({
  greeting: text => /こんにちは|こんばんは|おはよう|どうも/u.test(text),
  arithmetic: text => /(?:2\s*(?:\+|＋|足す|たす)\s*2\s*(?:=|＝|は|が)\s*(?:4|四)|(?:答え|合計|結果)は?\s*(?:4|四))/u.test(text),
});

export function evaluateDirectAnswer({ answerKind, before, after, executedRoles, roleResults, responseText } = {}) {
  const check = Object.hasOwn(checks, answerKind) ? checks[answerKind] : null;
  if (!check || typeof responseText !== 'string' || !check(responseText)
      || !Array.isArray(before) || before.length || !Array.isArray(after) || after.length
      || !Array.isArray(executedRoles) || !Array.isArray(roleResults)) return false;
  const allowed = roles => roles.length === 2 && roles[0] === 'core' && isFinalAnswerRole(roles[1]);
  return allowed(executedRoles) && allowed(roleResults.map(entry => entry?.role))
    && executedRoles[1] === roleResults[1].role
    && roleResults[1]?.result?.response_text === responseText
    && !roleResults.some(entry => entry?.commands_run?.length || entry?.files_changed?.length);
}
