import { constants } from 'node:fs';

// 旧保存先は読み取り専用として扱い、既存の利用者データを上書きしない。
export async function migrateDesktopData({ fileSystem, pathApi, destination, legacyUserRoot, legacyExecutableDirectory,
  customConfig = false }) {
  const marker = pathApi.join(destination, '.data-location-migrated');
  const inspect = async (file) => {
    try { return await fileSystem.lstat(file); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  };
  const destinationInfo = await inspect(destination);
  if (destinationInfo && (!destinationInfo.isDirectory() || destinationInfo.isSymbolicLink())) throw new Error('Invalid data directory.');
  if (await inspect(marker)) return { copied: 0, skipped: 0 };
  await fileSystem.mkdir(destination, { recursive: true });
  let copied = 0;
  let skipped = 0;
  async function copy(source, target) {
    const from = await inspect(source);
    if (!from) return;
    const to = await inspect(target);
    if (from.isSymbolicLink() || to?.isSymbolicLink()) { skipped++; return; }
    if (from.isDirectory()) {
      if (to && !to.isDirectory()) { skipped++; return; }
      await fileSystem.mkdir(target, { recursive: true });
      for (const name of await fileSystem.readdir(source)) await copy(pathApi.join(source, name), pathApi.join(target, name));
    } else if (from.isFile() && !to) {
      try { await fileSystem.copyFile(source, target, constants.COPYFILE_EXCL); copied++; }
      catch (error) { if (error.code !== 'EEXIST') throw error; skipped++; }
    } else skipped++;
  }
  if (!customConfig && legacyExecutableDirectory && pathApi.resolve(legacyExecutableDirectory) !== pathApi.resolve(destination)) {
    await copy(pathApi.join(legacyExecutableDirectory, 'config.json'), pathApi.join(destination, 'config.json'));
  }
  if (legacyUserRoot && pathApi.resolve(legacyUserRoot) !== pathApi.resolve(destination)) {
    const info = await inspect(legacyUserRoot);
    if (info?.isDirectory() && !info.isSymbolicLink()) {
      for (const name of await fileSystem.readdir(legacyUserRoot)) {
        if (['.instances', '.data-location-migrated'].includes(name) || (customConfig && name === 'config.json')) continue;
        await copy(pathApi.join(legacyUserRoot, name), pathApi.join(destination, name));
      }
    }
  }
  if (legacyExecutableDirectory && pathApi.resolve(legacyExecutableDirectory) !== pathApi.resolve(destination)) {
    for (const name of ['projects', 'data']) {
      await copy(pathApi.join(legacyExecutableDirectory, name), pathApi.join(destination, name));
    }
  }
  try { await fileSystem.writeFile(marker, '1', { flag: 'wx' }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  return { copied, skipped };
}
