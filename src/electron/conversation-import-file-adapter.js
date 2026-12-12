import { readChatGptConversationsZip } from '../platform/chatgpt-conversation-zip.js';

const acceptedFormats = new Map([['.json', 'json'], ['.jsonl', 'jsonl'], ['.zip', 'zip']]);

export function createConversationImportFileAdapter({ dialog, fileSystem, getMainWindow, paths, smokeInputs } = {}) {
  if (smokeInputs !== undefined && !Array.isArray(smokeInputs)) throw new TypeError('Conversation import smoke fixtures must be an array.');
  const smokeQueue = smokeInputs === undefined ? null : [...smokeInputs];
  if (typeof fileSystem?.readUtf8Text !== 'function' || typeof fileSystem?.readFileBytes !== 'function' || typeof getMainWindow !== 'function'
      || (smokeQueue === null && typeof dialog?.showOpenDialog !== 'function')
      || typeof paths?.pathApi?.extname !== 'function'
      || (smokeQueue !== null && (smokeQueue.length === 0 || smokeQueue.some((input) => !input || typeof input !== 'object')))) {
    throw new TypeError('Conversation import file adapter dependencies are incomplete.');
  }
  return Object.freeze({
    async selectAndRead() {
      let filePath;
      if (smokeQueue !== null) {
        if (smokeQueue.length === 0) throw Object.assign(new Error('Conversation import smoke fixtures are exhausted.'), { code: 'CONVERSATION_IMPORT_SMOKE_FIXTURE_EXHAUSTED' });
        const smokeInput = smokeQueue.shift();
        if (Object.hasOwn(smokeInput, 'content') && typeof smokeInput.content === 'string'
            && ['json', 'jsonl'].includes(smokeInput.format)) return structuredClone(smokeInput);
        if (typeof smokeInput.filePath !== 'string' || smokeInput.filePath.length === 0) throw new TypeError('Conversation import smoke fixture is invalid.');
        if (smokeInput.viaDialog === true) {
          const selection = await dialog.showOpenDialog(getMainWindow(), {
            title: '会話をインポート', properties: ['openFile'],
            filters: [{ name: '会話JSON / JSONL / ChatGPT ZIP', extensions: ['json', 'jsonl', 'zip'] }],
          });
          if (selection.canceled || selection.filePaths.length !== 1) return null;
          [filePath] = selection.filePaths;
        } else {
          filePath = smokeInput.filePath;
        }
      } else {
        const selection = await dialog.showOpenDialog(getMainWindow(), {
          title: '会話をインポート', properties: ['openFile'],
          filters: [{ name: '会話JSON / JSONL / ChatGPT ZIP', extensions: ['json', 'jsonl', 'zip'] }],
        });
        if (selection.canceled || selection.filePaths.length !== 1) return null;
        [filePath] = selection.filePaths;
      }
      const format = acceptedFormats.get(paths.pathApi.extname(filePath).toLowerCase());
      if (!format) throw Object.assign(new TypeError('Conversation import accepts JSON, JSONL, or ChatGPT ZIP files.'), { code: 'CONVERSATION_IMPORT_FORMAT_UNSUPPORTED' });
      if (format === 'zip') {
        const archive = await fileSystem.readFileBytes(filePath, 268_435_456);
        const contentBytes = readChatGptConversationsZip(archive);
        let content;
        try { content = new TextDecoder('utf-8', { fatal: true }).decode(contentBytes).replace(/^\uFEFF/, ''); }
        catch { throw Object.assign(new TypeError('ChatGPT ZIP conversations.json is not valid UTF-8.'), { code: 'UTF8_INVALID' }); }
        return { content, format: 'json' };
      }
      const content = await fileSystem.readUtf8Text(filePath, 16_777_216);
      return { content, format };
    },
  });
}
