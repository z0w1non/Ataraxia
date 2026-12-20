import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('依頼補助操作は入力欄の後に置き、メディア処理は共通ダイアログで開く', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  const form = html.split('<form id="conversation-form"')[1].split('</form>')[0];
  assert.ok(form.indexOf('id="conversation-composer-tools"') > form.indexOf('id="conversation-composer-row"'));
  assert.match(form, /id="media-tools-open"[^>]*data-icon=/u);
  assert.doesNotMatch(form, /id="media-tools-section"/u);
  assert.match(html, /<dialog id="media-tools-dialog"[^>]*class="ui-dialog"/u);
  assert.match(html, /<fieldset id="media-tools"[\s\S]*?id="media-tool-discard"/u);
});

test('プロジェクトの新規セッション操作と省略記号は同じ操作領域に置く', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(source, /projectQuickCreateSession[\s\S]*?actions\.append\(projectQuickCreateSession, projectActionsTrigger/u);
  assert.match(source, /projectQuickCreateSession\.addEventListener\('click'/u);
});
