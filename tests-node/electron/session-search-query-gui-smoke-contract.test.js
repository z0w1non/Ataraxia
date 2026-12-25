import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('可視GUI smokeは説明文にある検索構文を実入力し対象Sessionの表示を検査する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const source = await readFile(new URL('../../src/electron/gui-smoke-session-search.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectSessionSearchSyntax\.toString\(\)/gu) ?? []).length >= 2);
  const tooltipProbe = await readFile(new URL('../../src/electron/gui-smoke-tooltip.js', import.meta.url), 'utf8');
  const resultSummary = await readFile(new URL('../../tests-node/electron/gui-smoke-report.js', import.meta.url), 'utf8');
  const requiredCases = ['phrase', 'or', 'wildcard', 'case-prefix', 'case-mismatch', 'project-filter',
    'tag-filter', 'combined-filters', 'pinned-filter', 'archived-filter', 'tag-none', 'invalid-filter',
    'status-unread-date', 'unread-mismatch'];
  const caseBlock = source.match(/const sessionSearchTestCases\s*=\s*\[([\s\S]*?)\n\s*\];/u)?.[1] ?? '';
  for (const name of requiredCases) assert.ok(caseBlock.includes(`'${name}'`), `可視検索ケースが不足しています: ${name}`);
  assert.match(source, /search\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  assert.match(source, /sessionSearchSyntaxPassed\s*=[\s\S]{0,180}sessionSearchSyntaxResults\.every\(/u);
  assert.ok(source.includes("button.dataset.sessionId === sessionId"),
    '検索検証対象は任意の先頭Sessionではなく、会話本文を作成したSessionにしてください');
  const currentTargetStart = source.indexOf("const currentSearchTarget = [...document.querySelectorAll('#project-list [data-session-select]')]");
  const currentTargetEnd = source.indexOf('const targetVisible = Boolean(currentSearchTarget', currentTargetStart);
  assert.ok(currentTargetStart >= 0 && currentTargetEnd > currentTargetStart,
    '各検索後に再描画されたDOMから対象Sessionを引き直し、detached rowを表示中と誤判定しないでください');
  assert.match(resultSummary, /sessionSearchSyntax/u, 'smoke診断へ構文別の期待値と実結果を残してください');
  assert.match(source, /aria-busy'\)\s*===\s*'true'/u,
    '検索直後に両結果一覧のbusy状態を可視smokeで確認してください');
  assert.match(source, /aria-busy'\)\s*===\s*'false'/u,
    '検索完了後に両結果一覧のbusy解除を可視smokeで確認してください');
  assert.match(main, /sessionSearchHelpLayout/u,
    '狭幅WindowのSession検索ヘルプ実配置をElectron DOMから計測してください');
  assert.match(main, /sessionSearchSyntaxLayout[\s\S]{0,600}tooltipAvailable/u,
    '検索入力に構文tooltipが提供されていることを測定してください');
  assert.match(main, /inspectSessionSearchTooltip\.toString\(\)/u);
  assert.match(tooltipProbe, /trigger\.dispatchEvent\(new PointerEvent\('pointerover'[\s\S]{0,700}shared-tooltip/u,
    '削除済みのヘルプDisclosureではなく、検索入力から共有tooltipを表示してください');
  assert.match(main, /searchSyntaxTooltipText[\s\S]{0,260}localizedSmokeText\.searchSyntax/u,
    '英語locale smokeで検索構文Tooltipの翻訳本文を実際に検査してください');
  assert.match(tooltipProbe, /text\s*===\s*locale\.targetLocale\.gui_search_syntax/u,
    '英語の構文説明は全文をlocale正本と照合してください');
  assert.match(main, /searchSyntaxTooltipRestored/u, 'ポインター退出後の非表示を確認してください');
  assert.match(main, /sessionSearchTooltipMatchesLocale/u, '通常画面でも検索Tooltipの実表示を検証してください');
  assert.doesNotMatch(source, /document\.querySelector\('#session-search-syntax-trigger'\)/u,
    '廃止済みの検索構文triggerをsmokeで参照しないでください');
  assert.match(main, /createRange\(\)[\s\S]{0,400}getClientRects\(\)/u,
    '検索ヘルプの描画行数をtext Rangeの実矩形から数えてください');
});

test('検索とプロンプト部品の表示・非表示スモークへDOM待機を渡す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  for (const probe of ['inspectSessionSearchSyntax', 'inspectPromptComponentEditor']) {
    const calls = [...main.matchAll(new RegExp('\\$\\{' + probe + '\\.toString\\(\\)\\}\\)\\([^\\n]*?\\$\\{waitForGuiDomState\\.toString\\(\\)\\}', 'gu'))];
    assert.equal(calls.length, 2, `${probe} の表示版と非表示版でDOM待機を渡してください`);
  }
  const search = await readFile(new URL('../../src/electron/gui-smoke-session-search.js', import.meta.url), 'utf8');
  const prompts = await readFile(new URL('../../src/electron/gui-smoke-prompt-components.js', import.meta.url), 'utf8');
  assert.match(search, /await waitForDom\(\(\) => searchLists\.every/u);
  assert.match(prompts, /await waitForDom\(predicate,/u);
  assert.doesNotMatch(search + prompts, /setTimeout\(resolve, (?:20|25)\)/u);
});
