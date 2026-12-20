import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveUiTranslationKeys } from '../../src/electron/ui-localization.js';
import { conversationExportTranslations } from '../../src/electron/gui-smoke-conversation-export.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('Session export format choices follow the selected locale without changing format IDs', async () => {
  const [source, jaText, enText, fallbackText] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
  ]);
  const parseJson = (value) => JSON.parse(value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  const formats = ['json', 'jsonl', 'training_jsonl', 'text', 'markdown', 'csv'];
  for (const locale of [parseJson(jaText), parseJson(enText)]) {
    const labels = resolveUiTranslationKeys(locale, formats.map((format) => 'gui_export_format_' + format));
    const smokeLabels = conversationExportTranslations(locale)[3];
    assert.deepEqual(labels, formats.map((format) => smokeLabels['gui_export_format_' + format]));
  }
  assert.deepEqual(resolveUiTranslationKeys(parseJson(enText), formats.map((format) => 'gui_export_format_' + format)),
    ['JSON', 'JSONL (Ataraxia)', 'Training JSONL', 'Text', 'Markdown', 'CSV']);
  assert.match(source, /for \(const format of \['json', 'jsonl', 'training_jsonl', 'text', 'markdown', 'csv'\]\)/u);
  assert.match(source, /resolveUiTranslationKeys\(localeData\.targetLocale, \['gui_export_format_' \+ format\]\)/u);
});
