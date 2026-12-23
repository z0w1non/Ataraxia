import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const smoke = await readFile(new URL('../../src/electron/gui-smoke-temporary-chat.js', import.meta.url), 'utf8');

test('参考情報の操作はファイル添付と同じ補助操作群に配置する', () => {
  const tools = html.match(/<div id="conversation-composer-tools"[\s\S]*?<\/div>/u)?.[0] ?? '';
  for (const id of ['conversation-attachment-pick', 'web-search-open', 'personal-memory-insert']) {
    assert.ok(tools.includes(`id="${id}"`), `補助操作群に必要です: ${id}`);
    assert.match(tools, new RegExp(`id="${id}"[^>]*aria-label=`));
  }
  const ordered = ['conversation-attachment-pick', 'media-tools-open', 'web-search-open', 'personal-memory-insert']
    .map((id) => tools.indexOf(`id="${id}"`));
  assert.ok(ordered.every((position, index) => position >= 0 && (index === 0 || position > ordered[index - 1])),
    '主要な入力操作から補助操作へDOM順を揃える');
  assert.doesNotMatch(tools, /<fieldset|<legend/u);
  assert.ok(html.indexOf('id="workspace-reference-tools"') > html.indexOf(tools));
});

test('一時チャット操作はパネル幅を使い枠線を持たない', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const rule = css.match(/#temporary-chat-open\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(rule, /width:\s*100%/u);
  assert.match(rule, /border:\s*0/u);
  assert.match(rule, /box-shadow:\s*none/u);
});

test('一時チャットは最近のセッションの下、サイドチャットは対象セッションのメニューから開く', async () => {
  const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.ok(html.indexOf('id="temporary-chat-open"') > html.indexOf('id="recent-sessions-details"'));
  assert.ok(html.indexOf('id="temporary-chat-open"') < html.indexOf('id="conversation-panel"'));
  assert.match(html, /id="temporary-chat-open"[^>]*>一時チャットを開く/u);
  assert.doesNotMatch(html, /id="side-chat-open"/u);
  assert.match(renderer, /conversation: \[action\('side-chat', 'side-chat'/u);
  assert.match(renderer, /openTemporaryChat\('side', createTemporaryChatStateFromConversation\(await window\.ataraxia\.conversation\.get\(projectName, session\.id\)\), trigger\)/u);
});
