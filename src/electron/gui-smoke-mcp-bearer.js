import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

export async function inspectMcpBearerControls(action) {
  const input = document.querySelector('#mcp-bearer-token');
  const save = document.querySelector('#mcp-bearer-save');
  const remove = document.querySelector('#mcp-bearer-delete');
  const status = document.querySelector('#mcp-bearer-status');
  if (!input || !save || !remove || !status) return false;
  const waitFor = async (predicate) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (predicate()) return true;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return false;
  };
  if (action === 'save') {
    if (!await waitFor(() => !save.disabled)) return false;
    input.value = 'SYNTHETIC-GUI-BEARER-SECRET';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    save.click();
    return await waitFor(() => status.textContent.includes('保存済みです') && input.value === '' && !remove.disabled);
  }
  if (action === 'delete') {
    if (remove.disabled) return false;
    remove.click();
    return await waitFor(() => status.textContent.includes('未登録です'));
  }
  return false;
}

export async function inspectMcpBearerPersistence(window, userDataRoot) {
  const identity = createHash('sha256').update('smoke_http\nhttps://mcp.example.test/mcp').digest('hex');
  const file = path.join(userDataRoot, 'credentials', identity + '.json');
  const run = (action) => window.webContents.executeJavaScript(
    `(${inspectMcpBearerControls.toString()})(${JSON.stringify(action)})`, true);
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
