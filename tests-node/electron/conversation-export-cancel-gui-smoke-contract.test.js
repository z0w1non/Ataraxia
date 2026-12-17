import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('GUI smokeはSession行から保存取消を実行し、取消statusと対象内容の保持を検証する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const operation = await readFile(new URL('../../src/electron/gui-smoke-conversation-export.js', import.meta.url), 'utf8');
  assert.ok(/const cancelled\s*=\s*format\s*===\s*'markdown'[\s\S]{0,180}process\.argv\.includes\('--ataraxia-locale-smoke'\)/u.test(source)
    && /if\s*\(cancelled\)\s*\{[\s\S]{0,350}return null;/u.test(source),
    '合成GUI smokeでは指定形式の保存先選択を取消状態にしてください');
  assert.ok(/data-export-format="markdown"\]\[data-export-action="save"\]/u.test(operation)
    && /conversationExportSaveCancelled/u.test(operation),
  'Session行のファイル保存操作から取消statusへ至る経路を検査してください');
  assert.ok(/conversationResult\.conversationExportSaveCancelled\s*=\s*conversationResult\.conversationExportSaveCancelled\s*&&\s*conversationResult\.conversationExportCancelPreserved/u.test(source)
    && /smokeExportCancellationPreservedTarget\(\)/u.test(source),
    '取消前後で対象ファイルが同じ内容のまま保たれることを確認してください');
});
