import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('古い非同期Session選択は新しい選択の表示状態を上書きしない', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const selection = source.match(/async function selectSession\(projectName, session\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(source, /let sessionSelectionRevision\s*=\s*0/u,
    'Session選択の世代をRenderer内で追跡してください');
  assert.match(selection, /const selectionRevision\s*=\s*\+\+sessionSelectionRevision/u,
    '選択要求ごとに世代を更新してください');
  assert.match(selection, /const isCurrentSelection\s*=\s*\(\)\s*=>\s*selectionRevision\s*===\s*sessionSelectionRevision/u,
    '現在の選択要求を判定してください');
  assert.match(selection, /const conversation\s*=\s*await window\.ataraxia\.conversation\.get\(projectName, session\.id\);\s*if\s*\(!isCurrentSelection\(\)\)\s*return;\s*renderConversation\(conversation\)/u,
    '会話取得完了後、現行選択だけが会話DOMを更新できるようにしてください');
  assert.match(selection, /await refreshCommandApprovals\(selectionRevision\)/u,
    '選択Sessionのコマンド承認読込にも同じ世代を渡してください');
  const commandApprovals = source.match(/async function refreshCommandApprovals\(expectedSelectionRevision[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(commandApprovals, /const refreshRevision = \+\+commandApprovalRefreshRevision/u,
    '同じSessionに対する重複した承認読込も要求世代で識別してください');
  assert.match(commandApprovals, /await window\.ataraxia\.sessions\.getCommandApprovals\(session\.projectName, session\.id\);\s*if\s*\(!isCurrentRequest\(\)\)\s*return/u,
    '古いコマンド承認応答は一覧表示へ反映しないでください');
  assert.match(selection, /if\s*\(!isCurrentSelection\(\)\)\s*return;\s*if\s*\(selectedSession\)\s*\{\s*const submittedBody = activeWorkflowSubmittedBodies\.get\(sessionKey\(selectedSession\)\);\s*sessionDraftStore\.set/u,
    '古い要求が既存のComposer下書きを保存したり選択Sessionを変更したりしないようにしてください');
});
