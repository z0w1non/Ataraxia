// Windowsでは同じディレクトリでも作成時の大文字小文字が表示に残る。
export function normalizeUserDataDirectoryCase({ directory, pathApi, readDirectory, inspect, rename }) {
  const parent = pathApi.dirname(directory);
  const name = pathApi.basename(directory);
  let entries;
  try { entries = readDirectory(parent); } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
  if (entries.includes(name)) return false;
  const matches = entries.filter(entry => entry.toLowerCase() === name.toLowerCase());
  if (matches.length !== 1) return false;
  const source = pathApi.join(parent, matches[0]);
  const info = inspect(source);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe user data directory.');
  rename(source, directory);
  return true;
}
