function fail(code, message) { throw Object.assign(new Error(message), { code }); }

export function createKnowledgeNoteImportFileAdapter({ fs, dialog, getMainWindow, paths, smokeFiles } = {}) {
  if (typeof fs?.realpath !== 'function' || typeof fs?.lstat !== 'function' || typeof fs?.readFile !== 'function'
      || typeof paths?.pathApi?.extname !== 'function' || typeof paths?.pathApi?.resolve !== 'function'
      || typeof paths?.pathApi?.basename !== 'function' || typeof paths?.pathsEqual !== 'function'
      || typeof getMainWindow !== 'function' || (smokeFiles === undefined && typeof dialog?.showOpenDialog !== 'function')) {
    throw new TypeError('Knowledge note import file adapter dependencies are incomplete.');
  }
  const pathApi = paths.pathApi;
  let smokeReadCount = 0;
  return Object.freeze({
    async selectAndRead() {
      if (smokeFiles !== undefined) return structuredClone(typeof smokeFiles === 'function' ? smokeFiles(smokeReadCount++) : smokeFiles);
      const selection = await dialog.showOpenDialog(getMainWindow(), { title: '知識メモを取り込む',
        properties: ['openFile', 'multiSelections'], filters: [{ name: 'Markdown／テキスト／PDF／Knowledge ZIP／World Info JSON／SillyTavern PNGカード', extensions: ['md', 'txt', 'pdf', 'zip', 'json', 'png'] }] });
      if (selection.canceled || selection.filePaths.length === 0) return null;
      if (selection.filePaths.length > 64) fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', '一度に取り込めるファイルは64件までです。');
      const hasArchive = selection.filePaths.some((selectedPath) => pathApi.extname(selectedPath).toLowerCase() === '.zip');
      const hasWorldInfo = selection.filePaths.some((selectedPath) => pathApi.extname(selectedPath).toLowerCase() === '.json');
      const hasPdf = selection.filePaths.some((selectedPath) => pathApi.extname(selectedPath).toLowerCase() === '.pdf');
      const hasCardPng = selection.filePaths.some((selectedPath) => pathApi.extname(selectedPath).toLowerCase() === '.png');
      if ((hasArchive || hasWorldInfo || hasPdf || hasCardPng) && selection.filePaths.length !== 1) {
        fail('KNOWLEDGE_IMPORT_ARCHIVE_SELECTION_INVALID', 'PDF、Knowledge ZIP、World Info JSONまたはSillyTavern PNGカードは他のファイルと分けて選択してください。');
      }
      let totalBytes = 0;
      const files = [];
      for (const selectedPath of selection.filePaths) {
        const fullPath = pathApi.resolve(selectedPath);
        const extension = pathApi.extname(fullPath).toLowerCase();
        if (!['.md', '.txt', '.pdf', '.zip', '.json', '.png'].includes(extension)) fail('KNOWLEDGE_IMPORT_FORMAT_UNSUPPORTED', 'Markdown、テキスト、PDF、Knowledge ZIP、World Info JSON、またはSillyTavern PNGカードを選択してください。');
        const info = await fs.lstat(fullPath);
        if (info.isSymbolicLink() || !info.isFile() || !paths.pathsEqual(await fs.realpath(fullPath), fullPath)) {
          fail('KNOWLEDGE_IMPORT_PATH_UNSAFE', '通常ファイル以外は取り込めません。');
        }
        const maximumFileBytes = extension === '.zip' ? 16_777_216 : extension === '.json' || extension === '.pdf' ? 4_194_304 : extension === '.png' ? 67_108_864 : 16_384;
        if (info.size < 1 || info.size > maximumFileBytes) fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'ファイルサイズが取り込み上限を超えています。');
        totalBytes += info.size;
        if (!hasArchive && !hasWorldInfo && !hasPdf && !hasCardPng && totalBytes > 262_144) fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', '合計サイズは256 KiB以下にしてください。');
        const bytes = await fs.readFile(fullPath);
        if (!(bytes instanceof Uint8Array) || bytes.byteLength !== info.size) fail('KNOWLEDGE_IMPORT_FILE_CHANGED', '読込中にファイルが変更されました。');
        if (extension === '.zip') {
          if (bytes.length > 16_777_216) fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Knowledge ZIPは16 MiB以下にしてください。');
          return { archiveName: pathApi.basename(fullPath), archiveBytes: bytes };
        }
        if (extension === '.json') {
          try { return { worldInfoName: pathApi.basename(fullPath), worldInfoJsonText: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }; }
          catch (cause) { throw Object.assign(new Error('World Info JSONはUTF-8形式である必要があります。'), { code: 'KNOWLEDGE_IMPORT_UTF8_INVALID', cause }); }
        }
        if (extension === '.pdf') return { pdfName: pathApi.basename(fullPath), pdfBytes: bytes };
        if (extension === '.png') return { cardPngBytes: bytes };
        try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
        catch (cause) { throw Object.assign(new Error('UTF-8形式のファイルを選択してください。'), { code: 'KNOWLEDGE_IMPORT_UTF8_INVALID', cause }); }
        files.push({ name: pathApi.basename(fullPath), bytes });
      }
      return files;
    },
  });
}
