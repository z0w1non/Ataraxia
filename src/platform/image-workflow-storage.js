import { randomUUID } from 'node:crypto';
import { lstat, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import lockfile from 'proper-lockfile';
import { inspectImageWorkflow, isWorkflowId } from '../domain/image-workflow-catalog.js';

const owner = 'ataraxia-image-workflows-v1';
async function regular(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Invalid workflow catalog path.');
  return info;
}
export function createImageWorkflowStorage({ directory }) {
  if (!path.isAbsolute(directory ?? '')) throw new TypeError('Absolute catalog directory required.');
  const file = path.join(directory, 'image-workflows.json');
  function validate(entries) {
    if (!Array.isArray(entries) || entries.length > 100 || new Set(entries.map(e => e.id)).size !== entries.length) throw new Error('Invalid workflow catalog.');
    for (const entry of entries) {
      if (!isWorkflowId(entry.id) || !Array.isArray(entry.versions) || !entry.versions.length || entry.versions.length > 100) throw new Error('Invalid workflow history.');
      for (const [index, item] of entry.versions.entries()) {
        if (item.version !== index + 1 || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 80
            || !/^[a-z][a-z0-9-]{0,63}$/u.test(item.modelId ?? '') || typeof item.automatic !== 'boolean'
            || typeof item.created !== 'string') throw new Error('Invalid workflow version.');
        const { mode } = inspectImageWorkflow(item.graph);
        if (item.mode !== undefined && item.mode !== mode) throw new Error('Invalid workflow mode.');
      }
    }
    return entries;
  }
  async function read() {
    await regular(directory, true);
    let info;
    try { info = await regular(file); } catch (error) { if (error.code === 'ENOENT') return { revision: 0, entries: [] }; throw error; }
    if (info.size > 8 * 1024 ** 2) throw new Error('Workflow catalog exceeds limit.');
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (data.owner !== owner || !Number.isSafeInteger(data.revision) || data.revision < 1) throw new Error('Invalid workflow catalog.');
    return { revision: data.revision, entries: validate(data.entries) };
  }
  return Object.freeze({ read, async save(entries, revision) {
    validate(entries); await regular(directory, true);
    const release = await lockfile.lock(directory, { realpath: true, retries: 0, lockfilePath: path.join(directory, '.image-workflows-lock') });
    const temporary = path.join(directory, '.image-workflows-' + randomUUID() + '.tmp');
    let created = false;
    try {
      if ((await read()).revision !== revision) throw new Error('Workflow catalog revision changed.');
      const data = JSON.stringify({ owner, revision: revision + 1, entries });
      if (Buffer.byteLength(data) > 8 * 1024 ** 2) throw new Error('Workflow catalog exceeds limit.');
      await writeFile(temporary, data, { flag: 'wx', mode: 0o600 }); created = true;
      await rename(temporary, file); created = false;
    } finally {
      try { if (created) await unlink(temporary); } finally { await release(); }
    }
  } });
}
