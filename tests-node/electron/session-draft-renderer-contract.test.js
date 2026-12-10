import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('RendererはSession切替で現在の下書きを保存し、対象Sessionの下書きを復元する', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const selection = source.match(/async function selectSession\(projectName, session\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(source, /import \{ createSessionDraftStore \} from '\.\/session-draft-store\.js';/u);
  assert.match(source, /const sessionDraftStore = createSessionDraftStore\(\);/u);
  assert.match(source, /sessionDraftStore\.set\(selectedSession\.projectName, selectedSession\.id, conversationRequest\.value\)/u,
    'Composer入力を選択中Sessionの下書きへ関連付けてください');
  assert.match(selection, /const submittedBody = activeWorkflowSubmittedBodies\.get\(sessionKey\(selectedSession\)\);\s*sessionDraftStore\.set\(selectedSession\.projectName, selectedSession\.id,\s*submittedBody === conversationRequest\.value \? '' : conversationRequest\.value\)/u,
    'Workflow実行中の送信本文を未送信下書きとして保存せず、それ以外は切替前に退避してください');
  assert.match(selection, /conversationRequest\.value = sessionDraftStore\.get\(projectName, session\.id\)/u,
    '切替後に別SessionのComposer文を残さず対象下書きを復元してください');
  assert.ok(selection.indexOf('sessionDraftStore.set(') < selection.indexOf('selectedSession = { projectName, id: session.id'),
    '現在のSessionを切り替える前に下書きを退避してください');
  assert.match(source, /sessionDraftStore\.deleteProject\(projectName\)/u,
    'Project削除後はProject内のメモリ上下書きを破棄してください');
});
