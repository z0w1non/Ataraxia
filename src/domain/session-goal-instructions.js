const fail = () => Object.assign(new TypeError('Invalid session goal instructions.'), { code: 'GOAL_INSTRUCTIONS_INVALID' });
const text = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 2048
  && !/[\u0000-\u001f\u007f]/u.test(value);

// Instructions originate only from the explicit user editor. Persist their stable IDs with the text.
export function validateGoalInstructions(items) {
  if (!Array.isArray(items) || items.length > 20 || items.reduce((total, item) => total + (item?.text?.length ?? 0), 0) > 8192) throw fail();
  const ids = new Set(), texts = new Set();
  return items.map(item => {
    if (!item || Object.keys(item).some(key => !['id', 'source', 'text'].includes(key))
        || typeof item.id !== 'string' || !/^user-[a-f0-9]{64}$/u.test(item.id) || item.source !== 'user'
        || !text(item.text) || ids.has(item.id) || texts.has(item.text)) throw fail();
    ids.add(item.id); texts.add(item.text);
    return { id: item.id, source: 'user', text: item.text };
  });
}

export function readGoalInstructions(state) {
  const saved = state.progress?.user_goal_instructions;
  if (saved === undefined) return [];
  if (!saved || saved.schema_version !== 1 || !Number.isSafeInteger(saved.revision)
      || saved.revision < 0 || saved.revision > state.revision) throw fail();
  return validateGoalInstructions(saved.items);
}

export function makeGoalInstructions(lines, hashText) {
  if (!Array.isArray(lines) || lines.length > 20 || lines.some(line => !text(line))) throw fail();
  return validateGoalInstructions(lines.map(line => ({ id: 'user-' + hashText(line), source: 'user', text: line })));
}
