// Recognize only an explicit instruction at the start of a user draft.
// Quoted text, code blocks and additional instructions are never interpreted as commands.
export function parseSessionGoalUserRequest(value) {
  if (typeof value !== 'string' || value.length > 32768) return null;
  const lines = value.trim().split(/\r?\n/u);
  const command = lines.shift()?.trim().replace(/[。.!！]$/u, '').replace(/ください$/u, '')
    .replace(/^please\s+/iu, '').replace(/\s+please$/iu, '');
  const actions = new Map([
    ['目標を設定して', 'set'], ['このセッションの目標を設定して', 'set'],
    ['セッションの目標を設定して', 'set'], ['目標設定をお願いします', 'set'],
    ['目標を変更して', 'edit'], ['目標を解除して', 'clear'],
    ['このセッションの目標を変更して', 'edit'], ['このセッションの目標を解除して', 'clear'],
    ['目標達成モードを有効にして', 'enable'], ['目標達成モードを無効にして', 'disable'],
    ['目標を設定して目標達成モードを有効にして', 'set-and-enable'],
    ['set the session goal', 'set'], ['edit the session goal', 'edit'], ['clear the session goal', 'clear'],
    ['enable goal mode', 'enable'], ['disable goal mode', 'disable'],
    ['set the session goal and enable goal mode', 'set-and-enable'],
  ]);
  const action = actions.get(command?.toLowerCase());
  if (!action || (lines.length && !['set', 'edit', 'set-and-enable'].includes(action))) return null;
  const goalText = lines.join('\n').trim();
  if (goalText && (/^[>```「『“"']/u.test(goalText) || goalText.includes('```'))) return null;
  return { action, goalText };
}
