import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('関連会話検索の完了と取消は表示文言や固定遅延に依存しない', async () => {
  const [main, smoke] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-related-conversation.js', import.meta.url), 'utf8'),
  ]);
  const cancellation = main.slice(main.indexOf("if (input[0] === 'cancel related conversation smoke')"),
    main.indexOf('return await new Promise', main.indexOf("if (input[0] === 'cancel related conversation smoke')")) + 1000);
  assert.doesNotMatch(cancellation, /setTimeout\(/u);
  assert.match(smoke, /waitForDom\(\(\) => relatedSearchSubmit && !relatedSearchSubmit\.disabled/u);
  assert.doesNotMatch(smoke, /textContent === '意味検索中…'/u);
});

test('関連会話検索と要約は表示・非表示で同じ操作を検証する', async () => {
  const [main, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(main.split('inspectRelatedConversationAndSummary.toString()').length - 1, 2);
  assert.ok(runner.includes('relatedConversation?.passed'));
});

test('related conversation search is wired as a read-only session action with an explicit smoke readback gate', async () => {
  const [html, ui, main, smoke, report, packageParser, resultsRenderer] = await Promise.all([
    readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-related-conversation.js', import.meta.url), 'utf8'),
    readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8'),
    readFile(new URL('./packaged-gui-smoke-summary.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/react-conversation-results.js', import.meta.url), 'utf8'),
  ]);
  assert.ok(html.includes('id="related-conversation-search-dialog"'), 'search result dialog is missing');
  assert.ok(html.includes('依頼や会話履歴には追加・保存されません'), 'read only behavior notice is missing');
  assert.ok(ui.includes("'data-related-conversation-search': session.id"), 'session action is missing');
  assert.ok(ui.includes('window.ataraxia.conversation.searchRelated'), 'trusted IPC call is missing');
  assert.ok(ui.includes('window.ataraxia.conversation.cancelRelatedSearch(operationId)'), 'closing the dialog must cancel active search');
  assert.ok(ui.includes("relatedConversationSearchDialog.addEventListener('close'"), 'all dialog close paths must cancel active search');
  assert.match(ui, /function closeRelatedConversationSearch\([\s\S]{0,500}relatedConversationSearchDialog\.close/u,
    '明示的な閉じる操作は再表示前に同期的に検索を無効化する');
  assert.match(ui, /relatedConversationSearchDialog\.addEventListener\('close', \(\) => \{\s*if \(relatedConversationSearchDialog\.open\) return/u,
    '前回の遅延closeイベントは再表示した検索を破棄しない');
  assert.ok(ui.includes('reactRuntime.createRelatedResultRows') && resultsRenderer.includes("element('p', null, entry.body)"),
    'result body is not rendered as text');
  assert.ok(main.includes('relatedConversationSearchPassed'), 'GUI operation readback gate is missing');
  assert.ok(main.includes('cancel related conversation smoke')
    && main.includes('relatedConversationSearchCancellationPassed'),
  'GUI smoke must cancel a search only after the fake embedding request has started and read back transport abort');
  assert.match(main, /embedTexts:\s*\(profile,\s*texts,\s*options\)\s*=>\s*embedWorkspaceTexts\(profile,\s*texts,\s*options\)/u,
    'Composition root must forward the cancellation signal to the embedding transport');
  assert.ok(main.includes('relatedConversationSearchCancellationPassed: checks.relatedConversationSearchCancellation'),
    'Electronの結果にキャンセル検証を含めてください');
  for (const name of ['promptComponentEditorVerified', 'refinementCatalogSaved']) {
    assert.ok(main.includes(`${name}: checks.${name}`), `Electronの結果に ${name} を含めてください`);
  }
  assert.ok(main.includes('relatedConversationSearchPassed: checks.relatedConversationSearch'),
    'successful GUI smoke output omits the related search gate');
  assert.ok(smoke.includes("const sessionActions = relatedConversationSessionRow?.querySelector('[data-session-actions]')"),
    'smoke must find the session actions sibling within the same session row');
  assert.ok(smoke.includes("document.querySelector('#related-conversation-search-submit')?.click()"),
    'smoke must submit through the visible submit control');
  assert.ok(report.includes('relatedConversationSearch: result.relatedConversationSearchPassed === true'), 'GUI summary omits the gate');
  assert.ok(report.includes('relatedConversationSearchCancellation: result.relatedConversationSearchCancellationPassed === true'),
    'GUI summary omits active search cancellation');
  assert.ok(packageParser.includes('relatedConversationSearch === true'), 'packaged smoke does not require the gate');
  assert.ok(packageParser.includes('relatedConversationSearchCancellation === true'),
    'packaged smoke does not require the cancellation gate');
});
