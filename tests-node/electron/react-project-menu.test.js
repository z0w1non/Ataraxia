import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProjectMenuItems, ProjectRowHeader, ProjectRenameFields, ProjectProfileFields, ProjectArchiveFields, QuickRequestFields, projectMenuGroups, organizeProjectMenu } from '../../src/electron/react-project-menu.js';

test('プロジェクト操作は分類順と既存の操作識別子を維持する', () => {
  const groups = projectMenuGroups((key) => key);
  const html = renderToStaticMarkup(createElement(ProjectMenuItems, { groups }));
  assert.deepEqual(groups.map((group) => group.map((action) => action.id)), [
    ['open-directory', 'rename', 'create'], ['archived', 'import'], ['common', 'edit-prompt', 'import-prompt', 'versions'],
    ['permissions', 'profile', 'rag', 'knowledge', 'import-knowledge', 'quick', 'refinement'], ['delete'],
  ]);
  for (const attribute of ['data-rename-project', 'data-create-session', 'data-edit-common-prompt',
    'data-project-agent-permissions', 'data-project-agent-profile', 'data-project-rag-settings', 'data-delete-project']) {
    assert.ok(html.includes(attribute), attribute);
  }
  assert.equal((html.match(/role="group"/gu) ?? []).length, 7);
});

test('プロジェクト操作は第1階層を短縮し全操作を一度ずつ保持する', () => {
  const groups = projectMenuGroups(key => key, 'sample');
  const menu = organizeProjectMenu(groups, { sessions: 'セッション管理', library: 'ライブラリ', settings: '設定' });
  assert.deepEqual(menu.map(item => item.id), ['create', 'import', 'archived', 'rename', 'open-directory', 'prompts', 'knowledge', 'quick', 'refinement', 'settings', 'delete']);
  assert.deepEqual(menu.flatMap(item => item.actions ?? [item]).map(item => item.id).sort(),
    groups.flat().map(item => item.id).sort());
});

test('クイックリクエスト編集は保存と取込確認を分離し入力上限を維持する', () => {
  const html = renderToStaticMarkup(createElement(QuickRequestFields, {
    titleId: 'quick-title', title: '管理', catalogLabel: '保存用', save: '保存', importLabel: '取込',
    preview: '確認', cancelPreview: '取消', close: '閉じる',
  }));
  assert.match(html, /data-quick-request-catalog=""/u);
  assert.match(html, /maxLength="1048576"/iu);
  assert.match(html, /data-quick-request-import=""/u);
  assert.match(html, /maxLength="4194304"/iu);
  assert.match(html, /role="status"/u);
  assert.equal((html.match(/type="submit"/gu) ?? []).length, 1);
});

test('アーカイブ一覧は専用の名前付き一覧と閉じる操作を持つ', () => {
  const html = renderToStaticMarkup(createElement(ProjectArchiveFields, {
    titleId: 'archive-title', title: 'アーカイブ', close: '閉じる', accessible: '対象',
  }));
  assert.match(html, /id="archive-title"/u);
  assert.match(html, /aria-label="閉じる"/u);
  assert.match(html, /data-archived-session-list=""/u);
  assert.match(html, /aria-label="対象"/u);
  assert.match(html, /aria-live="polite"/u);
});

test('プロジェクトプロフィールは読込前の保存を無効にする', () => {
  const html = renderToStaticMarkup(createElement(ProjectProfileFields, {
    titleId: 'profile-title', title: '既定', description: '説明', label: '選択', accessible: '対象',
    save: '保存', cancel: '取消',
  }));
  assert.match(html, /id="profile-title"/u);
  assert.match(html, /aria-label="対象"/u);
  assert.match(html, /data-project-profile-save=""[^>]*disabled=""/u);
  assert.match(html, /role="status"/u);
});

test('プロジェクト見出しは展開状態と操作対象を識別できる', () => {
  const html = renderToStaticMarkup(createElement(ProjectRowHeader, {
    name: 'sample', moreLabel: '操作', createLabel: '新規', createAccessible: '新規作成', accessible: 'sampleの操作',
  }));
  assert.match(html, /aria-expanded="true"/u);
  assert.match(html, /aria-controls="project-sessions-sample"/u);
  assert.match(html, /popovertarget="project-actions-sample"/iu);
  assert.match(html, /id="project-actions-sample"[^>]*popover="auto"/u);
  assert.match(html, /data-project-actions-trigger=""/u);
  assert.match(html, /data-project-label=""/u);
});

test('改名フォームは入力制約とエラー表示、送信と取消を備える', () => {
  const html = renderToStaticMarkup(createElement(ProjectRenameFields, {
    titleId: 'title', errorId: 'error', title: '改名', label: '新しい名前', submit: '変更', cancel: '取消',
  }));
  assert.match(html, /id="title"/u);
  assert.match(html, /id="error"[^>]*role="alert"|role="alert"[^>]*id="error"/u);
  assert.match(html, /data-rename-input=""/u);
  assert.match(html, /maxLength="64"/iu);
  assert.match(html, /required=""/u);
  assert.match(html, /type="submit"/u);
  assert.match(html, /type="button"/u);
  const pattern = html.match(/pattern="([^"]+)"/u)?.[1];
  const constraint = new RegExp(`^${pattern}$`, 'v');
  assert.equal(constraint.test('sample-name_1'), true);
  assert.equal(constraint.test('../sample'), false);
  assert.equal(constraint.test('a'.repeat(65)), false);
});
