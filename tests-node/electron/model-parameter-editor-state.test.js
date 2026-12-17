import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createModelParameterEditorState } from '../../src/electron/model-parameter-editor-state.js';

test('読込中の変更を無視し、個人プリセットの編集と保存を追跡する', () => {
  const editor = createModelParameterEditorState();
  assert.deepEqual(editor.read(), { initialized: false, loading: false, saving: false, dirty: false, presetId: '', origin: '' });
  editor.beginLoad();
  editor.change({ temperature: 1 });
  assert.equal(editor.read().dirty, false);
  assert.equal(editor.canOverwrite('personal'), false);
  editor.finishLoad({ temperature: 0.5, stop: [] }, { id: 'personal', origin: 'user' });
  assert.equal(editor.canOverwrite('personal'), false);
  editor.change({ stop: [], temperature: 0.7 });
  assert.equal(editor.read().dirty, true);
  assert.equal(editor.canOverwrite('personal'), true);
  assert.equal(editor.canOverwrite('other'), false);
  assert.equal(editor.beginSave('personal'), true);
  assert.equal(editor.canOverwrite('personal'), false);
  editor.failSave();
  assert.equal(editor.canOverwrite('personal'), true, '保存失敗時は編集を保持する');
  assert.equal(editor.beginSave('personal'), true);
  editor.saved({ temperature: 0.7, stop: [] }, { temperature: 0.8, stop: [] });
  assert.equal(editor.read().dirty, true, '保存中の追加編集を消さない');
  editor.change({ temperature: 0.7, stop: [] });
  assert.equal(editor.read().dirty, false);
  editor.finishLoad({ temperature: 0.5 }, { id: 'default', origin: 'builtin' });
  editor.change({ temperature: 1 });
  assert.equal(editor.canOverwrite('default'), false);
});

test('読込失敗後は編集・上書きを許可せず、再読込で復帰する', () => {
  const editor = createModelParameterEditorState();
  editor.finishLoad({ seed: 1 }, { id: 'personal', origin: 'user' });
  editor.beginLoad();
  editor.failLoad();
  editor.change({ seed: 2 });
  assert.equal(editor.read().initialized, false);
  assert.equal(editor.canOverwrite('personal'), false);
  editor.finishLoad({ seed: 2 }, { id: 'personal', origin: 'user' });
  assert.equal(editor.read().initialized, true);
});

test('実GUIは編集後にだけ個人プリセットを保存し、成功後に再び無効化する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const presets = await readFile(new URL('../../src/electron/gui-smoke-model-presets.js', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(main, /inspectModelPresetManagement\.toString\(\)/u);
  assert.match(presets, /personalPresetDirtyEnabled/u);
  assert.match(presets, /personalPresetSaved[^;]*presetSave\.disabled/u);
  assert.match(ui, /modelParameterEditor\.beginLoad\(\)/u);
  assert.match(ui, /modelParameterEditor\.beginSave\(presetId\)/u);
  assert.match(ui, /modelParameterEditor\.saved\(values, readModelParameterValues\(\)\)/u);
});
