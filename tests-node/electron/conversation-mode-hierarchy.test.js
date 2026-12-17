import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const smoke = await readFile(new URL('../../src/electron/gui-smoke-temporary-chat.js', import.meta.url), 'utf8');

test('常用の一時チャットは直接、補助的なサイドチャットは閉じたDisclosureから開く', () => {
  const header = html.match(/<div class="conversation-header-actions">([\s\S]*?)<\/div>/u)?.[1] ?? '';
  assert.ok(header.includes('id="temporary-chat-open"'), '一時チャットの直接アクセスを保ってください');
  assert.doesNotMatch(header, /id="side-chat-open"/u, '補助チャットを通常ヘッダー操作から分離してください');
  const disclosure = html.match(/<details id="side-chat-details"[^>]*>([\s\S]*?)<\/details>/u)?.[1] ?? '';
  assert.match(html, /<details id="side-chat-details" class="composer-secondary-tools ui-disclosure">\s*<summary class="ui-disclosure-trigger">追加の会話<\/summary>/u);
  assert.ok(disclosure.includes('id="side-chat-open"'));
  assert.doesNotMatch(html.match(/<details id="side-chat-details"[^>]*>/u)?.[0] ?? '', /\bopen(?:\s|>)/u);
  const operation = smoke.slice(smoke.indexOf("const sideButton = document.querySelector('#side-chat-open')"),
    smoke.indexOf('const sideOpenDeadline', smoke.indexOf("const sideButton = document.querySelector('#side-chat-open')")));
  assert.match(operation, /side-chat-details[\s\S]*querySelector\(':scope > summary'\)\?\.click\(\)[\s\S]*sideButton\.click\(\)/u,
    'GUI smokeでDisclosureを実操作してからside chatを開始してください');
});
