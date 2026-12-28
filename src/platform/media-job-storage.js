import { randomUUID } from 'node:crypto';
import { lstat, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateMediaCheckpoint } from '../domain/media-checkpoint.js';
import { validateMediaJobStage } from '../domain/media-job-stage.js';
import lockfile from 'proper-lockfile';

const owner = 'ataraxia-media-jobs-v1';
const statuses = new Set(['queued', 'running', 'cancelling', 'interrupted', 'cancelled', 'failed', 'completed']);
async function regular(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Invalid media job path.');
  return info;
}
function validate(jobs) {
  if (!Array.isArray(jobs) || jobs.length > 10000 || new Set(jobs.map(job => job.id)).size !== jobs.length
      || jobs.some(job => !job || typeof job.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/u.test(job.id)
        || !statuses.has(job.status) || !Number.isSafeInteger(job.priority) || Math.abs(job.priority) > 100
        || !Number.isSafeInteger(job.sequence) || job.sequence < 0 || !Number.isSafeInteger(job.attempt)
        || job.attempt < 0 || !job.request || typeof job.request !== 'object')) throw new Error('Invalid media job state.');
  for (const job of jobs) {
    if (job.stage !== undefined) validateMediaJobStage(job.stage);
    if (job.started !== undefined && (typeof job.started !== 'string' || !Number.isFinite(Date.parse(job.started)))) throw new Error('Invalid media start time.');
    if (job.progress !== undefined && (!Number.isSafeInteger(job.progress) || job.progress < 0 || job.progress > 100)) throw new Error('Invalid media progress.');
    if (job.checkpoints !== undefined) {
      if (!job.checkpoints || Array.isArray(job.checkpoints) || typeof job.checkpoints !== 'object' || Object.keys(job.checkpoints).length > 64) throw new Error('Invalid media checkpoints.');
      for (const [name, reference] of Object.entries(job.checkpoints)) validateMediaCheckpoint(name, reference);
    }
  }
  return jobs;
}
export function createMediaJobStorage({ directory, namespace = 'default' } = {}) {
  if (!path.isAbsolute(directory ?? '')) throw new TypeError('An absolute media job directory is required.');
  directory = path.resolve(directory);
  if (!['default', 'mixed', 'video'].includes(namespace)) throw new TypeError('Invalid media job namespace.');
  const name = namespace === 'default' ? 'media-jobs' : namespace + '-media-jobs';
  const file = path.join(directory, name + '.json');
  async function read() {
    await regular(directory, true);
    let info;
    try { info = await regular(file); } catch (error) { if (error.code === 'ENOENT') return { revision: 0, jobs: [] }; throw error; }
    if (info.size > 32 * 1024 ** 2) throw new Error('Media job state exceeds limit.');
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (data.owner !== owner || !Number.isSafeInteger(data.revision) || data.revision < 1) throw new Error('Invalid media job state.');
    return { revision: data.revision, jobs: validate(data.jobs) };
  }
  return Object.freeze({ read, async save(jobs, revision) {
    validate(jobs); await regular(directory, true);
    const release = await lockfile.lock(directory, { realpath: true, retries: 0, lockfilePath: path.join(directory, '.' + name + '-lock') });
    const temporary = path.join(directory, '.' + name + '-' + randomUUID() + '.tmp');
    let created = false;
    try {
      const current = await read();
      if (current.revision !== revision) throw new Error('Media job revision changed.');
      const data = JSON.stringify({ owner, revision: revision + 1, jobs });
      if (Buffer.byteLength(data) > 32 * 1024 ** 2) throw new Error('Media job state exceeds limit.');
      await writeFile(temporary, data, { flag: 'wx', mode: 0o600 }); created = true;
      await rename(temporary, file); created = false;
      return revision + 1;
    } finally {
      try { if (created) await unlink(temporary); } finally { await release(); }
    }
  } });
}
