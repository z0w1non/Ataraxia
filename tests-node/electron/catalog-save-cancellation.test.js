import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');

class Control {
  listeners = new Map();
  open = false;
  disabled = false;
  value = '';
  textContent = '';
  isConnected = true;
  addEventListener(name, callback) { this.listeners.set(name, callback); }
  removeEventListener(name) { this.listeners.delete(name); }
  showModal() { this.open = true; }
  close() { this.open = false; }
  focus() {}
  emit(name) {
    let prevented = false;
    const result = this.listeners.get(name)?.({ preventDefault() { prevented = true; } });
    return { result, prevented };
  }
}

for (const kind of ['knowledge', 'memory']) {
  test(kind + ' は保存中の取消と二重送信を防ぎ、失敗後は取消できる', async () => {
    const names = kind === 'knowledge'
      ? ['knowledgeNoteImportJson', 'knowledgeNoteImportSummary', 'knowledgeNoteImportStatus',
        'knowledgeNoteImportDialog', 'knowledgeNoteImportSave', 'knowledgeNoteImportForm', 'knowledgeNoteImportCancel']
      : ['personalMemoryCatalogJson', 'personalMemoryManageStatus', 'personalMemoryManageDialog',
        'personalMemoryManageSave', 'personalMemoryManageForm', 'personalMemoryManageCancel'];
    const controls = Object.fromEntries(names.map((name) => [name, new Control()]));
    const trigger = new Control(), projectStatus = new Control();
    let rejectSave, saves = 0;
    const save = () => { saves++; return new Promise((resolve, reject) => { rejectSave = reject; }); };
    const preview = async () => ({ catalog: { notes: [], entries: [] }, fingerprint: 'test' });
    const context = { ...controls, projectStatus, translate: (text) => text, formatUi: () => '',
      window: { ataraxia: { knowledgeNotes: { prepareEdit: preview, saveImport: save },
        personalMemories: { preview, save } } } };
    const name = kind === 'knowledge' ? 'openKnowledgeNoteCatalog' : 'openPersonalMemoryManagement';
    const end = kind === 'knowledge' ? 'async function openPersonalMemoryManagement' : 'async function openAgentProfileManagement';
    const start = source.indexOf('async function ' + name + '(');
    const body = source.slice(start, source.indexOf(end, start));
    runInNewContext(body + '; globalThis.openCatalog = ' + name + ';', context);
    const opening = kind === 'knowledge' ? context.openCatalog('project', trigger, false) : context.openCatalog(trigger);
    await new Promise((resolve) => setImmediate(resolve));
    const prefix = kind === 'knowledge' ? 'knowledgeNoteImport' : 'personalMemoryManage';
    const dialog = controls[prefix + 'Dialog'], form = controls[prefix + 'Form'];
    assert.equal(dialog.open, true);
    const first = form.emit('submit');
    assert.equal(saves, 1);
    form.emit('submit');
    assert.equal(saves, 1);
    controls[prefix + 'Cancel'].emit('click');
    assert.equal(dialog.emit('cancel').prevented, true);
    assert.equal(dialog.open, true);
    rejectSave(new Error('synthetic failure'));
    await first.result;
    controls[prefix + 'Cancel'].emit('click');
    await opening;
    assert.equal(dialog.open, false);
  });
}
