import { randomUUID } from 'node:crypto';
import { validateBackgroundTags } from '../domain/background-tags.js';

export function createBackgroundTagStore({ directory, pathApi, fileSystem }) {
  const file = pathApi.join(directory, '.background-tags.json');
  async function read() {
    let info;
    try { info = await fileSystem.lstat(file); } catch (error) {
      if (error.code === 'ENOENT') return { version: 1, autoTag: false, tags: {} };
      throw error;
    }
    if (!info.isFile() || info.isSymbolicLink() || info.size > 1_048_576) throw new TypeError('Invalid background tag store.');
    const data = JSON.parse(await fileSystem.readFile(file, 'utf8'));
    if (data.version !== 1 || typeof data.autoTag !== 'boolean' || !data.tags || typeof data.tags !== 'object'
        || Array.isArray(data.tags) || Object.keys(data.tags).length > 2000) throw new TypeError('Invalid background tag store.');
    for (const [id, tags] of Object.entries(data.tags)) {
      if (!/^[a-f0-9]{64}$/u.test(id)) throw new TypeError('Invalid background tag identity.');
      validateBackgroundTags(tags);
    }
    return data;
  }
  let queue = Promise.resolve();
  function update(mutate) {
    const result = queue.then(async () => {
      const next = await mutate(await read());
      await fileSystem.mkdir(directory, { recursive: true });
      const temporary = file + '.' + randomUUID() + '.tmp';
      await fileSystem.writeFile(temporary, JSON.stringify(next), { flag: 'wx' });
      try { await fileSystem.rename(temporary, file); }
      catch (error) { await fileSystem.unlink(temporary); throw error; }
      return next;
    });
    queue = result.catch(() => {});
    return result;
  }
  return Object.freeze({ read, update });
}
