export function createStoredZip(name, value) {
  const filename = Buffer.from(name);
  const content = Buffer.from(value);
  const local = Buffer.alloc(30 + filename.length);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(0, 8); local.writeUInt32LE(0, 14); local.writeUInt32LE(content.length, 18);
  local.writeUInt32LE(content.length, 22); local.writeUInt16LE(filename.length, 26); filename.copy(local, 30);
  const central = Buffer.alloc(46 + filename.length);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(0, 10); central.writeUInt32LE(crc32(content), 16);
  central.writeUInt32LE(content.length, 20); central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(filename.length, 28); filename.copy(central, 46);
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10); eocd.writeUInt32LE(central.length, 12); eocd.writeUInt32LE(local.length + content.length, 16);
  return Buffer.concat([local, content, central, eocd]);
}

export function createChatGptSmokeZip() {
  const conversation = (id, title, question, answer) => ({ id, title, current_node: id + '-answer', mapping: {
    [id + '-root']: { id: id + '-root', parent: null, message: null },
    [id + '-user']: { id: id + '-user', parent: id + '-root',
      message: { author: { role: 'user' }, content: { content_type: 'text', parts: [question] } } },
    [id + '-answer']: { id: id + '-answer', parent: id + '-user',
      message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: [answer] } } },
  } });
  return createStoredZip('conversations.json', JSON.stringify([
    conversation('other-chatgpt', 'Other ZIP smoke', 'Other ZIP question', 'Other ZIP answer'),
    conversation('smoke-chatgpt', 'ZIP imported smoke', 'Question from synthetic ChatGPT ZIP', 'Answer from synthetic ChatGPT ZIP'),
  ]));
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
