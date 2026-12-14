import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (relative) => readFile(new URL(relative, import.meta.url), 'utf8');

test('conversation body menu sends the exact selected body and distinguishes user, final answer and role result', async () => {
  const [entryRenderer, renderer] = await Promise.all([
    read('../../src/electron/conversation-entry-renderer.js'), read('../../src/electron/project-ui.js'),
  ]);
  assert.match(entryRenderer, /item\.dataset\.tokenCountBody\s*=\s*entry\.body/u);
  assert.match(entryRenderer, /entry\.kind\s*===\s*'user_query'\s*\?\s*'user_query'\s*:\s*'final_answer'/u);
  assert.match(entryRenderer, /resultText\.dataset\.tokenCountBody\s*=\s*roleResult\.result\.role_text/u);
  assert.match(entryRenderer, /resultText\.dataset\.tokenCountSourceKind\s*=\s*'role_result'/u);
  assert.match(renderer, /countConversationBodyTokens\(count,\s*tokenBody,\s*sourceKind\)/u);
  assert.match(renderer, /countBodyTokens\(\{\s*text,\s*sourceKind\s*\}\)/u);
});

test('message token count reports running, busy, success and failure without generation or conversation writes', async () => {
  const source = await read('../../src/electron/project-ui.js');
  const start = source.indexOf('async function countConversationBodyTokens');
  const end = source.indexOf('\n}\n', start) + 2;
  const flow = source.slice(start, end);
  for (const text of ['別のメッセージを計測しています。完了後に再度実行してください。',
    'ローカルTokenizerでメッセージ本文を計測しています。', 'このメッセージをローカルTokenizerで計測できませんでした。']) {
    assert.ok(flow.includes(text), `missing visible state: ${text}`);
  }
  assert.match(flow, /translate\('単独メッセージ: \{0\} トークン（履歴は含みません。Tokenizer書式分を含む場合があります）'\)[\s\S]{0,90}replace\('\{0\}', String\(result\.token_count\)\)/u);
  assert.doesNotMatch(flow, /runWorkflow|addRequest|saveSession|conversation\.add/u);
});

test('token count goes through the trusted Main tokenizer application and has English status translations', async () => {
  const [main, ipc, preload, english] = await Promise.all([
    read('../../src/electron/main.js'), read('../../src/electron/project-ipc.js'),
    read('../../src/electron/preload.cjs'), read('../../locales/electron-ui-static-en.json').then(JSON.parse),
  ]);
  assert.match(main, /createMessageTokenCountApplication\(\{[\s\S]{0,300}countTokens:[\s\S]{0,160}countLocalModelTokens/u);
  assert.match(main, /messageTokenCountOperation:\s*checks\.messageTokenCountOperation,[\s\S]{0,100}messageTokenCountDetails:\s*conversationResult\.messageTokenCountDetails/u,
    '実GUI smokeはトークン計測の個別結果を親runnerへ出力してください');
  assert.match(ipc, /ipcMain\.handle\(countConversationBodyTokensChannel,\s*async \(event, input\) => \{\s*assertTrustedSender\(event\)/u);
  assert.match(preload, /countBodyTokens: \(input\) => ipcRenderer\.invoke\('ataraxia:conversation:count-body-tokens', input\)/u);
  assert.equal(english['本文のトークン数を計測'], 'Count body tokens');
  assert.equal(english['単独メッセージ: {0} トークン（履歴は含みません。Tokenizer書式分を含む場合があります）'],
    'Standalone message: {0} tokens (without history; may include tokenizer chat formatting)');
});
