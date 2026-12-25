import test from 'node:test';
import assert from 'node:assert/strict';
import { findWorkspaceCommands, parseComposerCommand, resolveCommandShortcut, WORKSPACE_COMMAND_SHORTCUTS } from '../../src/domain/workspace-command-search.js';

test('操作検索は日本語・英語と最近の操作を照合する', () => {
  const commands = [{ id: 'goal', label: 'セッション目標', keywords: ['goal'] },
    { id: 'search', label: '会話内検索', keywords: ['search'] }];
  assert.deepEqual(findWorkspaceCommands(commands, '目標').map(item => item.id), ['goal']);
  assert.deepEqual(findWorkspaceCommands(commands, 'SEARCH').map(item => item.id), ['search']);
  assert.deepEqual(findWorkspaceCommands(commands, '', ['search']).map(item => item.id), ['search', 'goal']);
});

test('通常文・パス・複数行と IME は操作として確定しない', () => {
  for (const text of ['hello /goal', '//server', '/goal\ntext', '']) assert.equal(parseComposerCommand(text), null);
  assert.equal(parseComposerCommand('/目標'), '目標');
  const event = { key: 'p', ctrlKey: true, shiftKey: true };
  assert.equal(resolveCommandShortcut(event, WORKSPACE_COMMAND_SHORTCUTS[0]), true);
  assert.equal(resolveCommandShortcut({ ...event, isComposing: true }, WORKSPACE_COMMAND_SHORTCUTS[0]), false);
  assert.equal(resolveCommandShortcut(event, 'Control+P'), false);
});
