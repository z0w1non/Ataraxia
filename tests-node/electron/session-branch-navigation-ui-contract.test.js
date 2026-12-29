import test from 'node:test';

test('分岐マップの操作は表示・非表示で共通検証する', async () => {
  const [main, shared, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-branch-navigation.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(main.split('inspectSessionBranchNavigation.toString()').length - 1, 2);
  assert.ok(shared.includes('branchDisclosureVerified') && shared.includes('cancelPreservedSelection'));
  assert.ok(runner.includes('sessionBranchNavigation?.passed'));
});
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectConversationBranch } from '../../src/electron/gui-smoke-conversation-checks.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('分岐GUI検査は履歴snapshotと実ファイルの隔離を照合する', async () => {
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  assert.ok(main.includes('branchSnapshotIsolationVerified'));
  assert.ok(main.includes('branchSourceCandidateId'));
});

test('履歴依頼の分岐smokeは依頼単位の操作から隔離Sessionの保存結果まで確認する', async () => {
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  const smoke = inspectConversationBranch.toString();
  assert.ok(smoke, '会話履歴に描画された依頼ごとの分岐buttonを実操作するsmokeを用意してください');
  assert.match(smoke, /find\(\(button\) => button\.closest\('li\[data-entry-kind="user_query"\]'\)[\s\S]*?=== requestText/u,
    '対象の合成依頼に属する分岐buttonを選択してください');
  assert.match(smoke, /branchButton\.click\(\)[\s\S]*?branchSession\?\.parent_session_id === sessionId/u,
    '依頼の分岐操作後に作成完了状態を確認してください');
  assert.match(smoke, /branchSessionButton[\s\S]*?!existingIds\.has\(button\.dataset\.sessionId\)/u,
    '作成されたSessionが元Sessionと異なることを確認してください');
  assert.match(main, /branchSessionCreated: conversationResult\.branchCreated && branchSession\?\.parent_session_id === sessionResult\.sessionId[\s\S]*?branchSessionWorkspaceAndTaskCopied:[\s\S]*?branchConversationTruncatedAtSelectedRequest:/u,
    'smoke受入れに親Sessionとの関係、workspace/taskコピー、選択依頼までの会話隔離を含めてください');
});

test('Session branch mapは安全なRenderer APIから表示し、取消後の選択保持と明示切替を使う', async () => {
  const [html, renderer, branchRenderer, main] = await Promise.all([
    readFile(path.join(root, 'src/electron/index.html'), 'utf8'),
    readFile(path.join(root, 'src/electron/project-ui.js'), 'utf8'),
    readFile(path.join(root, 'src/electron/react-session-branch-map.js'), 'utf8'),
    readFile(path.join(root, 'src/electron/main.js'), 'utf8'),
  ]);
  assert.match(html, /id="session-branch-map-open"[^>]*hidden/u);
  assert.match(html, /<dialog id="session-branch-map-dialog"[^>]*aria-labelledby="session-branch-map-title"[^>]*aria-describedby="session-branch-map-description"/u);
  assert.match(html, /id="session-branch-map-cancel"[^>]*autofocus/u);
  assert.match(html, /id="session-branch-map-select"[^>]*disabled/u);
  assert.match(renderer, /window\.ataraxia\.sessions\.getBranchNavigation\(projectName, sessionId\)/u);
  assert.match(renderer, /sessionBranchMapDialog\.showModal\(\)/u);
  assert.match(renderer, /connectDialogFocusReturn\(sessionBranchMapDialog, \(\) => sessionBranchMapOpen\)/u);
  assert.match(renderer, /sessionBranchMapCancel\.addEventListener\('click', \(\) => closeSessionBranchMap\('cancelled'\)\)/u);
  assert.match(renderer, /function closeSessionBranchMap\(reason\)[\s\S]*?sessionBranchMapDialog\.close\(reason\)[\s\S]*?trigger\.focus\(\)/u);
  assert.match(renderer, /if \(!sessionBranchMapDialog\.open && pendingSessionBranchMap\)/u);
  assert.match(renderer, /renderReactElements\(sessionBranchMapList, \[reactRuntime\.createSessionBranchMap/u);
  assert.match(renderer, /pendingSessionBranchMap\.selectedSessionId = id/u);
  assert.match(branchRenderer, /aria-current/u);
  assert.match(branchRenderer, /aria-expanded/u);
  assert.match(renderer, /await selectSession\(pending\.projectName, target\)/u);
  assert.match(main, /sessionBranchNavigationResult\.cancelPreservedSelection/u);
  assert.match(main, /sessionBranchNavigationResult\.switchedToParent/u);
  assert.match(main, /sessionBranchNavigationResult\.branchDisclosureVerified/u);
  assert.match(main, /sessionBranchNavigationWorks:/u);
  assert.match(main, /gui-smoke-branch-navigation-failed[\s\S]{0,180}error\?\.message/u,
    '実画面のbranch smokeが失敗した時に待機状態の説明を診断ログへ残してください');
  const smoke = await readFile(path.join(root, 'src/electron/gui-smoke-branch-navigation.js'), 'utf8');
  assert.ok(smoke, '実際のElectron分岐マップsmoke経路があること');
  assert.match(smoke, /branchButton\.click\(\);[\s\S]*?await waitFor\([\s\S]*?'branch Session selected'\)/u);
  assert.match(smoke, /dialog\.querySelectorAll\('\[data-session-branch-choice\]'\)[\s\S]*?dataset\.sessionBranchChoice === parentId/u);
  assert.match(smoke, /await waitFor\(\(\) => document\.activeElement === open, 'cancel focus returned'\)/u);
});
