import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveUiLiteralTranslations } from './ui-localization.js';
import { waitForGuiDomState } from './gui-smoke-state-wait.js';

export function createMcpBearerSmokeMessages(language, translations) {
  const saved = 'Bearer tokenはOS保護の暗号化形式で保存済みです。';
  const deleted = 'Bearer tokenは未登録です。';
  const messages = resolveUiLiteralTranslations(language, translations, [saved, deleted]);
  return { saved: messages[saved], deleted: messages[deleted] };
}

export async function inspectMcpBearerControls(action, messages, waitForDom) {
  const input = document.querySelector('#mcp-bearer-token');
  const save = document.querySelector('#mcp-bearer-save');
  const remove = document.querySelector('#mcp-bearer-delete');
  const status = document.querySelector('#mcp-bearer-status');
  if (!input || !save || !remove || !status) return false;
  const waitFor = (predicate) => waitForDom(predicate, { timeoutMs: 5000 });
  if (action === 'save') {
    if (!await waitFor(() => !save.disabled)) return false;
    input.value = 'SYNTHETIC-GUI-BEARER-SECRET';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    save.click();
    return await waitFor(() => status.textContent === messages.saved && input.value === '' && !remove.disabled);
  }
  if (action === 'delete') {
    if (remove.disabled) return false;
    remove.click();
    return await waitFor(() => status.textContent === messages.deleted);
  }
  return false;
}

export async function inspectMcpBearerPersistence(window, userDataRoot, messages) {
  const identity = createHash('sha256').update('smoke_http\nhttps://mcp.example.test/mcp').digest('hex');
  const file = path.join(userDataRoot, 'credentials', identity + '.json');
  const run = (action) => window.webContents.executeJavaScript(
    `(${inspectMcpBearerControls.toString()})(${JSON.stringify(action)}, ${JSON.stringify(messages)}, ${waitForGuiDomState.toString()})`, true);
  const saved = await run('save');
  let ciphertextNoPlaintext = false;
  let deleteResult = false;
  let deleted = false;
  if (saved) {
    try {
      const contents = await readFile(file, 'utf8');
      ciphertextNoPlaintext = !contents.includes('SYNTHETIC-GUI-BEARER-SECRET') && JSON.parse(contents).identityHash === identity;
    } catch { ciphertextNoPlaintext = false; }
    finally { deleteResult = await run('delete'); }
    try { await access(file); }
    catch (error) { deleted = error?.code === 'ENOENT'; }
  }
  return { passed: saved && ciphertextNoPlaintext && deleteResult && deleted, saved, ciphertextNoPlaintext, deleteResult, deleted };
}
