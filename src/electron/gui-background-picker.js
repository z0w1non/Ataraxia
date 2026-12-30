export function createGuiBackgroundPicker({ dialog, getMainWindow, realpath }) {
  if (typeof dialog?.showOpenDialog !== 'function' || typeof getMainWindow !== 'function' || typeof realpath !== 'function') {
    throw new TypeError('Background picker dependencies are incomplete.');
  }
  return Object.freeze({
    async selectFiles() {
      const result = await dialog.showOpenDialog(getMainWindow(), { title: '背景メディアをインポート',
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: '画像と動画', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm'] }] });
      if (result.canceled) return [];
      if (result.filePaths.length > 100) throw new RangeError('Too many background images.');
      return result.filePaths;
    },
    async selectFolder() {
      const result = await dialog.showOpenDialog(getMainWindow(), { title: '背景画像ディレクトリを追加', properties: ['openDirectory'] });
      return result.canceled || !result.filePaths[0] ? '' : realpath(result.filePaths[0]);
    },
  });
}
