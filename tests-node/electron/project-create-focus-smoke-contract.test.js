import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('project create GUI smoke waits for shared dialog focus restoration before asserting focus', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const flow = source.match(/const conversationDeadline = Date\.now\(\) \+ 5000;[\s\S]*?const autocompleteButton/u)?.[0] ?? '';
  assert.match(flow, /const projectCreateFocusDeadline = Date\.now\(\) \+ 1500/u);
  assert.match(flow, /while \(Date\.now\(\) < projectCreateFocusDeadline[\s\S]{0,240}document\.activeElement !== document\.querySelector\('#project-create-open'\)/u,
    'native dialog focus restore has a bounded wait before recording result');
  assert.match(flow, /inputFocused: document\.activeElement === document\.querySelector\('#project-create-open'\)/u);
  assert.match(ui, /connectDialogFocusReturn\(projectCreateDialog,\s*\(\)\s*=>\s*projectCreateOpen\)/u,
    '作成dialogはnative focus復帰後にも共有dialog contractで起点へ戻してください');
});
