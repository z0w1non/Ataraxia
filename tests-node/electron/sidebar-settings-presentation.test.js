import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (name) => readFile(new URL(`../../src/electron/${name}`, import.meta.url), 'utf8');
const [html, renderer, entries, css] = await Promise.all(['index.html', 'project-ui.js', 'conversation-entry-renderer.js', 'styles.css'].map(read));

test('削除操作はプロジェクトメニューの末尾に置き、見出しを読み上げ名に残す', () => {
  assert.doesNotMatch(html, /<h2 id="projects-title">/u);
  assert.match(html, /<section aria-label="プロジェクト">/u);
  assert.match(renderer, /projectActionsMenu\.append\(deleteProjectButton\);/u);
  assert.ok(renderer.lastIndexOf('projectActionsMenu.append(deleteProjectButton)') > renderer.lastIndexOf('projectActionsMenu.insertBefore(projectRagButton'));
});

test('固定セッションは名前の前に装飾アイコンを持ち、状態ラベルには固定済みを含めない', () => {
  assert.match(renderer, /session\.pinned[\s\S]{0,250}session-pin-indicator/u);
  const state = renderer.match(/stateLabel\.textContent = ([^;]+);/u)?.[1] ?? '';
  assert.doesNotMatch(state, /固定済み/u);
  assert.match(css, /\.session-pin-indicator\s*\{[^}]*position:\s*absolute/u);
});

test('ワークフロー詳細は枠線を持たず、ロールの経過時間を生成時間として表示する', () => {
  assert.match(css, /\.conversation-workflow-details\s*\{[^}]*border:\s*0;/u);
  assert.doesNotMatch(entries, /translate\('生成時間'\)\s*\+/u);
  assert.match(entries, /roleResult\.elapsedMs/u);
  assert.match(css, /\.conversation-workflow-details\s*,[^{}]*\{[^}]*background:\s*transparent/u);
});

test('時刻と生成時間は補助色を使い、送信と続きを同じ寸法にする', () => {
  assert.match(css, /\.conversation-generation-duration\s*\{[^}]*color:\s*var\(--secondary-text/u);
  assert.match(css, /#conversation-submit,\s*#continue-reporter\s*\{[^}]*width:/u);
});

test('ペルソナとキャラクターの追加にはプラスを使う', async () => {
  const roleplay = await read('roleplay-ui.js');
  assert.match(roleplay, /button\('追加', 'add', \(\) => edit\(kind, null, refresh\)\)/u);
});

test('設定と送信の重要操作には共有の反転スタイルを適用する', () => {
  assert.match(css, /#settings-panel button\.ui-button[^{}]*\{[^}]*background:\s*var\(--accent/u);
  assert.match(css, /#conversation-submit\.ui-button[^{}]*\{[^}]*background:\s*var\(--accent/u);
  assert.match(css, /\.session-group-spacing\s*\{[^}]*padding-block:/u);
});
