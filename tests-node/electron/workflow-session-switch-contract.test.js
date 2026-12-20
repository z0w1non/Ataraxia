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
  assert.match(selection, /const submittedBody = activeWorkflowSubmittedBodies\.get\(sessionKey\(selectedSession\)\);\s*sessionDraftStore\.set\(selectedSession\.projectName, selectedSession\.id,\s*submittedBody === conversationRequest\.value \? '' : conversationRequest\.value\)/u,
    '実行中の依頼本文を未送信下書きとして別Sessionへ持ち越さないでください');
  assert.match(submit, /if\s*\(isSelectedSession\(submittedSession\)\)\s*renderConversation\(result\.conversation\)/u,
    '完了結果を送信元Sessionが選択中の場合だけ描画してください');
  assert.match(submit, /if \(!regeneration && !queuedItem && !continueReporter && conversationRequest\.value === body\) \{\s*conversationRequest\.value = ''/u,
    '送信時に一致する通常依頼だけを消してください');
  assert.ok(submit.indexOf("conversationRequest.value = ''") >= 0
    && submit.indexOf("conversationRequest.value = ''") < submit.indexOf('await window.ataraxia.conversation.runWorkflow('),
    'ワークフローの非同期処理より先に入力を空にしてください');
  assert.match(submit, /if \(isSelectedSession\(submittedSession\)\) \{\s*if \(retry && conversationRequest\.value === body\) \{\s*conversationRequest\.value = ''/u,
    '完了時は送信元Sessionの再試行本文だけを消してください');
  assert.match(submit, /conversation\.get\(submittedSession\.projectName, submittedSession\.id\)/u,
    '失敗時の会話再読込で現在選択中の別Sessionを参照しないでください');
  assert.match(submit, /else if\s*\(!sessionDraftStore\.get\(submittedSession\.projectName, submittedSession\.id\)\.trim\(\)\)\s*\{\s*sessionDraftStore\.set\(submittedSession\.projectName, submittedSession\.id, continueReporter \? '' : body\)/u,
    '失敗した通常依頼は既存の下書きを保護してから復元し、Reporter継続の固定指示はComposerへ露出させないでください');
  assert.match(submit, /conversationRequest\.value = continueReporter \? '' : body/u,
    '失敗したReporter継続は空Composerを維持し、同じ完了Reporter状態から再実行できるようにしてください');
  assert.match(submit, /activeWorkflowSessionKeys\.delete\(sessionKey\(submittedSession\)\)/u,
    '成功・失敗いずれでも実行中状態を解除してください');
  assert.match(submit, /let restoreFocus = false;/u,
    'Composerの送信処理内でフォーカス復帰状態を宣言してください');
  assert.match(submit, /finally\s*\{[\s\S]*?if\s*\(restoreFocus\)\s*conversationRequest\.focus\(\)/u,
    'Composerのフォーカス復帰状態を同じ送信処理内で利用してください');
});
