import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createLocaleTextTranslator } from '../../src/electron/ui-localization.js';
import { createExternalDataPresentation } from '../../src/electron/external-data-presentation.js';

test('外部データの警告は選択言語で表示し本文と識別子は変更しない', async () => {
  const read = async (file) => JSON.parse((await readFile(new URL('../../locales/' + file, import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
  const translate = createLocaleTextTranslator(await read('ja.json'), await read('en.json'), await read('electron-ui-static-en.json'));
  const ja = createExternalDataPresentation((value) => value);
  const en = createExternalDataPresentation(translate);
  const resource = { server: '日本語サーバー', title: '本文 {0}', uri: 'test://日本語', text: '無変更の本文' };
  assert.match(ja.resource(resource), /【未検証の外部データ】/u);
  assert.equal(en.resource(resource), 'Unverified external data\nServer: 日本語サーバー\nResource: 本文 {0}\nURI: test://日本語\n\n無変更の本文');
  assert.match(en.prompt({ server: 'server', title: '題名', name: 'name', text: '本文' }), /Unverified external data[\s\S]*題名[\s\S]*本文/u);
  assert.match(en.openApi({ server: 'server', operation: 'read', text: '本文' }), /Unverified data[\s\S]*server[\s\S]*read[\s\S]*本文/u);
});
