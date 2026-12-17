import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectConversationBranch, inspectExpandedComposer } from '../../src/electron/gui-smoke-conversation-checks.js';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('会話smokeはpreset付きの対象依頼から分岐し、更新後も同じSession行の実行状態を待つ', () => {
  assert.ok(/closest\('li\[data-entry-kind="user_query"\]'\)[\s\S]{0,180}=== requestText/u.test(inspectConversationBranch.toString())
    && /inspectConversationBranch\.toString\(\)\}\)\([\s\S]{0,180}Synthetic GUI conversation request/u.test(source),
    'presetを設定して実行した依頼の行から分岐してください');
  assert.ok(/aria-busy'\)\s*!==\s*'false'/u.test(source),
    'Sessionへ戻る前に送信元Workflowの完了状態を待ってください');
});

test('保存後の候補検査は先頭依頼を使わず合成会話依頼と候補IDへ結び付ける', () => {
  assert.ok(/const persistedSmokeRequest\s*=\s*conversationAfterRename\.entries\.find\(\(entry\)\s*=>\s*entry\.kind\s*===\s*'user_query'\s*&&\s*entry\.body\s*===\s*'Synthetic GUI conversation request'\)/u.test(source));
  assert.ok(/candidate\.id\s*===\s*conversationResult\.candidateFavoriteId/u.test(source));
  assert.ok(/persistedSmokeRequest\?\.response_candidates/u.test(source));
});

test('閉じる操作後のfocus確認はBrowser dialogのclose処理完了を待つ', () => {
  assert.match(source, /inspectExpandedComposer\.toString\(\)/u);
  assert.match(inspectExpandedComposer.toString(), /while \(Date\.now\(\) < deadline && \(dialog\.open \|\| document\.activeElement !== expandButton\)\)/u);
  assert.ok(/autocompleteAcceptDeadline[\s\S]{0,360}document\.activeElement\s*!==\s*input/u.test(source));
  assert.ok(/conversationFocusDeadline[\s\S]{0,180}document\.activeElement\s*!==\s*input/u.test(source));
});
