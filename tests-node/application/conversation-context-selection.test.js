import test from 'node:test';
import assert from 'node:assert/strict';
import { selectConversationContext } from '../../src/application/conversation-context-selection.js';

const countText = async text => text.length;
const message = (role, content) => ({ role, content });

test('短い履歴は原文を変更せず、選択処理も呼ばない', async () => {
  const messages = [message('user', '条件は二つ'), message('assistant', '了解')];
  const result = await selectConversationContext({ messages, request: '続けて', tokenBudget: 512, countText,
    selectBatch: () => { throw Error('unexpected'); } });
  assert.equal(result, messages);
});

test('長い履歴は関連する過去と直近を話者・原文・時系列を保って渡す', async () => {
  const messages = [message('user', '採用する決定は青。'), ...Array.from({ length: 24 }, (_, i) =>
    message(i % 2 ? 'assistant' : 'user', '別件 ' + i + ' '.repeat(55))), message('user', '最後の条件')];
  const batches = [];
  const result = await selectConversationContext({ messages, request: '決定を教えて', tokenBudget: 600, countText,
    selectBatch: async (items, request) => {
      assert.equal(request, '決定を教えて');
      batches.push(items);
      return items.filter(item => item.content.includes('採用する決定')).map(item => item.index);
    } });
  assert.ok(batches.length > 1);
  assert.ok(result[0].content.endsWith(messages[0].content));
  assert.equal(result[0].role, 'user');
  assert.ok(result.at(-1).content.endsWith('最後の条件'));
  assert.ok(JSON.stringify(result).length <= 600);
  assert.equal(messages[0].content, '採用する決定は青。');
});

test('巨大な発言はサロゲートペアを壊さず原文位置を保持する', async () => {
  const content = '🌸'.repeat(500);
  const seen = [];
  const result = await selectConversationContext({ messages: [message('assistant', content)], request: '参照',
    tokenBudget: 400, countText, selectBatch: async items => { seen.push(...items); return []; } });
  assert.ok(seen.length > 1);
  for (const item of seen) {
    assert.equal(content.slice(item.start, item.start + item.content.length), item.content);
    assert.equal(item.content.includes('\uFFFD'), false);
    assert.equal(Array.from(item.content).join(''), item.content);
  }
  assert.ok(result.at(-1).content.endsWith('🌸'));
});

test('不正な選択と取消を伝播する', async () => {
  const messages = Array.from({ length: 20 }, () => message('user', 'x'.repeat(70)));
  await assert.rejects(selectConversationContext({ messages, request: '', tokenBudget: 400, countText,
    selectBatch: async () => [999] }), /Invalid conversation selection/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(selectConversationContext({ messages, request: '', tokenBudget: 400, countText,
    signal: controller.signal, selectBatch: async () => [] }), { name: 'AbortError' });
});
