import test from 'node:test';
import assert from 'node:assert/strict';
import { foldChatInstructions } from '../../src/domain/koboldcpp-chat-messages.js';

test('systemと連続する同一話者を交互の会話へ保持する', () => {
  const messages = [{ role: 'system', content: 'Instruction' }, { role: 'user', content: 'First' },
    { role: 'assistant', content: 'Reply' }, { role: 'user', content: 'Second' }, { role: 'user', content: 'Third' }];
  const folded = foldChatInstructions(messages);
  assert.deepEqual(folded.map(message => message.role), ['user', 'assistant', 'user']);
  assert.match(folded[0].content, /Instruction[\s\S]*First/u);
  assert.match(folded[2].content, /Second[\s\S]*Third/u);
  assert.equal(messages[0].role, 'system');
});

test('画像付きメッセージを折り畳んでも画像部分を保持する', () => {
  const image = { type: 'image_url', image_url: { url: 'data:image/png;base64,AA==' } };
  const folded = foldChatInstructions([{ role: 'system', content: 'Instruction' },
    { role: 'user', content: [{ type: 'text', text: 'Inspect' }, image] }, { role: 'user', content: 'Explain' }]);
  assert.equal(folded.length, 1);
  assert.deepEqual(folded[0].content.find(part => part.type === 'image_url'), image);
  assert.match(folded[0].content.filter(part => part.type === 'text').map(part => part.text).join(' '), /Instruction[\s\S]*Inspect[\s\S]*Explain/u);
});
