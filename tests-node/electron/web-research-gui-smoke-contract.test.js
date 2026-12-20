import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createGuiSmokeWebSearchFetch } from '../../src/electron/gui-smoke-web-research.js';

test('合成Web検索は次の要求まで古い応答を保留して解放する', async () => {
  const fetch = createGuiSmokeWebSearchFetch();
  let delivered = false;
  const old = fetch('https://search.example.test/?q=Synthetic%20delayed%20GUI%20query').then((response) => {
    delivered = true;
    return response;
  });
  await Promise.resolve();
  assert.equal(delivered, false);
  const current = await fetch('https://search.example.test/?q=Synthetic%20GUI%20query');
  assert.match(await (await old).text(), /遅延した古い検索結果/u);
  assert.match(await current.text(), /合成Web記事/u);
});

test('Web検索GUI smokeは実際のARIA statusを読み取り、存在しないstatus IDを参照しない', async () => {
  const [main, html, styles] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
  ]);
  assert.match(html, /id="web-research-status"/u);
  assert.doesNotMatch(html, /id="web-search-status"|id="web-page-status"/u);
  const webSmoke = await readFile(new URL('../../src/electron/gui-smoke-web-research.js', import.meta.url), 'utf8');
  assert.match(main, /inspectWebResearch\.toString\(\)/u);
  assert.match(webSmoke, /#web-research-status/u);
  assert.doesNotMatch(webSmoke, /#web-search-status|#web-page-status/u);
  assert.match(webSmoke, /const open = document\.querySelector\('#web-search-open'\); open\.click\(\);[\s\S]*?const waitForSearchReady[\s\S]*?dialog\.open && !document\.querySelector\('#web-search-query'\)\?\.disabled[\s\S]*?await waitForSearchReady\(\)/u,
    '設定の非同期読込が終わり検索dialogが開いてから入力・送信してください');
  assert.match(webSmoke, /Synthetic delayed GUI query[\s\S]*?searchButton\.click\(\)[\s\S]*?web-search-close[\s\S]*?retryEnabledAfterCancel\s*=\s*!searchButton\.disabled[\s\S]*?staleSearchResultSuppressed/u,
    '可視smokeで検索中に閉じて再表示し、再試行と古い応答破棄を確認してください');
  assert.match(main, /webResearchClosedSearchCanRetry:\s*webResearchGuiResult\.closedSearchCanRetry\s*===\s*true/u,
    '閉鎖中検索の再試行失敗をElectron GUI smokeの受入れgateへ含めてください');
  assert.match(styles, /#web-search-results\s*\{[^}]*display:\s*grid;[^}]*gap:\s*0\.5rem;/u,
    '検索結果を一定間隔のGrid領域へ並べてください');
  assert.match(styles, /#web-search-results label\.ui-label\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*1\.25rem minmax\(0, 1fr\);[^}]*min-height:\s*44px;/u,
    '検索結果のラベルを折返し可能な44 CSS px以上のクリック領域にしてください');
});
