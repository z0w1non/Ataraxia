import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('可視GUI smokeは説明文にある検索構文を実入力し対象Sessionの表示を検査する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const resultSummary = await readFile(new URL('../../tests-node/electron/gui-smoke-report.js', import.meta.url), 'utf8');
  const requiredCases = ['phrase', 'or', 'wildcard', 'case-prefix', 'case-mismatch', 'project-filter',
    'tag-filter', 'combined-filters', 'pinned-filter', 'archived-filter', 'tag-none', 'invalid-filter'];
  const caseBlock = source.match(/const sessionSearchTestCases\s*=\s*\[([\s\S]*?)\n\s*\];/u)?.[1] ?? '';
  for (const name of requiredCases) assert.ok(caseBlock.includes(`'${name}'`), `可視検索ケースが不足しています: ${name}`);
  assert.match(source, /search\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u);
  assert.match(source, /sessionSearchSyntaxPassed\s*=\s*sessionSearchSyntaxResults\.every\(/u);
  assert.ok(source.includes("button.dataset.sessionId === ${JSON.stringify(sessionResult.sessionId)}"),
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
  assert.match(source, /sessionSearchHelpLayout/u,
    '狭幅WindowのSession検索ヘルプ実配置をElectron DOMから計測してください');
  assert.match(source, /sessionSearchSyntaxLayout[\s\S]{0,600}tooltipAvailable/u,
    '検索入力に構文tooltipが提供されていることを測定してください');
  assert.match(source, /syntaxTrigger\.dispatchEvent\(new PointerEvent\('pointerover'[\s\S]{0,500}shared-tooltip/u,
    '削除済みのヘルプDisclosureではなく、検索入力から共有tooltipを表示してください');
  assert.doesNotMatch(source, /document\.querySelector\('#session-search-syntax-trigger'\)/u,
    '廃止済みの検索構文triggerをsmokeで参照しないでください');
  assert.match(source, /createRange\(\)[\s\S]{0,400}getClientRects\(\)/u,
    '検索ヘルプの描画行数をtext Rangeの実矩形から数えてください');
});
