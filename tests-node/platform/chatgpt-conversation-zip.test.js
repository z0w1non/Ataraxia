import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readChatGptConversationsZip } from '../../src/platform/chatgpt-conversation-zip.js';

function createZip(entries) {
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.from(entry.content);
    const method = entry.method ?? 8;
    const compressed = method === 8 ? deflateRawSync(raw) : raw;
    const crc = crc32(raw);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);
    localParts.push(local, compressed);
    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(localOffset, 42);
    name.copy(central, 46);
    centralParts.push(central);
    localOffset += local.length + compressed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

test('ZIPから一意なconversations.jsonを展開せずに読み取り、他entryを無視する', () => {
  const archive = createZip([
    { name: 'assets/image.bin', content: Buffer.from([1, 2, 3]) },
    { name: 'account/conversations.json', content: '[{"id":"one"}]' },
  ]);
  assert.equal(readChatGptConversationsZip(archive).toString('utf8'), '[{"id":"one"}]');
});

test('ZIPの対象欠落・重複・破損・上限超過を拒否する', () => {
  assert.throws(() => readChatGptConversationsZip(createZip([{ name: 'other.json', content: '[]' }])), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => readChatGptConversationsZip(createZip([
    { name: 'conversations.json', content: '[]' }, { name: 'nested/conversations.json', content: '[]' },
  ])), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => readChatGptConversationsZip(Buffer.from('not a zip')), { code: 'CONVERSATION_IMPORT_INVALID' });
  const validArchive = createZip([{ name: 'conversations.json', content: '[]' }]);
  assert.throws(() => readChatGptConversationsZip(validArchive, { maximumArchiveBytes: 1 }), { code: 'CONVERSATION_IMPORT_SIZE_LIMIT' });
  const badCrc = Buffer.from(validArchive);
  badCrc.writeUInt32LE(1, badCrc.readUInt32LE(badCrc.length - 6) + 16);
  assert.throws(() => readChatGptConversationsZip(badCrc), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => readChatGptConversationsZip(createZip([
    { name: 'conversations.json', content: '[]' }, { name: 'other.json', content: '{}' },
  ]), { maximumEntries: 1 }), { code: 'CONVERSATION_IMPORT_SIZE_LIMIT' });
  assert.throws(() => readChatGptConversationsZip(createZip([{ name: 'conversations.json', content: '[1,2,3]' }]), { maximumContentBytes: 2 }), { code: 'CONVERSATION_IMPORT_SIZE_LIMIT' });
  const dishonestSize = createZip([{ name: 'conversations.json', content: 'abc' }]);
  const eocdOffset = dishonestSize.length - 22;
  const centralOffset = dishonestSize.readUInt32LE(eocdOffset + 16);
  dishonestSize.writeUInt32LE(1, centralOffset + 24);
  assert.throws(() => readChatGptConversationsZip(dishonestSize, { maximumContentBytes: 2 }), { code: 'CONVERSATION_IMPORT_SIZE_LIMIT' });
});
