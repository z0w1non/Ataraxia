import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = (relative) => readFile(new URL(relative, import.meta.url), 'utf8');
test('日時に本文計測を表示し、右クリックの重複操作を設けない', async () => {
  const [row, ui, ipc, preload] = await Promise.all([
    read('../../src/electron/react-conversation-row.js'), read('../../src/electron/project-ui.js'),
    read('../../src/electron/project-ipc.js'), read('../../src/electron/preload.cjs'),
  ]);
  assert.match(row, /MessageTime/u);
  assert.match(row, /Intl.NumberFormat/u);
  assert.match(row, /IntersectionObserver/u);
  assert.match(ui, /countBodyTokens\(\{ text, sourceKind \}\)/u);
  assert.doesNotMatch(ui, /data-count-conversation-body-tokens/u);
  assert.match(ipc, /ipcMain.handle\(countConversationBodyTokensChannel,\s*async \(event, input\) => \{\s*assertTrustedSender\(event\)/u);
  assert.match(preload, /countBodyTokens: \(input\) => ipcRenderer.invoke/u);
});
