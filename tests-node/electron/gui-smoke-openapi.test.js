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
