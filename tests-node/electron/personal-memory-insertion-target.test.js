import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesPersonalMemoryTarget } from '../../src/electron/personal-memory-insertion.js';

test('メモリ挿入は開いている同一セッションの選択周期だけに適用する', () => {
  const target = { projectName: 'A', sessionId: 's', selectionRevision: 4 };
  const session = { projectName: 'A', id: 's' };
  assert.equal(matchesPersonalMemoryTarget(target, session, 4, true), true);
  for (const [current, revision, open] of [
    [session, 5, true], [{ projectName: 'B', id: 's' }, 4, true],
    [{ projectName: 'A', id: 't' }, 4, true], [session, 4, false], [undefined, 4, true],
  ]) assert.equal(matchesPersonalMemoryTarget(target, current, revision, open), false);
  assert.equal(matchesPersonalMemoryTarget(undefined, session, 4, true), false);
});

test('非同期のメモリ整形中にセッションが変わっても下書きを変更しない', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const start = source.indexOf("personalMemoryInsertConfirm.addEventListener('click',");
  const end = source.indexOf('\n});', start) + 4;
  assert.ok(start >= 0 && end > start);
  let click, finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  const confirm = { disabled: false, addEventListener: (_, handler) => { click = handler; } };
  const result = { value: 'memory', options: [{}] };
  const dialog = { open: true, close() { this.open = false; } };
  let changed = 0;
  const request = { value: 'draft', setRangeText() { changed++; }, dispatchEvent() { changed++; }, focus() {} };
  const install = new Function('dependencies',
    'const { personalMemoryInsertConfirm, personalMemoryResultSelect, personalMemoryInsertDialog, conversationRequest, matchesPersonalMemoryTarget, window, projectStatus } = dependencies;' +
    "let selectedSession = { projectName: 'A', id: 's' }, sessionSelectionRevision = 1;" +
    "const personalMemoryInsertTarget = { projectName: 'A', sessionId: 's', selectionRevision: 1 }, personalMemorySearchRevision = 1;" +
    source.slice(start, end) +
    "return () => { sessionSelectionRevision++; selectedSession = { projectName: 'A', id: 't' }; };");
  const switchSession = install({ personalMemoryInsertConfirm: confirm, personalMemoryResultSelect: result,
    personalMemoryInsertDialog: dialog, conversationRequest: request, matchesPersonalMemoryTarget,
    window: { ataraxia: { personalMemories: { formatInsertion: () => pending } } }, projectStatus: {} });
  const inserting = click();
  switchSession();
  finish({ text: 'memory' });
  await inserting;
  assert.equal(changed, 0);
  assert.equal(request.value, 'draft');
});
