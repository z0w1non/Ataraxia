import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { validateDocumentStructure, validateDocumentLinks } from '../../scripts/document-contract-validation.js';

test('資料リンクは見出し、相対パス、コード例を区別する', async () => {
  const documents = new Map([
    ['docs/a.md', '[正常](b.md#section)\n[欠落](missing.md)\n[見出し](b.md#absent)\n~~~\n[例](none.md)\n~~~'],
    ['docs/b.md', '# Section\n<a id="manual"></a>\n[自身](#manual)'],
  ]);
  const issues = await validateDocumentLinks(documents, target => documents.has(target));
  assert.deepEqual(issues.map(({ line, reason }) => [line, reason]), [
    [2, 'リンク先が存在しない'], [3, '見出しが存在しない'],
  ]);
});

test('資料の構文検査は破損箇所と正常なコード例を区別する', () => {
  const inspect = source => validateDocumentStructure(Buffer.from(source), '合成.md');
  assert.deepEqual(inspect('| A | B |\n| --- | --- |\n| `a|b` | c\\|d |\n~~~text\n| --- |\n~~~'), []);
  assert.equal(validateDocumentStructure(Buffer.from([0xff]), '合成.md')[0].reason, 'UTF-8 が不正');
  for (const [source, reason, line] of [
    ['a\ufffd', '不正な制御文字または置換文字', 1],
    ['```js\nx', 'コードブロックが閉じていない', 1],
    ['```json\n{bad}\n```', 'JSON コードブロックが不正', 1],
    ['| A | B |\n| --- | --- |\n| a |', '表の列数が不一致', 3],
    ['| A | B |\n| --- |', '表の見出しと区切りの列数が不一致', 2],
  ]) assert.ok(inspect(source).some(issue => issue.reason === reason && issue.line === line), source);
});

test('管理資料の UTF-8、コードブロック、表と JSON 例を検査する', async () => {
  const root = new URL('../../', import.meta.url);
  const files = ['AGENTS.md', 'README.md', 'tests/README.md', 'tests-node/EVIDENCE_RETENTION.md'];
  async function collect(directory) {
    for (const entry of await readdir(new URL(directory + '/', root), { withFileTypes: true })) {
      const file = directory + '/' + entry.name;
      if (entry.isDirectory()) await collect(file);
      else if (entry.isFile() && file.endsWith('.md')) files.push(file);
    }
  }
  await collect('docs');
  await collect('.agents/skills');
  const issues = [];
  for (const file of files) issues.push(...validateDocumentStructure(await readFile(new URL(file, root)), file));
  assert.deepEqual(issues, []);
});
