import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectConversationImports, inspectChatGptZipImport } from '../../src/electron/gui-smoke-conversation-import.js';

test('インポート検査は最初のダイアログを注入された状態待機で確認する', async (t) => {
  const previous = globalThis.document;
  t.after(() => { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; });
  const dialog = { open: false };
  const button = { click() {} };
  const row = { dataset: { projectName: 'synthetic' }, querySelector: () => button, querySelectorAll: () => [] };
  globalThis.document = {
    querySelectorAll: () => [row],
    querySelector: () => dialog,
  };
  for (const inspect of [
    (wait) => inspectConversationImports('synthetic', 'original', 'completed', wait),
    (wait) => inspectChatGptZipImport('synthetic', null, 'completed', 'cancelled', wait),
  ]) {
    const stop = new Error('synthetic wait reached');
    await assert.rejects(inspect(async (predicate, options) => {
      assert.equal(predicate(), false);
      assert.equal(options.timeoutMs, 8000);
      dialog.open = true;
      assert.equal(predicate(), true);
      dialog.open = false;
      throw stop;
    }), (error) => error === stop);
  }
});

test('表示版と非表示版は両方のインポート検査に待機関数を渡す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const calls = main.split(/\r?\n/u).filter((line) =>
    /\$\{inspect(?:ConversationImports|ChatGptZipImport)\.toString\(\)\}/u.test(line));
  assert.equal(calls.length, 4);
  for (const line of calls) {
    assert.ok(line.includes('waitForGuiDomState.toString()'), line);
    if (line.includes('inspectConversationImports')) assert.ok(line.includes('waitForGuiSmokeState.toString()'), line);
  }
});
