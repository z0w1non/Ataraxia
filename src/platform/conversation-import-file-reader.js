import { readChatGptConversationsZip } from './chatgpt-conversation-zip.js';
import { createNodePathAdapter } from './node-path-adapter.js';

const acceptedFormats = new Map([['.json', 'json'], ['.jsonl', 'jsonl'], ['.zip', 'zip']]);

export function createConversationImportFileReader({ fileSystem, pathApi = createNodePathAdapter().pathApi } = {}) {
  if (typeof fileSystem?.readUtf8Text !== 'function' || typeof fileSystem?.readFileBytes !== 'function') {
    throw new TypeError('Conversation import file reader requires bounded file read ports.');
  }
  if (typeof pathApi?.extname !== 'function') throw new TypeError('Conversation import file reader requires a Node path API.');
  return Object.freeze({
    async readFile(filePath) {
      if (typeof filePath !== 'string' || !filePath.trim()) {
        throw Object.assign(new TypeError('Conversation import path is required.'), { code: 'CONVERSATION_IMPORT_PATH_INVALID' });
      }
      const format = acceptedFormats.get(pathApi.extname(filePath).toLowerCase());
      if (!format) throw Object.assign(new TypeError('Conversation import accepts JSON, JSONL, or ChatGPT ZIP files.'), { code: 'CONVERSATION_IMPORT_FORMAT_UNSUPPORTED' });
      if (format === 'zip') {
        const archive = await fileSystem.readFileBytes(filePath, 268_435_456);
        const bytes = readChatGptConversationsZip(archive);
        let content;
        try { content = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/u, ''); }
        catch { throw Object.assign(new TypeError('ChatGPT ZIP conversations.json is not valid UTF-8.'), { code: 'UTF8_INVALID' }); }
        return { content, format: 'json' };
      }
      return { content: (await fileSystem.readUtf8Text(filePath, 16_777_216)).replace(/^\uFEFF/u, ''), format };
    },
  });
}
