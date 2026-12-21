import test from 'node:test';

test('引用の選択と挿入は非表示でも検証し、実ポインターは表示側に残す', async () => {
  const [main, shared, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-conversation-quote.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.ok(main.includes('runConversationQuoteSmoke('));
  assert.ok(shared.includes('createConversationQuoteInsertion') && shared.includes('quoteActionDismissed'));
  assert.ok(runner.includes('conversationQuote?.passed'));
});
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [renderer, main, runner, summary, english] = await Promise.all([
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8'),
  readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8'),
  readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'),
]);

test('conversation selection quote is bounded to one message and changes only the composer draft', () => {
  assert.match(renderer, /createConversationQuoteInsertion\(\{\s*excerpt,[\s\S]{0,300}?draftText:\s*pending\?\.action\s*===\s*quoteButton\s*\?\s*pending\.draftText\s*:\s*conversationRequest\.value/u);
  assert.match(renderer, /source\.contains\(selectedNode\)/u);
  assert.match(renderer, /action\.addEventListener\('mousedown',[\s\S]{0,600}?pendingConversationQuoteSelection\s*=\s*\{\s*sourceId:\s*body\.dataset\.quoteSourceId,\s*excerpt:\s*selection\.toString\(\),\s*action,\s*\.\.\.resolveConversationQuoteSelection\(savedComposerQuoteSelection, conversationRequest\.value,/u,
    'Chromiumがmousedownでselectionを解除する前に会話本文とComposer選択範囲を捕捉してください');
  assert.match(renderer, /savedComposerQuoteSelection\s*=\s*\{\s*draftText:\s*conversationRequest\.value,[\s\S]{0,200}?selectionLength:\s*conversationRequest\.selectionEnd\s*-\s*conversationRequest\.selectionStart/u);
  assert.match(renderer, /conversationRequest\.dispatchEvent\(new Event\('input'/u);
  assert.match(renderer, /conversationRequest\.setSelectionRange\(insertion\.caret_index/u);
  assert.match(renderer, /quoteButton\.hidden\s*=\s*true;\s*quoteButton\.disabled\s*=\s*true;\s*selection\?\.removeAllRanges\(\)/u,
    '引用成功後は選択と引用操作を即座に解除すること');
  assert.match(renderer, /data-quote-source-id/u);
  assert.match(renderer, /action\.id\s*=\s*`conversation-quote-\$\{sourceId\}`/u,
    '動的な引用操作にも言語間operation ledgerで照合可能な一意安定IDを割り当ててください');
});

test('visible GUI smoke clicks quote action and reads composer and stored conversation back', async () => {
  const shared = await readFile(new URL('../../src/electron/gui-smoke-conversation-quote.js', import.meta.url), 'utf8');
  assert.match(main, /GUI smoke Conversation quote stage/u);
  assert.match(main, /prepareForInput\(\);[\s\S]{0,500}?runConversationQuoteSmoke\(/u,
    '引用範囲を選択する前に表示ウィンドウを準備すること');
  assert.match(shared, /GUI smoke Conversation quote target/u,
    '会話引用操作の実画面失敗では座標と要素分類を記録してください');
  assert.match(main, /waitForEvent\('down'\)/u);
  assert.match(main, /waitForEvent\('up'\)/u);
  assert.match(main, /sendInputEvent\(\{ type: 'mouseUp', button: 'left', \.\.\.rect, clickCount: 1 \}\)/u);
  assert.match(main, /sendInputEvent\(\{ type: 'mouseDown', button: 'left', \.\.\.rect, clickCount: 1 \}\)/u,
    'Electronへの入力にクリック回数を指定すること');
  assert.match(shared, /targetHit:\s*Boolean\(action\s*&&\s*\(action\s*===\s*hit\s*\|\|\s*action\.contains\(hit\)\)\)/u);
  assert.match(shared, /hitTag: hit\?\.tagName\?\.toLowerCase\(\) \?\? null/u,
    '物理入力の座標ずれは画面要素の安全な分類で診断してください');
  assert.match(main, /conversationQuotePassed,\s*conversationQuoteDetails:\s*conversationQuoteResult/u);
  assert.match(shared, /quoteErrorNotShown:[\s\S]{0,300}?Could not quote the selection\. Select up to 1,500 characters/u);
  assert.equal(JSON.parse(english)['選択箇所を引用できません。1500文字以内の会話本文を選択してください。'],
    'Could not quote the selection. Select up to 1,500 characters from a conversation message.');
  assert.match(runner, /summary\.conversationQuoteInsertion\s*!==\s*true/u);
  assert.match(summary, /conversationQuoteInsertion:\s*result\.conversationQuotePassed\s*===\s*true/u);
});
