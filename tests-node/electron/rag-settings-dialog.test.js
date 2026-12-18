import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ragSettingKeys } from '../../src/application/rag-settings-application.js';

test('RAG dialog exposes every override and both scope menus have smoke coverage', async () => {
  const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
  const [dialog, project, main, english] = await Promise.all([
    read('../../src/electron/rag-settings-dialog.js'), read('../../src/electron/project-ui.js'),
    read('../../src/electron/main.js'), read('../../locales/electron-ui-static-en.json'),
  ]);
  for (const key of ragSettingKeys) assert.ok(dialog.includes(key), key);
  assert.match(project, /data-project-rag-settings|dataset\.projectRagSettings/u);
  assert.match(project, /dataset\.sessionRagSettings/u);
  assert.match(main, /runRagSettingsSmoke\(mainWindow\.webContents, smokeName, sessionResult\.sessionId\)/u);
  assert.match(main, /runRagSettingsSmoke\(mainWindow\.webContents, 'HiddenSmoke'/u);
  assert.match(main, /inspectRagSettings\.toString\(\)/u);
  assert.match(main, /Object\.values\(englishRagSettings\)\.every\(Boolean\)/u);
  assert.equal(JSON.parse(english)['RAGの最大検索結果数'], 'Maximum RAG results');
});
