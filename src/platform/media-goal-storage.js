import { randomUUID } from 'node:crypto';
import { lstat, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import lockfile from 'proper-lockfile';
import { reconcileMediaGoal } from '../domain/media-goal.js';

const owner = 'ataraxia-media-goal-v1';
export function createMediaGoalStorage({ directory, namespace = 'default' } = {}) {
  if (typeof directory !== 'string' || !path.isAbsolute(directory)) throw new TypeError('An absolute media goal directory is required.');
  directory = path.resolve(directory);
  if (!['default', 'mixed'].includes(namespace)) throw new TypeError('Invalid media goal namespace.');
  const name = namespace === 'default' ? 'media-goal' : 'mixed-media-goal';
  const file = path.join(directory, name + '.json');
  async function regular(target, isDirectory = false) {
    const info = await lstat(target);
    if (info.isSymbolicLink() || (isDirectory ? !info.isDirectory() : !info.isFile())
        || path.relative(target, await realpath(target)) !== '') throw new Error('Invalid media goal path.');
    return info;
  }
  async function read() {
    await regular(directory, true);
    let info;
    try { info = await regular(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    if (info.size > 2 * 1024 ** 2) throw new Error('Media goal exceeds limit.');
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (data.owner !== owner || !Number.isSafeInteger(data.revision) || data.revision < 1) throw new Error('Invalid media goal state.');
    reconcileMediaGoal(data.plan, []);
    return { revision: data.revision, plan: data.plan };
  }
  return Object.freeze({ read, async save(plan, expectedRevision) {
    reconcileMediaGoal(plan, []);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new TypeError('Invalid media goal revision.');
    await regular(directory, true);
    const release = await lockfile.lock(directory, { realpath: true, retries: 0, lockfilePath: path.join(directory, '.' + name + '-lock') });
    const temporary = path.join(directory, '.' + name + '-' + randomUUID() + '.tmp');
    let created = false;
    try {
      const current = await read();
      if ((current?.revision ?? 0) !== expectedRevision) throw new Error('Media goal revision changed.');
      const revision = expectedRevision + 1;
      const data = JSON.stringify({ owner, revision, plan });
      if (Buffer.byteLength(data) > 2 * 1024 ** 2) throw new Error('Media goal exceeds limit.');
      await writeFile(temporary, data, { flag: 'wx', mode: 0o600 }); created = true;
      await rename(temporary, file); created = false;
      return { revision, plan: structuredClone(plan) };
    } finally {
      try { if (created) await unlink(temporary); } finally { await release(); }
    }
  } });
}
