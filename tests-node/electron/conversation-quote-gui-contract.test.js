import test from 'node:test';

test('会話項目メニューは画面内に配置し閉じるとトップレイヤーから取り除く', async () => {
  const [ui, css] = await Promise.all([
    readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
  ]);
  assert.match(ui, /menu\.setAttribute\('popover', 'manual'\)/u);
  assert.match(ui, /menu\.showPopover\(\);[\s\S]*?resolveContextMenuPosition\(/u);
  assert.match(ui, /menu\.matches\(':popover-open'\)\) menu\.hidePopover\(\)/u);
  assert.match(css, /\.conversation-entry-context-menu\[popover\]:popover-open\s*\{[^}]*position: fixed/u);
});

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
import { wasConversationQuoteClicked } from '../../src/electron/gui-smoke-conversation-quote.js';
import { waitForGuiSmokeState } from '../../src/electron/gui-smoke-state-wait.js';

test('引用操作の完了はクリック通知で確認し購読を解除する', async (t) => {
  const previous = globalThis.document;
  t.after(() => { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; });
  const action = new EventTarget();
  const source = { textContent: 'synthetic', parentElement: { querySelector: () => action } };
  globalThis.document = { querySelector: () => action };
  let subscribed = 0, removed = 0;
  const wait = (read, predicate, options) => {
    assert.equal(options.intervalMs, null);
    return waitForGuiSmokeState(read, predicate, { ...options, subscribe(notify) {
      subscribed++;
      const close = options.subscribe(notify);
      return () => { removed++; close(); };
    } });
  };
  const pending = wasConversationQuoteClicked('synthetic', wait);
  queueMicrotask(() => { action.__ataraxiaSmokeClicked = true; action.dispatchEvent(new Event('click')); });
  assert.equal(await pending, true);
  assert.equal(subscribed, 1);
  assert.equal(removed, 1);
});
import { readFile } from 'node:fs/promises';

test('引用検証は画面言語のエラー文を参照する', async () => {
  const smoke = await readFile(new URL('../../src/electron/gui-smoke-conversation-quote.js', import.meta.url), 'utf8');
  assert.match(smoke, /statusMessage !== quoteErrorMessage/u);
});

const [renderer, main, runner, summary, english] = await Promise.all([
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8'),
  readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8'),
  readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'),
]);

test('conversation selection quote is bounded to one message and changes only the composer draft', async () => {
  const quote = await readFile(new URL('../../src/electron/react-conversation-quote.js', import.meta.url), 'utf8');
  assert.match(renderer, /createConversationQuoteInsertion\(\{\s*excerpt,[\s\S]{0,300}?draftText:\s*pending\?\.action\s*===\s*quoteButton\s*\?\s*pending\.draftText\s*:\s*conversationRequest\.value/u);
  assert.match(renderer, /source && item\.contains\(source\) && quoteAction && !selection\.isCollapsed/u);
  assert.match(renderer, /add\('quote', translate\('適用箇所を引用'\)/u);
  assert.match(renderer, /pendingConversationQuoteSelection = \{ sourceId: source\.dataset\.quoteSourceId, excerpt, action: quoteAction, \.\.\.draft \}/u);
  assert.match(renderer, /quoteAction\.disabled = false;\s*quoteAction\.click\(\)/u);
  assert.match(renderer, /savedComposerQuoteSelection\s*=\s*\{\s*draftText:\s*conversationRequest\.value,[\s\S]{0,200}?selectionLength:\s*conversationRequest\.selectionEnd\s*-\s*conversationRequest\.selectionStart/u);
  assert.match(renderer, /conversationRequest\.dispatchEvent\(new Event\('input'/u);
  assert.match(renderer, /conversationRequest\.setSelectionRange\(insertion\.caret_index/u);
  assert.match(renderer, /quoteButton\.hidden\s*=\s*true;\s*quoteButton\.disabled\s*=\s*true;\s*selection\?\.removeAllRanges\(\)/u,
    '引用成功後は選択と引用操作を即座に解除すること');
  assert.match(renderer, /data-quote-source-id/u);
  assert.match(quote, /id: 'conversation-quote-' \+ quote\.id/u,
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
  assert.match(shared, /quoteErrorNotShown: statusMessage !== quoteErrorMessage/u);
  assert.match(main, /resolveUiTranslationKeys\(interfaceLiteralTranslations, \[quoteErrorKey\]\)/u);
  assert.ok(JSON.parse(english)['選択箇所を引用できません。1500文字以内の会話本文を選択してください。']?.trim());
  assert.match(runner, /summary\.conversationQuoteInsertion\s*!==\s*true/u);
  assert.match(summary, /conversationQuoteInsertion:\s*result\.conversationQuotePassed\s*===\s*true/u);
});
