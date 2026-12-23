import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { projectMenuGroups } from '../../src/electron/react-project-menu.js';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const preload = await readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8');
const ipc = await readFile(new URL('../../src/electron/project-ipc.js', import.meta.url), 'utf8');
const fileAdapter = await readFile(new URL('../../src/electron/knowledge-note-import-file-adapter.js', import.meta.url), 'utf8');
const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('Projectから知識メモ編集・各対応形式の取込を開き、review保存と取消を操作可能にする', () => {
  const actions = projectMenuGroups(String).flat();
  assert.ok(actions.some((a) => 'data-edit-knowledge-notes' in a.attributes));
  assert.ok(actions.some((a) => 'data-import-knowledge-notes' in a.attributes));
  assert.match(renderer, /openKnowledgeNoteCatalog\(name, editKnowledgeNotesButton, false\)/u);
  assert.match(renderer, /openKnowledgeNoteCatalog\(name, importKnowledgeNotesButton, true\)/u);
  assert.match(renderer, /knowledgeNoteImportDialog\.showModal\(\)/u);
  assert.match(renderer, /knowledgeImportDetails\.push\(formatUi`PDFページ: \$\{preview\.source_pages\.join\('、'\)\}`\)/u);
  assert.match(renderer, /knowledgeNoteImportStatus\.textContent = knowledgeImportDetails\.join\('、'\)/u);
  assert.match(renderer, /\$\{preview\.source_format\}からの候補/u);
  assert.match(renderer, /preview\.source_pages\?\.length/u);
  assert.match(renderer, /PDFページ: \$\{preview\.source_pages\.join\('、'\)\}/u);
  assert.ok(actions.some((a) => a.label === '知識メモを取り込む'));
  assert.match(fileAdapter, /extensions: \['md', 'txt', 'pdf', 'zip', 'json', 'png'\]/u);
  assert.match(renderer, /knowledgeNoteImportCancel\.addEventListener\('click', cancel\)/u);
  assert.match(renderer, /knowledgeNoteImportForm\.addEventListener\('submit', submit\)/u);
  assert.match(html, /<dialog id="knowledge-note-import-dialog" aria-labelledby="knowledge-note-import-title" class="ui-dialog">/u);
  assert.match(html, /id="knowledge-note-import-cancel" type="button" autofocus/u);
  assert.match(html, /id="knowledge-note-import-save" type="submit"/u);
});

test('PreloadとMainは知識メモ用の限定した型付きIPCだけを公開する', () => {
  assert.match(preload, /prepareEdit: \(projectName\) => ipcRenderer\.invoke\('ataraxia:knowledge-notes:prepare-edit', projectName\)/u);
  assert.match(preload, /previewImport: \(projectName\) => ipcRenderer\.invoke\('ataraxia:knowledge-notes:preview-import', projectName\)/u);
  assert.match(preload, /saveImport: \(input\) => ipcRenderer\.invoke\('ataraxia:knowledge-notes:save-import', input\)/u);
  assert.match(ipc, /assertTrustedSender\(event\);\s*return knowledgeNoteImportApplication\.prepareEdit/u);
  assert.match(ipc, /assertTrustedSender\(event\);\s*return knowledgeNoteImportApplication\.prepareImport/u);
  assert.match(ipc, /assertTrustedSender\(event\);\s*return knowledgeNoteImportApplication\.saveReviewed/u);
});

test('可視GUI smokeはCharacter Card JSONの埋込Lorebookをreviewして保存・再読込する', () => {
  assert.match(main, /Synthetic Character Card JSON note reviewed in visible UI\./u,
    'JSON card fixtureを本番file adapterから知識メモ取込へ通してください');
  assert.match(main, /knowledgeCharacterCardJsonPreviewShown/u,
    'JSON cardのsource formatと候補本文を表示で確認してください');
  assert.match(main, /knowledgeCharacterCardJsonPersisted/u,
    'JSON cardの編集済み内容を保存後に読み戻してください');
  assert.match(main, /knowledgeCharacterCardJsonPreviewShown: sessionResult\.knowledgeCharacterCardJsonPreviewShown/u,
    'JSON cardの表示結果をGUI smoke受入条件へ接続してください');
  assert.match(main, /knowledgeCharacterCardJsonPersisted: sessionResult\.knowledgeCharacterCardJsonPersisted/u,
    'JSON cardの再読込結果をGUI smoke受入条件へ接続してください');
  assert.match(main, /knowledgeCharacterCardJsonPreviewShown: checks\.knowledgeCharacterCardJsonPreviewShown/u,
    'JSON cardの表示結果を診断証拠へ出力してください');
  assert.match(main, /knowledgeCharacterCardJsonPersisted: checks\.knowledgeCharacterCardJsonPersisted/u,
    'JSON cardの再読込結果を診断証拠へ出力してください');
  assert.match(main, /knowledgeCharacterCardJsonCancelPreserved/u,
    'JSON card取込の取消で保存内容が不変であることを確認してください');
  assert.match(main, /knowledgeCharacterCardJsonCancelPreserved: sessionResult\.knowledgeCharacterCardJsonCancelPreserved/u,
    'JSON card取消結果をGUI smoke受入条件へ接続してください');
  const checkStart = main.indexOf('const checks = {');
  const checkEnd = main.indexOf('\n    };', checkStart);
  const requiredChecks = main.slice(checkStart, checkEnd);
  assert.match(requiredChecks, /knowledgeCharacterCardJsonImportPassed:\s*sessionResult\.knowledgeCharacterCardJsonPreviewShown\s*=== true\s*&&\s*sessionResult\.knowledgeCharacterCardJsonCancelPreserved\s*=== true\s*&&\s*sessionResult\.knowledgeCharacterCardJsonPersisted\s*=== true/u,
    'JSON埋込Lorebookのpreview・取消・保存をGUI成功判定へ必須接続してください');
});

test('可視GUI smokeは所有確認済み一時領域の実ファイルをNode filesystemで選択・読込する', () => {
  assert.match(main, /const selectedPath = nodePaths\.join\(getGuiSmokeDirectory\(\), fileName\);\s*await fsPromises\.writeFile\(selectedPath, fixture\.bytes, \{ flag: 'wx' \}\)/u,
    '合成fixtureをGUI smoke所有領域へ新規作成してください');
  assert.match(main, /knowledgeNoteImportSmokeDialog/u,
    '合成選択pathをElectron dialog契約から返してください');
  assert.match(main, /fs: fsPromises/u,
    'GUI smokeでもNode filesystemによる本番file adapterの実検証経路を使ってください');
  assert.match(main, /dialog: isGuiSmokeMode\(\) \? knowledgeNoteImportSmokeDialog : dialog/u,
    'GUI smokeから本番file adapterのdialog選択経路を通してください');
  assert.doesNotMatch(main, /createKnowledgeNoteImportFileAdapter\([\s\S]{0,220}smokeFiles:/u,
    '変換済みsourceオブジェクトを返すsmokeFiles shortcutを除去してください');
});
