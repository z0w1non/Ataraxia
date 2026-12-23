import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const summary = await readFile(new URL('../../tests-node/electron/gui-smoke-report.js', import.meta.url), 'utf8');
const runner = await readFile(new URL('../../tests-node/run-electron-gui-smoke.js', import.meta.url), 'utf8');
const preload = await readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8');
const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');

test('repeated GUI smoke changes a synthetic workspace file only after its base snapshot', () => {
  assert.match(source, /const guiSmokeArtifactPreviewChangedText\s*=\s*'[^']+'/u, '合成プレビュー本文を定義してください');
  assert.match(source, /captureBaseSnapshot:[\s\S]{0,1800}snapshotStore\.saveTurnSnapshot[\s\S]{0,900}writeTextExclusive/u,
    'base snapshotの保存前後で合成作業ファイルを作成・更新してください');
  assert.match(source, /workspace-artifact-preview-smoke\.md/u);
  assert.match(source, /sessionId === guiSmokeArtifactPreviewTargetSessionId/u,
    'fixtureをpreview対象Sessionだけに作成してください');
  assert.match(source, /request === 'Synthetic GUI conversation request'/u,
    'fixtureを実操作対象のrequest turnだけに作成してください');
  assert.match(source, /gui-smoke-artifact-preview-snapshot/u,
    'fixtureを含むbase/completed snapshotのファイルpathを診断証拠へ記録してください');
});

test('GUI smoke uses the visible Renderer to list and read preview artifacts, then checks inert text and focus return', () => {
  assert.match(source, /conversation-changed-files a/u, '変更ファイルのリンクから開始してください');
  assert.match(source, /dispatchEvent\(new MouseEvent\('contextmenu'/u, '右クリックから開始してください');
  assert.match(source, /workspace-artifact-preview-dialog/u, 'プレビューダイアログを開いてください');
  assert.match(source, /data-read-workspace-artifact-path/u, '各成果物の明示読込操作を使ってください');
  assert.match(source, /SHA-256/u, '本文表示のhashを検査してください');
  assert.match(source, /workspaceArtifactPreviewPath\.textContent\s*===\s*relativePath\s*\+\s*' — SHA-256 '/u,
    'Main側template内でRenderer変数を連結してください');
  assert.match(source, /workspaceArtifactPreviewText\.querySelector\('script'\)/u, 'HTML文字列が実行されずテキスト表示されることを検査してください');
  assert.match(source, /workspaceArtifactPreviewFocusReturned/u, '閉じた後のfocus復帰を確認してください');
  assert.match(source, /workspaceArtifactPreviewUnchangedConversation/u, 'preview前後で会話が不変であることを確認してください');
  assert.match(source, /workspaceArtifactPreviewReadback/u, 'previewの総合判定を作ってください');
});

test('GUI smoke result fails acceptance when preview behavior or readback does not pass', () => {
  assert.match(source, /workspaceArtifactPreviewReadback:/u, 'Main smoke判定へ総合結果を加えてください');
  assert.match(source, /workspaceArtifactPreviewDetails:\s*conversationResult\.workspaceArtifactPreviewDetails/u,
    '失敗時にもpreview操作の個別結果を診断へ含めてください');
  assert.match(summary, /workspaceArtifactPreviewReadback:\s*result\.workspaceArtifactPreviewReadback === true/u,
    '終了summaryにpreviewの実操作結果を含めてください');
  assert.match(runner, /workspaceArtifactPreviewReadback:\s*result\.workspaceArtifactPreviewReadback/u,
    '呼出し側の提出結果へ総合結果を含めてください');
});

test('GUI smoke records individual preview read failures and the opened dialog state', () => {
  assert.match(source, /newFileRead:\s*workspaceArtifactPreviewNewFileRead,\s*changedFileRead:\s*workspaceArtifactPreviewChangedFileRead/u,
    '両方の読込結果を診断へ含めてください');
  assert.match(source, /return \{ succeeded, buttonFound:[\s\S]{0,500}status:/u,
    '内容一致・安全性・状態文言のどこで読込に失敗したかを記録してください');
  assert.match(source, /dialogOpened:\s*workspaceArtifactPreviewListValid/u,
    'ダイアログが実際に開いて一覧が表示された結果を記録してください');
});

test('GUI smoke captures bounded read failure details without changing the user-facing error message', () => {
  assert.match(preload, /recordArtifactPreviewReadFailure/u, 'smoke専用bridgeに読込失敗の記録口を追加してください');
  assert.match(source, /readFailures:\s*window\.ataraxiaGuiSmoke\?\.getArtifactPreviewReadFailures/u,
    '失敗理由を回帰証跡へ追加してください');
  assert.match(projectUi, /recordArtifactPreviewReadFailure\?\.\(\{ code: error\?\.code, message: error\?\.message \}\)/u,
    'Rendererの失敗詳細をsmoke専用bridgeへ渡してください');
});
