import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, ui, preload, ipc] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ipc.js', import.meta.url), 'utf8'),
]);

test('project deletion is a named irreversible confirmation with cancel-first focus and a quiesced trusted route', () => {
  assert.match(html, /id="project-delete-dialog"[\s\S]*?プロジェクトの配下データもすべて削除され、元に戻せません[\s\S]*?id="project-delete-cancel"[^>]*autofocus[\s\S]*?id="project-delete-confirm"[^>]*class="danger"[\s\S]*?プロジェクトを削除する/u);
  assert.match(ui, /project-delete-dialog/u);
  assert.match(ui, /projects\.delete\(projectName\)/u);
  assert.match(ui, /projectDeleteDialog\.addEventListener\('close'/u);
  assert.match(preload, /projects:[\s\S]*delete: \(name\) => ipcRenderer\.invoke\('ataraxia:projects:delete', name\)/u);
  assert.match(ipc, /withProjectQuiesced\(name,[\s\S]*application\.deleteProject\(name\)/u);
});
