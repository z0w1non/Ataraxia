import { isFinalAnswerRole } from '../../src/domain/workflow-model.js';
const patterns = {
  arithmetic: {
    outcome: /(?:2\s*(?:足す|たす|加える|\+|＋)\s*2\s*(?:は|が|=|＝)\s*4|2つと2つ.{0,24}4|2\s*(?:足す|たす|加える)\s*2.{0,12}4)/u,
    reason: /(?:二つ|2つ).{0,24}(?:合わせ|組み合わせ|合計|一緒|統合)|(?:合わせ|組み合わせ|合計|統合).{0,24}(?:4|四)|combine(?:s|d)?\s+(?:the\s+)?twos?\s+(?:quantities|amounts|groups)/iu,
  },
  material_perception: {
    outcome: /(?:金属.{0,40}(?:冷たく|ひんやり).{0,24}感じ|(?:冷たく|ひんやり).{0,40}金属)/u,
    reason: [/熱\s*伝導|熱を.{0,24}(?:奪|移動|伝)|手\s*から.{0,24}熱/u,
      /木|木材/u, /同じ\s*温度|室温|温度は同じ/u,
      /木\s*.{0,32}(?:ゆっくり|遅|にくい)|木材\s*.{0,24}金属\s*.{0,24}(?:熱|伝)|木\s*.{0,24}より\s*.{0,16}(?:早|速)|金属\s*.{0,20}(?:早|速)く.{0,24}木/u],
    prohibited: /木\s*.{0,16}熱を\s*奪わない/u,
  },
};

export function satisfiesImplicitInformationAnswer(answer, scenario) {
  const contract = patterns[scenario];
  if (!contract || typeof answer !== 'string' || !answer.trim()) return false;
  const hasReason = Array.isArray(contract.reason)
    ? contract.reason.every((pattern) => pattern.test(answer)) : contract.reason.test(answer);
  const processRecap = /ユーザーは.{0,80}(?:求めていました|質問でした)|モデルは.{0,80}(?:理解しました|把握しました)/u.test(answer);
  return contract.outcome.test(answer) && hasReason && !contract.prohibited?.test(answer) && !processRecap
    && /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(answer);
}

export function evaluateImplicitWorkflow({ scenario, before, after, executedRoles, roleResults, responseText } = {}) {
  const internal = new Set(['core', 'router', 'session_namer', 'context_compressor']);
  const roles = Array.isArray(executedRoles) ? executedRoles.filter((role) => !internal.has(role)) : [];
  const results = Array.isArray(roleResults) ? roleResults.filter((entry) => !internal.has(entry?.role)) : [];
  return Array.isArray(before) && before.length === 0 && Array.isArray(after) && after.length === 0
    && roles.length === 2 && roles[0] === 'researcher' && isFinalAnswerRole(roles[1])
    && results.length === 2 && results.every((entry, index) => entry.role === roles[index])
    && roleResults.every((entry) => !entry.commands_run?.length && !entry.files_changed?.length)
    && results[1].result?.response_text === responseText && satisfiesImplicitInformationAnswer(responseText, scenario);
}
