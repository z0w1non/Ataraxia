import { validateConversation } from './conversation-model.js';
import { utf8ByteLength } from './utf8-byte-length.js';

const entryKinds = new Set(['user_query', 'assistant_report', 'imported_context']);
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const textControls = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;

function invalid(code, message) {
  return Object.assign(new TypeError(message), { code });
}

function cleanTitle(value) {
  const title = String(value ?? '').replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 64).trim();
  return title || 'Imported conversation';
}

function parseJson(text) {
  try { return JSON.parse(text); }
  catch (cause) { throw Object.assign(invalid('CONVERSATION_IMPORT_INVALID', 'Conversation import JSON is malformed.'), { cause }); }
}

function parseJsonLines(text, maximumRecords) {
  const records = [];
  for (const [index, line] of text.split(/\r?\n/u).entries()) {
    if (!line.trim()) continue;
    if (utf8ByteLength(line) > 2_097_152) throw invalid('CONVERSATION_IMPORT_INVALID', 'Conversation import JSONL line exceeds 2 MiB.');
    records.push(parseJson(line));
    if (records.length > maximumRecords + 1) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'Conversation import exceeds the record limit.');
  }
  if (!records.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'Conversation JSONL has no records.');
  return records;
}

function normalizeCandidateList(entry) {
  const candidates = entry.response_candidates ?? [];
  if (!Array.isArray(candidates) || candidates.length > 32) throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported response candidates must be an array of at most 32 items.');
  const ids = new Set();
  const result = candidates.map((candidate, index) => {
    if (candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)
        || (candidate.id !== undefined && typeof candidate.id !== 'string')
        || typeof candidate.response_text !== 'string') {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported response candidate is malformed.');
    }
    const id = candidate.id?.trim() ? candidate.id : `import-candidate-${index + 1}`;
    if (/\p{Cc}/u.test(id) || ids.has(id)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported response candidate IDs must be unique printable strings.');
    ids.add(id);
    if (candidate.response_text.length > 1_048_576 || textControls.test(candidate.response_text)) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported response candidate text is invalid or exceeds 1 MiB.');
    }
    return { id, response_text: candidate.response_text,
      ...(Number.isSafeInteger(candidate.source_swipe_index) ? { source_swipe_index: candidate.source_swipe_index } : {}) };
  });
  const active = entry.active_candidate_id ?? '';
  if (typeof active !== 'string' || (active && !ids.has(active))) throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported active candidate reference is invalid.');
  return { candidates: result, active: active || result[0]?.id || '' };
}

function makeImporter({ sourceEntries, session, sourceHeader, sourceFormat, maximumMessages, createId, now, extraMetadata = {}, preserveEntryIds = false, sourceBranch }) {
  if (!Array.isArray(sourceEntries) || sourceEntries.length > maximumMessages) {
    throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'Imported conversation exceeds the message limit.');
  }
  if (sourceBranch !== undefined && (sourceBranch === null || typeof sourceBranch !== 'object' || Array.isArray(sourceBranch))) {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported conversation branch is invalid.');
  }
  const entries = [];
  const allocatedIds = new Set();
  const importedIds = new Map();
  const sourceIds = new Set();
  let skipped = 0;
  function nextId() {
    const id = createId();
    if (typeof id !== 'string' || !idPattern.test(id) || allocatedIds.has(id)) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'Import ID provider returned an invalid or duplicate UUID.');
    }
    return id;
  }
  const timestampFallback = () => {
    const value = now();
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) throw invalid('CONVERSATION_IMPORT_INVALID', 'Import clock returned an invalid timestamp.');
    return date.toISOString();
  };

  for (const source of sourceEntries) {
    if (source === null || typeof source !== 'object' || Array.isArray(source)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported conversation contains a malformed entry.');
    if (typeof source.kind !== 'string' || typeof source.body !== 'string') throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported conversation entry is missing kind or body.');
    if (!entryKinds.has(source.kind)) continue;
    if (!source.body.trim()) { skipped += 1; continue; }
    if (source.body.length > 1_048_576 || textControls.test(source.body)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported conversation message is invalid or exceeds 1 MiB.');
    const timestamp = typeof source.timestamp === 'string' && Number.isFinite(Date.parse(source.timestamp))
      ? source.timestamp : timestampFallback();
    const suppliedId = preserveEntryIds && source.entry_id !== undefined && source.entry_id !== null ? source.entry_id : undefined;
    if (suppliedId !== undefined && (typeof suppliedId !== 'string' || !idPattern.test(suppliedId)
        || allocatedIds.has(suppliedId))) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported conversation entry ID is invalid or duplicated.');
    }
    const entry = { entry_id: suppliedId ?? nextId(), kind: source.kind, body: source.body, timestamp, imported: true };
    allocatedIds.add(entry.entry_id);
    if (typeof source.speaker === 'string') entry.speaker = source.speaker;
    if (source.entry_id !== undefined && source.entry_id !== null) {
      if (typeof source.entry_id !== 'string' || !idPattern.test(source.entry_id) || sourceIds.has(source.entry_id)) {
        throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported conversation entry ID is invalid or duplicated.');
      }
      sourceIds.add(source.entry_id);
      importedIds.set(source.entry_id, entry.entry_id);
    }
    if (typeof source.parent_entry_id === 'string') {
      const parentId = importedIds.get(source.parent_entry_id);
      if (!parentId) throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported conversation parent does not refer to an earlier retained entry.');
      entry.parent_entry_id = parentId;
    }
    if (source.kind === 'user_query' || source.kind === 'assistant_report') {
      const { candidates, active } = normalizeCandidateList(source);
      if (candidates.length) {
        entry.response_candidates = candidates;
        entry.active_candidate_id = active;
      }
    }
    entries.push(entry);
  }

  if (!entries.length && sourceEntries.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported conversation contains no usable messages.');
  const branch = {};
  for (const key of ['branch_id', 'parent_branch_id', 'fork_entry_index', 'fork_entry_id']) {
    if (sourceBranch && Object.hasOwn(sourceBranch, key)) branch[key] = sourceBranch[key];
  }
  if (Object.hasOwn(branch, 'parent_branch_id') || Object.hasOwn(branch, 'fork_entry_index') || Object.hasOwn(branch, 'fork_entry_id')) {
    branch.created_at = sourceBranch.created_at;
  }
  let conversation;
  try {
    conversation = validateConversation({ schema_version: 1, artifact_type: 'conversation', entries, ...branch,
    import_metadata: { source_format: sourceFormat, source_header: sourceHeader ?? null,
      skipped_empty_messages: skipped, ...extraMetadata } });
  } catch (error) {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'Imported conversation ancestry is invalid.');
  }
  return { session_title: cleanTitle(session?.title), source_format: sourceFormat, conversation,
    source_header: sourceHeader ?? null, skipped_empty_messages: skipped, message_count: entries.length };
}

function normalizeJsonl(records, maximumMessages, createId, now) {
  const first = records[0];
  if (isSillyTavernHeader(first)) {
    return normalizeSillyTavern(first, records.slice(1), 'sillytavern_jsonl', maximumMessages, createId, now);
  }
  if (first?.record_type !== 'session' || first.artifact_type !== 'ataraxia_conversation_export'
      || first.session === null || typeof first.session !== 'object') {
    throw invalid('CONVERSATION_IMPORT_FORMAT_UNSUPPORTED', 'JSONL import requires an Ataraxia conversation export.');
  }
  const sourceEntries = [];
  for (const record of records.slice(1)) {
    if (record === null || typeof record !== 'object' || Array.isArray(record)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Conversation JSONL contains a malformed record.');
    if (entryKinds.has(record.record_type)) sourceEntries.push({ ...record, kind: record.record_type });
    else if (record.record_type === 'role_result' && ['answer', 'reporter', 'charactor'].includes(record.role)
        && typeof record.result?.response_text === 'string' && record.result.response_text.trim()) {
      const alreadyPresent = sourceEntries.some((entry) => entry.kind === 'assistant_report'
        && entry.body === record.result.response_text && entry.timestamp === record.timestamp);
      if (!alreadyPresent) sourceEntries.push({ kind: 'assistant_report', body: record.result.response_text,
        timestamp: record.timestamp, speaker: 'Reporter' });
    }
  }
  return makeImporter({ sourceEntries, session: first.session, sourceHeader: first, sourceFormat: 'ataraxia_jsonl', maximumMessages, createId, now,
    preserveEntryIds: true, sourceBranch: first.conversation_branch });
}

function isSillyTavernHeader(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && ['chat_metadata', 'user_name', 'character_name', 'name'].some((key) => Object.hasOwn(value, key));
}

function getChatGptConversationItems(document, maximumConversations = 20_000) {
  const items = Array.isArray(document) ? document : [document];
  if (!items.length) return null;
  const recognized = items.map((item) => item !== null && typeof item === 'object' && !Array.isArray(item)
    && Object.hasOwn(item, 'mapping') && Object.hasOwn(item, 'current_node'));
  if (!recognized.some(Boolean)) return null;
  if (!recognized.every(Boolean)) throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatGPT export mixes incompatible conversation values.');
  if (items.length > maximumConversations) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'ChatGPT export exceeds the conversation limit.');
  const ids = new Set();
  for (const item of items) {
    if (typeof item.id !== 'string' || !item.id.trim() || item.id.length > 256 || /[\u0000-\u001f\u007f]/u.test(item.id)
        || ids.has(item.id) || typeof item.title !== 'string') {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatGPT conversation ID or title is invalid or duplicated.');
    }
    ids.add(item.id);
  }
  return items;
}

function chatGptChoices(items) {
  return items.map((item) => {
    let date;
    if (typeof item.create_time === 'number' && Number.isFinite(item.create_time)) {
      date = new Date(item.create_time >= 100_000_000_000 ? item.create_time : item.create_time * 1000);
    } else if (typeof item.create_time === 'string' && Number.isFinite(Date.parse(item.create_time))) date = new Date(item.create_time);
    return { id: item.id, title: cleanTitle(item.title), source_format: 'chatgpt_export_json',
      ...(date && Number.isFinite(date.getTime()) ? { create_time: date.toISOString() } : {}) };
  });
}

function getClaudeConversationItems(document, maximumConversations = 20_000) {
  const items = Array.isArray(document) ? document : [document];
  if (!items.length) return null;
  const recognized = items.map((item) => item !== null && typeof item === 'object' && !Array.isArray(item)
    && Object.hasOwn(item, 'uuid') && Object.hasOwn(item, 'chat_messages'));
  if (!recognized.some(Boolean)) return null;
  if (!recognized.every(Boolean)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Claude export mixes incompatible conversation values.');
  if (items.length > maximumConversations) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'Claude export exceeds the conversation limit.');
  const ids = new Set();
  for (const item of items) {
    if (typeof item.uuid !== 'string' || !item.uuid.trim() || item.uuid.length > 256 || /[\u0000-\u001f\u007f]/u.test(item.uuid)
        || ids.has(item.uuid) || (item.name !== undefined && typeof item.name !== 'string') || !Array.isArray(item.chat_messages)) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'Claude export conversation ID, title, or message list is invalid.');
    }
    ids.add(item.uuid);
  }
  return items;
}

function getChatbotUiConversations(document, maximumConversations = 20_000) {
  if (document === null || typeof document !== 'object' || Array.isArray(document)
      || !Object.hasOwn(document, 'history') || !Object.hasOwn(document, 'version')) return null;
  if (document.version !== 4 || !Array.isArray(document.history)) {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatbotUI v1 export requires version 4 and a history array.');
  }
  if (document.history.length > maximumConversations) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'ChatbotUI export exceeds the conversation limit.');
  const ids = new Set();
  for (const chat of document.history) {
    if (chat === null || typeof chat !== 'object' || Array.isArray(chat)
        || typeof chat.id !== 'string' || !chat.id.trim() || chat.id.length > 256 || /[\u0000-\u001f\u007f]/u.test(chat.id)
        || ids.has(chat.id) || typeof chat.name !== 'string' || !Array.isArray(chat.messages)) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatbotUI conversation identity, name, or messages are invalid.');
    }
    ids.add(chat.id);
    for (const message of chat.messages) {
      if (message === null || typeof message !== 'object' || Array.isArray(message) || typeof message.role !== 'string') {
        throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatbotUI message role must be text.');
      }
      if (['user', 'assistant', 'system'].includes(message.role) && typeof message.content !== 'string') {
        throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatbotUI user, assistant, and system content must be text.');
      }
    }
  }
  return document.history;
}

function chatbotUiChoices(items) {
  return items.map((chat) => ({ id: chat.id, title: cleanTitle(chat.name), source_format: 'chatbotui_v1_json' }));
}

function getLibreChatItems(document, maximumMessages = 20_000) {
  if (document === null || typeof document !== 'object' || Array.isArray(document)
      || typeof document.conversationId !== 'string') return null;
  const hasMessages = Array.isArray(document.messages);
  const hasTree = Array.isArray(document.messagesTree);
  if (!hasMessages && !hasTree) return null;
  if (!document.conversationId.trim() || document.conversationId.length > 256
      || /[\u0000-\u001f\u007f]/u.test(document.conversationId)) {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat conversation ID is invalid.');
  }
  if (document.recursive !== undefined && typeof document.recursive !== 'boolean') {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat recursive flag must be boolean.');
  }
  const recursive = document.recursive === true && hasTree;
  const source = recursive ? document.messagesTree : document.messages;
  if (!Array.isArray(source) || source.length === 0 || source.length > maximumMessages) {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat export messages must be a non-empty bounded array.');
  }
  const flattened = [];
  const stack = [];
  for (let index = source.length - 1; index >= 0; index -= 1) {
    stack.push({ message: source[index], parent: '00000000-0000-0000-0000-000000000000' });
  }
  while (stack.length) {
    if (flattened.length >= maximumMessages) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'LibreChat export exceeds the message limit.');
    const frame = stack.pop();
    const message = frame.message;
    if (message === null || typeof message !== 'object' || Array.isArray(message)
        || typeof message.messageId !== 'string' || !message.messageId.trim() || message.messageId.length > 256
        || /[\u0000-\u001f\u007f]/u.test(message.messageId)) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message ID is invalid.');
    }
    if (message.text !== undefined && typeof message.text !== 'string') throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message text must be text.');
    if (message.content !== undefined && !Array.isArray(message.content)) throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message content must be an array.');
    if (message.children !== undefined && !Array.isArray(message.children)) throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message children must be an array.');
    let role = message.role;
    if (typeof role !== 'string') {
      if (typeof message.isCreatedByUser !== 'boolean') throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message role requires text or a boolean author flag.');
      role = message.isCreatedByUser ? 'user' : 'assistant';
    }
    const parent = recursive ? frame.parent : message.parentMessageId;
    if (typeof parent !== 'string') throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message parent ID must be text.');
    flattened.push({ message_id: message.messageId, parent_message_id: parent, role,
      text: message.text ?? '', content: message.content ?? [], created_at: message.createdAt ?? '' });
    if (recursive && message.children) {
      for (let index = message.children.length - 1; index >= 0; index -= 1) {
        stack.push({ message: message.children[index], parent: message.messageId });
      }
    }
  }
  const byId = new Map();
  for (const message of flattened) {
    if (byId.has(message.message_id)) throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat export contains duplicate message IDs.');
    byId.set(message.message_id, message);
  }
  const rootId = '00000000-0000-0000-0000-000000000000';
  if (!recursive) {
    for (const message of flattened) {
      if (message.parent_message_id !== rootId && !byId.has(message.parent_message_id)) {
        throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message references a missing parent.');
      }
    }
  }
  for (const message of flattened) {
    const seen = new Set();
    let cursor = message;
    while (cursor && cursor.parent_message_id !== rootId) {
      if (seen.has(cursor.message_id)) throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message graph contains a cycle.');
      seen.add(cursor.message_id);
      cursor = byId.get(cursor.parent_message_id);
    }
  }
  return [{ document, messages: flattened }];
}

function libreChatChoices(items) {
  return items.map((item) => ({ id: item.document.conversationId,
    title: cleanTitle(item.document.title), source_format: 'librechat_json' }));
}

function libreChatText(message) {
  if (message.text.trim()) return message.text;
  return message.content.flatMap((block) => block !== null && typeof block === 'object' && !Array.isArray(block)
    && block.type === 'text' && typeof block.text === 'string' ? [block.text] : []).join('\n');
}

function normalizeOpenWebUiSessionMetadata(record) {
  const meta = record.meta;
  const tags = [];
  const seen = new Set();
  if (meta !== undefined) {
    if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI chat meta must be an object.');
    if (meta.tags !== undefined) {
      if (!Array.isArray(meta.tags) || meta.tags.length > 64) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI chat meta.tags must be a bounded array.');
      for (const rawTag of meta.tags) {
        if (typeof rawTag !== 'string') throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI chat tags must be strings.');
        const tag = rawTag.trim();
        if (!tag || tag.length > 32 || /[,\u0000-\u001f\u007f]/u.test(tag)) {
          throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI chat tag is empty, overlong, or contains a separator.');
        }
        const key = tag.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          tags.push(tag);
          if (tags.length > 16) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI chat can import at most 16 unique tags.');
        }
      }
    }
  }
  const pinned = Object.hasOwn(record, 'pinned') ? record.pinned : false;
  const archived = Object.hasOwn(record, 'archived') ? record.archived : false;
  if (typeof pinned !== 'boolean' || typeof archived !== 'boolean') {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI pinned and archived state must be boolean.');
  }
  return { tags, pinned, archived };
}

function getOpenWebUiItems(document, maximumConversations = 20_000, maximumMessages = 20_000, hashText) {
  if (document !== null && typeof document === 'object' && !Array.isArray(document)
      && document.version === 4 && Array.isArray(document.history)) return null;
  const records = Array.isArray(document) ? document : [document];
  const recognized = records.map((record) => record !== null && typeof record === 'object' && !Array.isArray(record)
    && (Object.hasOwn(record, 'chat') || (record.history !== null && typeof record.history === 'object'
      && !Array.isArray(record.history) && Object.hasOwn(record.history, 'currentId')
      && Object.hasOwn(record.history, 'messages'))));
  if (recognized.some(Boolean) && !recognized.every(Boolean)) {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI export mixes incompatible conversation values.');
  }
  const items = [];
  for (const [index, record] of records.entries()) {
    if (record === null || typeof record !== 'object' || Array.isArray(record)) continue;
    const hasChat = Object.hasOwn(record, 'chat');
    const chat = hasChat ? record.chat : record;
    if (chat === null || typeof chat !== 'object' || Array.isArray(chat)) {
      if (hasChat) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI chat must be an object.');
      continue;
    }
    const history = chat.history;
    if (history === undefined) {
      if (hasChat) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI export requires history.currentId and history.messages.');
      continue;
    }
    if (history === null || typeof history !== 'object' || Array.isArray(history)
        || typeof history.currentId !== 'string' || !history.currentId.trim()
        || history.messages === null || typeof history.messages !== 'object' || Array.isArray(history.messages)) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI history requires a currentId and message map.');
    }
    const entries = Object.entries(history.messages);
    if (entries.length === 0 || entries.length > maximumMessages) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'Open WebUI message map is empty or exceeds the message limit.');
    const nodes = new Map(entries);
    if (!nodes.has(history.currentId)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI currentId references a missing message.');
    for (const [key, message] of nodes) {
      if (message === null || typeof message !== 'object' || Array.isArray(message)
          || typeof message.id !== 'string' || message.id !== key
          || !(message.parentId === null || typeof message.parentId === 'string')
          || !Array.isArray(message.childrenIds)
          || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string') {
        throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI message node is malformed.');
      }
      if (message.parentId !== null && !nodes.has(message.parentId)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI message references a missing parent.');
      for (const childId of message.childrenIds) {
        if (typeof childId !== 'string' || !nodes.has(childId) || nodes.get(childId).parentId !== key) {
          throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI parent and child references disagree.');
        }
      }
    }
    for (const [key, message] of nodes) {
      const seen = new Set();
      let cursor = message;
      while (cursor !== null) {
        if (seen.has(cursor.id)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI message graph contains a cycle.');
        seen.add(cursor.id);
        cursor = cursor.parentId === null ? null : nodes.get(cursor.parentId);
      }
    }
    const sessionMetadata = normalizeOpenWebUiSessionMetadata(record);
    if (typeof hashText !== 'function') throw new TypeError('Open WebUI import requires a hashText port.');
    const digest = hashText(JSON.stringify(record));
    if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/iu.test(digest)) throw new TypeError('Open WebUI hashText port must return a SHA-256 hexadecimal digest.');
    const sourceIdHash = digest.slice(0, 16).toUpperCase();
    const title = typeof chat.title === 'string' ? chat.title : 'Imported conversation';
    items.push({ source_id: `openwebui-${String(index).padStart(5, '0')}-${sourceIdHash}`, title,
      current_id: history.currentId, nodes, chat, record, session_metadata: sessionMetadata });
    if (items.length > maximumConversations) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'Open WebUI export exceeds the conversation limit.');
  }
  return items.length ? items : null;
}

function openWebUiChoices(items) {
  return items.map((item) => ({ id: item.source_id, title: cleanTitle(item.title), source_format: 'openwebui_export_json' }));
}

function claudeChoices(items, now) {
  return items.map((item) => ({ id: item.uuid, title: cleanTitle(item.name), source_format: 'claude_export_json',
    ...(item.created_at !== undefined ? { create_time: timestampFromExternal(item.created_at, now) } : {}) }));
}

function timestampFromExternal(value, now) {
  let date;
  if (typeof value === 'number' && Number.isFinite(value)) {
    date = new Date(value >= 100_000_000_000 ? value : value * 1000);
  } else if (typeof value === 'string' && Number.isFinite(Date.parse(value))) date = new Date(value);
  else {
    const instant = now();
    date = instant instanceof Date ? instant : new Date(instant);
  }
  if (!Number.isFinite(date.getTime())) throw invalid('CONVERSATION_IMPORT_INVALID', 'External conversation timestamp is invalid.');
  return date.toISOString();
}

function normalizeChatGptConversation(item, maximumMessages, createId, now) {
  if (item.mapping === null || typeof item.mapping !== 'object' || Array.isArray(item.mapping)
      || typeof item.current_node !== 'string' || !item.current_node.trim()) {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatGPT conversation requires a node mapping and current_node ID.');
  }
  const branch = [];
  const seen = new Set();
  let nodeId = item.current_node;
  while (nodeId) {
    if (branch.length >= maximumMessages || seen.has(nodeId)) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatGPT current_node ancestry is cyclic or exceeds the message limit.');
    }
    seen.add(nodeId);
    if (!Object.hasOwn(item.mapping, nodeId) || item.mapping[nodeId] === null
        || typeof item.mapping[nodeId] !== 'object' || Array.isArray(item.mapping[nodeId])) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatGPT current_node ancestry references a missing node.');
    }
    const node = item.mapping[nodeId];
    if (!Object.hasOwn(node, 'parent') || (node.parent !== null && typeof node.parent !== 'string')) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatGPT node parent must be a string or null.');
    }
    branch.push(node);
    nodeId = node.parent ?? '';
  }
  const sourceEntries = [];
  let skipped = 0;
  for (const node of branch.reverse()) {
    const message = node.message;
    if (message === undefined || message === null) continue;
    if (typeof message !== 'object' || Array.isArray(message)) { skipped += 1; continue; }
    const author = message.author;
    if (author === undefined || author === null) { skipped += 1; continue; }
    if (typeof author !== 'object' || Array.isArray(author) || typeof author.role !== 'string') {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatGPT message author role must be text.');
    }
    if (!['user', 'assistant', 'system'].includes(author.role)) { skipped += 1; continue; }
    if (author.role === 'assistant' && typeof message.recipient === 'string'
        && message.recipient.trim() && message.recipient !== 'all') { skipped += 1; continue; }
    const content = message.content;
    if (content === null || typeof content !== 'object' || Array.isArray(content)
        || !['text', 'multimodal_text'].includes(content.content_type)
        || !(typeof content.parts === 'string' || Array.isArray(content.parts))) { skipped += 1; continue; }
    const parts = typeof content.parts === 'string' ? [content.parts] : content.parts;
    const body = parts.flatMap((part) => typeof part === 'string' ? [part]
      : part !== null && typeof part === 'object' && typeof part.text === 'string' ? [part.text] : []).join('\n');
    if (!body.trim()) { skipped += 1; continue; }
    const kind = author.role === 'user' ? 'user_query' : author.role === 'assistant' ? 'assistant_report' : 'imported_context';
    sourceEntries.push({ kind, body, timestamp: timestampFromExternal(message.create_time, now), speaker: author.role });
  }
  if (!sourceEntries.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatGPT conversation has no importable text messages.');
  const title = cleanTitle(item.title);
  return makeImporter({ sourceEntries, session: { title }, sourceHeader: { id: item.id, title },
    sourceFormat: 'chatgpt_export_json', maximumMessages, createId, now,
    extraMetadata: { source_conversation_id: item.id, selected_current_node: item.current_node,
      source_node_count: Object.keys(item.mapping).length, skipped_nontext_or_tool_nodes: skipped } });
}

function normalizeClaudeConversation(item, maximumMessages, createId, now) {
  if (item.chat_messages.length > maximumMessages) {
    throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'Claude conversation exceeds the message limit.');
  }
  const sourceEntries = [];
  let skipped = 0;
  for (const message of item.chat_messages) {
    if (message === null || typeof message !== 'object' || Array.isArray(message) || typeof message.sender !== 'string') {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'Claude message sender must be text.');
    }
    if (!['human', 'assistant'].includes(message.sender)) { skipped += 1; continue; }
    let body = '';
    if (Object.hasOwn(message, 'content')) {
      if (!Array.isArray(message.content)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Claude message content must be an array.');
      body = message.content.flatMap((block) => block !== null && typeof block === 'object' && !Array.isArray(block)
        && block.type === 'text' && typeof block.text === 'string' ? [block.text] : []).join('\n');
    } else if (message.text !== undefined) {
      if (typeof message.text !== 'string') throw invalid('CONVERSATION_IMPORT_INVALID', 'Claude message text must be text.');
      body = message.text;
    }
    if (!body.trim()) { skipped += 1; continue; }
    sourceEntries.push({ kind: message.sender === 'human' ? 'user_query' : 'assistant_report', body,
      timestamp: timestampFromExternal(message.created_at, now), speaker: message.sender === 'human' ? 'user' : 'assistant' });
  }
  if (!sourceEntries.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'Claude conversation has no importable text messages.');
  const title = cleanTitle(item.name);
  const imported = makeImporter({ sourceEntries, session: { title }, sourceHeader: { uuid: item.uuid, name: title },
    sourceFormat: 'claude_export_json', maximumMessages, createId, now,
    extraMetadata: { source_conversation_id: item.uuid, source_message_count: item.chat_messages.length,
      skipped_empty_or_unsupported_messages: skipped } });
  imported.skipped_empty_messages = skipped;
  imported.conversation.import_metadata.skipped_empty_messages = skipped;
  return imported;
}

function normalizeChatbotUiConversation(chat, maximumMessages, createId, now) {
  if (chat.messages.length > maximumMessages) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'ChatbotUI message list exceeds the message limit.');
  const sourceEntries = [];
  let skipped = 0;
  for (const message of chat.messages) {
    if (!['user', 'assistant', 'system'].includes(message.role)) { skipped += 1; continue; }
    if (!message.content.trim()) { skipped += 1; continue; }
    sourceEntries.push({ kind: message.role === 'user' ? 'user_query' : message.role === 'assistant' ? 'assistant_report' : 'imported_context',
      body: message.content,
      timestamp: timestampFromExternal(message.createdAt ?? message.created_at, now), speaker: message.role });
  }
  if (!sourceEntries.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'ChatbotUI conversation has no importable text messages.');
  const title = cleanTitle(chat.name);
  const imported = makeImporter({ sourceEntries, session: { title }, sourceHeader: { id: chat.id, name: title },
    sourceFormat: 'chatbotui_v1_json', maximumMessages, createId, now,
    extraMetadata: { source_conversation_id: chat.id, source_message_count: chat.messages.length,
      skipped_empty_or_unsupported_messages: skipped } });
  imported.skipped_empty_messages = skipped;
  imported.conversation.import_metadata.skipped_empty_messages = skipped;
  return imported;
}

function selectChatbotUi(items, conversationId, maximumMessages, createId, now) {
  if (!conversationId && items.length > 1) {
    throw Object.assign(invalid('CONVERSATION_IMPORT_SELECTION_REQUIRED', 'Select one ChatbotUI conversation before importing.'), {
      choices: chatbotUiChoices(items),
    });
  }
  const selected = conversationId ? items.filter((item) => item.id === conversationId) : items;
  if (selected.length !== 1) throw invalid('CONVERSATION_IMPORT_CONVERSATION_NOT_FOUND', 'Selected ChatbotUI conversation ID was not found exactly once.');
  return normalizeChatbotUiConversation(selected[0], maximumMessages, createId, now);
}

function normalizeLibreChatConversation(item, maximumMessages, createId, now) {
  const messages = item.messages;
  if (messages.length > maximumMessages) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'LibreChat conversation exceeds the message limit.');
  const byId = new Map(messages.map((message) => [message.message_id, message]));
  const parentIds = new Set(messages.map((message) => message.parent_message_id));
  const leaves = messages.filter((message) => !parentIds.has(message.message_id));
  if (!leaves.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message graph has no terminal message.');
  const path = [];
  const seen = new Set();
  let cursor = leaves[leaves.length - 1];
  const rootId = '00000000-0000-0000-0000-000000000000';
  while (cursor) {
    if (seen.has(cursor.message_id)) throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message graph contains a cycle.');
    seen.add(cursor.message_id);
    path.push(cursor);
    if (cursor.parent_message_id === rootId) break;
    cursor = byId.get(cursor.parent_message_id);
    if (!cursor) throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat message references a missing parent.');
  }
  const sourceEntries = [];
  let skipped = 0;
  for (const message of path.reverse()) {
    if (!['user', 'assistant', 'system'].includes(message.role)) { skipped += 1; continue; }
    const body = libreChatText(message);
    if (!body.trim()) { skipped += 1; continue; }
    sourceEntries.push({ kind: message.role === 'user' ? 'user_query' : message.role === 'assistant' ? 'assistant_report' : 'imported_context',
      body, timestamp: timestampFromExternal(message.created_at, now), speaker: message.role });
  }
  if (!sourceEntries.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'LibreChat conversation has no importable text messages.');
  const title = cleanTitle(item.document.title);
  return makeImporter({ sourceEntries, session: { title },
    sourceHeader: { conversationId: item.document.conversationId, title }, sourceFormat: 'librechat_json',
    maximumMessages, createId, now, extraMetadata: { source_conversation_id: item.document.conversationId,
      source_message_count: messages.length, omitted_branch_count: leaves.length - 1,
      skipped_empty_or_unsupported_messages: skipped } });
}

function selectLibreChat(items, conversationId, maximumMessages, createId, now) {
  const selected = conversationId ? items.filter((item) => item.document.conversationId === conversationId) : items;
  if (selected.length !== 1) throw invalid('CONVERSATION_IMPORT_CONVERSATION_NOT_FOUND', 'Selected LibreChat conversation ID was not found exactly once.');
  return normalizeLibreChatConversation(selected[0], maximumMessages, createId, now);
}

function normalizeOpenWebUiConversation(item, maximumMessages, createId, now) {
  const nodes = item.nodes;
  if (nodes.size > maximumMessages) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'Open WebUI conversation exceeds the message limit.');
  const path = [];
  const seen = new Set();
  let currentId = item.current_id;
  while (currentId !== null) {
    if (seen.has(currentId)) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI active branch contains a cycle.');
    seen.add(currentId);
    const message = nodes.get(currentId);
    if (!message) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI active branch references a missing message.');
    path.push(message);
    currentId = message.parentId;
  }
  if (!path.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI active branch is empty.');
  const sourceEntries = [];
  let skipped = 0;
  for (const message of path.reverse()) {
    if (!message.content.trim()) { skipped += 1; continue; }
    sourceEntries.push({ kind: message.role === 'user' ? 'user_query' : 'assistant_report', body: message.content,
      timestamp: timestampFromExternal(message.timestamp, now), speaker: message.role });
  }
  if (!sourceEntries.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'Open WebUI conversation has no importable text messages.');
  const title = cleanTitle(item.title);
  return { ...makeImporter({ sourceEntries, session: { title }, sourceHeader: { title },
    sourceFormat: 'openwebui_export_json', maximumMessages, createId, now,
    extraMetadata: { selected_current_id: item.current_id, source_message_count: nodes.size,
      omitted_branch_count: nodes.size - path.length, skipped_empty_messages: skipped } }),
  session_metadata: structuredClone(item.session_metadata) };
}

function selectOpenWebUi(items, conversationId, maximumMessages, createId, now) {
  const selected = conversationId ? items.filter((item) => item.source_id === conversationId) : items;
  if (selected.length !== 1) throw invalid('CONVERSATION_IMPORT_CONVERSATION_NOT_FOUND', 'Selected Open WebUI conversation ID was not found exactly once.');
  return normalizeOpenWebUiConversation(selected[0], maximumMessages, createId, now);
}

function normalizeSillyTavern(header, messages, sourceFormat, maximumMessages, createId, now) {
  if (!isSillyTavernHeader(header) || !Array.isArray(messages) || messages.length > maximumMessages) {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern conversation header or message list is invalid.');
  }
  const sourceEntries = [];
  let skipped = 0;
  for (const [index, message] of messages.entries()) {
    if (message === null || typeof message !== 'object' || Array.isArray(message)) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern message is malformed.');
    }
    if (Object.hasOwn(message, 'is_system') && typeof message.is_system !== 'boolean') {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern is_system must be boolean.');
    }
    if (Object.hasOwn(message, 'is_user') && typeof message.is_user !== 'boolean') {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern is_user must be boolean.');
    }
    if (message.mes !== undefined && typeof message.mes !== 'string') {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern message text must be a string.');
    }
    let body = message.mes ?? '';
    if (!body.trim()) { skipped += 1; continue; }
    if (body.length > 1_048_576 || textControls.test(body)) throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern message text is invalid or exceeds 1 MiB.');
    let date;
    if (typeof message.send_date === 'number' && Number.isFinite(message.send_date)) {
      const milliseconds = message.send_date >= 100_000_000_000 ? message.send_date : message.send_date * 1000;
      date = new Date(milliseconds);
    } else if (typeof message.send_date === 'string' && Number.isFinite(Date.parse(message.send_date))) {
      date = new Date(message.send_date);
    } else {
      const value = now();
      date = value instanceof Date ? value : new Date(value);
    }
    if (!Number.isFinite(date.getTime())) throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern timestamp is invalid.');
    const timestamp = date.toISOString();
    const speaker = typeof message.name === 'string' ? message.name.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim() : '';
    if (message.is_system === true) {
      sourceEntries.push({ kind: 'imported_context', body, timestamp, speaker });
    } else if (message.is_user === true) {
      sourceEntries.push({ kind: 'user_query', body, timestamp, speaker });
    } else {
      const swipes = message.swipes ?? [];
      if (!Array.isArray(swipes) || swipes.length > 32 || swipes.some((swipe) => typeof swipe !== 'string')) {
        throw invalid('CONVERSATION_IMPORT_INVALID', `SillyTavern message ${index + 1} has invalid response swipes.`);
      }
      let activeIndex = 0;
      if (message.swipe_id !== undefined) {
        if (!Number.isSafeInteger(message.swipe_id)) throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern swipe_id must be an integer.');
        if (message.swipe_id >= 0 && message.swipe_id < swipes.length) activeIndex = message.swipe_id;
      }
      const responseCandidates = [];
      for (const [swipeIndex, swipe] of swipes.entries()) {
        if (!swipe.trim()) continue;
        if (swipe.length > 1_048_576 || textControls.test(swipe)) throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern response swipe is invalid or exceeds 1 MiB.');
        responseCandidates.push({ id: `import-${String(index).padStart(5, '0')}-${String(swipeIndex).padStart(2, '0')}`,
          response_text: swipe, source_swipe_index: swipeIndex });
      }
      if (responseCandidates.length) {
        const active = responseCandidates.find((candidate) => candidate.source_swipe_index === activeIndex) ?? responseCandidates[0];
        body = active.response_text;
        sourceEntries.push({ kind: 'assistant_report', body, timestamp, speaker, response_candidates: responseCandidates,
          active_candidate_id: active.id });
      } else sourceEntries.push({ kind: 'assistant_report', body, timestamp, speaker });
    }
  }
  const title = header.name ?? header.character_name ?? header.user_name ?? 'Imported conversation';
  if (!sourceEntries.length) throw invalid('CONVERSATION_IMPORT_INVALID', 'SillyTavern chat import requires at least one non-empty message.');
  const imported = makeImporter({ sourceEntries, session: { title }, sourceHeader: header,
    sourceFormat, maximumMessages, createId, now });
  imported.skipped_empty_messages = skipped;
  imported.conversation.import_metadata.skipped_empty_messages = skipped;
  return imported;
}

function selectChatGpt(items, conversationId, maximumMessages, createId, now) {
  if (!conversationId && items.length > 1) {
    throw Object.assign(invalid('CONVERSATION_IMPORT_SELECTION_REQUIRED', 'Select one ChatGPT conversation before importing.'), {
      choices: chatGptChoices(items),
    });
  }
  const selected = conversationId ? items.filter((item) => item.id === conversationId) : items;
  if (selected.length !== 1) throw invalid('CONVERSATION_IMPORT_CONVERSATION_NOT_FOUND', 'Selected ChatGPT conversation ID was not found exactly once.');
  return normalizeChatGptConversation(selected[0], maximumMessages, createId, now);
}

function selectClaude(items, conversationId, maximumMessages, createId, now) {
  if (!conversationId && items.length > 1) {
    throw Object.assign(invalid('CONVERSATION_IMPORT_SELECTION_REQUIRED', 'Select one Claude conversation before importing.'), {
      choices: claudeChoices(items, now),
    });
  }
  const selected = conversationId ? items.filter((item) => item.uuid === conversationId) : items;
  if (selected.length !== 1) throw invalid('CONVERSATION_IMPORT_CONVERSATION_NOT_FOUND', 'Selected Claude conversation ID was not found exactly once.');
  return normalizeClaudeConversation(selected[0], maximumMessages, createId, now);
}

export function getConversationImportChoices({ content, format, maximumBytes = 16_777_216, hashText, now,
  maximumConversations = 20_000 } = {}) {
  if (typeof content !== 'string' || !['json', 'jsonl'].includes(format)
      || !Number.isSafeInteger(maximumBytes) || maximumBytes < 1
      || !Number.isSafeInteger(maximumConversations) || maximumConversations < 1) {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'Conversation import choice input is invalid.');
  }
  if (utf8ByteLength(content) > maximumBytes) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'Conversation import exceeds the byte limit.');
  const document = format === 'json' ? parseJson(content.replace(/^\uFEFF/u, '')) : parseJsonLines(content, maximumConversations);
  const libreChatItems = format === 'json' ? getLibreChatItems(document, maximumConversations) : null;
  if (libreChatItems) return libreChatChoices(libreChatItems);
  const chatbotItems = format === 'json' ? getChatbotUiConversations(document, maximumConversations) : null;
  if (chatbotItems) return chatbotUiChoices(chatbotItems);
  const claudeItems = format === 'json' ? getClaudeConversationItems(document, maximumConversations) : null;
  if (claudeItems) return claudeChoices(claudeItems, now);
  if (format === 'json' && isSillyTavernHeader(Array.isArray(document) ? document[0] : null)) {
    return [{ id: '', title: cleanTitle(document[0].name ?? document[0].character_name ?? document[0].user_name), source_format: 'sillytavern_json' }];
  }
  const chatGptItems = getChatGptConversationItems(document, maximumConversations);
  if (chatGptItems) return chatGptChoices(chatGptItems);
  const openWebUiItems = getOpenWebUiItems(document, maximumConversations, 20_000, hashText);
  if (openWebUiItems) return openWebUiChoices(openWebUiItems);
  if (format === 'json' && document?.artifact_type === 'ataraxia_conversation_export') {
    return [{ id: '', title: cleanTitle(document.session?.title), source_format: 'ataraxia_json' }];
  }
  if (format === 'json' && document?.artifact_type === 'conversation') {
    return [{ id: '', title: 'Imported conversation', source_format: 'ataraxia_json' }];
  }
  if (format === 'jsonl' && document[0]?.record_type === 'session'
      && document[0]?.artifact_type === 'ataraxia_conversation_export') {
    return [{ id: '', title: cleanTitle(document[0].session?.title), source_format: 'ataraxia_jsonl' }];
  }
  if (format === 'jsonl' && isSillyTavernHeader(document[0])) {
    return [{ id: '', title: cleanTitle(document[0].name ?? document[0].character_name ?? document[0].user_name), source_format: 'sillytavern_jsonl' }];
  }
  throw invalid('CONVERSATION_IMPORT_FORMAT_UNSUPPORTED', 'Conversation import format is unsupported.');
}

export function importConversation({ content, format, conversationId = '', maximumBytes = 16_777_216,
  maximumMessages = 20_000, createId, hashText, now } = {}) {
  if (typeof content !== 'string' || !['json', 'jsonl'].includes(format)
      || !Number.isSafeInteger(maximumBytes) || maximumBytes < 1
      || !Number.isSafeInteger(maximumMessages) || maximumMessages < 1
      || typeof createId !== 'function' || typeof now !== 'function') {
    throw invalid('CONVERSATION_IMPORT_INVALID', 'Conversation import input or dependencies are invalid.');
  }
  if (utf8ByteLength(content) > maximumBytes) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'Conversation import exceeds the byte limit.');
  if (format === 'jsonl') return normalizeJsonl(parseJsonLines(content, maximumMessages), maximumMessages, createId, now);
  const document = parseJson(content.replace(/^\uFEFF/u, ''));
  if (Array.isArray(document)) {
    const openWebUiItems = getOpenWebUiItems(document, maximumMessages, 20_000, hashText);
    if (openWebUiItems) return selectOpenWebUi(openWebUiItems, conversationId, maximumMessages, createId, now);
    const claudeItems = getClaudeConversationItems(document, maximumMessages);
    if (claudeItems) return selectClaude(claudeItems, conversationId, maximumMessages, createId, now);
    if (isSillyTavernHeader(document[0])) {
      if (document.length - 1 > maximumMessages) throw invalid('CONVERSATION_IMPORT_SIZE_LIMIT', 'SillyTavern conversation exceeds the message limit.');
      return normalizeSillyTavern(document[0], document.slice(1), 'sillytavern_json', maximumMessages, createId, now);
    }
    const items = getChatGptConversationItems(document, maximumMessages);
    if (items) return selectChatGpt(items, conversationId, maximumMessages, createId, now);
    throw invalid('CONVERSATION_IMPORT_FORMAT_UNSUPPORTED', 'JSON array import requires a recognized conversation format.');
  }
  if (document === null || typeof document !== 'object') throw invalid('CONVERSATION_IMPORT_INVALID', 'Conversation JSON must contain an object.');
  const openWebUiItems = getOpenWebUiItems(document, maximumMessages, 20_000, hashText);
  if (openWebUiItems) return selectOpenWebUi(openWebUiItems, conversationId, maximumMessages, createId, now);
  const libreChatItems = getLibreChatItems(document, maximumMessages);
  if (libreChatItems) return selectLibreChat(libreChatItems, conversationId, maximumMessages, createId, now);
  const chatbotItems = getChatbotUiConversations(document, maximumMessages);
  if (chatbotItems) return selectChatbotUi(chatbotItems, conversationId, maximumMessages, createId, now);
  const chatGptItems = getChatGptConversationItems(document, maximumMessages);
  if (chatGptItems) return selectChatGpt(chatGptItems, conversationId, maximumMessages, createId, now);
  const claudeItems = getClaudeConversationItems(document, maximumMessages);
  if (claudeItems) return selectClaude(claudeItems, conversationId, maximumMessages, createId, now);
  if (document.artifact_type === 'ataraxia_conversation_export') {
    if (document.conversation?.artifact_type !== 'conversation' || !Array.isArray(document.conversation.entries)) {
      throw invalid('CONVERSATION_IMPORT_INVALID', 'Ataraxia JSON export has an unsupported conversation structure.');
    }
    return makeImporter({ sourceEntries: document.conversation.entries, session: document.session,
      sourceHeader: document.session, sourceFormat: 'ataraxia_json', maximumMessages, createId, now,
      preserveEntryIds: true, sourceBranch: document.conversation });
  }
  if (document.artifact_type === 'conversation' && Array.isArray(document.entries)) {
    return makeImporter({ sourceEntries: document.entries, session: null, sourceHeader: null,
      sourceFormat: 'ataraxia_json', maximumMessages, createId, now, preserveEntryIds: true, sourceBranch: document });
  }
  if (conversationId) throw invalid('CONVERSATION_IMPORT_FORMAT_UNSUPPORTED', 'This import format does not expose selectable conversations.');
  throw invalid('CONVERSATION_IMPORT_FORMAT_UNSUPPORTED', 'JSON import requires an Ataraxia conversation export.');
}
