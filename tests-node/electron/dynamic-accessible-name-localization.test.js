import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('dynamic Project and conversation accessible names use the selected locale', async () => {
  const [source, localeSource] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
  ]);
  const english = JSON.parse(localeSource);
  const contracts = [
    '依頼に添付した参考文書',
    'この依頼から新しいセッションへ分岐: {0}',
    '{0}: 回答候補',
    '最新の選択中回答を改訂',
    '回答の完全なコードブロックをコピー',
    '参考文書を外す: {0}',
    '{0}の状態',
    '{0}の優先度',
    '{0}の会話を書き出す',
    '{0}にプロンプトを取り込む',
    '{0}の共通プロンプト履歴を管理する',
    '{0}から個人メモリを管理する',
    '{0}の作業プロフィール',
    '{0}のモデルパラメータプリセット',
    '{0}、プロジェクト: {1}',
    '固定済み、',
    '未読、',
    '{0}のCoreワークフローを有効にする',
    '{0}の既定作業プロフィール',
    '{0}のセッション一覧',
    '{0}のアーカイブ済みセッション一覧',
    '{0}のその他の操作',
  ];

  for (const sourceText of contracts) {
    assert.equal(typeof english[sourceText], 'string', `English accessible-name translation is missing: ${sourceText}`);
  }
  assert.match(source, /sessionActionsSummary\.setAttribute\('aria-label',\s*formatUi`\$\{session\.title\}のその他の操作`\)/u,
    'セッション操作summaryのaccessible nameには対象セッション名を含めてください');
  assert.match(source, /archivedSessionList\.setAttribute\('aria-label',\s*formatUi`\$\{name\}のアーカイブ済みセッション一覧`\)/u,
    'アーカイブdialog内一覧のアクセシブル名にプロジェクト名を含めてください');
  for (const line of source.split(/\r?\n/u).filter((item) => item.includes("setAttribute('aria-label'"))) {
    if (/[ぁ-んァ-ン一-龯]/u.test(line)) {
      assert.match(line, /(?:translate\(|formatUi`)/u, `Dynamic accessible names must use locale formatting: ${line.trim()}`);
    }
  }
});
