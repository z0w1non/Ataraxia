import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readdir, readFile, rm, stat } from 'node:fs/promises';
import { createNodePathAdapter } from './node-path-adapter.js';

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, content } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const data = Buffer.from(content);
    const crc = crc32(data);
    const local = Buffer.alloc(30 + nameBytes.length);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26); nameBytes.copy(local, 30);
    locals.push(local, data);
    const central = Buffer.alloc(46 + nameBytes.length);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24); central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42); nameBytes.copy(central, 46); centrals.push(central);
    offset += local.length + data.length;
  }
  const centralBytes = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBytes.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBytes, end]);
}

function allowed(name) {
  return name === 'ataraxia-startup.jsonl' || name === 'gui-workflow-debug.jsonl'
    || /^gui-(?:startup|error)-.*\.log$/u.test(name);
}

export async function collectDiagnosticBundle({ logDirectory, outputPath, sinceDays = 14, now = () => new Date(),
  runtimeVersion = process.version, readDirectory = readdir, pathApi = createNodePathAdapter().pathApi }) {
  if (!Number.isInteger(sinceDays) || sinceDays < 1 || sinceDays > 3650) throw new RangeError('sinceDays must be an integer from 1 to 3650.');
  for (const operation of ['resolve', 'join', 'dirname']) {
    if (typeof pathApi?.[operation] !== 'function') throw new TypeError(`Diagnostic bundle requires a path API with ${operation}().`);
  }
  const root = pathApi.resolve(logDirectory);
  const rootInfo = await lstat(root);
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) throw new TypeError('Diagnostic log root must be a real directory.');
  const cutoff = now().getTime() - sinceDays * 86400000;
  const files = [];
  for (const entry of await readDirectory(root, { withFileTypes: true })) {
    if (!allowed(entry.name) || entry.isSymbolicLink() || !entry.isFile()) continue;
    const fullPath = pathApi.join(root, entry.name);
    const info = await lstat(fullPath);
    if (!info.isFile() || info.isSymbolicLink() || info.mtimeMs < cutoff) continue;
    files.push({ name: entry.name, fullPath, info });
  }
  files.sort((a, b) => a.info.mtimeMs - b.info.mtimeMs || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  if (!files.length) throw new Error(`No Ataraxia diagnostic logs were found within the last ${sinceDays} days.`);
  const destination = pathApi.resolve(outputPath ?? pathApi.join(root, `ataraxia-diagnostics-${now().toISOString().replaceAll(/[-:.]/gu, '')}-${randomUUID()}.zip`));
  if (files.some((file) => pathApi.resolve(file.fullPath) === destination)) throw new Error('Diagnostic bundle output cannot replace an input log.');
  const entries = [];
  const included = [];
  for (const file of files) {
    const content = await readFile(file.fullPath);
    entries.push({ name: file.name, content });
    included.push({ name: file.name, size_bytes: content.length, last_write_utc: file.info.mtime.toISOString(), sha256: createHash('sha256').update(content).digest('hex') });
  }
  const manifest = { generated_utc: now().toISOString(), node_version: runtimeVersion, included_logs: included };
  entries.unshift({ name: 'diagnostics-manifest.json', content: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') });
  await mkdir(pathApi.dirname(destination), { recursive: true });
  const handle = await open(destination, 'wx');
  try { await handle.writeFile(createZip(entries)); }
  catch (error) { await handle.close(); await rm(destination, { force: true }); throw error; }
  await handle.close();
  return destination;
}
