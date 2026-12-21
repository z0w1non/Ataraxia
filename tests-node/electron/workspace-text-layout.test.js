import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessWorkspaceTextLayout, assessWorkspaceTextSamples } from '../../src/electron/gui-smoke-workspace-text-layout.js';
import { assessLongProjectLabel, createGuiSmokeProjectName } from '../../src/electron/gui-smoke-project-accordion.js';
import { assessLongSessionLabel } from '../../src/electron/gui-smoke-session-management.js';

test('表示・非表示のSession操作は共通実行器を使い個別結果を検証する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const calls = [...main.matchAll(/\$\{inspectSessionManagement\.toString\(\)\}/gu)];
  assert.equal(calls.length, 2, '表示と非表示で同じSession操作を実行する');
  for (const key of ['renameInvalidRejected', 'renameCancelled', 'renameSaved', 'tagsCancelled',
    'tagsInvalidRejected', 'tagsSaved', 'statusSaved', 'prioritySaved', 'pinnedSaved', 'unreadSaved', 'classificationRestored']) {
    assert.ok(main.includes(`result.sessionManagement.${key}`), `${key}の個別結果を保持する`);
  }
  assert.ok(main.includes('assessLongSessionLabel(sessionManagementProbe.longLabel)'));
  assert.ok(main.includes('assessLongSessionLabel(result.sessionManagement.longLabel)'));
});

test('長いセッション名は保存後も行内に収まり操作アイコンと重ならない', () => {
  const evidence = { saved: true, fullName: true, accessible: true, contentFits: true, actionSeparated: true };
  assert.equal(assessLongSessionLabel(evidence), true);
  for (const key of Object.keys(evidence)) assert.equal(assessLongSessionLabel({ ...evidence, [key]: false }), false, key);
});

test('セッション名と補助情報は長い単語を折り返せる', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.project-sessions button\.ui-button\[data-session-select\] > span,[^}]*> small\s*\{[^}]*min-width:\s*0[^}]*overflow-wrap:\s*anywhere/u);
});

test('GUI検査の改名先は言語別再起動でも同じ64文字の名前を使う', () => {
  assert.equal(createGuiSmokeProjectName('12345678abcdef'), 'Smoke-12345678');
  const renamed = createGuiSmokeProjectName('12345678abcdef', true);
  assert.equal(renamed.length, 64);
  assert.equal(renamed, createGuiSmokeProjectName('12345678fedcba', true));
  assert.ok(renamed.startsWith('Smoke-12345678-Renamed'));
});

test('長いプロジェクト名は省略されても全名をツールチップで確認できる', () => {
  const evidence = { fullName: true, truncated: true, tooltipMatches: true, labelSeparated: true };
  assert.equal(assessLongProjectLabel(evidence), true);
  for (const key of Object.keys(evidence)) assert.equal(assessLongProjectLabel({ ...evidence, [key]: false }), false, key);
});

test('長いプロジェクト名でも名前変更ダイアログの入力欄が横にはみ出さない', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.project-rename-dialog label\s*\{[^}]*min-width:\s*0[^}]*overflow-wrap:\s*anywhere/u);
  assert.match(css, /\.project-rename-dialog input\s*\{[^}]*min-width:\s*0/u);
});

const sample = () => ({ projects: { visible: true, textCount: 2, overlaps: [], controlOverlaps: [] },
  conversation: { visible: true, textCount: 3, overlaps: [], controlOverlaps: [] } });

test('作業画面の文字配置は両領域の表示と交差なしを要求する', () => {
  assert.equal(assessWorkspaceTextLayout(sample()), true);
  assert.equal(assessWorkspaceTextLayout(null), false);
  for (const surface of ['projects', 'conversation']) {
    const hidden = sample(); hidden[surface].visible = false;
    assert.equal(assessWorkspaceTextLayout(hidden), false);
    const empty = sample(); empty[surface].textCount = 0;
    assert.equal(assessWorkspaceTextLayout(empty), false);
    const overlap = sample(); overlap[surface].overlaps.push(['label', 'button']);
    assert.equal(assessWorkspaceTextLayout(overlap), false);
    const controlOverlap = sample(); controlOverlap[surface].controlOverlaps.push(['button', 'label']);
    assert.equal(assessWorkspaceTextLayout(controlOverlap), false);
  }
});

test('作業画面の証拠は全代表サイズを一度ずつ必要とする', () => {
  const samples = ['regular', 'minimum', 'zoom-main', 'zoom-main-max-conversation-text']
    .map((name) => ({ name, workspaceTextLayout: sample() }));
  assert.equal(assessWorkspaceTextSamples(samples), true);
  assert.equal(assessWorkspaceTextSamples(samples.slice(1)), false);
  assert.equal(assessWorkspaceTextSamples([...samples, samples[0]]), false);
  assert.equal(assessWorkspaceTextSamples(samples.map((item) => ({ ...item, workspaceTextLayout: null }))), false);
});
