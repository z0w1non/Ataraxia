import { validateConversation } from './conversation-model.js';

const exportExtensions = Object.freeze({ json: '.json', jsonl: '.jsonl', training_jsonl: '.jsonl',
  text: '.txt', markdown: '.md', csv: '.csv' });
const exportFormats = new Set(Object.keys(exportExtensions));

export function normalizeConversationExportFilename(fileName, format) {
  const normalizedFormat = typeof format === 'string' ? format.toLowerCase() : '';
  if (!exportFormats.has(normalizedFormat)) {
    throw Object.assign(new TypeError('Conversation export format is unsupported.'), { code: 'CONVERSATION_EXPORT_FORMAT_INVALID' });
  }
  if (typeof fileName !== 'string' || !fileName.trim() || fileName === '.' || fileName === '..'
      || /[\\/\u0000-\u001f<>:"|?*]/u.test(fileName) || fileName.endsWith('.') || fileName.endsWith(' ')
      || fileName.length > 240 || pathComponentIsReserved(fileName)) {
    throw Object.assign(new TypeError('Conversation export filename must be a portable simple filename.'), { code: 'CONVERSATION_EXPORT_FILENAME_INVALID' });
  }
  const extension = exportExtensions[normalizedFormat];
  const currentExtension = fileName.includes('.') ? fileName.slice(fileName.lastIndexOf('.')) : '';
  if (!currentExtension) return `${fileName}${extension}`;
  if (currentExtension.toLowerCase() !== extension) {
    throw Object.assign(new TypeError('Conversation export filename extension does not match its format.'), { code: 'CONVERSATION_EXPORT_EXTENSION_INVALID' });
  }
  return fileName;
}

function pathComponentIsReserved(fileName) {
  const stem = fileName.split('.')[0].replace(/[ .]+$/u, '').toUpperCase();
  return /^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])$/u.test(stem);
}

function validateSession(session) {
  if (session === null || typeof session !== 'object' || Array.isArray(session)
      || typeof session.id !== 'string' || !session.id.trim()
      || typeof session.title !== 'string' || !session.title.trim()) {
    throw Object.assign(new TypeError('Session export metadata is invalid.'), { code: 'CONVERSATION_EXPORT_SESSION_INVALID' });
  }
  return {
    id: session.id,
    title: typeof session.title === 'string' ? session.title : '',
    created_at: typeof session.created_at === 'string' ? session.created_at : '',
    updated_at: typeof session.updated_at === 'string' ? session.updated_at : '',
  };
}

function validateState(state) {
  if (state === undefined || state === null) return { history: [] };
  if (typeof state !== 'object' || Array.isArray(state)
      || (state.history !== undefined && !Array.isArray(state.history))) {
    throw Object.assign(new TypeError('Session export state is invalid.'), { code: 'CONVERSATION_EXPORT_STATE_INVALID' });
  }
  return structuredClone(state);
}

function candidateResponse(candidate) {
  return typeof candidate?.response_text === 'string' ? candidate.response_text
    : typeof candidate?.body === 'string' ? candidate.body : '';
}

function selectedCandidate(entry) {
  if (!Array.isArray(entry.response_candidates)) return undefined;
  return entry.response_candidates.find((candidate) => candidate.id === entry.active_candidate_id);
}

function toJsonLines({ session, conversation, state }) {
  const records = [{ schema_version: 1, artifact_type: 'ataraxia_conversation_export',
    record_type: 'session', session, ...(conversation.branch_id ? { conversation_branch: {
      branch_id: conversation.branch_id, ...(conversation.parent_branch_id ? {
        parent_branch_id: conversation.parent_branch_id, fork_entry_index: conversation.fork_entry_index,
        fork_entry_id: conversation.fork_entry_id, created_at: conversation.created_at,
      } : {}),
    } } : {}) }];
  conversation.entries.forEach((entry, entryIndex) => {
    if (!['user_query', 'assistant_report', 'imported_context'].includes(entry.kind)) return;
    records.push({ record_type: entry.kind, entry_id: entry.entry_id ?? '',
      parent_entry_id: entry.parent_entry_id ?? null, entry_index: entryIndex, body: entry.body,
      timestamp: entry.timestamp, speaker: entry.speaker ?? '',
      active_candidate_id: entry.active_candidate_id ?? '', response_candidates: entry.response_candidates ?? [] });
  });
  for (const item of state.history ?? []) {
    records.push({ record_type: 'role_result', role: item.role ?? '', phase: item.phase ?? '',
      status: item.status ?? '', timestamp: item.timestamp ?? '', result: item.result ?? null });
  }
  return records.map((record) => JSON.stringify(record)).join('\n');
}

function toTrainingJsonLines(conversation) {
  const records = conversation.entries.flatMap((entry) => {
    if (entry.kind !== 'user_query') return [];
    const candidate = selectedCandidate(entry);
    const answer = candidateResponse(candidate);
    if (!entry.body.trim() || !answer.trim()) return [];
    return [{ messages: [{ role: 'user', content: entry.body }, { role: 'assistant', content: answer }] }];
  });
  return records.map((record) => JSON.stringify(record)).join('\n');
}

function escapeMarkdownMetadata(value) {
  return String(value ?? '').replace(/[\r\n]+/gu, ' ').replaceAll('`', '\\`').replaceAll('#', '\\#');
}

function toReadableText({ session, conversation, state, markdown }) {
  const lines = markdown
    ? [`# ${escapeMarkdownMetadata(session.title) || '会話'}`, '', `_Session ID: \`${escapeMarkdownMetadata(session.id)}\`_`, '', '## 会話', '']
    : [session.title, `Session: ${session.id}`, ''];
  for (const entry of conversation.entries) {
    if (entry.kind === 'user_query') {
      if (markdown) lines.push('### ユーザー', '', entry.body, '');
      else lines.push(`User: ${entry.body}`);
      const candidates = Array.isArray(entry.response_candidates) ? entry.response_candidates : [];
      const candidate = selectedCandidate(entry);
      const answer = candidate ? candidateResponse(candidate) : (markdown ? entry.body : '');
      if (markdown && answer) lines.push('### アシスタント', '', answer, '');
      else if (!markdown) {
        if (candidate) lines.push(`* Assistant: ${candidateResponse(candidate)}`);
        lines.push('');
      }
    } else if (markdown && entry.kind === 'imported_context') {
      lines.push('### 参照された会話', '', entry.body, '');
    }
  }
  const roleResults = state.history ?? [];
  if (roleResults.length) {
    lines.push(markdown ? '## ワークフロー結果' : 'ワークフロー結果');
    for (const result of roleResults) {
      const role = result.role ?? '';
      const phase = result.phase ?? '';
      const value = result.result && typeof result.result === 'object' ? result.result : {};
      const roleText = typeof value.role_text === 'string' ? value.role_text : '';
      const responseText = typeof value.response_text === 'string' ? value.response_text : '';
      lines.push(markdown ? `### ${escapeMarkdownMetadata(role)} · ${escapeMarkdownMetadata(phase)}` : `[${role}] ${phase}`);
      if (roleText) lines.push(roleText);
      if (responseText) lines.push(markdown ? '#### 最終回答' : `Final answer: ${responseText}`, ...(markdown ? ['', responseText] : []));
      if (!roleText && !responseText && result.result !== undefined) lines.push(JSON.stringify(result.result));
      lines.push('');
    }
  }
  return lines.join('\n').trimEnd() + '\n';
}

function csvField(value) {
  let text = value === undefined || value === null ? ''
    : typeof value === 'string' ? value : JSON.stringify(value);
  if (/^\s*[=+\-@\t\r\n]/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function toCsv({ session, conversation, state }) {
  const rows = [['session_id', 'session_title', 'record_type', 'record_id', 'entry_index', 'parent_entry_id',
    'role', 'candidate_id', 'selected', 'phase', 'status', 'timestamp', 'content']];
  const addRow = (type, id, index, parent, role, candidateId, selected, phase, status, timestamp, content) => {
    rows.push([session.id, session.title, type, id, index, parent, role, candidateId, selected, phase, status, timestamp, content]);
  };
  conversation.entries.forEach((entry, entryIndex) => {
    const entryId = entry.entry_id || `entry-${entryIndex}`;
    const parentId = entry.parent_entry_id ?? '';
    if (entry.kind === 'user_query') addRow('message', entryId, entryIndex, parentId, 'user', '', '', '', '', entry.timestamp, entry.body);
    else if (entry.kind === 'assistant_report') addRow('message', entryId, entryIndex, parentId, 'assistant', '', '', '', '', entry.timestamp, entry.body);
    else if (entry.kind === 'imported_context') addRow('context', entryId, entryIndex, parentId, 'context', '', '', '', '', entry.timestamp, entry.body);
    if (entry.kind === 'user_query' && Array.isArray(entry.response_candidates)) {
      for (const candidate of entry.response_candidates) {
        addRow('response_candidate', `${entryId}:candidate:${candidate.id}`, entryIndex, entryId, 'assistant', candidate.id,
          candidate.id === entry.active_candidate_id, '', '', candidate.created_at ?? entry.timestamp, candidateResponse(candidate));
      }
    }
  });
  for (const [index, item] of (state.history ?? []).entries()) {
    const result = item.result && typeof item.result === 'object' ? item.result : {};
    const content = [result.role_text, result.response_text].filter((part) => typeof part === 'string' && part).join('\n\n');
    addRow('role_result', `role-result-${index}`, '', '', item.role ?? '', '', '', item.phase ?? '', item.status ?? '', item.timestamp ?? '', content);
  }
  return rows.map((row) => row.map(csvField).join(',')).join('\n');
}

export function exportConversation({ session, conversation, state, format } = {}) {
  const normalizedFormat = typeof format === 'string' ? format.toLowerCase() : '';
  if (!exportFormats.has(normalizedFormat)) {
    throw Object.assign(new TypeError('Conversation export format is unsupported.'), { code: 'CONVERSATION_EXPORT_FORMAT_INVALID' });
  }
  const metadata = validateSession(session);
  const data = validateConversation(conversation);
  const sessionState = validateState(state);
  if (normalizedFormat === 'json') {
    return JSON.stringify({ schema_version: 1, artifact_type: 'ataraxia_conversation_export',
      session: metadata, conversation: data, state: { history: sessionState.history ?? [] } }, null, 2);
  }
  if (normalizedFormat === 'jsonl') return toJsonLines({ session: metadata, conversation: data, state: sessionState });
  if (normalizedFormat === 'training_jsonl') return toTrainingJsonLines(data);
  if (normalizedFormat === 'text') return toReadableText({ session: metadata, conversation: data, state: sessionState, markdown: false });
  if (normalizedFormat === 'markdown') return toReadableText({ session: metadata, conversation: data, state: sessionState, markdown: true });
  return toCsv({ session: metadata, conversation: data, state: sessionState });
}
