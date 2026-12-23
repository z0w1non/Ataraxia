import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ragSettingKeys } from '../../src/application/rag-settings-application.js';
import { projectMenuGroups } from '../../src/electron/react-project-menu.js';
import { ragFields, RagDialogControls } from '../../src/electron/react-rag-settings.js';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

test('RAG操作は範囲ごとの識別子と初期無効状態を持つ', () => {
  const render = (kind) => renderToStaticMarkup(createElement(RagDialogControls, { kind, translate: String }));
  assert.match(render('workspace'), /data-workspace-index-query=""/);
  assert.match(render('workspace'), /disabled=""/);
  assert.match(render('index'), /data-conversation-index-retry=""/);
  assert.match(render('dialog'), /data-rag-save=""/);
});

test('RAG dialog exposes every override and both scope menus have smoke coverage', async () => {
  const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
  const [dialog, project, main, english] = await Promise.all([
    read('../../src/electron/rag-settings-dialog.js'), read('../../src/electron/project-ui.js'),
    read('../../src/electron/main.js'), read('../../locales/electron-ui-static-en.json'),
  ]);
  for (const key of ragSettingKeys) assert.ok(['reference_enabled', 'reference_semantic_required', ...ragFields.map(([field]) => field)].includes(key), key);
  assert.match(dialog, /reactRuntime\.RagSettingsFields/u);
  assert.ok(projectMenuGroups(String).flat().some((a) => 'data-project-rag-settings' in a.attributes));
  assert.match(project, /projectMenuAction\('rag'\)/u);
  assert.match(project, /'data-session-rag-settings'/u);
  assert.match(main, /runRagSettingsSmoke\(mainWindow\.webContents, smokeName, sessionResult\.sessionId\)/u);
  assert.match(main, /runRagSettingsSmoke\(mainWindow\.webContents, 'HiddenSmoke'/u);
  assert.match(main, /inspectRagSettings\.toString\(\)/u);
  assert.match(main, /Object\.values\(englishRagSettings\)\.every\(Boolean\)/u);
  assert.equal(JSON.parse(english)['RAGの最大検索結果数'], 'Maximum RAG results');
});
