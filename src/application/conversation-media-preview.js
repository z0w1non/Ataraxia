import { conversationPreviewKind, validateConversationVideoPreview, validateWorkspaceMedia } from '../domain/media-attachments.js';

export async function readConversationMediaPreview({ projectName, sessionId, entryId, index }, ports) {
  if (typeof projectName !== 'string' || !projectName.trim() || projectName.length > 128
      || /[\\/\u0000-\u001f]/u.test(projectName) || ['.', '..'].includes(projectName)
      || typeof sessionId !== 'string' || !/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(sessionId)
      || typeof entryId !== 'string' || !/^[a-z\d_-]{1,128}$/iu.test(entryId)
      || !Number.isSafeInteger(index) || index < 0 || index >= 16) throw new TypeError('Invalid media preview request.');
  const conversation = await ports.getConversation(projectName, sessionId);
  const entry = conversation?.entries?.find((item) => item.entry_id === entryId && item.kind === 'user_query');
  const path = Array.isArray(entry?.attachments) ? entry.attachments[index] : undefined;
  const kind = conversationPreviewKind(path);
  if (!kind) throw new TypeError('Media preview is unavailable.');
  const { task } = await ports.getExecutionData(projectName, sessionId);
  const workspaceRoot = await ports.resolveWorkspace({ projectName, sessionId, task });
  const [media] = await ports.readSelected({ workspaceRoot, paths: [path], maxFileBytes: 10 * 1024 * 1024,
    maxTotalBytes: 10 * 1024 * 1024, ...(kind === 'video' ? { videoPreview: true } : {}) });
  if (!media || media.kind !== kind || media.path !== path) throw new TypeError('Media preview is unavailable.');
  const validated = kind === 'video' ? validateConversationVideoPreview(media) : validateWorkspaceMedia(media, kind);
  return { kind, mimeType: validated.mime_type, base64: validated.data_base64 };
}
