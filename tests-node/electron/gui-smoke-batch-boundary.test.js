import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectConversationPaging } from '../../src/electron/gui-smoke-conversation-checks.js';

test('非表示GUIは配置検証後に同じ描画呼出しでaccordionを検査する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const projectLayoutAndAccordion =');
  assert.ok(start >= 0);
  const batch = main.slice(start, main.indexOf('result.projectDuplicateRejected =', start));
  assert.match(batch, /assessProjectLabelLayout\.toString\(\)/u);
  assert.ok(batch.indexOf('if (!assessLayout(') >= 0
    && batch.indexOf('projectAccordion: inspectAccordion()') > batch.indexOf('if (!assessLayout('));
});

test('GUIページング検証は最初の表示と追加取得を保つ最小境界を使用する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.equal((main.match(/length: 101 \}, \(_, index\) => \(\{ entry_id: randomUUID\(\), kind: 'user_query', body:/gu) ?? []).length, 2);
  assert.match(inspectConversationPaging.toString(), /list\.children\.length !== 101/u);
});
