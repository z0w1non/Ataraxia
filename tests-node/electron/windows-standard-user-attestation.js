import { win32 } from 'node:path';

export function assessWindowsStandardUserToken(token, processId, expectedImagePath) {
  return Number.isSafeInteger(processId) && processId > 0 && token?.processId === processId
    && Number.isSafeInteger(token.sessionId) && token.sessionId > 0
    && token.sessionId === token.observerSessionId && token.elevated === false && token.integrityRid === 8192
    && (expectedImagePath === undefined || (typeof expectedImagePath === 'string' && win32.isAbsolute(expectedImagePath)
      && typeof token.imagePath === 'string' && win32.isAbsolute(token.imagePath)
      && win32.normalize(token.imagePath).toLowerCase() === win32.normalize(expectedImagePath).toLowerCase()));
}

export function extractWindowsStandardUserToken(output) {
  const prefix = 'WINDOWS_STANDARD_USER_TOKEN:';
  const lines = typeof output === 'string' ? output.split(/\r?\n/u).filter((line) => line.startsWith(prefix)) : [];
  if (lines.length !== 1) throw new Error('A unique Windows standard-user token observation is required.');
  let token;
  try { token = JSON.parse(lines[0].slice(prefix.length)); }
  catch { throw new Error('Windows standard-user token observation is invalid.'); }
  if (!assessWindowsStandardUserToken(token, token?.processId)) throw new Error('Windows standard-user token was not verified.');
  return token;
}
