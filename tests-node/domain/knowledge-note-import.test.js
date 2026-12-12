import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { inflateRawSync } from 'node:zlib';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { convertOpenWebUiKnowledgeTextFiles as convertTextFiles, convertOpenWebUiKnowledgeZipBytes as convertZipBytes,
  convertOpenWebUiKnowledgePdfBytes as convertPdfBytes, convertSillyTavernWorldInfoJson as convertWorldInfo,
  convertSillyTavernCharacterBook as convertCharacterBook, convertSillyTavernJsonToKnowledgeNotes as convertCardJson } from '../../src/domain/knowledge-note-import.js';

const convertOpenWebUiKnowledgeTextFiles = (...args) => convertTextFiles(...args, hashUtf8Sha256);
const convertOpenWebUiKnowledgeZipBytes = (...args) => convertZipBytes(...args, hashUtf8Sha256, inflateRawSync);
const convertOpenWebUiKnowledgePdfBytes = (...args) => convertPdfBytes(...args, hashUtf8Sha256);
const convertSillyTavernWorldInfoJson = (...args) => convertWorldInfo(...args, hashUtf8Sha256);
const convertSillyTavernCharacterBook = (input) => convertCharacterBook({ ...input, hashText: hashUtf8Sha256 });
const convertSillyTavernJsonToKnowledgeNotes = (...args) => convertCardJson(...args, hashUtf8Sha256);

const crc32 = (bytes) => {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
};

function makeZip(entries) {
  const localParts = []; const directoryParts = []; let localOffset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const content = Buffer.from(entry.content ?? '', 'utf8');
    const compressed = entry.method === 0 ? content : deflateRawSync(content);
    const crc = crc32(content);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(entry.method ?? 8, 8); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(name.length, 26); name.copy(local, 30);
    localParts.push(local, compressed);
    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8); central.writeUInt16LE(entry.method ?? 8, 10); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(name.length, 28); central.writeUInt32LE(localOffset, 42); name.copy(central, 46);
    directoryParts.push(central);
    localOffset += local.length + compressed.length;
  }
  const directory = Buffer.concat(directoryParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(directory.length, 12); eocd.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localParts, directory, eocd]);
}

test('converts bounded Open WebUI Markdown and text exports into deterministic notes', () => {
  const converted = convertOpenWebUiKnowledgeTextFiles([{ name: 'Build guide.md', bytes: Buffer.from('# Build\nUse Node.') },
    { name: 'quick.txt', bytes: Buffer.from('Keep the package small.') }]);
  assert.equal(converted.source_format, 'Open WebUI text exports');
  assert.deepEqual(converted.notes.map(({ id, title, content, source, keywords }) => ({ id, title, content, source, keywords })), [
    { id: 'owui-5a490fdcf7cd75aa', title: 'Build guide', content: '# Build\nUse Node.',
      source: 'Open WebUI export: Build guide.md', keywords: ['Build guide'] },
    { id: 'owui-165ceb5d0d75821d', title: 'quick', content: 'Keep the package small.',
      source: 'Open WebUI export: quick.txt', keywords: ['quick'] },
  ]);
});

test('rejects unsupported, oversized, invalid UTF-8 and empty source files', () => {
  assert.throws(() => convertOpenWebUiKnowledgeTextFiles([{ name: 'bad.exe', bytes: Buffer.from('x') }]),
    { code: 'KNOWLEDGE_IMPORT_FORMAT_UNSUPPORTED' });
  assert.throws(() => convertOpenWebUiKnowledgeTextFiles([{ name: 'big.txt', bytes: Buffer.alloc(16_385, 97) }]),
    { code: 'KNOWLEDGE_IMPORT_SIZE_LIMIT' });
  assert.throws(() => convertOpenWebUiKnowledgeTextFiles([{ name: 'bad.txt', bytes: Buffer.from([0xff]) }]),
    { code: 'KNOWLEDGE_IMPORT_UTF8_INVALID' });
  assert.throws(() => convertOpenWebUiKnowledgeTextFiles([{ name: 'empty.md', bytes: Buffer.alloc(0) }]),
    { code: 'KNOWLEDGE_IMPORT_SIZE_LIMIT' });
});

test('converts bounded Open WebUI Knowledge ZIP without extraction and reports unsupported entries', () => {
  const converted = convertOpenWebUiKnowledgeZipBytes(makeZip([
    { name: 'Knowledge/Build.txt', content: 'Use Node and keep the scope local.' },
    { name: 'Knowledge/ignored.json', content: '{}' },
    { name: 'Knowledge/Empty folder/' },
    { name: 'Readme.TXT', content: 'Text archive note', method: 0 },
  ]));
  assert.equal(converted.source_format, 'Open WebUI Knowledge Base ZIP');
  assert.deepEqual(converted.notes.map((entry) => [entry.title, entry.content]), [
    ['Build', 'Use Node and keep the scope local.'], ['Readme', 'Text archive note'],
  ]);
  assert.deepEqual(converted.ignored_entries, ['ignored.json']);
});

test('parses ZIP Uint8Array views with a nonzero byte offset', () => {
  const archive = makeZip([{ name: 'offset.txt', content: 'offset view' }]);
  const backing = new Uint8Array(archive.length + 8).fill(0xff);
  backing.set(archive, 4);
  const view = backing.subarray(4, 4 + archive.length);
  assert.equal(view.byteOffset > 0, true);
  assert.deepEqual(convertOpenWebUiKnowledgeZipBytes(view).notes.map(({ title, content }) => [title, content]), [['offset', 'offset view']]);
});

test('ZIP Domain delegates raw-deflate with the existing output cap', () => {
  const calls = [];
  const inflate = (bytes, options) => { calls.push(options); return inflateRawSync(bytes, options); };
  convertZipBytes(makeZip([{ name: 'bounded.txt', content: 'bounded content' }]), hashUtf8Sha256, inflate);
  assert.deepEqual(calls, [{ maxOutputLength: 16_385 }]);
  assert.throws(() => convertZipBytes(makeZip([{ name: 'bounded.txt', content: 'x'.repeat(16_384) }]), hashUtf8Sha256,
    () => new Uint8Array(16_385)), { code: 'KNOWLEDGE_ZIP_INTEGRITY_FAILED' });
});

test('rejects invalid ZIP structure, unsupported compression, corrupt content and archive traversal names', () => {
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(Buffer.from('not a zip')), { code: 'KNOWLEDGE_ZIP_INVALID' });
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(makeZip([{ name: '../escape.txt', content: 'safe?' }])),
    { code: 'KNOWLEDGE_IMPORT_NAME_INVALID' });
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(makeZip([{ name: 'file.txt', content: 'x', method: 12 }])),
    { code: 'KNOWLEDGE_ZIP_COMPRESSION_UNSUPPORTED' });
  const badCrc = makeZip([{ name: 'bad.txt', content: 'body', method: 0 }]);
  badCrc[30 + Buffer.byteLength('bad.txt')] ^= 1;
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(badCrc), { code: 'KNOWLEDGE_ZIP_INTEGRITY_FAILED' });
});

test('enforces ZIP archive, entry, note-count and expanded-text limits', () => {
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(Buffer.alloc(16_777_217)), { code: 'KNOWLEDGE_IMPORT_SIZE_LIMIT' });
  const notes = Array.from({ length: 64 }, (_, index) => ({ name: `note-${index}.txt`, content: 'x', method: 0 }));
  assert.equal(convertOpenWebUiKnowledgeZipBytes(makeZip(notes)).notes.length, 64);
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(makeZip([...notes, { name: 'note-64.txt', content: 'x', method: 0 }])),
    { code: 'KNOWLEDGE_IMPORT_SIZE_LIMIT' });
  const unsupported = Array.from({ length: 65 }, (_, index) => ({ name: `ignored-${index}.json`, content: '{}', method: 0 }));
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(makeZip(unsupported)), { code: 'KNOWLEDGE_IMPORT_SIZE_LIMIT' });
  const tooManyEntries = Array.from({ length: 129 }, (_, index) => ({ name: `ignored-${index}.json`, content: '{}', method: 0 }));
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(makeZip(tooManyEntries)), { code: 'KNOWLEDGE_ZIP_INVALID' });
  const expanded = Array.from({ length: 17 }, (_, index) => ({ name: `note-${index}.txt`, content: 'x'.repeat(16_384), method: 0 }));
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(makeZip(expanded)), { code: 'KNOWLEDGE_IMPORT_SIZE_LIMIT' });
  assert.throws(() => convertOpenWebUiKnowledgeZipBytes(makeZip([{ name: 'bad.txt', content: Buffer.from([0xff]), method: 0 }])),
    { code: 'KNOWLEDGE_IMPORT_UTF8_INVALID' });
});

test('maps SillyTavern World Info entries to bounded knowledge notes with equivalent activation rules', () => {
  const converted = convertSillyTavernWorldInfoJson(JSON.stringify({ name: 'local', entries: {
    12: { uid: 12, comment: 'Build guide', key: ['compile', 'build'], content: 'Use the configured build command.', disable: false,
      constant: false, selective: true, keysecondary: ['signed'], selectiveLogic: 3, scanDepth: 2 },
    13: { comment: 'Disabled', key: ['legacy'], content: 'Old note.', disable: true, constant: false,
      selective: false, keysecondary: [], caseSensitive: null, matchWholeWords: null },
    14: { comment: 'Whole word', key: ['ship'], keysecondary: [], content: 'Release reference.', disable: false,
      constant: false, selective: false, matchWholeWords: true, excludeRecursion: true, preventRecursion: true },
    15: { comment: 'Regex', key: ['/issue-\\d+/i'], keysecondary: [], content: 'Issue reference.', disable: false,
      constant: false, selective: false },
    16: { comment: 'Unconditional', key: [], keysecondary: [], content: 'Never activate unconditionally.', disable: false,
      constant: true, selective: false },
  } }), 'Local World.json');
  assert.equal(converted.source_format, 'sillytavern-world-info-json');
  assert.deepEqual(converted.notes.map((note) => note.title), ['Build guide', 'Disabled', 'Whole word', 'Regex']);
  assert.equal(converted.notes[0].selective_logic, 'and_all');
  assert.equal(converted.notes[0].scan_depth, 2);
  assert.equal(converted.notes[1].enabled, false);
  assert.equal(converted.notes[2].match_whole_words, true);
  assert.equal(converted.notes[2].exclude_recursion, true);
  assert.equal(converted.notes[2].prevent_recursion, true);
  assert.deepEqual(converted.notes[3].regex_keywords, ['/issue-\\d+/i']);
  assert.equal(converted.notes[0].source, 'SillyTavern World Info: Local World.json');
  assert.deepEqual(converted.ignored_entries, ['entry 5 (constant/unconditional)']);
});

test('maps all selectiveLogic values, ignores unsupported activation and rejects malformed World Info', () => {
  const entries = Object.fromEntries([0, 1, 2, 3].map((selectiveLogic) => [String(selectiveLogic), {
    comment: `Logic ${selectiveLogic}`, key: ['primary'], keysecondary: ['alpha', 'beta'], content: `Entry ${selectiveLogic}.`,
    disable: false, constant: false, selective: true, selectiveLogic,
  }]));
  entries.unsupported = { comment: 'Unsupported regex', key: ['/issue/g'], keysecondary: [], content: 'Ignored.', disable: false, constant: false };
  entries.invalidRegex = { comment: 'Invalid regex', key: ['/[/i'], keysecondary: [], content: 'Ignored.', disable: false, constant: false };
  const converted = convertSillyTavernWorldInfoJson(JSON.stringify({ entries }), 'Logic.json');
  assert.deepEqual(converted.notes.map((note) => note.selective_logic), ['and_any', 'not_all', 'not_any', 'and_all']);
  assert.deepEqual(converted.ignored_entries, [
    'entry 5 (unsupported regex syntax or flags)', 'entry 6 (unsupported regex syntax or flags)',
  ]);
  assert.throws(() => convertSillyTavernWorldInfoJson('{"entries":[]}', 'Bad.json'), { code: 'SILLYTAVERN_WORLD_INFO_INVALID' });
  assert.throws(() => convertSillyTavernWorldInfoJson('{"entries":{"x":{"key":["x"],"keysecondary":[],"content":"y","disable":"false"}}}', 'Bad.json'),
    { code: 'SILLYTAVERN_WORLD_INFO_INVALID' });
  assert.throws(() => convertSillyTavernWorldInfoJson('{"entries":{"x":{"key":["x"],"keysecondary":[],"content":"y","disable":null}}}', 'Bad.json'),
    { code: 'SILLYTAVERN_WORLD_INFO_INVALID' });
  assert.throws(() => convertSillyTavernWorldInfoJson('{"entries":{"x":{"key":["x"],"keysecondary":[],"content":"y","selective":true}}}', 'Bad.json'),
    { code: 'SILLYTAVERN_WORLD_INFO_INVALID' });
  assert.throws(() => convertSillyTavernWorldInfoJson(' '.repeat(4_194_305), 'Too large.json'),
    { code: 'SILLYTAVERN_WORLD_INFO_INVALID' });
  assert.throws(() => convertSillyTavernWorldInfoJson(JSON.stringify({ entries: Object.fromEntries(Array.from({ length: 129 }, (_, index) => [index, {}])) }), 'Too many.json'),
    { code: 'SILLYTAVERN_WORLD_INFO_LIMIT' });
  const stableInput = JSON.stringify({ entries: { 1: { comment: 'stable', key: ['x'], keysecondary: [], content: 'Stable.', disable: false } } });
  assert.equal(convertSillyTavernWorldInfoJson(stableInput, 'Stable.json').notes[0].id,
    convertSillyTavernWorldInfoJson(stableInput, 'Stable.json').notes[0].id);
  assert.notEqual(convertSillyTavernWorldInfoJson(stableInput, 'Stable.json').notes[0].id,
    convertSillyTavernWorldInfoJson(stableInput, 'Different.json').notes[0].id);
});

test('maps bounded PDF text and ordered page provenance into a reviewed knowledge note', () => {
  const result = convertOpenWebUiKnowledgePdfBytes(Buffer.from('%PDF-1.4 synthetic'), 'Deployment notes.pdf', {
    content: '## PDFページ 1\nFirst page.\n\n## PDFページ 3\nFinal page.', source_pages: [1, 3],
  });
  assert.equal(result.source_format, 'Open WebUI PDF note');
  assert.equal(result.notes[0].title, 'Deployment notes');
  assert.equal(result.notes[0].content, '## PDFページ 1\nFirst page.\n\n## PDFページ 3\nFinal page.');
  assert.deepEqual(result.source_pages, [1, 3]);
  assert.throws(() => convertOpenWebUiKnowledgePdfBytes(Buffer.from('not pdf content'), 'Bad.pdf', {
    content: 'body', source_pages: [1],
  }), { code: 'KNOWLEDGE_PDF_INVALID' });
  assert.throws(() => convertOpenWebUiKnowledgePdfBytes(Buffer.from('%PDF-1.4 x'), 'Bad.pdf', {
    content: 'body', source_pages: [2, 1],
  }), { code: 'KNOWLEDGE_PDF_INVALID' });
  assert.throws(() => convertOpenWebUiKnowledgePdfBytes(Buffer.from('%PDF-1.4 x'), 'Large.pdf', {
    content: 'x'.repeat(16_385), source_pages: [1],
  }), { code: 'KNOWLEDGE_IMPORT_SIZE_LIMIT' });
});


test('converts SillyTavern V2/V3 character_book entries to bounded knowledge notes', () => {
  const converted = convertSillyTavernCharacterBook({ profileId: 'st-card-1234abcd', sourceFormat: 'v3-png', characterBook: { entries: [
    { comment: 'Forest lore', keys: ['forest', '/dragon/i'], secondary_keys: ['night'], selective: true, selectiveLogic: 'andAll',
      content: 'Dragons live in the forest.', enabled: false, extensions: { case_sensitive: true, match_whole_words: true, scan_depth: 2, exclude_recursion: true } },
    { keys: ['always'], content: 'Unconditional', constant: true },
    { keys: [], content: 'No triggers' },
  ] } });
  assert.equal(converted.source_format, 'sillytavern-character-book');
  assert.equal(converted.notes.length, 1);
  assert.equal(converted.notes[0].source, 'SillyTavern Lorebook: st-card-1234abcd');
  assert.equal(converted.notes[0].selective_logic, 'and_all');
  assert.deepEqual(converted.notes[0].regex_keywords, ['/dragon/i']);
  assert.equal(converted.notes[0].enabled, false);
  assert.equal(converted.notes[0].scan_depth, 2);
  assert.equal(converted.notes[0].exclude_recursion, true);
  assert.deepEqual(converted.ignored_entries, ['entry 2 (constant/unconditional)', 'entry 3 (no activation keywords)']);
});

test('rejects malformed character books and unsupported regex while preserving entry exclusions', () => {
  assert.throws(() => convertSillyTavernCharacterBook({ profileId: 'bad id', characterBook: { entries: [] } }),
    { code: 'SILLYTAVERN_CHARACTER_BOOK_INVALID' });
  const converted = convertSillyTavernCharacterBook({ profileId: 'st-card-1234abcd', sourceFormat: 'v2-png', characterBook: {
    entries: [{ keys: ['/bad/z'], content: 'Unsupported' }] } });
  assert.deepEqual(converted.notes, []);
  assert.deepEqual(converted.ignored_entries, ['entry 1 (unsupported regex syntax or flags)']);
  assert.throws(() => convertSillyTavernCharacterBook({ profileId: 'st-card-1234abcd', characterBook: { entries: [{
    keys: ['x'], secondary_keys: [], selective: true, content: 'bad' }] } }), { code: 'SILLYTAVERN_CHARACTER_BOOK_INVALID' });
});


test('dispatches SillyTavern Character Card JSON to embedded lorebook notes', () => {
  const converted=convertSillyTavernJsonToKnowledgeNotes(JSON.stringify({spec:'chara_card_v3',spec_version:'3.1',data:{name:'Lore Card',character_book:{entries:[
    {comment:'Archive',keys:['archive'],content:'The archive is below the tower.'},
  ]}}}), 'Lore Card.json');
  assert.equal(converted.source_format,'sillytavern-character-book');
  assert.equal(converted.notes[0].title,'Archive');
  assert.equal(converted.notes[0].source.startsWith('SillyTavern Lorebook: st-lore-card-'),true);
});

test('Knowledge import Domain requires an injected hash port and contains no Node crypto import', () => {
  assert.throws(() => convertWorldInfo('{"entries":{}}', 'World.json'), /SHA-256 port/iu);
  const source = readFileSync(new URL('../../src/domain/knowledge-note-import.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto/u);
  assert.doesNotMatch(source, /node:zlib/u);
});
