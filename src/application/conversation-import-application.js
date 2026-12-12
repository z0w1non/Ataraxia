import { getConversationImportChoices, importConversation } from '../domain/conversation-import.js';

export function createConversationImportApplication({ createImportedSession, createId, hashText, now = () => new Date() } = {}) {
  if (typeof createImportedSession !== 'function' || typeof createId !== 'function' || typeof hashText !== 'function' || typeof now !== 'function') {
    throw new TypeError('Conversation import application requires session creation, ID, hash, and clock ports.');
  }
  return Object.freeze({
    getImportChoices(content, format) {
      return getConversationImportChoices({ content, format, hashText });
    },
    async importIntoProject(projectName, content, format, conversationId = '') {
      if (typeof projectName !== 'string' || !projectName.trim()) {
        throw Object.assign(new TypeError('Conversation import requires a project.'), { code: 'PROJECT_NAME_INVALID' });
      }
      const imported = importConversation({ content, format, conversationId, createId, hashText, now });
      const session = imported.session_metadata
        ? await createImportedSession(projectName, imported.session_title, imported.conversation, imported.session_metadata)
        : await createImportedSession(projectName, imported.session_title, imported.conversation);
      return { status: 'imported', session, source_format: imported.source_format,
        message_count: imported.message_count, skipped_empty_messages: imported.skipped_empty_messages };
    },
  });
}
