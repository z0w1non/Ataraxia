// ps は制御端末がないプロセスを Linux では ?、macOS では ?? と表示する。
export function parsePosixProcessTerminal(output) {
  if (typeof output !== 'string') throw new TypeError('Invalid ps terminal output.');
  const value = output.trim();
  if (!/^[^\s]+$/u.test(value)) throw new TypeError('Invalid ps terminal output.');
  return value === '?' || value === '??' ? null : value;
}
