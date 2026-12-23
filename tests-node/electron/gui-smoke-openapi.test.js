import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectOpenApiSettings, inspectOpenApiOperations } from '../../src/electron/gui-smoke-openapi.js';

test('OpenAPI設定と操作は表示版・非表示版で同じ検査を使用する', async () => {
  assert.equal(typeof inspectOpenApiSettings, 'function');
  assert.equal(typeof inspectOpenApiOperations, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  for (const name of ['inspectOpenApiSettings', 'inspectOpenApiOperations']) {
    assert.ok(main.includes(name + '.toString()'));
    assert.ok(main.includes('result.openapi') && main.includes(name));
  }
  assert.match(main, /!result\.openapi\?\.passed/u);
});

test('OpenAPIの状態待機は通知待機を受け取り固定間隔を使わない', async () => {
  const source = await readFile(new URL('../../src/electron/gui-smoke-openapi.js', import.meta.url), 'utf8');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /setTimeout\([^\n]*,\s*25\)/u);
  for (const name of ['inspectOpenApiSettings', 'inspectOpenApiOperations', 'inspectOpenApiEnglishWarning']) {
    assert.match(source, new RegExp(`function ${name}\\(waitForDom(?:, messages)?\\)`, 'u'));
    const calls = main.match(new RegExp(`${name}\\.toString\\(\\)`, 'gu')) ?? [];
    const wired = main.match(new RegExp(`${name}\\.toString\\(\\)\\}\\)\\(\\$\\{waitForGuiDomState\\.toString\\(\\)\\}`, 'gu')) ?? [];
    assert.ok(calls.length > 0 && wired.length === calls.length, name + ' の全経路を通知待機に接続してください');
  }
});
