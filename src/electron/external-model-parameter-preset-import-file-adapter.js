export function createExternalModelParameterPresetImportFileAdapter({ dialog, fileSystem, getMainWindow, paths, smokeContent } = {}) {
  if (typeof fileSystem?.readUtf8Text !== 'function' || typeof getMainWindow !== 'function'
      || typeof paths?.pathApi?.extname !== 'function'
      || (smokeContent === undefined && typeof dialog?.showOpenDialog !== 'function')) {
    throw new TypeError('External model parameter preset import adapter dependencies are incomplete.');
  }
  return Object.freeze({
    async selectAndRead() {
      if (smokeContent !== undefined) return { content: smokeContent };
      const selection = await dialog.showOpenDialog(getMainWindow(), {
        title: '外部モデルパラメータプリセットを取り込む', properties: ['openFile'],
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (selection.canceled || selection.filePaths.length !== 1) return null;
      const filePath = selection.filePaths[0];
      if (paths.pathApi.extname(filePath).toLowerCase() !== '.json') {
        throw Object.assign(new TypeError('External model parameter presets require a JSON file.'), {
          code: 'MODEL_PRESET_IMPORT_FORMAT_UNSUPPORTED',
        });
      }
      return { content: await fileSystem.readUtf8Text(filePath, 4_194_304) };
    },
  });
}
