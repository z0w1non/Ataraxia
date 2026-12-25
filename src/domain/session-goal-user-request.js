// Only direct requests at the beginning of a user draft can open the confirmation UI.
// Quoted instructions, reported speech and negation remain ordinary conversation.
export function parseSessionGoalUserRequest(value) {
  if (typeof value !== 'string' || value.length > 32768) return null;
  const lines = value.trim().split(/\r?\n/u);
  let command = lines.shift()?.trim().replace(/[。.!！]$/u, '').replace(/ください$/u, '')
    .replace(/^please\s+/iu, '').replace(/\s+please$/iu, '').trim();
  if (!command) return null;
  let action, inline = '';
  const prefix = '(?:(?:この|現在の)?セッションの)?';
  const direct = [
    [new RegExp('^' + prefix + '目標を(?:設定|決定)して$|^' + prefix + '目標を決めて$', 'u'), 'set'],
    [/^(?:目標設定をお願いします|目標を設定お願いします)$/u, 'set'],
    [new RegExp('^' + prefix + '目標を(?:変更|編集)して$', 'u'), 'edit'],
    [new RegExp('^' + prefix + '目標を(?:解除|削除)して$', 'u'), 'clear'],
    [/^目標達成モードを(?:有効|オン)にして$/u, 'enable'],
    [/^目標達成モードを(?:無効|オフ)にして$/u, 'disable'],
    [/^目標を設定して目標達成モードを有効にして$/u, 'set-and-enable'],
    [/^set (?:the |my |this session's )?session goal$|^set (?:the |my |a )?goal$/iu, 'set'],
    [/^edit (?:the |my |this )?(?:session )?goal$/iu, 'edit'],
    [/^(?:clear|remove) (?:the |my |this )?(?:session )?goal$/iu, 'clear'],
    [/^(?:enable|turn on|activate) (?:the )?goal (?:achievement )?mode$/iu, 'enable'],
    [/^(?:disable|turn off|deactivate) (?:the )?goal (?:achievement )?mode$/iu, 'disable'],
    [/^set the session goal and enable goal mode$/iu, 'set-and-enable'],
  ];
  action = direct.find(([pattern]) => pattern.test(command))?.[1];
  if (!action) {
    const quoted = /^(?:(?:この|現在の)?セッションの)?目標を「([^」\r\n]+)」に(?:設定|変更|編集)して$/u.exec(command);
    const reversed = /^「([^」\r\n]+)」を目標に設定して$/u.exec(command);
    const english = /^set (?:the |my |a |the session's )?(?:session )?goal to (.+)$/iu.exec(command);
    if (quoted || reversed || english) {
      inline = (quoted ?? reversed ?? english)[1].trim();
      action = quoted && /に(?:変更|編集)して$/u.test(command) ? 'edit' : 'set';
    }
  }
  if (!action || (lines.length && !['set', 'edit', 'set-and-enable'].includes(action)) || (inline && lines.length)) return null;
  const goalText = inline || lines.join('\n').trim();
  if (goalText && (/^[>```「『“"']/u.test(goalText) || goalText.includes('```'))) return null;
  return { action, goalText };
}
