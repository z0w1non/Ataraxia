import test from 'node:test';
import { libraryEntryRange, focusLibraryEntry, stageLibraryCatalogDraft, duplicateLibraryEntry, LIBRARY_OPERATION_GUIDANCE } from '../../src/electron/library-entry-navigation.js';

test('ライブラリの複製候補は元の項目を保持し、大小文字を区別せずID衝突を避ける', () => {
  const entries = [{ id: 'note', title: '見出し', content: '本文', keywords: ['語'] }, { id: 'NOTE-copy' }];
  const result = duplicateLibraryEntry(entries, 'note');
  assert.equal(result[2].id, 'note-copy-2');
  assert.equal(result[2].title, '見出し (2)');
  result[2].keywords.push('別');
  assert.deepEqual(entries[0].keywords, ['語']);
  assert.throws(() => duplicateLibraryEntry(entries, 'missing'));
  assert.throws(() => duplicateLibraryEntry([{ id: 'same' }, { id: 'same' }], 'same'));
  assert.throws(() => duplicateLibraryEntry(entries, '../bad'));
});
import { registerLibraryJsonExportIpc } from '../../src/electron/library-json-export-ipc.js';

test('library export IPC rejects untrusted frames before dispatch', async () => {
  let handler, called = 0, removed;
  const dispose = registerLibraryJsonExportIpc({ ipcMain: { handle: (_, fn) => { handler = fn; }, removeHandler: key => { removed = key; } },
    getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file:///app' } }), exportLibrary: () => ++called });
  await assert.rejects(handler({ sender: { id: 2 }, senderFrame: { parent: null, url: 'file:///app' } }, {}));
  await assert.rejects(handler({ sender: { id: 1 }, senderFrame: { parent: {}, url: 'file:///app' } }, {}));
  assert.equal(called, 0);
  assert.equal(await handler({ sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } }, {}), 1);
  dispose(); assert.equal(removed, 'ataraxia:library:export-json');
});

test('ライブラリは対象別の保存範囲と利用可能な操作を案内する', () => {
  assert.deepEqual(Object.keys(LIBRARY_OPERATION_GUIDANCE).sort(),
    ['common', 'edit-prompt', 'versions', 'quick', 'refinement', 'knowledge', 'memory', 'profile', 'roleplay', 'preset'].sort());
  assert.match(LIBRARY_OPERATION_GUIDANCE.quick, /プロジェクト.*取込/u);
  assert.match(LIBRARY_OPERATION_GUIDANCE.memory, /個人/u);
  assert.match(LIBRARY_OPERATION_GUIDANCE.preset, /全体.*取込/u);
  assert.doesNotMatch(LIBRARY_OPERATION_GUIDANCE.versions, /削除/u);
});

test('ライブラリの操作案内は英語の表示辞書に含まれる', async () => {
  const dictionary = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));
  for (const guidance of Object.values(LIBRARY_OPERATION_GUIDANCE)) assert.ok(dictionary[guidance], guidance);
});

test('ライブラリのJSON編集では一意な項目だけを選択する', () => {
  const json = JSON.stringify([{ id: 'one', name: 'First' }, { id: 'two', name: 'Second' }], null, 2);
  const range = libraryEntryRange(json, { key: 'id', value: 'two' });
  assert.equal(json.slice(range.start, range.end), '"id": "two"');
  assert.equal(libraryEntryRange(json, { key: 'name', value: 'missing' }), null);
  assert.equal(libraryEntryRange('[{"name": "same"}, {"name": "same"}]', { key: 'name', value: 'same' }), null);
  assert.equal(libraryEntryRange('{', { key: 'id', value: 'two' }), null);
});

test('ライブラリから編集項目へ移動しても値は変更しない', async () => {
  const value = JSON.stringify([{ id: 'two' }], null, 2);
  const control = { tagName: 'TEXTAREA', value, focus() { this.focused = true; },
    setSelectionRange(start, end) { this.range = [start, end]; } };
  const document = { querySelector: () => control };
  assert.equal(await focusLibraryEntry(document, { category: 'profile', identity: { key: 'id', value: 'two' } }), true);
  assert.equal(control.value, value);
  assert.equal(control.focused, true);
  assert.equal(value.slice(...control.range), '"id": "two"');
  assert.equal(await focusLibraryEntry(document, { category: 'unknown' }), false);
});

test('ライブラリの候補は初期読込後に同じ編集画面へだけ反映する', async () => {
  let complete, current = true, value = 'initial';
  const loaded = new Promise(resolve => { complete = () => { value = 'loaded'; resolve(); }; });
  const ports = { loaded, isCurrent: () => current, write: next => { value = next; } };
  const staged = stageLibraryCatalogDraft(ports, [{ id: 'draft' }]);
  assert.equal(value, 'initial');
  complete();
  assert.equal(await staged, true);
  assert.equal(value, JSON.stringify([{ id: 'draft' }], null, 2));
  current = false;
  assert.equal(await stageLibraryCatalogDraft(ports, []), false);
  assert.equal(value, JSON.stringify([{ id: 'draft' }], null, 2));
  await assert.rejects(stageLibraryCatalogDraft({ ...ports, loaded: Promise.reject(new Error('load')) }, []));
});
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
  const evidence = { saved: true, fullName: true, accessible: true, contentFits: true, actionSeparated: true, fullTextAvailable: true };
  assert.equal(assessLongSessionLabel(evidence), true);
  for (const key of Object.keys(evidence)) assert.equal(assessLongSessionLabel({ ...evidence, [key]: false }), false, key);
});

test('セッション名は省略し補助情報は長い単語を折り返せる', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.project-sessions button\.ui-button\[data-session-select\] > span,[^}]*> small\s*\{[^}]*min-width:\s*0[^}]*overflow-wrap:\s*anywhere/u);
  assert.match(css, /\.session-row \[data-session-label\]\s*\{[^}]*text-overflow:\s*ellipsis/u);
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
