import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('GUI smokeはrequired入力のsubmitを実際の利用者buttonから行う', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const projectChecks = await readFile(new URL('../../src/electron/gui-smoke-project-accordion.js', import.meta.url), 'utf8');
  const quickCheck = projectChecks.slice(projectChecks.indexOf('export async function inspectQuickRequestRoundTrip'));
  assert.ok(quickCheck.includes("dialog.querySelector('form button[type=\"submit\"]').click()"));
  assert.ok(!quickCheck.includes("dispatchEvent(new Event('submit'"));
  assert.ok(source.includes('inspectQuickRequestRoundTrip.toString()'));
  const openapi = await readFile(new URL('../../src/electron/gui-smoke-openapi.js', import.meta.url), 'utf8');
  const openapiOperations = openapi.slice(openapi.indexOf('export async function inspectOpenApiOperations'));
  assert.ok(source.includes('inspectOpenApiOperations.toString()'));
  assert.ok(openapiOperations.includes("document.querySelector('#openapi-run').click()"));
  assert.ok(!openapiOperations.includes("runForm.dispatchEvent(new Event('submit'"));
  const web = await readFile(new URL('../../src/electron/gui-smoke-web-research.js', import.meta.url), 'utf8');
  const temporary = await readFile(new URL('../../src/electron/gui-smoke-temporary-chat.js', import.meta.url), 'utf8');
  assert.ok(source.includes('inspectTemporaryChat.toString()'));
  assert.ok(source.includes('inspectWebResearch.toString()'));
  assert.ok(web.includes("document.querySelector('#web-search-settings-save').click()") && web.includes('searchButton.click()'));
  assert.ok(!web.includes("document.querySelector('#web-search-form').dispatchEvent(new Event('submit'"));
  const cases = [
    { label: '一時チャット送信', source: temporary, marker: "setValue('#temporary-chat-request', 'Temporary chat smoke request')", button: "document.querySelector('#temporary-chat-send').click()", form: "document.querySelector('#temporary-chat-form').requestSubmit()" },
    { label: 'side chat送信', source: temporary, marker: "setValue('#temporary-chat-request', 'Side chat follow-up')", button: "document.querySelector('#temporary-chat-send').click()", form: "document.querySelector('#temporary-chat-form').requestSubmit()" },
    { label: 'Project削除smokeの準備用Project作成', marker: 'const projectDeleteSiblingName =', button: "const createButton = document.querySelector('#project-create-button');", click: 'createButton.click()', form: 'createForm.requestSubmit()' },
    { label: 'English Project削除smokeの準備用Project作成', marker: "const siblingName = 'DeleteLocale-", button: "const createButton = document.querySelector('#project-create-button');", click: 'createButton.click()', form: 'createForm.requestSubmit()' },
  ];
  for (const item of cases) {
    const operationSource = item.source ?? source;
    const start = operationSource.indexOf(item.marker);
    assert.ok(start >= 0, `${item.label}: smoke経路を特定してください`);
    const next = item.source ? operationSource.length : operationSource.indexOf('    })()', start);
    const operation = operationSource.slice(start, next);
    assert.ok(operation.includes(item.button), `${item.label}: submit buttonをclickしてください`);
    if (item.setup) assert.ok(operation.includes(item.setup), `${item.label}: 利用者用buttonを取得してください`);
    if (item.click) assert.ok(operation.includes(item.click), `${item.label}: submit buttonをclickしてください`);
    assert.ok(!operation.includes(item.form), `${item.label}: submitイベントを手動発火しないでください`);
  }
  for (const marker of ['const projectDeleteSiblingName =', "const siblingName = 'DeleteLocale-"]) {
    const start = source.indexOf(marker);
    const next = source.indexOf('    })()', start);
    const operation = source.slice(start, next);
    assert.ok(operation.includes("!document.querySelector('#project-create-dialog').open"),
      '作成ダイアログが閉じたことを確認してください');
    assert.ok(operation.includes('siblingRow = [...document.querySelectorAll')
      || operation.includes('const siblingCreated = [...document.querySelectorAll'),
    '作成されたproject rowを確認してください');
  }
});
