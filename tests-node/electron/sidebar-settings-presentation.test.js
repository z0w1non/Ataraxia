import { projectMenuGroups } from '../../src/electron/react-project-menu.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (name) => readFile(new URL(`../../src/electron/${name}`, import.meta.url), 'utf8');
const [renderer, entries, css] = await Promise.all(['project-ui.js', 'conversation-entry-renderer.js', 'styles.css'].map(read));

test('削除操作はプロジェクトメニューの末尾に置く', () => {
  const actions = projectMenuGroups(String).flat().map((a) => a.id);
  assert.equal(actions.at(-1), 'delete');
  assert.ok(actions.indexOf('rag') < actions.indexOf('delete'));
});

test('固定セッションは名前の前に装飾アイコンを持ち、状態ラベルには固定済みを含めない', async () => {
  const row = await read('react-session-row.js');
  assert.match(row, /session\.pinned[\s\S]{0,100}session-pin-indicator/u);
  const state = row.match(/const state = ([^;]+);/u)?.[1] ?? '';
  assert.doesNotMatch(state, /固定済み/u);
  assert.match(css, /\.session-pin-indicator\s*\{[^}]*position:\s*absolute/u);
  assert.match(css, /#project-panel \.session-row > :is\(\[data-session-select\], \[data-recent-session-select\]\) > \.session-pin-indicator\s*\{[^}]*inset-inline-start:\s*var\(--sidebar-row-padding\)[^}]*width:\s*var\(--sidebar-icon-size\)[^}]*background:\s*currentColor/u,
    '固定アイコンは行の透過背景指定に負けず、プロジェクトアイコンと同じ領域に描画する');
});

test('ワークフロー詳細は枠線を持たず、ロールの経過時間を生成時間として表示する', async () => {
  assert.match(css, /\.conversation-workflow-details\s*\{[^}]*border:\s*0;/u);
  assert.doesNotMatch(entries, /translate\('生成時間'\)\s*\+/u);
  const workflow = await read('react-conversation-workflow.js');
  assert.match(workflow, /formatWorkflowMetrics\(role, translate\)/u);
  assert.match(css, /\.conversation-workflow-details\s*,[^{}]*\{[^}]*background:\s*transparent/u);
});

test('時刻と生成時間は補助色を使い、送信と続きを同じ寸法にする', () => {
  assert.match(css, /\.conversation-generation-duration\s*\{[^}]*color:\s*var\(--secondary-text/u);
  assert.match(css, /#conversation-submit,\s*#continue-reporter,\s*#conversation-stop\s*\{[^}]*width:/u);
});

test('ペルソナとキャラクターの追加にはプラスを使う', async () => {
  const roleplay = await read('react-roleplay-profiles.js');
  assert.match(roleplay, /button\('追加', 'add', \(\) => onAdd\(kind\)/u);
});

test('設定と送信は共通の透過ボタンを使い、送信時の操作状態を区別する', () => {
  assert.match(css, /button\.ui-button\s*\{[^}]*background:\s*transparent[^}]*color:\s*var\(--primary-text/u);
  assert.match(css, /#conversation-submit\.ui-button:hover[^{}]*\{[^}]*background:\s*var\(--icon-hover/u);
  assert.match(css, /\.session-group-spacing\s*\{[^}]*padding-block:/u);
});
