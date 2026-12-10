import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('GUI smokeはrequired入力のsubmitを実際の利用者buttonから行う', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const cases = [
    { label: 'クイックリクエスト保存', marker: "window.__ataraxiaGuiSmokeSetValue(quickCatalog, JSON.stringify([{ id: 'smoke-quick'", button: "quickManager.querySelector('form button[type=\"submit\"]').click()", form: "quickManager.querySelector('form').dispatchEvent(new Event('submit'" },
    { label: 'OpenAPI操作実行', marker: "const openApiOperationResult = await mainWindow.webContents.executeJavaScript", button: "document.querySelector('#openapi-run').click()", form: 'runForm.dispatchEvent(new Event(\'submit\'' },
    { label: 'Web検索設定保存', marker: 'const webResearchGuiResult = await mainWindow.webContents.executeJavaScript', button: "document.querySelector('#web-search-settings-save').click()", form: "document.querySelector('#web-search-settings-form').dispatchEvent(new Event('submit'" },
    { label: 'Web検索実行', marker: 'const webResearchGuiResult = await mainWindow.webContents.executeJavaScript', button: 'searchButton.click()', setup: "const searchButton = document.querySelector('#web-search-submit')", form: "document.querySelector('#web-search-form').dispatchEvent(new Event('submit'" },
    { label: '一時チャット送信', marker: "__ataraxiaGuiSmokeSetValue('#temporary-chat-request', 'Temporary chat smoke request')", button: "document.querySelector('#temporary-chat-send').click()", form: "document.querySelector('#temporary-chat-form').requestSubmit()" },
    { label: 'side chat送信', marker: "__ataraxiaGuiSmokeSetValue('#temporary-chat-request', 'Side chat follow-up')", button: "document.querySelector('#temporary-chat-send').click()", form: "document.querySelector('#temporary-chat-form').requestSubmit()" },
    { label: 'Project削除smokeの準備用Project作成', marker: 'const projectDeleteSiblingName =', button: "const createButton = document.querySelector('#project-create-button');", click: 'createButton.click()', form: 'createForm.requestSubmit()' },
    { label: 'English Project削除smokeの準備用Project作成', marker: "const siblingName = 'DeleteLocale-", button: "const createButton = document.querySelector('#project-create-button');", click: 'createButton.click()', form: 'createForm.requestSubmit()' },
  ];
  for (const item of cases) {
    const start = source.indexOf(item.marker);
    assert.ok(start >= 0, `${item.label}: smoke経路を特定してください`);
    const next = source.indexOf('    })()', start);
    const operation = source.slice(start, next);
    assert.ok(operation.includes(item.button), `${item.label}: submit buttonをclickしてください`);
    if (item.setup) assert.ok(operation.includes(item.setup), `${item.label}: 利用者用buttonを取得してください`);
    if (item.click) assert.ok(operation.includes(item.click), `${item.label}: submit buttonをclickしてください`);
    assert.ok(!operation.includes(item.form), `${item.label}: submitイベントを手動発火しないでください`);
  }
  for (const marker of ['const projectDeleteSiblingName =', "const siblingName = 'DeleteLocale-"]) {
    const start = source.indexOf(marker);
    const next = source.indexOf('    })()', start);
    const operation = source.slice(start, next);
    assert.ok(operation.includes("document.querySelector('#project-status').textContent === createdStatus"),
      'Project作成statusを表示localeに合わせて確認してください');
    assert.ok(operation.includes("process.argv.includes('--ataraxia-locale-smoke') ? 'Project created.' : 'プロジェクトを作成しました。'"),
      '日本語・英語のProject作成statusをsmokeモードから導出してください');
  }
});
