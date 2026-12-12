import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const htmlPath = new URL('../../src/electron/index.html', import.meta.url);
const stylesPath = new URL('../../src/electron/styles.css', import.meta.url);

test('セッション検索構文は検索入力欄のhover/focus tooltipで参照できる', async () => {
  const html = await readFile(htmlPath, 'utf8');
  const styles = await readFile(stylesPath, 'utf8');
  const tooltipLayer = await readFile(new URL('../../src/electron/tooltip-layer.js', import.meta.url), 'utf8');
  const input = html.match(/<input\b(?=[^>]*\bid="project-session-search")[^>]*>/u)?.[0];
  assert.ok(input, '検索入力が見つかること');
  assert.match(input, /\baria-label="セッションを検索"/u);
  assert.doesNotMatch(input, /\baria-describedby=/u);
  assert.doesNotMatch(input, /\btitle=/u);
  const placeholder = input.match(/\bplaceholder="([^"]+)"/u)?.[1] ?? '';
  assert.match(placeholder, /セッション名|本文/u, 'placeholderは基本的な検索対象を先に示してください');
  assert.doesNotMatch(placeholder, /OR|tag:|project:|pinned:|archived:|case:/u,
    '折りたたまれた検索演算子をplaceholderへ出さないでください');
  assert.doesNotMatch(html, /<label[^>]*>セッションを検索<\/label>|語句を入力してセッションを検索します/u);
  assert.match(input, /data-tooltip="語句はすべて一致します。ORで代替語/u,
    '検索構文を検索入力欄の自前tooltipに設定してください');
  assert.doesNotMatch(html, /session-search-syntax-trigger|session-search-syntax-help/u,
    '検索入力欄の横に説明用アイコンや別個のtooltipを置かないでください');
  assert.match(html, /<div id="tooltip-layer"/u, '最上位のツールチップレイヤーを用意してください');
  assert.match(styles, /#tooltip-layer\s*\{[^}]*position:\s*fixed;[^}]*z-index:\s*10000/su);
  assert.match(tooltipLayer, /layer\.append\(sharedTooltip\)/u, 'tooltipをスクロール領域の外へ移してください');
  assert.match(tooltipLayer, /const gap = 10/u, 'tooltipを対象から10 DIP離してください');
  for (const syntax of ['OR', 'tag:', 'project:', 'pinned:', 'archived:', 'case:']) assert.ok(input.includes(syntax), syntax);
  assert.match(tooltipLayer, /\[data-tooltip\]/u, 'data-tooltipを共有tooltip層で処理してください');
});
