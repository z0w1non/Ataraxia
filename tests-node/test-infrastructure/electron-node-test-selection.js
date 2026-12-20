export function parseElectronNodeSelectionArguments(args) {
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) throw new TypeError('Electron Node引数が不正です。');
  if (!args.length) return { mode: 'all', paths: [] };
  if (args.length === 1 && args[0] === '--changed') return { mode: 'git', paths: [] };
  const paths = [];
  for (let index = 0; index < args.length; index += 2) {
    if (args[index] !== '--changed-path' || !args[index + 1] || args[index + 1].startsWith('--')) {
      throw new TypeError('Electron Node引数が不正です。');
    }
    paths.push(args[index + 1]);
  }
  return { mode: 'paths', paths };
}

export function selectElectronNodeTests({ files, selection, dependent }) {
  if (!Array.isArray(files) || !Array.isArray(selection?.files) || selection.fallback !== false
      || !Array.isArray(dependent)) return files;
  const inventory = new Set(files);
  const selected = [...new Set([...selection.files, ...dependent])];
  if (!selected.length || selected.some((file) => !inventory.has(file))) return files;
  return selected.sort();
}
