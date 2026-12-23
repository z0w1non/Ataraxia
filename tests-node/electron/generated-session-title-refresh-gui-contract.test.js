import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const ui = readFileSync(`${root}src/electron/project-ui.js`, 'utf8');
const smoke = readFileSync(`${root}src/electron/main.js`, 'utf8');

test('Workflow完了・失敗時に生成タイトルを一覧と選択中表示へ反映する', () => {
  const refresh = ui.match(/async function refreshSessionPresentation\([\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(refresh, /refreshSessions\(/u);
  assert.match(refresh, /selectedSessionView\.update\(formatUi`\$\{projectName\} \/ \$\{refreshedSession\.title\}`\)/u);
  assert.match(refresh, /refreshRecentSessions\(/u);
  const workflowHandler = ui.slice(ui.indexOf("conversationForm.addEventListener('submit'"), ui.indexOf("conversationForm.addEventListener('reset'"));
  assert.equal((workflowHandler.match(/refreshSessionPresentation\(/gu) ?? []).length, 2);
});

test('GUIスモークが一度だけ生成されたタイトルとその永続化を確認する', () => {
  assert.match(smoke, /const guiSmokeGeneratedSessionTitle = '合成テスト結果'/u);
  assert.match(smoke, /persistedSessionMetadata\.title === guiSmokeGeneratedSessionTitle/u);
  assert.match(smoke, /persistedSessionMetadata\.title_generated === true/u);
  assert.match(smoke, /persistedSessionMetadata\.title_source === 'agent'/u);
});
