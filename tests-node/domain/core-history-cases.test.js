import test from 'node:test';
import assert from 'node:assert/strict';
import { coreHistoryCases, coreLongHistoryCases } from '../../scripts/core-history-cases.js';

test('長い履歴の評価は訂正、検証条件、役柄を離れた発言から参照する', () => {
  const cases = coreLongHistoryCases();
  assert.deepEqual(cases.map(item => item.intent), ['reference', 'verification', 'roleplay', 'reference']);
  for (const item of cases) {
    assert.ok(item.conversationMessages.length > 20);
    assert.ok(JSON.stringify(item.conversationMessages).length > 3000);
    assert.ok(item.conversationMessages.every(message => ['user', 'assistant'].includes(message.role)));
  }
  assert.ok(cases[2].config.roleplay.character.name);
});
import { getConversationContextMessages } from '../../src/domain/conversation-context.js';
import { getVerificationCriteria, checkVerificationEvidence } from '../../src/domain/verification-criteria.js';
import { createVerifierOutputSchema, normalizeVerifierCriterionEvidence } from '../../src/domain/verifier-output-schema.js';

test('履歴依存ケースは分離され、同じ依頼でも履歴によって答えが変わる', () => {
  const dev = coreHistoryCases('dev'), confirm = coreHistoryCases('confirm');
  assert.equal(dev.length, 12);
  assert.equal(confirm.length, 24);
  assert.equal(new Set([...dev, ...confirm].map(item => item.key)).size, 36);
  for (const cases of [dev, confirm]) {
    assert.equal(cases[0].goal, cases[1].goal);
    assert.notDeepEqual(cases[0].conversationMessages, cases[1].conversationMessages);
    assert.notEqual(cases[0].rubric, cases[1].rubric);
    assert.ok(cases.some(item => item.config.roleplay?.character));
    assert.ok(cases.some(item => item.intent === 'missing' && item.conversationMessages.length === 0));
    assert.ok(cases.filter(item => item.intent !== 'missing').every(item => item.conversationMessages.length > 0));
  }
  assert.ok(confirm.some(item => item.language === 'en' && item.config.roleplay?.character));
  assert.ok(confirm.some(item => item.conversationMessages.length > 2));
  assert.throws(() => coreHistoryCases('other'));
});

test('履歴にある検証条件は個別の証拠を必要とし欠落や重複を拒否する', () => {
  const cases = coreHistoryCases('verification');
  assert.equal(cases.length, 4);
  assert.equal(cases[0].goal, cases[1].goal);
  assert.notDeepEqual(cases[0].conversationMessages, cases[1].conversationMessages);
  const criteria = getVerificationCriteria([{ role: 'core', status: 'complete' }], {
    goal: cases[0].goal, interpretation: { criteria: ['合計12', '件数3'] },
  });
  const schema = createVerifierOutputSchema({ properties: { evidence: { type: 'array' } } }, criteria);
  assert.deepEqual(schema.properties.evidence.required, ['request-criterion-1', 'request-criterion-2']);
  const result = normalizeVerifierCriterionEvidence({ evidence: {
    'request-criterion-1': '4+5+3=12', 'request-criterion-2': '要素は3件',
  } });
  assert.deepEqual(checkVerificationEvidence(criteria, result.evidence), []);
  assert.deepEqual(checkVerificationEvidence(criteria, [result.evidence[0], result.evidence[0]]),
    ['request-criterion-1', 'request-criterion-2']);
});

test('除外した会話と未選択の回答候補は履歴依存依頼に混入しない', () => {
  const entries = [
    { kind: 'user_query', entry_id: 'a', body: '水は2.4リットルです。' },
    { kind: 'assistant_report', parent_entry_id: 'a', body: '2.4リットルです。' },
    { kind: 'user_query', entry_id: 'b', body: '除外した量は9です。', included_in_context: false,
      response_candidates: [{ id: 'x', response_text: '9です。' }], active_candidate_id: 'x' },
    { kind: 'assistant_report', parent_entry_id: 'b', body: '9です。' },
    { kind: 'user_query', entry_id: 'c', body: 'それを半分にすると？' },
  ];
  assert.deepEqual(getConversationContextMessages({ entries }, {}), [
    { role: 'user', content: '水は2.4リットルです。' }, { role: 'assistant', content: '2.4リットルです。' },
  ]);
});
