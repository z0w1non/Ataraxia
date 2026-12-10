import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const preload = await readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8');
const ipc = await readFile(new URL('../../src/electron/project-ipc.js', import.meta.url), 'utf8');
const fileAdapter = await readFile(new URL('../../src/electron/knowledge-note-import-file-adapter.js', import.meta.url), 'utf8');

test('Projectから知識メモ編集・各対応形式の取込を開き、review保存と取消を操作可能にする', () => {
  assert.match(renderer, /dataset\.editKnowledgeNotes/u);
  assert.match(renderer, /dataset\.importKnowledgeNotes/u);
  assert.match(renderer, /openKnowledgeNoteCatalog\(name, editKnowledgeNotesButton, false\)/u);
  assert.match(renderer, /openKnowledgeNoteCatalog\(name, importKnowledgeNotesButton, true\)/u);
  assert.match(renderer, /knowledgeNoteImportDialog\.showModal\(\)/u);
  assert.match(renderer, /knowledgeImportDetails\.push\(formatUi`PDFページ: \$\{preview\.source_pages\.join\('、'\)\}`\)/u);
  assert.match(renderer, /knowledgeNoteImportStatus\.textContent = knowledgeImportDetails\.join\('、'\)/u);
  assert.match(renderer, /\$\{preview\.source_format\}からの候補/u);
  assert.match(renderer, /preview\.source_pages\?\.length/u);
  assert.match(renderer, /PDFページ: \$\{preview\.source_pages\.join\('、'\)\}/u);
  assert.match(renderer, /知識メモを取り込む/u);
  assert.match(fileAdapter, /extensions: \['md', 'txt', 'pdf', 'zip', 'json', 'png'\]/u);
  assert.match(renderer, /knowledgeNoteImportCancel\.addEventListener\('click', cancel\)/u);
  assert.match(renderer, /knowledgeNoteImportForm\.addEventListener\('submit', submit\)/u);
  assert.match(html, /<dialog id="knowledge-note-import-dialog" aria-labelledby="knowledge-note-import-title">/u);
  assert.match(html, /id="knowledge-note-import-cancel" type="button" autofocus/u);
  assert.match(html, /id="knowledge-note-import-save" type="submit"/u);
});

test('PreloadとMainは知識メモ用の限定した型付きIPCだけを公開する', () => {
  assert.match(preload, /prepareEdit: \(projectName\) => ipcRenderer\.invoke\('ataraxia:knowledge-notes:prepare-edit', projectName\)/u);
  assert.match(preload, /previewImport: \(projectName\) => ipcRenderer\.invoke\('ataraxia:knowledge-notes:preview-import', projectName\)/u);
  assert.match(preload, /saveImport: \(input\) => ipcRenderer\.invoke\('ataraxia:knowledge-notes:save-import', input\)/u);
  assert.match(ipc, /assertTrustedSender\(event\);\s*return knowledgeNoteImportApplication\.prepareEdit/u);
  assert.match(ipc, /assertTrustedSender\(event\);\s*return knowledgeNoteImportApplication\.prepareImport/u);
  assert.match(ipc, /assertTrustedSender\(event\);\s*return knowledgeNoteImportApplication\.saveReviewed/u);
});
