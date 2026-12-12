export function createPromptPresetImportFileAdapter({ dialog, fileSystem, getMainWindow, paths, smokeContent } = {}) {
  if (typeof fileSystem?.readUtf8Text !== 'function' || typeof getMainWindow !== 'function'
      || typeof paths?.pathApi?.extname !== 'function'
      || (smokeContent === undefined && typeof dialog?.showOpenDialog !== 'function')) {
    throw new TypeError('Prompt preset import file adapter dependencies are incomplete.');
  }
  return Object.freeze({
    async selectAndRead() {
      if (smokeContent !== undefined) return { content: smokeContent };
      const selection = await dialog.showOpenDialog(getMainWindow(), {
        title: 'SillyTavern Prompt Managerを取り込む', properties: ['openFile'],
        filters: [{ name: 'SillyTavern Prompt Manager JSON', extensions: ['json'] }],
      });
      if (selection.canceled || selection.filePaths.length !== 1) return null;
      const filePath = selection.filePaths[0];
      if (paths.pathApi.extname(filePath).toLowerCase() !== '.json') {
        throw Object.assign(new TypeError('SillyTavern prompt presets require a JSON file.'), { code: 'PROMPT_PRESET_FORMAT_UNSUPPORTED' });
      }
      const content = await fileSystem.readUtf8Text(filePath, 4_194_304);
      return { content };
    },
  });
}
