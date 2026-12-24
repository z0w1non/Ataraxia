import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('project create GUI smoke waits for shared dialog focus restoration before asserting focus', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const start = source.indexOf('const projectCreated = await waitForDom(() =>');
  const end = source.indexOf('const statusText = document.querySelector(\'#project-status\').textContent;', start);
  const flow = source.slice(start, end);
  assert.ok(start >= 0 && end > start, 'project creation and focus checks are present');
  assert.match(flow, /events: \['focusin'\]/u,
    'native dialog focus restore uses focusin notification with the existing bounded deadline');
  assert.match(flow, /inputFocused: document\.activeElement === document\.querySelector\('#project-create-open'\)/u);
  assert.match(ui, /connectDialogFocusReturn\(projectCreateDialog,\s*\(\)\s*=>\s*projectCreateOpen\)/u,
    '作成dialogはnative focus復帰後にも共有dialog contractで起点へ戻してください');
});
