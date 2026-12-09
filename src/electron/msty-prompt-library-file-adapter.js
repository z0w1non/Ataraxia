import path from 'node:path';
import { TextDecoder } from 'node:util';

function fail(code, message) { throw Object.assign(new Error(message), { code }); }
function samePath(left, right) { return path.relative(path.resolve(left), path.resolve(right)) === ''; }

export function createMstyPromptLibraryFileAdapter({ fs, dialog, smokeFiles } = {}) {
  if (typeof fs?.realpath !== 'function' || typeof fs?.lstat !== 'function'
      || typeof fs?.readdir !== 'function' || typeof fs?.readFile !== 'function'
      || typeof dialog?.showOpenDialog !== 'function') throw new TypeError('Msty folder reader dependencies are incomplete.');

  return Object.freeze({
    async selectAndRead() {
      if (smokeFiles !== undefined) return { files: structuredClone(smokeFiles) };
      const selection = await dialog.showOpenDialog({
        title: 'Msty Prompt Libraryを取り込む', properties: ['openDirectory'],
      });
      if (selection.canceled || selection.filePaths.length !== 1) return null;
      const selected = path.resolve(selection.filePaths[0]);
      const root = await fs.realpath(selected);
      const rootInfo = await fs.lstat(selected);
      if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory() || !samePath(root, selected)) {
        fail('MSTY_PROMPT_PATH_UNSAFE', 'Selected Msty folder must be a real directory.');
      }
      const folders = await fs.readdir(root);
      if (folders.length > 4096) fail('MSTY_PROMPT_SIZE_LIMIT', 'Msty library contains too many root entries.');
      const files = []; let totalBytes = 0;
      let folderCount = 0;
      for (const folderName of folders) {
        const folderPath = path.join(root, folderName.name ?? folderName);
        const folderInfo = await fs.lstat(folderPath);
        if (folderInfo.isSymbolicLink() || !samePath(await fs.realpath(folderPath), folderPath)) fail('MSTY_PROMPT_PATH_UNSAFE', 'Msty folders cannot be reparse points.');
        if (!folderInfo.isDirectory()) continue;
        folderCount += 1;
        if (folderCount > 64) fail('MSTY_PROMPT_SIZE_LIMIT', 'Msty library accepts at most 64 prompt folders.');
        if (!folderName.name && typeof folderName !== 'string') fail('MSTY_PROMPT_PATH_UNSAFE', 'Msty folder name is invalid.');
        const name = folderName.name ?? folderName;
        if (name === '.' || name === '..' || /[\\/\u0000-\u001f\u007f]/u.test(name)) fail('MSTY_PROMPT_PATH_UNSAFE', 'Msty folder name is unsafe.');
        if (!samePath(folderPath, path.join(root, name))) fail('MSTY_PROMPT_PATH_UNSAFE', 'Msty folder escaped selected root.');
        const children = await fs.readdir(folderPath);
        for (const childEntry of children) {
          const childName = childEntry.name ?? childEntry;
          if (typeof childName !== 'string' || childName === '.' || childName === '..' || /[\\/\u0000-\u001f\u007f]/u.test(childName)) fail('MSTY_PROMPT_PATH_UNSAFE', 'Msty filename is unsafe.');
          const childPath = path.join(folderPath, childName);
          const info = await fs.lstat(childPath);
          if (info.isSymbolicLink() || !samePath(await fs.realpath(childPath), childPath)) fail('MSTY_PROMPT_PATH_UNSAFE', 'Msty files cannot be reparse points.');
          if (info.isDirectory()) fail('MSTY_PROMPT_NESTED_FOLDER', 'Nested Msty folders are not supported.');
          if (!info.isFile()) fail('MSTY_PROMPT_PATH_UNSAFE', 'Msty entries must be regular files.');
          if (!samePath(childPath, path.join(folderPath, childName))) fail('MSTY_PROMPT_PATH_UNSAFE', 'Msty file escaped its prompt folder.');
          const relativePath = `${name}/${childName}`;
          const recognized = path.extname(childName).toLowerCase() === '.md'
            && ['system', 'user', 'refinement'].includes(path.basename(childName, path.extname(childName)).toLowerCase());
          if (!recognized) { files.push({ relative_path: relativePath, content: '' }); continue; }
          if (info.size > 16_384) fail('MSTY_PROMPT_SIZE_LIMIT', 'Msty prompt file exceeds 16 KiB.');
          totalBytes += info.size;
          if (totalBytes > 1_048_576) fail('MSTY_PROMPT_SIZE_LIMIT', 'Msty prompt files exceed 1 MiB combined.');
          const bytes = await fs.readFile(childPath);
          if (!Buffer.isBuffer(bytes) || bytes.length !== info.size) fail('MSTY_PROMPT_FILE_CHANGED', 'Msty file changed while being read.');
          let content;
          try { content = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
          catch (cause) { throw Object.assign(new Error('Msty prompt is not valid UTF-8.'), { code: 'MSTY_PROMPT_UTF8_INVALID', cause }); }
          files.push({ relative_path: relativePath, content });
        }
      }
      return { files };
    },
  });
}
