import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';

const owner = 'ataraxia-remote-media-journal-v1';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
async function regular(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Invalid remote journal path.');
  return info;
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
  return Object.freeze({ async save(state) {
    const file = location(state.id); await prepare();
    const { id, origin, maxCostMinor, currency, fingerprint } = state;
    await writeFile(file, JSON.stringify({ owner, id, origin, maxCostMinor, currency, fingerprint }), { flag: 'wx', mode: 0o600 });
  }, async read(id) {
    const file = location(id); await prepare();
    const info = await regular(file);
    if (info.size > 8192) throw new Error('Remote journal exceeds limit.');
    const record = JSON.parse(await readFile(file, 'utf8'));
    if (record.owner !== owner || record.id !== id) throw new Error('Invalid remote journal record.');
    const { owner: _owner, ...state } = record; return state;
  } });
}
