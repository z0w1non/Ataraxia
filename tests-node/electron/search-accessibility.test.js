import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const htmlPath = new URL('../../src/electron/index.html', import.meta.url);
const stylesPath = new URL('../../src/electron/styles.css', import.meta.url);

test('プロジェクトパネルは透過で中間の領域を持たず、検索結果を上から配置する', async () => {
  const [html, styles, smoke] = await Promise.all([readFile(htmlPath, 'utf8'), readFile(stylesPath, 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-project-search-spacing.js', import.meta.url), 'utf8')]);
  const panel = html.match(/<nav id="project-panel"[^>]*>([\s\S]*?)<\/nav>/u)?.[1] ?? '';
  assert.doesNotMatch(panel, /<section\b|class="project-search-results"/u);
  const search = panel.indexOf('id="project-session-search"');
  const list = panel.indexOf('id="project-list"');
  const status = panel.indexOf('id="project-session-search-status"');
  const recent = panel.indexOf('id="recent-sessions-details"');
  assert.ok(search >= 0 && list > search && status > list && recent > status);
  const surface = styles.match(/^#project-panel\s*\{([^}]*background:[^}]*)\}/mu)?.[1] ?? '';
  assert.match(surface, /background:\s*transparent/u);
  assert.match(surface, /border:\s*0/u);
  assert.match(surface, /border-radius:\s*unset/u);
  assert.match(styles, /#project-list:not\(:has\(> li:not\(\[hidden\]\)\)\)\s*\{[^}]*display:\s*none/u);
  assert.match(styles, /#project-session-search-status:empty\s*\{[^}]*display:\s*none/u);
  assert.match(styles, /#project-session-search-status:not\(:empty\)\s*\{[^}]*margin-block-start:\s*0\.125rem/u);
  assert.match(smoke, /input\.closest\('#project-panel'\)/u);
  assert.match(smoke, /panelTrailingGap/u);
});

test('プロジェクト検索の配置検査は非表示経路で実行する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const shared = await readFile(new URL('../../src/electron/gui-smoke-project-search-spacing.js', import.meta.url), 'utf8');
  assert.match(main, /await inspectProjectSearchSpacing\(mainWindow\)/u);
  assert.equal((main.match(/await inspectProjectSearchSpacing\(mainWindow\)/gu) ?? []).length, 1);
  assert.match(main, /if \(resolveGuiSmokePresentation\(process\.argv\) === 'hidden-smoke'\) \{[\s\S]*?await inspectProjectSearchSpacing\(mainWindow\)/u);
  assert.match(shared, /matchingProjectSearchSpacing\.gap > 1/u);
  assert.match(shared, /emptyProjectSearchSpacing\.recentHidden/u);
  assert.match(shared, /projectSearchSpacing\.alternate/u);
});

test('検索直下のプロジェクト行は高さを分配せず上から詰める', async () => {
  const styles = await readFile(stylesPath, 'utf8');
  const row = styles.match(/#project-list > li\s*\{([^}]*)\}/u)?.[1] ?? '';
  for (const pattern of [/display:\s*grid/u, /grid-template-columns:\s*minmax\(0, 1fr\)/u,
    /align-content:\s*start/u, /margin:\s*0/u, /padding:\s*0/u]) assert.match(row, pattern);
});

test('検索結果が空のとき最近のセッションの空見出しを残さない', async () => {
  const styles = await readFile(stylesPath, 'utf8');
  assert.match(styles, /#recent-sessions-details:not\(:has\(#recent-session-list > li:not\(\[hidden\]\)\)\):has\(#recent-session-status:empty\)\s*\{[^}]*display:\s*none/u);
  assert.match(styles, /#project-list:not\(:has\(> li:not\(\[hidden\]\)\)\) \+ #project-session-search-status \+ #recent-sessions-details\s*\{[^}]*margin-block-start:\s*0\.125rem/u);
});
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
  assert.match(input, /data-tooltip='複数の語はすべて一致します。候補のいずれかを検索するには OR/u,
    '検索構文を検索入力欄の自前tooltipに設定してください');
  assert.doesNotMatch(html, /session-search-syntax-trigger|session-search-syntax-help/u,
    '検索入力欄の横に説明用アイコンや別個のtooltipを置かないでください');
  assert.match(html, /<div id="tooltip-layer"/u, '最上位のツールチップレイヤーを用意してください');
  assert.match(styles, /#tooltip-layer\s*\{[^}]*position:\s*fixed;[^}]*z-index:\s*10000/su);
  assert.match(tooltipLayer, /layer\.append\(sharedTooltip\)/u, 'tooltipをスクロール領域の外へ移してください');
  assert.match(tooltipLayer, /resolveTooltipPlacement/u, '共有の配置判定を使用してください');
  for (const syntax of ['OR', 'tag:', 'project:', 'pinned:', 'archived:', 'case:']) assert.ok(input.includes(syntax), syntax);
  assert.match(tooltipLayer, /\[data-tooltip\]/u, 'data-tooltipを共有tooltip層で処理してください');
});
