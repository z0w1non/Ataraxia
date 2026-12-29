// system を扱わない会話テンプレート向けに、指示と発話を保持して交互順にする。
function contentParts(content) {
  if (typeof content === 'string') return [{ type: 'text', text: content }];
  if (Array.isArray(content)) return structuredClone(content);
  throw new TypeError('Chat message content must be text or content parts.');
}

function joinContent(left, right) {
  if (typeof left === 'string' && typeof right === 'string') return left + '\n\n' + right;
  return [...contentParts(left), { type: 'text', text: '\n\n' }, ...contentParts(right)];
}

export function foldChatInstructions(messages) {
  if (!Array.isArray(messages)) throw new TypeError('Chat messages are required.');
  const result = [];
  let instructions = [];
  const append = (role, content) => {
    const last = result.at(-1);
    if (last?.role === role) last.content = joinContent(last.content, content);
    else result.push({ role, content: structuredClone(content) });
  };
  const flush = () => {
    if (!instructions.length) return;
    append('user', 'System instructions:\n' + instructions.join('\n\n'));
    instructions = [];
  };
  for (const message of messages) {
    if (message?.role === 'system') {
      if (typeof message.content !== 'string') throw new TypeError('System instructions must be text.');
      instructions.push(message.content);
    } else if (message?.role === 'user' || message?.role === 'assistant') {
      flush();
      append(message.role, message.content);
    } else throw new TypeError('Unsupported chat role.');
  }
  flush();
  return result;
}
