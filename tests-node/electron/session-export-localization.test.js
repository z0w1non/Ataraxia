import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLocaleTextTranslator } from '../../src/electron/ui-localization.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('Session export format choices follow the selected locale without changing format IDs', async () => {
  const [source, jaText, enText, fallbackText] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
  ]);
  const parseJson = (value) => JSON.parse(value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  const translate = createLocaleTextTranslator(parseJson(jaText), parseJson(enText), parseJson(fallbackText));
  assert.deepEqual([
    translate('JSON'), translate('JSONL（Ataraxia）'), translate('学習用JSONL'), translate('テキスト'),
    translate('Markdown'), translate('CSV'),
  ], ['JSON', 'JSONL (Ataraxia)', 'Training JSONL', 'Text', 'Markdown', 'CSV']);
  assert.match(source, /\['json', translate\('JSON'\)\], \['jsonl', translate\('JSONL（Ataraxia）'\)\]/u);
  assert.match(source, /\['training_jsonl', translate\('学習用JSONL'\)\],\s*\['text', translate\('テキスト'\)\]/u);
  assert.match(source, /\['markdown', translate\('Markdown'\)\],\s*\['csv', translate\('CSV'\)\]/u);
});
