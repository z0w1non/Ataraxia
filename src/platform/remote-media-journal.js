import { lstat, mkdir, open, opendir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const owner = 'ataraxia-remote-media-journal-v1';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
async function regular(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Invalid remote journal path.');
  return info;
}
async function removeOwned(file, identity) {
  const current = await lstat(file);
  const sameDevice = current.dev === identity?.dev || (process.platform === 'win32' && (!current.dev || !identity?.dev));
  if (!identity || current.isSymbolicLink() || !current.isFile() || !sameDevice || current.ino !== identity.ino) {
    throw new Error('Remote journal temporary ownership changed.');
  }
  await unlink(file);
}
export function createRemoteMediaJournal({ root } = {}) {
  if (typeof root !== 'string' || !path.isAbsolute(root)) throw new TypeError('An absolute journal root is required.');
  root = path.resolve(root);
  async function prepare() {
    await regular(path.dirname(root), true);
    try { await mkdir(root); await writeFile(path.join(root, '.owner'), owner, { flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    await regular(root, true);
    const marker = path.join(root, '.owner'); await regular(marker);
    if (await readFile(marker, 'utf8') !== owner) throw new Error('Unowned remote journal.');
  }
  function location(id) {
    if (!uuid.test(id ?? '')) throw new TypeError('Invalid remote journal ID.');
    return path.join(root, id + '.json');
  }
  async function readRecord(id) {
    const file = location(id);
    const info = await regular(file);
    if (info.size > 8192) throw new Error('Remote journal exceeds limit.');
    const record = JSON.parse(await readFile(file, 'utf8'));
    if (record.owner !== owner || record.id !== id) throw new Error('Invalid remote journal record.');
    const { owner: _owner, ...state } = record; return state;
  }
  return Object.freeze({ async save(state) {
    const file = location(state.id); await prepare();
    const { id, origin, maxCostMinor, currency, fingerprint } = state;
    const lock = path.join(root, '.lock-' + id);
    const lockHandle = await open(lock, 'wx', 0o600);
    let lockIdentity;
    try { lockIdentity = await lockHandle.stat(); } finally { await lockHandle.close(); }
    try {
      try {
        await lstat(file);
        throw Object.assign(new Error('Remote journal record already exists.'), { code: 'EEXIST' });
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      const temporary = path.join(root, '.pending-' + randomUUID() + '.tmp');
      const handle = await open(temporary, 'wx', 0o600);
      let identity, published = false;
      try {
        try {
          identity = await handle.stat();
          await handle.writeFile(JSON.stringify({ owner, id, origin, maxCostMinor, currency, fingerprint }));
          await handle.sync();
        } finally { await handle.close(); }
        // IDごとの排他中に、完成済みファイルを同じ領域で公開する。
        await rename(temporary, file); published = true;
      } finally {
        if (!published) await removeOwned(temporary, identity);
      }
    } finally { await removeOwned(lock, lockIdentity); }
  }, async read(id) { await prepare(); return readRecord(id); }, async list(after = null) {
    if (after !== null && (typeof after !== 'string' || !uuid.test(after))) throw new TypeError('Invalid remote journal cursor.');
    await prepare();
    const ids = [], pageSize = 100;
    for await (const entry of await opendir(root)) {
      if (entry.name === '.owner') continue;
      // 中断された未公開ファイルは照合対象にせず、所有不明の内容を削除しない。
      if (entry.isFile() && entry.name.startsWith('.pending-') && entry.name.endsWith('.tmp')
          && uuid.test(entry.name.slice(9, -4))) continue;
      if (entry.isFile() && entry.name.startsWith('.lock-') && uuid.test(entry.name.slice(6))) continue;
      const id = entry.name.endsWith('.json') ? entry.name.slice(0, -5) : '';
      if (!uuid.test(id) || !entry.isFile()) throw new Error('Invalid remote journal entry.');
      if (after !== null && id <= after) continue;
      ids.push(id); ids.sort();
      if (ids.length > pageSize + 1) ids.pop();
    }
    const more = ids.length > pageSize;
    if (more) ids.pop();
    const records = [];
    for (const id of ids) records.push(await readRecord(id));
    return { records, next: more ? ids.at(-1) : null };
  } });
}
