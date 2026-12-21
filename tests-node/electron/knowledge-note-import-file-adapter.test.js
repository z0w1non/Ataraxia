import test from 'node:test';
import assert from 'node:assert/strict';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createKnowledgeNoteImportFileAdapter } from '../../src/electron/knowledge-note-import-file-adapter.js';

const paths = createNodePathAdapter();

function setup({ selected = ['/fixture/Note.md'], bytes = Buffer.from('note'), plainBytes = false } = {}) {
  const calls = [];
  const fs = { async realpath(target) { return target; }, async lstat(target) { return {
    isSymbolicLink: () => false, isFile: () => true, size: bytes.length,
  }; }, async readFile(target) { calls.push(target); return plainBytes ? Uint8Array.from(bytes) : Buffer.from(bytes); } };
  const adapter = createKnowledgeNoteImportFileAdapter({ fs, paths, getMainWindow: () => ({ id: 1 }),
    dialog: { async showOpenDialog(...args) { calls.push(args); return { canceled: false, filePaths: selected }; } } });
  return { adapter, calls };
}

test('selects bounded regular UTF-8 text files and returns only their basename and bytes', async () => {
  const { adapter, calls } = setup();
  const result = await adapter.selectAndRead();
  assert.equal(result[0].name, 'Note.md');
  assert.equal(result[0].bytes.toString(), 'note');
  assert.equal(calls.length, 2);
});

test('accepts Web Uint8Array file bytes without Node Buffer assumptions', async () => {
  const bytes = new TextEncoder().encode('portable bytes');
  const { adapter } = setup({ bytes, plainBytes: true });
  const result = await adapter.selectAndRead();
  assert.equal(new TextDecoder().decode(result[0].bytes), 'portable bytes');
});

test('Windowsの実パスの文字大小を許容し異なる実パスを拒否する', async () => {
  const windowsPaths = createNodePathAdapter({ platform: 'win32' });
  const selected = 'C:\\Windows\\TEMP\\Note.md';
  const makeAdapter = (real) => createKnowledgeNoteImportFileAdapter({ paths: windowsPaths, getMainWindow: () => ({}),
    dialog: { async showOpenDialog() { return { canceled: false, filePaths: [selected] }; } },
    fs: { async realpath() { return real; }, async lstat() {
      return { isSymbolicLink: () => false, isFile: () => true, size: 1 };
    }, async readFile() { return Buffer.from('x'); } } });
  assert.equal((await makeAdapter('c:\\Windows\\Temp\\note.md').selectAndRead())[0].name, 'Note.md');
  await assert.rejects(makeAdapter('C:\\Elsewhere\\Note.md').selectAndRead(), { code: 'KNOWLEDGE_IMPORT_PATH_UNSAFE' });
});

test('returns cancellation and rejects symbolic links or unsupported file types', async () => {
  const cancelled = createKnowledgeNoteImportFileAdapter({ fs: { realpath() {}, lstat() {}, readFile() {} }, paths, getMainWindow: () => ({}),
    dialog: { async showOpenDialog() { return { canceled: true, filePaths: [] }; } } });
  assert.equal(await cancelled.selectAndRead(), null);
  const linkedFs = { async realpath(target) { return target; }, async lstat() { return { isSymbolicLink: () => true, isFile: () => true, size: 1 }; }, async readFile() { return Buffer.from('x'); } };
  const linked = createKnowledgeNoteImportFileAdapter({ fs: linkedFs, paths, getMainWindow: () => ({}),
    dialog: { async showOpenDialog() { return { canceled: false, filePaths: ['/fixture/a.txt'] }; } } });
  await assert.rejects(linked.selectAndRead(), { code: 'KNOWLEDGE_IMPORT_PATH_UNSAFE' });
  const { adapter: unsupported } = setup({ selected: ['/fixture/a.exe'] });
  await assert.rejects(unsupported.selectAndRead(), { code: 'KNOWLEDGE_IMPORT_FORMAT_UNSUPPORTED' });
});

test('reads a single bounded ZIP as opaque bytes and requires archives to be selected alone', async () => {
  const archiveBytes = Buffer.from('synthetic zip bytes');
  const { adapter } = setup({ selected: ['/fixture/library.zip'], bytes: archiveBytes });
  const result = await adapter.selectAndRead();
  assert.equal(result.archiveName, 'library.zip');
  assert.deepEqual(result.archiveBytes, archiveBytes);
  const mixed = setup({ selected: ['/fixture/library.zip', '/fixture/note.txt'], bytes: archiveBytes });
  await assert.rejects(mixed.adapter.selectAndRead(), { code: 'KNOWLEDGE_IMPORT_ARCHIVE_SELECTION_INVALID' });
});

test('reads a single bounded World Info JSON as UTF-8 without exposing its selected path', async () => {
  const json = Buffer.from('{"entries":{}}');
  const { adapter } = setup({ selected: ['C:/private/World.json'], bytes: json });
  assert.deepEqual(await adapter.selectAndRead(), { worldInfoName: 'World.json', worldInfoJsonText: json.toString('utf8') });
});

test('returns a single bounded PDF as opaque bytes for the injected text extractor', async () => {
  const bytes = Buffer.from('%PDF-1.4 synthetic');
  const { adapter } = setup({ selected: ['C:/private/Manual.pdf'], bytes });
  const result = await adapter.selectAndRead();
  assert.equal(result.pdfName, 'Manual.pdf');
  assert.deepEqual(result.pdfBytes, bytes);
  const mixed = setup({ selected: ['/fixture/Manual.pdf', '/fixture/note.txt'], bytes });
  await assert.rejects(mixed.adapter.selectAndRead(), { code: 'KNOWLEDGE_IMPORT_ARCHIVE_SELECTION_INVALID' });
});

test('uses a changing synthetic source sequence for repeatable importer GUI smoke', async () => {
  const fixtures = [[{ name: 'one.txt', bytes: Buffer.from('one') }], { worldInfoName: 'World.json', worldInfoJsonText: '{"entries":{}}' },
    { pdfName: 'Manual.pdf', pdfBytes: Buffer.from('%PDF-1.4') }, { cardPngBytes: Buffer.from([137,80,78,71]) }];
  const adapter = createKnowledgeNoteImportFileAdapter({ fs: { realpath() {}, lstat() {}, readFile() {} }, paths,
    getMainWindow: () => ({}), smokeFiles: (index) => fixtures[index] });
  const first = await adapter.selectAndRead();
  assert.equal(first[0].name, fixtures[0][0].name);
  assert.deepEqual(Buffer.from(first[0].bytes), fixtures[0][0].bytes);
  assert.deepEqual(await adapter.selectAndRead(), fixtures[1]);
  const third = await adapter.selectAndRead();
  assert.equal(third.pdfName, fixtures[2].pdfName);
  assert.deepEqual(Buffer.from(third.pdfBytes), fixtures[2].pdfBytes);
  assert.deepEqual(Buffer.from((await adapter.selectAndRead()).cardPngBytes), fixtures[3].cardPngBytes);
});


test('reads a single bounded SillyTavern PNG card as opaque bytes', async () => {
  const bytes=Buffer.from([137,80,78,71,13,10,26,10,1]);
  const {adapter}=setup({selected:['C:/private/Card.PNG'],bytes});
  assert.deepEqual(await adapter.selectAndRead(),{cardPngBytes:bytes});
  const mixed=setup({selected:['/fixture/Card.png','/fixture/note.txt'],bytes});
  await assert.rejects(mixed.adapter.selectAndRead(),{code:'KNOWLEDGE_IMPORT_ARCHIVE_SELECTION_INVALID'});
});


test('allows format-specific single-file byte limits above the ordinary text import aggregate', async () => {
  for (const [selected, bytes, property] of [
    ['/fixture/Card.png', Buffer.alloc(300_000, 1), 'cardPngBytes'], ['/fixture/Manual.pdf', Buffer.alloc(300_000, 1), 'pdfBytes'],
    ['/fixture/World.json', Buffer.alloc(300_000, 32), 'worldInfoJsonText'],
  ]) {
    const {adapter}=setup({selected:[selected],bytes});
    const value=await adapter.selectAndRead();
    assert.ok(value[property]);
    assert.equal(property === 'worldInfoJsonText' ? Buffer.byteLength(value[property]) : value[property].byteLength, bytes.length);
  }
});
