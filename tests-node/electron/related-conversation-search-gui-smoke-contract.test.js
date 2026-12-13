import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('related conversation search is wired as a read-only session action with an explicit smoke readback gate', async () => {
  const [html, ui, main, report, packageParser] = await Promise.all([
    readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8'),
    readFile(new URL('./packaged-gui-smoke-summary.js', import.meta.url), 'utf8'),
  ]);
  assert.ok(html.includes('id="related-conversation-search-dialog"'), 'search result dialog is missing');
  assert.ok(html.includes('依頼や会話履歴には追加・保存されません'), 'read only behavior notice is missing');
  assert.ok(ui.includes('relatedConversationSearchButton.dataset.relatedConversationSearch = session.id'), 'session action is missing');
  assert.ok(ui.includes('window.ataraxia.conversation.searchRelated'), 'trusted IPC call is missing');
  assert.ok(ui.includes('body.textContent = entry.body'), 'result body is not rendered as text');
  assert.ok(main.includes('relatedConversationSearchPassed'), 'GUI operation readback gate is missing');
  assert.ok(main.includes('relatedConversationSearchPassed: checks.relatedConversationSearch'),
    'successful GUI smoke output omits the related search gate');
  assert.ok(main.includes("const sessionActions = relatedConversationSessionRow?.querySelector('[data-session-actions]')"),
    'smoke must find the session actions sibling within the same session row');
  assert.ok(main.includes("document.querySelector('#related-conversation-search-submit')?.click()"),
    'smoke must submit through the visible submit control');
  assert.ok(report.includes('relatedConversationSearch: result.relatedConversationSearchPassed === true'), 'GUI summary omits the gate');
  assert.ok(packageParser.includes('relatedConversationSearch === true'), 'packaged smoke does not require the gate');
});
