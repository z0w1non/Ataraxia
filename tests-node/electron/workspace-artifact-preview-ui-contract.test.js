import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createWorkspaceFileOpener } from '../../src/electron/workspace-file-opener.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

test('実ファイルのハッシュ不一致・親リンク・範囲外ではシェルを呼ばない', async () => {
  const calls = [];
  let link = false;
  const access = createWorkspaceFileOpener({ projectRoot: '/projects', paths: createNodePathAdapter({ platform: 'linux' }),
    shell: { showItemInFolder: file => calls.push(file), openPath: file => { calls.push(file); return ''; } },
    fileSystem: { inspectPath: async path => ({ isDirectory: !path.endsWith('.md'), isFile: path.endsWith('.md'),
      size: 3, isSymbolicLink: link && path.endsWith('workspace') }), hashFile: async () => 'abc' } });
  const item = { relative_path: 'result.md', byte_length: 3, sha256: 'abc' };
  await assert.rejects(access('/projects/a', { ...item, sha256: 'wrong' }, 'open'));
  await assert.rejects(access('/projects/a', { ...item, relative_path: '../result.md' }, 'open'));
  link = true;
  await assert.rejects(access('/projects/a', item, 'reveal'));
  assert.deepEqual(calls, []);
  link = false;
  for (const action of ['open', 'reveal']) await access('/projects/a', item, action);
  assert.deepEqual(calls, Array(2).fill('/projects/a/workspace/result.md'));
});

const root = new URL('../../', import.meta.url);
const [renderer, html, locale] = await Promise.all([
  readFile(new URL('src/electron/project-ui.js', root), 'utf8'),
  readFile(new URL('src/electron/index.html', root), 'utf8'),
  readFile(new URL('locales/electron-ui-static-en.json', root), 'utf8'),
]);

test('completed candidate offers preview through trusted list/read APIs and renders content as text', () => {
  assert.match(renderer, /listWorkspaceArtifacts\(\s*session\.projectName,\s*session\.id,\s*entryIndex,\s*candidateId\)/u);
  assert.match(renderer, /readWorkspaceArtifact\(pending\.session\.projectName/u);
  assert.match(renderer, /workspaceArtifactPreviewText\.textContent\s*=\s*result\.content/u);
  assert.match(renderer, /workspaceArtifactPreviewPath\.textContent\s*=\s*formatUi`\$\{result\.relative_path\} — SHA-256 \$\{result\.sha256\}`/u,
    'formatUiをtagged templateとして呼び出してください');
  assert.doesNotMatch(renderer, /workspaceArtifactPreviewText\.innerHTML\s*=/u);
  assert.match(renderer, /作業対象は変更されていません/u);
  assert.match(html, /id="workspace-artifact-preview-dialog"[^>]*aria-labelledby=/u);
  assert.match(html, /id="workspace-artifact-preview-close"[^>]*autofocus/u);
});

test('late list success or failure cannot open a preview for a changed session or candidate', () => {
  const catchBlock = renderer.match(/catch\s*\{([\s\S]*?)\}\s*finally\s*\{\s*previewArtifactsButton/u)?.[1] ?? '';
  assert.match(catchBlock, /selectedSession\?\.projectName\s*===\s*session\.projectName/u);
  assert.match(catchBlock, /candidate\.id\s*===\s*candidateId/u);
  assert.match(catchBlock, /workspaceArtifactPreviewDialog\.showModal\(\)/u);
});

test('preview status messages used for unsupported and oversized artifacts have locale translations', () => {
  const translations = JSON.parse(locale);
  for (const message of ['対応していないファイル形式です。', 'サイズ上限を超えています。']) {
    assert.equal(typeof translations[message], 'string', `${message} needs a locale translation`);
  }
});
