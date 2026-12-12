import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { inflateRawWithLimit } from '../../src/platform/node-raw-deflate.js';
import { createKnowledgeNoteImportApplication as createApplication } from '../../src/application/knowledge-note-import-application.js';
import { createPdfTextExtractor } from '../../src/platform/pdf-text-extractor.js';
import { makeSyntheticPdf } from '../fixtures/synthetic-pdf.js';

const createKnowledgeNoteImportApplication = (dependencies) => createApplication({ ...dependencies, hashText: hashUtf8Sha256, inflateRaw: inflateRawWithLimit });

function makeStoredZip(name, value) {
  const nameBytes = Buffer.from(name);
  const content = Buffer.from(value);
  let crc = 0xffffffff;
  for (const byte of content) { crc ^= byte; for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  crc = (crc ^ 0xffffffff) >>> 0;
  const local = Buffer.alloc(30 + nameBytes.length);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6);
  local.writeUInt16LE(0, 8); local.writeUInt32LE(crc, 14); local.writeUInt32LE(content.length, 18); local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(nameBytes.length, 26); nameBytes.copy(local, 30);
  const central = Buffer.alloc(46 + nameBytes.length);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x800, 8);
  central.writeUInt32LE(crc, 16); central.writeUInt32LE(content.length, 20); central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(nameBytes.length, 28); nameBytes.copy(central, 46);
  const directory = Buffer.concat([central]); const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(directory.length, 12); eocd.writeUInt32LE(local.length + content.length, 16);
  return Buffer.concat([local, content, directory, eocd]);
}

const note = (id) => ({ id, title: id, content: 'Reference content', source: 'fixture', keywords: ['trigger'],
  secondary_keywords: [], regex_keywords: [], secondary_regex_keywords: [], selective_logic: 'and_any',
  case_sensitive: false, match_whole_words: false, exclude_recursion: false, prevent_recursion: false, enabled: true });
const catalog = (notes = []) => ({ schema_version: 1, scan_depth: 1, recursive_scan_enabled: false,
  max_recursion_steps: 2, notes });

function setup(current = catalog([note('existing')]), sourceFiles = [{ name: 'Imported.md', bytes: Buffer.from('Imported note body') }]) {
  const writes = [];
  let read = structuredClone(current);
  const app = createKnowledgeNoteImportApplication({ getCatalog: async () => structuredClone(read),
    saveCatalog: async (_projectName, value) => { writes.push(structuredClone(value)); read = structuredClone(value); return value; },
    readSourceFiles: async () => structuredClone(sourceFiles) });
  return { app, writes, setCatalog(value) { read = structuredClone(value); } };
}

test('previews an import without writing and saves an explicitly reviewed catalog', async () => {
  const { app, writes } = setup();
  const preview = await app.prepareImport({ projectName: 'Alpha' });
  assert.equal(preview.status, 'preview');
  assert.equal(preview.catalog.notes.length, 2);
  assert.equal(writes.length, 0);
  const result = await app.saveReviewed({ projectName: 'Alpha', fingerprint: preview.fingerprint, catalog: preview.catalog });
  assert.equal(result.status, 'saved');
  assert.equal(result.added_count, 1);
  assert.equal(writes[0].notes[1].title, 'Imported');
});

test('Knowledge import Application requires SHA-256 port and has no Node crypto dependency', () => {
  assert.throws(() => createApplication({ getCatalog: async () => catalog(), saveCatalog: async () => catalog(), readSourceFiles: async () => [] }), /SHA-256 port/i);
  const source = readFileSync(new URL('../../src/application/knowledge-note-import-application.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto/u);
});

test('extracts bounded PDF text through an injected Port and requires explicit review before save', async () => {
  const sourceFiles = { pdfName: 'Manual.pdf', pdfBytes: Buffer.from('%PDF-1.4 synthetic') };
  const writes = [];
  const extractionCalls = [];
  const pdfApp = createKnowledgeNoteImportApplication({ getCatalog: async () => catalog(),
    saveCatalog: async (_name, value) => { writes.push(structuredClone(value)); return value; },
    readSourceFiles: async () => sourceFiles,
    extractPdfText: async (bytes, options) => { extractionCalls.push([bytes.byteLength, options]);
      return { content: '## PDFページ 1\nSynthetic PDF note.', source_pages: [1] }; } });
  const preview = await pdfApp.prepareImport({ projectName: 'Alpha' });
  assert.equal(preview.source_format, 'Open WebUI PDF note');
  assert.deepEqual(preview.source_pages, [1]);
  assert.deepEqual(extractionCalls, [[sourceFiles.pdfBytes.byteLength, { maximumExpandedBytes: 16_384 }]]);
  assert.equal(writes.length, 0);
  await pdfApp.importWithReview({ projectName: 'Alpha', review: async (reviewed) => reviewed.catalog });
  assert.equal(writes.length, 1);
});

test('imports actual synthetic PDF pages through PDF.js and preserves page provenance for review', async () => {
  const pdfBytes = makeSyntheticPdf(['first page reference', 'second page reference']);
  const app = createKnowledgeNoteImportApplication({ getCatalog: async () => catalog(), saveCatalog: async (_name, value) => value,
    readSourceFiles: async () => ({ pdfName: 'Two pages.pdf', pdfBytes }), extractPdfText: createPdfTextExtractor() });
  const preview = await app.prepareImport({ projectName: 'Alpha' });
  assert.deepEqual(preview.source_pages, [1, 2]);
  assert.match(preview.catalog.notes[0].content, /## PDFページ 1\nfirst page reference/u);
  assert.match(preview.catalog.notes[0].content, /## PDFページ 2\nsecond page reference/u);
  const noReader = createKnowledgeNoteImportApplication({ getCatalog: async () => catalog(), saveCatalog: async () => catalog(),
    readSourceFiles: async () => ({ pdfName: 'Two pages.pdf', pdfBytes }) });
  await assert.rejects(noReader.prepareImport({ projectName: 'Alpha' }), { code: 'KNOWLEDGE_IMPORT_PDF_READER_REQUIRED' });
});

test('prepares existing project catalog for editing without side effects', async () => {
  const { app, writes } = setup();
  const preview = await app.prepareEdit({ projectName: 'Alpha' });
  assert.equal(preview.status, 'edit');
  assert.equal(preview.catalog.notes[0].id, 'existing');
  assert.equal(preview.fingerprint.length, 64);
  assert.equal(writes.length, 0);
});

test('previews Knowledge ZIP text notes and reports ignored files without extraction or writes', async () => {
  const sourceFiles = { archiveName: 'library.zip', archiveBytes: makeStoredZip('folder/Build.txt', 'Built from ZIP') };
  const { app, writes } = setup(catalog(), sourceFiles);
  const preview = await app.prepareImport({ projectName: 'Alpha' });
  assert.equal(preview.source_format, 'Open WebUI Knowledge Base ZIP');
  assert.deepEqual(preview.catalog.notes.map(({ title, content }) => ({ title, content })), [{ title: 'Build', content: 'Built from ZIP' }]);
  assert.deepEqual(preview.ignored_entries, []);
  assert.equal(writes.length, 0);
});

test('previews SillyTavern World Info JSON through the same explicit review and persistence boundary', async () => {
  const source = { worldInfoName: 'World.json', worldInfoJsonText: JSON.stringify({ entries: {
    1: { comment: 'World rule', key: ['build'], keysecondary: [], content: 'Use the local build guide.', disable: false },
  } }) };
  const { app, writes } = setup(catalog(), source);
  const preview = await app.prepareImport({ projectName: 'Alpha' });
  assert.equal(preview.source_format, 'sillytavern-world-info-json');
  assert.equal(preview.catalog.notes[0].source, 'SillyTavern World Info: World.json');
  assert.equal(writes.length, 0);
  await app.saveReviewed({ projectName: 'Alpha', fingerprint: preview.fingerprint, catalog: preview.catalog });
  assert.equal(writes.length, 1);
});

test('cancellation leaves storage unchanged, stale review and duplicate IDs are rejected', async () => {
  const { app, writes, setCatalog } = setup();
  const preview = await app.prepareImport({ projectName: 'Alpha' });
  assert.deepEqual(await app.importWithReview({ projectName: 'Alpha', review: async () => null }), { status: 'cancelled' });
  assert.equal(writes.length, 0);
  setCatalog(catalog([note('changed')]));
  await assert.rejects(app.saveReviewed({ projectName: 'Alpha', fingerprint: preview.fingerprint,
    catalog: preview.catalog }), { code: 'KNOWLEDGE_CATALOG_STALE' });
  const duplicateApp = createKnowledgeNoteImportApplication({ getCatalog: async () => catalog([note('owui-0e69737474e08092')]),
    saveCatalog: async () => { throw new Error('must not save'); },
    readSourceFiles: async () => [{ name: 'Imported.md', bytes: Buffer.from('Imported note body') }] });
  await assert.rejects(duplicateApp.prepareImport({ projectName: 'Alpha' }), { code: 'KNOWLEDGE_NOTE_DUPLICATE_ID' });
});


test('previews embedded SillyTavern character_book PNG notes through the existing explicit review boundary', async () => {
  const card = { spec: 'chara_card_v2', spec_version: '2.0', data: { name: 'Lore Card', character_book: { entries: [
    { comment: 'Village', keys: ['village'], content: 'A small village.' },
  ] } } };
  const json = Buffer.from(JSON.stringify(card));
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const keyword = Buffer.from('chara\0' + json.toString('base64'), 'ascii');
  const chunk = Buffer.alloc(12 + keyword.length); chunk.writeUInt32BE(keyword.length, 0); chunk.write('tEXt', 4, 'ascii'); keyword.copy(chunk, 8);
  let crc=0xffffffff; for (const byte of chunk.subarray(4,8+keyword.length)) { crc^=byte; for(let i=0;i<8;i+=1) crc=(crc>>>1)^((crc&1)?0xedb88320:0); }
  chunk.writeUInt32BE((crc^0xffffffff)>>>0,8+keyword.length);
  const iend=Buffer.from([0,0,0,0,73,69,78,68,174,66,96,130]);
  const source={ cardPngBytes: Buffer.concat([png,chunk,iend]) }; const writes=[];
  const app=createKnowledgeNoteImportApplication({ getCatalog: async()=>catalog(), saveCatalog: async(_n,v)=>{writes.push(v);return v;}, readSourceFiles:async()=>source });
  const preview=await app.prepareImport({projectName:'Alpha'});
  assert.equal(preview.source_format,'sillytavern-character-book');
  assert.equal(preview.catalog.notes[0].title,'Village');
  assert.equal(writes.length,0);
  await app.saveReviewed({projectName:'Alpha',fingerprint:preview.fingerprint,catalog:preview.catalog});
  assert.equal(writes.length,1);
});


test('routes SillyTavern Character Card JSON with embedded lorebook through review without writing before acceptance', async () => {
  const source={worldInfoName:'Card.json',worldInfoJsonText:JSON.stringify({spec:'chara_card_v2',spec_version:'2.0',data:{name:'Card',character_book:{entries:[
    {comment:'Workshop',keys:['workshop'],content:'Use the west door.'},
  ]}}})}; const writes=[];
  const app=createKnowledgeNoteImportApplication({getCatalog:async()=>catalog(),saveCatalog:async(_n,v)=>{writes.push(v);return v;},readSourceFiles:async()=>source});
  const preview=await app.prepareImport({projectName:'Alpha'});
  assert.equal(preview.source_format,'sillytavern-character-book');
  assert.equal(preview.catalog.notes[0].title,'Workshop'); assert.equal(writes.length,0);
  await app.saveReviewed({projectName:'Alpha',fingerprint:preview.fingerprint,catalog:preview.catalog}); assert.equal(writes.length,1);
});
