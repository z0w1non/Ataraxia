import { exportConversation, normalizeConversationExportFilename } from '../domain/conversation-export.js';

export function createConversationExportApplication({ listSessions, getConversation, getExecutionData,
  selectExportDestination, writeExportFile } = {}) {
  if (typeof listSessions !== 'function' || typeof getConversation !== 'function'
      || typeof getExecutionData !== 'function') {
    throw new TypeError('Conversation export application requires session, conversation, and execution data ports.');
  }

  return Object.freeze({
    async exportSession(projectName, sessionId, format) {
      const sessions = await listSessions(projectName);
      const session = sessions.find((item) => item.id === sessionId);
      if (!session) throw Object.assign(new Error('Session does not exist.'), { code: 'SESSION_NOT_FOUND' });
      const conversation = await getConversation(projectName, sessionId);
      const execution = await getExecutionData(projectName, sessionId);
      return exportConversation({ session, conversation, state: execution.state, format });
    },
    async saveSessionToFile(projectName, sessionId, format) {
      if (typeof selectExportDestination !== 'function' || typeof writeExportFile !== 'function') {
        throw new TypeError('Conversation export file ports are not configured.');
      }
      const sessions = await listSessions(projectName);
      const session = sessions.find((item) => item.id === sessionId);
      if (!session) throw Object.assign(new Error('Session does not exist.'), { code: 'SESSION_NOT_FOUND' });
      const suggestedName = String(session.title || 'conversation').replace(/[\\/\u0000-\u001f<>:"|?*]/gu, '_').replace(/[ .]+$/u, '') || 'conversation';
      const requestedName = normalizeConversationExportFilename(suggestedName, format);
      const destination = await selectExportDestination({ projectName, session, format, fileName: requestedName });
      if (destination === null || destination === undefined) return { status: 'cancelled' };
      if (typeof destination.path !== 'string' || typeof destination.fileName !== 'string') {
        throw Object.assign(new TypeError('Export destination is invalid.'), { code: 'CONVERSATION_EXPORT_DESTINATION_INVALID' });
      }
      const fileName = normalizeConversationExportFilename(destination.fileName, format);
      if (fileName !== destination.fileName) {
        throw Object.assign(new TypeError('Export destination filename must include the matching extension.'), { code: 'CONVERSATION_EXPORT_EXTENSION_INVALID' });
      }
      const conversation = await getConversation(projectName, sessionId);
      const execution = await getExecutionData(projectName, sessionId);
      const text = exportConversation({ session, conversation, state: execution.state, format });
      await writeExportFile(destination.path, text);
      return { status: 'saved', fileName };
    },
  });
}
