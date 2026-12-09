import { deflateRawSync } from 'node:zlib';

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function makeSyntheticZip(files) {
  const localRecords = [];
  const centralRecords = [];
  let offset = 0;
  for (const [name, text] of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const source = Buffer.from(text, 'utf8');
    const compressed = deflateRawSync(source);
    const crc = crc32(source);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(source.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    localRecords.push(local, nameBytes, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(source.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centralRecords.push(central, nameBytes);
    offset += local.length + nameBytes.length + compressed.length;
  }
  const centralBytes = Buffer.concat(centralRecords);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localRecords, centralBytes, end]);
}

export function makeSyntheticEpub({ chapters = { 'OPS/chapter.xhtml': '<h1>Recovery</h1><p>Verify the journal &amp; restore files.</p>' },
  extraEntries = [], invalidSpineReference = false } = {}) {
  const manifestItems = Object.keys(chapters).map((href, index) => `<item id="chapter${index + 1}" href="${href.slice('OPS/'.length)}" media-type="application/xhtml+xml"/>`).join('');
  const spineItems = invalidSpineReference ? '<itemref idref="missing-chapter"/>'
    : Object.keys(chapters).map((_, index) => `<itemref idref="chapter${index + 1}"/>`).join('');
  const files = [
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ['OPS/book.opf', `<package xmlns="http://www.idpf.org/2007/opf"><manifest>${manifestItems}</manifest><spine>${spineItems}</spine></package>`],
    ...Object.entries(chapters).map(([name, content]) => [name,
      /^\s*(?:<\?xml|<!DOCTYPE|<html\b)/iu.test(content) ? content : `<html xmlns="http://www.w3.org/1999/xhtml"><body>${content}</body></html>`]),
    ...extraEntries,
  ];
  return makeSyntheticZip(files);
}
