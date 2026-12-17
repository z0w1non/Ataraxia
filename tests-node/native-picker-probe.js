import { app, BrowserWindow, dialog } from 'electron';
import path from 'node:path';
import * as fs from 'node:fs/promises';
import { writeSync } from 'node:fs';
import { createConversationImportFileAdapter } from '../src/electron/conversation-import-file-adapter.js';
import { createMstyPromptLibraryFileAdapter } from '../src/electron/msty-prompt-library-file-adapter.js';
import { confirmPendingQueueDiscard } from '../src/electron/pending-queue-close-confirmation.js';
import { createNodeFileSystemAdapter } from '../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';

const root = process.env.ATARAXIA_NATIVE_PICKER_ROOT;
if (!root || !path.isAbsolute(root)) throw new Error('Native picker probe requires an absolute fixture root.');
app.setPath('userData', path.join(root, 'user-data'));
const report = (event) => writeSync(1, 'ATARAXIA_PICKER:' + JSON.stringify({ ...event, pid: process.pid }) + '\n');

try {
  await app.whenReady();
  const window = new BrowserWindow({ width: 440, height: 240, show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  await window.loadURL('data:text/html;charset=utf-8,<title>Ataraxia native picker test</title>');
  window.showInactive();
  if (process.env.ATARAXIA_NATIVE_CONFIRMATION === '1') {
    for (const locale of ['ja', 'en']) {
      for (const action of ['cancel', 'close', 'escape', 'default', 'discard']) {
        report({ event: 'open-confirmation', locale, action });
        const discarded = confirmPendingQueueDiscard({ dialog, owner: window, locale });
        report({ event: 'confirmation', locale, action, discarded });
      }
    }
  } else {
  const paths = createNodePathAdapter();
  const fixtureDialog = { showOpenDialog: (parent, options) => dialog.showOpenDialog(parent, {
    ...options, defaultPath: path.join(root, 'synthetic.json'),
  }) };
  const adapter = createConversationImportFileAdapter({ dialog: fixtureDialog, paths,
    fileSystem: createNodeFileSystemAdapter({ pathApi: paths.pathApi }), getMainWindow: () => window });
  report({ event: 'open-select' });
  report({ event: 'selected', ...await adapter.selectAndRead() });
  report({ event: 'open-cancel' });
  report({ event: 'canceled', value: await adapter.selectAndRead() });
  const folderDialog = { showOpenDialog: (parent, options) => dialog.showOpenDialog(parent, {
    ...options, defaultPath: path.join(root, 'library'),
  }) };
  const library = createMstyPromptLibraryFileAdapter({ fs, paths, dialog: folderDialog, getMainWindow: () => window });
  report({ event: 'open-directory-select' });
  report({ event: 'directory-selected', ...await library.selectAndRead() });
  report({ event: 'open-directory-cancel' });
  report({ event: 'directory-canceled', value: await library.selectAndRead() });
  }
  window.destroy();
  app.quit();
} catch (error) {
  report({ event: 'error', message: String(error?.message ?? error) });
  app.exit(1);
}
