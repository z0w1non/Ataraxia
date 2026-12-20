import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const htmlPath = new URL('../../src/electron/index.html', import.meta.url);
const stylesPath = new URL('../../src/electron/styles.css', import.meta.url);

test('検索結果が空のときパネル末尾の余白を制限して描画を検証する', async () => {
  const styles = await readFile(stylesPath, 'utf8');
  const main = await readFile(new URL('../../src/electron/gui-smoke-project-search-spacing.js', import.meta.url), 'utf8');
  const sidebarSection = styles.match(/#project-sidebar > section\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(sidebarSection, /padding-block-end:\s*0\.5rem\s*;/u);
  assert.match(main, /panelTrailingGap:\s*section\.getBoundingClientRect\(\)\.bottom - lastVisible\.getBoundingClientRect\(\)\.bottom/u);
  assert.match(main, /toastInViewport/u);
  assert.match(main, /emptyProjectSearchSpacing\.panelTrailingGap > emptyProjectSearchSpacing\.trailingLimit/u);
});

test('プロジェクト検索の配置検査は非表示経路で実行して表示スモークの重複を避ける', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const shared = await readFile(new URL('../../src/electron/gui-smoke-project-search-spacing.js', import.meta.url), 'utf8');
  assert.match(main, /await inspectProjectSearchSpacing\(mainWindow\)/u);
  assert.equal((main.match(/await inspectProjectSearchSpacing\(mainWindow\)/gu) ?? []).length, 1);
  assert.match(main, /if \(resolveGuiSmokePresentation\(process\.argv\) === 'hidden-smoke'\) \{[\s\S]*?await inspectProjectSearchSpacing\(mainWindow\)/u);
  assert.match(shared, /matchingProjectSearchSpacing\.gap > 1/u);
  assert.match(shared, /emptyProjectSearchSpacing\.recentHidden/u);
  assert.match(shared, /projectSearchSpacing\.alternate/u);
});

test('検索直下に空のセッション領域や一覧の上余白を残さない', async () => {
  const styles = await readFile(stylesPath, 'utf8');
  const listSpacing = styles.match(/^#project-list\s*\{([^}]*)\}/mu)?.[1] ?? '';
  const emptySessions = styles.match(/\.project-sessions:not\(:has\(> ul > li:not\(\[hidden\]\)\)\)\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(listSpacing, /margin:\s*0\s*;/u);
  assert.doesNotMatch(styles, /\.project-search-results > #project-list[^{}]*\{[^}]*margin/u);
  assert.match(emptySessions, /display:\s*none\s*;/u);
});

test('検索結果がある場合は検索欄の直後にプロジェクト一覧を配置する', async () => {
  const html = await readFile(htmlPath, 'utf8');
  const region = html.match(/<div class="project-search-results">([\s\S]*?)<\/div>\s*<details id="recent-sessions-details"/u)?.[1] ?? '';
  const search = region.indexOf('id="project-session-search"');
  const list = region.indexOf('id="project-list"');
  const status = region.indexOf('id="project-session-search-status"');
  assert.ok(search >= 0 && list > search && status > list,
    '件数表示が検索欄と結果一覧の間に行を確保しないこと');
});

test('検索直下のプロジェクト行は折り返し配置で高さを分配せず上から詰める', async () => {
  const styles = await readFile(stylesPath, 'utf8');
  const row = styles.match(/#project-list > li\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(row, /display:\s*grid\s*;/u);
  assert.match(row, /grid-template-columns:\s*minmax\(0, 1fr\)\s*;/u);
  assert.match(row, /align-content:\s*start\s*;/u);
  assert.match(row, /margin:\s*0\s*;/u);
  assert.match(row, /padding:\s*0\s*;/u);
});

test('検索結果が空のとき最近のセッションの空見出しや余白を残さない', async () => {
  const styles = await readFile(stylesPath, 'utf8');
  const compact = styles.match(/\.project-search-results:not\(:has\(> #project-list > li:not\(\[hidden\]\)\)\) \+ #recent-sessions-details\s*\{([^}]*)\}/u)?.[1] ?? '';
  const empty = styles.match(/#recent-sessions-details:not\(:has\(#recent-session-list > li:not\(\[hidden\]\)\)\):has\(#recent-session-status:empty\)\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(compact, /margin-block-start:\s*0\.125rem\s*;/u);
  assert.match(empty, /display:\s*none\s*;/u);
});

test('検索欄の下は表示中の状態と一覧だけに間隔を設ける', async () => {
  const styles = await readFile(stylesPath, 'utf8');
  const region = styles.match(/\.project-search-results\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(region, /display:\s*grid\s*;/u);
  assert.match(region, /align-content:\s*start\s*;/u);
  assert.match(region, /gap:\s*0\s*;/u);
  assert.match(styles, /\.project-search-results > #project-session-search-status:not\(:empty\)\s*\{[^}]*margin-block-start:\s*0\.125rem\s*;/u);
});

test('検索結果領域は表示する行だけで高さを決め、空の一覧の間隔を予約しない', async () => {
  const styles = await readFile(stylesPath, 'utf8');
  const region = styles.match(/\.project-search-results\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(region, /display:\s*grid\s*;/u);
  assert.match(region, /align-content:\s*start\s*;/u);
  assert.match(styles, /#project-list:not\(:has\(> li:not\(\[hidden\]\)\)\)\s*\{[^}]*display:\s*none\s*;/u);
});

test('プロジェクト検索と一覧は内容に応じた高さの共有領域に配置する', async () => {
  const [html, styles] = await Promise.all([readFile(htmlPath, 'utf8'), readFile(stylesPath, 'utf8')]);
  const region = html.match(/<div class="project-search-results">([\s\S]*?)<\/div>\s*<details id="recent-sessions-details"/u)?.[1];
  assert.ok(region, '検索入力、状態、一覧を同じ領域に配置する');
  assert.match(region, /class="search-input project-session-search-input"[\s\S]*id="project-list"[\s\S]*id="project-session-search-status"/u);
  const rule = styles.match(/\.project-search-results\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(rule, /display:\s*grid\s*;/u);
  assert.match(rule, /grid-template-columns:\s*minmax\(0, 1fr\)\s*;/u);
  assert.match(rule, /gap:\s*0\s*;/u);
  const listRule = styles.match(/#project-list\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(listRule, /margin:\s*0\s*;/u);
  assert.doesNotMatch(styles, /#project-list:not\(:empty\)\s*\{/u);
});

test('検索結果がないときに空の状態表示や一覧の上余白を予約しない', async () => {
  const styles = await readFile(stylesPath, 'utf8');
  const emptyStatus = styles.match(/#project-session-search-status:empty\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(emptyStatus, /display:\s*none\s*;/u);
  const list = styles.match(/#project-list\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(list, /margin:\s*0\s*;/u);
  const region = styles.match(/\.project-search-results\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(region, /gap:\s*0\s*;/u);
  assert.doesNotMatch(styles, /#project-list:not\(:empty\)\s*\{/u);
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
  assert.match(input, /data-tooltip='複数の語はすべて一致します。ORで候補を分け/u,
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
