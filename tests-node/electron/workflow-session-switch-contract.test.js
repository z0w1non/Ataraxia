import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('実行中Sessionから移動しても新しいComposerや会話表示を上書きしない', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const selection = source.match(/async function selectSession\(projectName, session\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  const submit = source.match(/conversationForm\.addEventListener\('submit',[\s\S]*?\n\}\);/u)?.[0] ?? '';
  assert.match(source, /const activeWorkflowSessionKeys = new Set\(\)/u,
    '実行中Sessionを他のSessionと独立して追跡してください');
  assert.match(submit, /const submittedSession = \{ \.\.\.selectedSession \}/u,
    '送信開始時のProject・Session識別子を固定してください');
  assert.match(submit, /activeWorkflowSessionKeys\.add\(sessionKey\(submittedSession\)\)/u,
    'Workflow実行中状態をPort呼出し前に登録してください');
  assert.match(selection, /const sessionIsRunning = isSessionWorkflowActive\(projectName, session\.id\)/u,
    '実行中Sessionへ戻ったときはComposer操作を再び無効化してください');
  assert.match(selection, /sessionDraftStore\.set\(selectedSession\.projectName, selectedSession\.id,\s*isSessionWorkflowActive\(selectedSession\.projectName, selectedSession\.id\)\s*\?\s*''\s*:\s*conversationRequest\.value\)/u,
    '実行中の依頼本文を未送信下書きとして別Sessionへ持ち越さないでください');
  assert.match(submit, /if\s*\(isSelectedSession\(submittedSession\)\)\s*renderConversation\(result\.conversation\)/u,
    '完了結果を送信元Sessionが選択中の場合だけ描画してください');
  assert.match(submit, /if\s*\(isSelectedSession\(submittedSession\)\)\s*\{\s*conversationRequest\.value\s*=\s*''/u,
    '別SessionのComposer下書きを完了処理で消さないでください');
  assert.match(submit, /conversation\.get\(submittedSession\.projectName, submittedSession\.id\)/u,
    '失敗時の会話再読込で現在選択中の別Sessionを参照しないでください');
  assert.match(submit, /sessionDraftStore\.set\(submittedSession\.projectName, submittedSession\.id, body\)/u,
    '失敗したWorkflowの依頼本文は再試行できる下書きとして復元してください');
  assert.match(submit, /activeWorkflowSessionKeys\.delete\(sessionKey\(submittedSession\)\)/u,
    '成功・失敗いずれでも実行中状態を解除してください');
});
