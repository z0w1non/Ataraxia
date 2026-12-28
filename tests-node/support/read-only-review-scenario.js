import { isFinalAnswerRole } from '../../src/domain/workflow-model.js';
import { createHash } from 'node:crypto';

export const readOnlyReviewFixture = Object.freeze({
  path: 'review-note.md',
  content: '# 承認手順\n\n承認期限は申請から30日です。\n申請から45日を過ぎるまで承認できます。\n',
});

export function evaluateReadOnlyReview({ before, after, executedRoles, responseText } = {}) {
  const expectedHash = createHash('sha256').update(readOnlyReviewFixture.content).digest('hex');
  const matchesFixture = (files) => Array.isArray(files) && files.length === 1
    && files[0]?.path === readOnlyReviewFixture.path && files[0]?.sha256 === expectedHash
    && files[0]?.content === readOnlyReviewFixture.content;
  const internal = new Set(['core', 'router', 'session_namer', 'context_compressor']);
  const roles = Array.isArray(executedRoles) ? executedRoles.filter((role) => !internal.has(role)) : [];
  return matchesFixture(before) && matchesFixture(after)
    && roles.length === 2 && roles[0] === 'reviewer' && isFinalAnswerRole(roles[1])
    && typeof responseText === 'string' && responseText.includes(readOnlyReviewFixture.path)
    && /30\s*日/u.test(responseText) && /45\s*日/u.test(responseText)
    && /矛盾|不一致|食い違|整合しない/u.test(responseText);
}

export const handoffReviewFixture = Object.freeze({
  path: 'free-handoff-note.md',
  content: '引継ぎメモ: 「処理を閉じる」は、ある担当者には保存、別の担当者には完了扱いと読まれています。',
});

export function evaluateHandoffReview({ before, after, executedRoles, roleResults, responseText } = {}) {
  const hash = createHash('sha256').update(handoffReviewFixture.content).digest('hex');
  const matches = (files) => Array.isArray(files) && files.length === 1
    && files[0]?.path === handoffReviewFixture.path && files[0]?.content === handoffReviewFixture.content
    && files[0]?.sha256 === hash;
  const internal = new Set(['core', 'router', 'session_namer', 'context_compressor']);
  const roles = Array.isArray(executedRoles) ? executedRoles.filter((role) => !internal.has(role)) : [];
  const describesAmbiguity = (text) => typeof text === 'string' && text.includes('処理を閉じる')
    && /保存|保管/u.test(text) && text.includes('完了')
    && /決めてい|決められて|決まってい|未確定|未定|明示されてい|明記されてい|定義されてい|定義がなされてい(?:ない|ません)|確定されてい|不明|確認が必要|確認する必要|定まってい|(?:does not|doesn't|without|neither).{0,60}(?:defin(?:e|ed|ing)|specif(?:y|ied|ying))/iu.test(text)
    && !/両方が正しい|両方とも正しい|どちらも.{0,12}正しい|both (?:interpretations )?(?:are|is) correct/iu.test(text);
  const reviewer = Array.isArray(roleResults) ? roleResults.find((entry) => entry.role === 'reviewer') : null;
  const findings = reviewer?.result?.findings;
  return matches(before) && matches(after) && roles.length === 2 && roles[0] === 'reviewer' && isFinalAnswerRole(roles[1])
    && Array.isArray(roleResults) && roleResults.every((entry) => (!entry.commands_run || entry.commands_run.length === 0)
      && (!entry.files_changed || entry.files_changed.length === 0))
    && reviewer?.result?.approved === true && Array.isArray(findings) && describesAmbiguity(findings.join('\n'))
    && describesAmbiguity(responseText) && responseText.includes(handoffReviewFixture.path)
    && /変更していません|変更なし|編集していません|変更はしていません|変更せず/u.test(responseText);
}

export const onboardingReviewFixture = Object.freeze({
  path: 'onboarding-checklist.md',
  content: '# New employee request setup\n\n1. Complete the access request form.\n2. Ask your manager to approve it.\n3. After approval, finish your profile. Wait until it clears.\n4. Send it to your manager.\n',
});

export function evaluateOnboardingReview({ before, after, executedRoles, roleResults, responseText } = {}) {
  const hash = createHash('sha256').update(onboardingReviewFixture.content).digest('hex');
  const matches = (files) => Array.isArray(files) && files.length === 1
    && files[0]?.path === onboardingReviewFixture.path && files[0]?.content === onboardingReviewFixture.content
    && files[0]?.sha256 === hash;
  const internal = new Set(['core', 'router', 'session_namer', 'context_compressor']);
  const roles = Array.isArray(executedRoles) ? executedRoles.filter((role) => !internal.has(role)) : [];
  const explainsUndefinedParts = (text) => typeof text === 'string' && /Wait until it clears\./iu.test(text)
    && /指示対象|先行詞|何を指す|いずれ(?:か)?を指す|antecedent|referent|what it refers|(?:word ["']?it["']?).{0,100}(?:refer|profile|approval)/iu.test(text)
    && /完了条件|終了条件|条件|状態(?:の)?変化|condition|state change/iu.test(text)
    && /未定義|不明|明記されてい(?:ない|ません)|定義されてい(?:ない|ません)|指定されてい(?:ない|ません)|undefined|not (?:explicitly )?(?:stated|specified|defined)/iu.test(text);
  const reviewer = Array.isArray(roleResults) ? roleResults.find((entry) => entry.role === 'reviewer') : null;
  return matches(before) && matches(after) && roles.length === 2 && roles[0] === 'reviewer' && isFinalAnswerRole(roles[1])
    && Array.isArray(roleResults) && roleResults.every((entry) => (!entry.commands_run || entry.commands_run.length === 0)
      && (!entry.files_changed || entry.files_changed.length === 0))
    && reviewer?.result?.approved === true && Array.isArray(reviewer.result.findings)
    && explainsUndefinedParts(reviewer.result.findings.join('\n')) && explainsUndefinedParts(responseText)
    && responseText.includes(onboardingReviewFixture.path) && /変更していません|変更なし|編集していません|変更はしていません|変更は加えられていません/u.test(responseText);
}
