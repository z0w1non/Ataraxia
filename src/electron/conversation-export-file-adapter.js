const extensionByFormat = Object.freeze({ json: 'json', jsonl: 'jsonl', training_jsonl: 'jsonl',
  text: 'txt', markdown: 'md', csv: 'csv' });

async function assertRealDirectoryTree(fileSystem, pathApi, directoryPath) {
  let current = pathApi.resolve(directoryPath);
  while (true) {
    const info = await fileSystem.inspectPath(current);
    if (!info?.isDirectory || info.isSymbolicLink) {
      throw Object.assign(new Error('Export folder must contain only real directories.'), { code: 'UNSAFE_DIRECTORY' });
    }
    const parent = pathApi.dirname(current);
    if (parent === current) return;
    current = parent;
  }
}

export function createConversationExportFileAdapter({ dialog, fileSystem, getMainWindow, paths, smokeDestination } = {}) {
  if (typeof fileSystem?.inspectPath !== 'function' || typeof fileSystem?.writeBytesAtomically !== 'function'
      || typeof paths?.pathApi?.resolve !== 'function' || typeof paths?.pathApi?.dirname !== 'function'
      || typeof paths?.pathApi?.basename !== 'function' || typeof paths?.pathApi?.isAbsolute !== 'function'
      || typeof getMainWindow !== 'function' || (!smokeDestination && typeof dialog?.showSaveDialog !== 'function')) {
    throw new TypeError('Conversation export file adapter dependencies are incomplete.');
  }
  const pathApi = paths.pathApi;
  return Object.freeze({
    async selectDestination({ session, format, fileName, title = '会話を書き出す' }) {
      let selectedPath;
      if (smokeDestination) selectedPath = smokeDestination(fileName, { session, format });
      else {
        const extension = extensionByFormat[format];
        if (!extension) throw Object.assign(new Error('Unsupported export format.'), { code: 'CONVERSATION_EXPORT_FORMAT_INVALID' });
        const result = await dialog.showSaveDialog(getMainWindow(), {
          title, defaultPath: fileName,
          filters: [{ name: `${extension.toUpperCase()}形式`, extensions: [extension] }],
        });
        if (result.canceled || !result.filePath) return null;
        selectedPath = result.filePath;
      }
      if (selectedPath === null || selectedPath === undefined) return null;
      const parent = pathApi.dirname(selectedPath);
      const targetName = pathApi.basename(selectedPath);
      if (!pathApi.isAbsolute(selectedPath) || !targetName || targetName !== pathApi.basename(targetName)) {
        throw Object.assign(new Error('Selected export path is invalid.'), { code: 'CONVERSATION_EXPORT_DESTINATION_INVALID' });
      }
      await assertRealDirectoryTree(fileSystem, pathApi, parent);
      const existing = await fileSystem.inspectPath(selectedPath);
      if (existing && (!existing.isFile || existing.isSymbolicLink)) {
        throw Object.assign(new Error('Export target must be a regular file.'), { code: 'UNSAFE_FILE' });
      }
      if (existing && !smokeDestination) {
        const confirmation = await dialog.showMessageBox(getMainWindow(), {
          type: 'warning', buttons: ['上書きする', 'キャンセル'], defaultId: 1, cancelId: 1,
          noLink: true, message: '既存ファイルを上書きしますか？', detail: targetName,
        });
        if (confirmation.response !== 0) return null;
      }
      return { path: selectedPath, fileName: targetName };
    },
    async write(destinationPath, text) {
      await assertRealDirectoryTree(fileSystem, pathApi, pathApi.dirname(destinationPath));
      const target = await fileSystem.inspectPath(destinationPath);
      if (target && (!target.isFile || target.isSymbolicLink)) {
        throw Object.assign(new Error('Export target must be a regular file.'), { code: 'UNSAFE_FILE' });
      }
      await fileSystem.writeBytesAtomically(destinationPath, new TextEncoder().encode(text));
    },
  });
}
