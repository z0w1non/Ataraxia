import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const htmlPath = new URL('../../src/electron/index.html', import.meta.url);

test('セッション検索は短い説明を常時関連付け、詳細構文を折りたたみで開ける', async () => {
  const html = await readFile(htmlPath, 'utf8');
  const input = html.match(/<input\b(?=[^>]*\bid="project-session-search")[^>]*>/u)?.[0];
  assert.ok(input, '検索入力が見つかること');
  assert.match(input, /\baria-describedby="project-session-search-help"/u);
  assert.doesNotMatch(input, /\btitle=/u);
  const placeholder = input.match(/\bplaceholder="([^"]+)"/u)?.[1] ?? '';
  assert.match(placeholder, /セッション名|本文/u, 'placeholderは基本的な検索対象を先に示してください');
  assert.doesNotMatch(placeholder, /OR|tag:|project:|pinned:|archived:|case:/u,
    '折りたたまれた検索演算子をplaceholderへ出さないでください');
  const help = html.match(/<p\b(?=[^>]*\bid="project-session-search-help")[^>]*>([\s\S]*?)<\/p>/u);
  assert.ok(help, '関連付けられた可視説明が存在すること');
  assert.match(help[1], /セッション/u);
  assert.doesNotMatch(help[1], /OR|tag:|case:/u, '常時見える説明を短く保ってください');
  const details = html.match(/<details id="session-search-syntax-details"[^>]*>([\s\S]*?)<\/details>/u);
  assert.ok(details, '詳細な検索構文のDisclosureが存在すること');
  assert.doesNotMatch(html.match(/<details id="session-search-syntax-details"[^>]*>/u)?.[0] ?? '', /\bopen(?:\s|>)/u,
    '詳細構文を初期状態で閉じてください');
  for (const syntax of ['OR', 'tag:', 'project:', 'pinned:', 'archived:', 'case:']) assert.ok(details[1].includes(syntax), syntax);
  assert.ok(details[1].includes('id="project-session-search-syntax-help"'));
});
