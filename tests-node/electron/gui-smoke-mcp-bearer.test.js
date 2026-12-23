import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { createMcpBearerSmokeMessages, inspectMcpBearerControls, inspectMcpBearerPersistence } from '../../src/electron/gui-smoke-mcp-bearer.js';

test('MCP認証情報の保存と削除は表示版と非表示版で共有し暗号化も確認する', async () => {
  assert.equal(typeof inspectMcpBearerControls, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.equal(typeof inspectMcpBearerPersistence, 'function');
  assert.ok([...main.matchAll(/inspectMcpBearerPersistence\(mainWindow, userDataRoot, bearerMessages\)/gu)].length >= 2);
  assert.match(main, /!result\.mcpBearer\?\.passed/u);
  assert.match(main, /result\.mcpBearer\.ciphertextNoPlaintext/u);
});

test('認証状態の期待値は両言語の翻訳定義を使い欠落を拒否する', async () => {
  const translations = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));
  const ja = createMcpBearerSmokeMessages('ja', {});
  const en = createMcpBearerSmokeMessages('en', translations);
  assert.equal(en.saved, translations[ja.saved]);
  assert.equal(en.deleted, translations[ja.deleted]);
  assert.notEqual(en.saved, ja.saved);
  assert.throws(() => createMcpBearerSmokeMessages('en', {}));
});

test('認証情報の平文保存を拒否し検査後に合成ファイルを削除する', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ataraxia-bearer-test-'));
  const identity = createHash('sha256').update('smoke_http\nhttps://mcp.example.test/mcp').digest('hex');
  const file = path.join(root, 'credentials', identity + '.json');
  try {
    for (const plaintext of [false, true]) {
      const window = { webContents: { executeJavaScript: async (script) => {
        if (script.includes(')("save", ')) {
          await mkdir(path.dirname(file), { recursive: true });
          await writeFile(file, JSON.stringify({ identityHash: identity,
            encrypted: plaintext ? 'SYNTHETIC-GUI-BEARER-SECRET' : 'ciphertext' }));
          return true;
        }
        await rm(file);
        return true;
      } } };
      const result = await inspectMcpBearerPersistence(window, root, createMcpBearerSmokeMessages('ja', {}));
      assert.equal(result.passed, !plaintext);
      assert.equal(result.ciphertextNoPlaintext, !plaintext);
      assert.equal(result.deleted, true);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});
