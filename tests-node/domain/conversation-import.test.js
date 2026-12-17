import test from 'node:test';
import assert from 'node:assert/strict';
import { getConversationImportChoices as getChoices, importConversation as importRaw } from '../../src/domain/conversation-import.js';
import { exportConversation } from '../../src/domain/conversation-export.js';
import { createConversationBranch, createRequestConversation, setConversationUserQuery } from '../../src/domain/conversation-model.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

const now = () => new Date('2026-12-04T00:00:00Z');
const getConversationImportChoices = (input) => getChoices({ now, ...input, hashText: hashUtf8Sha256 });
const importConversation = (input) => importRaw({ now, ...input, hashText: hashUtf8Sha256 });

test('Claudeの不正な作成日時は選択一覧でも注入時計を使用する', () => {
  const content = JSON.stringify([{ uuid: 'claude-one', name: 'One', created_at: 'invalid',
    chat_messages: [{ sender: 'human', text: 'hello' }] }]);
  assert.equal(getConversationImportChoices({ content, format: 'json' })[0].create_time, now().toISOString());
});

function createIds() {
  let index = 1;
  return () => `00000000-0000-4000-8000-${String(index++).padStart(12, '0')}`;
}

const source = {
  schema_version: 1, artifact_type: 'ataraxia_conversation_export',
  session: { id: 'session-source', title: '移行元 会話' },
  conversation: { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: '10000000-0000-4000-8000-000000000001', kind: 'user_query', body: '質問', timestamp: '2026-12-06T00:00:00.000Z', response_candidates: [{ id: 'candidate-a', response_text: '回答' }], active_candidate_id: 'candidate-a' },
    { entry_id: '10000000-0000-4000-8000-000000000002', parent_entry_id: '10000000-0000-4000-8000-000000000001', kind: 'assistant_report', body: '回答', timestamp: '2026-12-06T00:00:01.000Z', speaker: 'Reporter' },
  ] },
};

test('Ataraxia JSONを取り込み、会話と候補を保つ', () => {
  const imported = importConversation({ content: JSON.stringify(source), format: 'json', createId: createIds() });
  assert.equal(imported.session_title, '移行元 会話');
  assert.equal(imported.source_format, 'ataraxia_json');
  assert.equal(imported.conversation.entries[0].body, '質問');
  assert.equal(imported.conversation.entries[0].entry_id, source.conversation.entries[0].entry_id);
  assert.equal(imported.conversation.entries[1].parent_entry_id, imported.conversation.entries[0].entry_id);
  assert.deepEqual(imported.conversation.entries[0].response_candidates, [{ id: 'candidate-a', response_text: '回答' }]);
  assert.equal(imported.conversation.entries[0].active_candidate_id, 'candidate-a');
});

test('編集と分岐を経た会話のIDと親参照をJSONとJSONLの往復で保持する', () => {
  const ids = createIds();
  const empty = { schema_version: 1, artifact_type: 'conversation', entries: [] };
  const first = createRequestConversation(empty, '最初の依頼', '2026-12-06T00:00:00Z', { createId: ids });
  first.entries.push({ entry_id: ids(), parent_entry_id: first.entries[0].entry_id, kind: 'assistant_report',
    body: '回答', timestamp: '2026-12-06T00:00:30Z' });
  const second = createRequestConversation(first, '次の依頼', '2026-12-06T00:01:00Z', { createId: ids });
  const edited = setConversationUserQuery(second, 0, '最初の依頼', '編集した依頼');
  const branch = createConversationBranch(edited, 2, 'branch-one', '2026-12-06T00:02:00Z');
  for (const conversation of [edited, branch]) {
    const original = structuredClone(conversation);
    for (const format of ['json', 'jsonl']) {
      const content = exportConversation({ session: source.session, conversation, format });
      const imported = importConversation({ content, format, createId: () => { throw Error('ID should be retained'); } }).conversation;
      assert.deepEqual(imported.entries.map(({ entry_id, parent_entry_id, body }) => ({ entry_id, parent_entry_id, body })),
        conversation.entries.map(({ entry_id, parent_entry_id, body }) => ({ entry_id, parent_entry_id, body })));
      for (const key of ['branch_id', 'parent_branch_id', 'fork_entry_index', 'fork_entry_id', 'created_at']) {
        assert.equal(imported[key], conversation[key], `${format}: ${key}`);
      }
    }
    assert.deepEqual(conversation, original);
  }
});

test('分岐参照の不一致と不正な分岐情報は取り込まない', () => {
  const branch = createConversationBranch(source.conversation, 0, 'branch-one', '2026-12-06T00:02:00Z');
  const content = exportConversation({ session: source.session, conversation: branch, format: 'jsonl' });
  const records = content.trimEnd().split('\n').map(JSON.parse);
  records[0].conversation_branch.fork_entry_id = source.conversation.entries[1].entry_id;
  assert.throws(() => importConversation({ content: records.map(JSON.stringify).join('\n'), format: 'jsonl', createId: createIds() }),
    { code: 'CONVERSATION_IMPORT_INVALID' });
  records[0].conversation_branch = 'invalid';
  assert.throws(() => importConversation({ content: records.map(JSON.stringify).join('\n'), format: 'jsonl', createId: createIds() }),
    { code: 'CONVERSATION_IMPORT_INVALID' });
});

test('Ataraxia JSONL exportから会話entryを取り込み、role stateは実行状態として復元しない', () => {
  const records = [
    { schema_version: 1, artifact_type: 'ataraxia_conversation_export', record_type: 'session', session: source.session },
    { record_type: 'user_query', entry_id: source.conversation.entries[0].entry_id, body: '質問', timestamp: source.conversation.entries[0].timestamp },
    { record_type: 'role_result', role: 'planner', result: { response_text: 'internal' } },
    { record_type: 'role_result', role: 'reporter', timestamp: '2026-12-06T00:00:01.000Z', result: { response_text: 'Reporter answer' } },
  ];
  const imported = importConversation({ content: records.map(JSON.stringify).join('\n'), format: 'jsonl', createId: createIds() });
  assert.equal(imported.conversation.entries.length, 2);
  assert.equal(imported.conversation.entries[0].body, '質問');
  assert.equal(imported.conversation.entries[1].body, 'Reporter answer');
  assert.equal(imported.conversation.import_metadata.source_format, 'ataraxia_jsonl');
});

test('Reporter回答を含むAtaraxia JSONとJSONLの往復で回答entryを重複させない', () => {
  const state = { history: [{ role: 'reporter', phase: 'report', status: 'complete',
    timestamp: source.conversation.entries[1].timestamp,
    result: { response_text: source.conversation.entries[1].body } }] };
  for (const format of ['json', 'jsonl']) {
    const content = exportConversation({ session: source.session, conversation: source.conversation, state, format });
    const imported = importConversation({ content, format, createId: createIds() });
    const reporterAnswers = imported.conversation.entries.filter((entry) => entry.kind === 'assistant_report'
      && entry.body === '回答');
    assert.equal(reporterAnswers.length, 1, `${format} importはReporter回答を1つだけ保持する`);
    assert.equal(imported.conversation.entries.filter((entry) => entry.kind === 'user_query').length, 1);
    assert.equal(imported.conversation.entries[1].parent_entry_id, imported.conversation.entries[0].entry_id);
  }
});

test('形式不明、破損、重複candidate参照、サイズ超過を拒否する', () => {
  assert.throws(() => importConversation({ content: '{', format: 'json', createId: createIds() }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => importConversation({ content: JSON.stringify({ unknown: true }), format: 'json', createId: createIds() }), { code: 'CONVERSATION_IMPORT_FORMAT_UNSUPPORTED' });
  const invalid = structuredClone(source);
  invalid.conversation.entries[0].active_candidate_id = 'missing';
  assert.throws(() => importConversation({ content: JSON.stringify(invalid), format: 'json', createId: createIds() }), { code: 'CONVERSATION_IMPORT_INVALID' });
  const duplicate = structuredClone(source);
  duplicate.conversation.entries[1].entry_id = duplicate.conversation.entries[0].entry_id;
  assert.throws(() => importConversation({ content: JSON.stringify(duplicate), format: 'json', createId: createIds() }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => importConversation({ content: '{}', format: 'json', maximumBytes: 1, createId: createIds() }), { code: 'CONVERSATION_IMPORT_SIZE_LIMIT' });
});

test('SillyTavern JSONとJSONLは型付きrole、system context、active swipeを取り込む', () => {
  const header = { user_name: 'User', character_name: 'Agent' };
  const messages = [
    { is_user: true, name: 'User', mes: '質問', send_date: 1_765_000_000 },
    { is_system: true, name: 'System', mes: '参考情報' },
    { is_user: false, name: 'Agent', mes: '現在回答', swipes: ['古い回答', '現在回答'], swipe_id: 1 },
  ];
  const json = importConversation({ content: JSON.stringify([header, ...messages]), format: 'json', createId: createIds() });
  const jsonl = importConversation({ content: [header, ...messages].map(JSON.stringify).join('\n'), format: 'jsonl', createId: createIds() });
  for (const imported of [json, jsonl]) {
    assert.equal(imported.source_format, imported === json ? 'sillytavern_json' : 'sillytavern_jsonl');
    assert.deepEqual(imported.conversation.entries.map((entry) => entry.kind), ['user_query', 'imported_context', 'assistant_report']);
    assert.equal(imported.conversation.entries[2].body, '現在回答');
    assert.equal(imported.conversation.entries[2].response_candidates.length, 2);
    assert.equal(imported.conversation.entries[2].active_candidate_id, 'import-00002-01');
    assert.equal(imported.conversation.entries[2].response_candidates[1].source_swipe_index, 1);
  }
});

test('SillyTavernのrole flagはboolean型を要求する', () => {
  const content = JSON.stringify([{ user_name: 'User' }, { is_user: 'true', mes: 'must reject' }]);
  assert.throws(() => importConversation({ content, format: 'json', createId: createIds() }), { code: 'CONVERSATION_IMPORT_INVALID' });
});

test('ChatGPT JSONはcurrent_nodeの親枝だけを取り込みtool出力と非テキストを除外する', () => {
  const document = [{ id: 'chat-a', title: 'ChatGPT conversation', create_time: 1_765_000_000,
    current_node: 'answer', mapping: {
      root: { id: 'root', parent: null, message: null },
      user: { id: 'user', parent: 'root', message: { author: { role: 'user' }, content: { content_type: 'text', parts: ['質問'] }, create_time: 1_765_000_001 } },
      tool: { id: 'tool', parent: 'user', message: { author: { role: 'assistant' }, recipient: 'python', content: { content_type: 'text', parts: ['hidden'] } } },
      inactive: { id: 'inactive', parent: 'user', message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['inactive branch'] } } },
      answer: { id: 'answer', parent: 'tool', message: { author: { role: 'assistant' }, content: { content_type: 'multimodal_text', parts: ['回答', { text: '本文' }, { image: 'excluded' }] }, create_time: 1_765_000_002 } },
    } }];
  const choices = getConversationImportChoices({ content: JSON.stringify(document), format: 'json' });
  assert.deepEqual(choices, [{ id: 'chat-a', title: 'ChatGPT conversation', source_format: 'chatgpt_export_json',
    create_time: '2025-12-06T05:46:40.000Z' }]);
  const imported = importConversation({ content: JSON.stringify(document), format: 'json', conversationId: 'chat-a', createId: createIds() });
  assert.equal(imported.session_title, 'ChatGPT conversation');
  assert.deepEqual(imported.conversation.entries.map((entry) => entry.body), ['質問', '回答\n本文']);
  assert.deepEqual(imported.conversation.entries.map((entry) => entry.kind), ['user_query', 'assistant_report']);
  assert.equal(imported.conversation.import_metadata.skipped_nontext_or_tool_nodes, 1);
});

test('ChatGPT複数会話は選択を要求し、ancestryの循環・欠落を拒否する', () => {
  const item = (id) => ({ id, title: id, current_node: 'n', mapping: { n: { id: 'n', parent: null, message: { author: { role: 'user' }, content: { content_type: 'text', parts: ['hi'] } } } } });
  const content = JSON.stringify([item('a'), item('b')]);
  assert.deepEqual(getConversationImportChoices({ content, format: 'json' }).map((choice) => choice.id), ['a', 'b']);
  assert.throws(() => importConversation({ content, format: 'json', createId: createIds() }), { code: 'CONVERSATION_IMPORT_SELECTION_REQUIRED' });
  const cyclic = item('cycle');
  cyclic.current_node = 'n';
  cyclic.mapping.n.parent = 'n';
  assert.throws(() => importConversation({ content: JSON.stringify(cyclic), format: 'json', conversationId: 'cycle', createId: createIds() }), { code: 'CONVERSATION_IMPORT_INVALID' });
  const missing = item('missing');
  missing.mapping.n.parent = 'absent';
  assert.throws(() => importConversation({ content: JSON.stringify(missing), format: 'json', conversationId: 'missing', createId: createIds() }), { code: 'CONVERSATION_IMPORT_INVALID' });
});

test('Claude JSONは選択会話の順序・text block・flat text・timestampを保ちthinkingとtool内容を除外する', () => {
  const document = [
    { uuid: 'claude-chat-1', name: 'Claude import', created_at: '2026-12-01T10:00:00Z', chat_messages: [
      { uuid: 'm1', sender: 'human', created_at: '2026-12-01T10:00:01Z', text: 'Hello', content: [{ type: 'text', text: 'Hello' }] },
      { uuid: 'm2', sender: 'assistant', created_at: '2026-12-01T10:00:02Z', text: 'Thinking placeholder', content: [
        { type: 'thinking', thinking: 'private reasoning' }, { type: 'text', text: 'Visible answer' },
        { type: 'tool_use', name: 'artifact', input: { content: 'not a chat answer' } },
      ] },
      { uuid: 'm3', sender: 'human', created_at: '2026-12-01T10:00:03Z', text: 'Legacy flat text' },
      { uuid: 'm4', sender: 'tool', text: 'hidden tool result' },
    ] },
    { uuid: 'claude-chat-2', name: 'Second Claude chat', created_at: '2026-12-02T10:00:00Z',
      chat_messages: [{ uuid: 'n1', sender: 'human', text: 'Second branch' }] },
  ];
  const content = JSON.stringify(document);
  const choices = getConversationImportChoices({ content, format: 'json' });
  assert.deepEqual(choices, [
    { id: 'claude-chat-1', title: 'Claude import', source_format: 'claude_export_json', create_time: '2026-12-01T10:00:00.000Z' },
    { id: 'claude-chat-2', title: 'Second Claude chat', source_format: 'claude_export_json', create_time: '2026-12-02T10:00:00.000Z' },
  ]);
  assert.throws(() => importConversation({ content, format: 'json', createId: createIds() }), { code: 'CONVERSATION_IMPORT_SELECTION_REQUIRED' });
  const imported = importConversation({ content, format: 'json', conversationId: 'claude-chat-1', createId: createIds() });
  assert.equal(imported.session_title, 'Claude import');
  assert.deepEqual(imported.conversation.entries.map(({ kind, body, speaker }) => ({ kind, body, speaker })), [
    { kind: 'user_query', body: 'Hello', speaker: 'user' },
    { kind: 'assistant_report', body: 'Visible answer', speaker: 'assistant' },
    { kind: 'user_query', body: 'Legacy flat text', speaker: 'user' },
  ]);
  assert.equal(imported.conversation.entries[1].timestamp, '2026-12-01T10:00:02.000Z');
  assert.deepEqual(imported.conversation.import_metadata, {
    source_format: 'claude_export_json', source_header: { uuid: 'claude-chat-1', name: 'Claude import' },
    skipped_empty_messages: 1, source_conversation_id: 'claude-chat-1', source_message_count: 4,
    skipped_empty_or_unsupported_messages: 1,
  });
  assert.equal(JSON.stringify(imported.conversation).includes('private reasoning'), false);
  assert.equal(JSON.stringify(imported.conversation).includes('not a chat answer'), false);
});

test('Claude JSONは重複ID、混在、壊れたmessage contentと空会話を拒否する', () => {
  const valid = { uuid: 'claude-one', name: 'One', chat_messages: [{ sender: 'human', text: 'hello' }] };
  const duplicate = [{ ...valid }, { ...valid }];
  assert.throws(() => getConversationImportChoices({ content: JSON.stringify(duplicate), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => getConversationImportChoices({ content: JSON.stringify([valid, { id: 'unrelated' }]), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => importConversation({ content: JSON.stringify({ ...valid, chat_messages: [{ sender: 'human', content: 'not-an-array' }] }),
    format: 'json', conversationId: 'claude-one', createId: createIds() }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => importConversation({ content: JSON.stringify({ ...valid, chat_messages: [{ sender: 'human', text: '   ' }] }),
    format: 'json', conversationId: 'claude-one', createId: createIds() }), { code: 'CONVERSATION_IMPORT_INVALID' });
});

test('ChatbotUI v1 JSONはhistoryから会話を選び順序付きuser・assistant・system本文を取り込む', () => {
  const document = { version: 4, folders: [], prompts: [], history: [
    { id: 'chatbot-one', name: 'ChatbotUI transcript', messages: [
      { role: 'user', content: 'Question', createdAt: '2026-12-02T10:00:01Z' },
      { role: 'assistant', content: 'Answer', createdAt: '2026-12-02T10:00:02Z' },
      { role: 'system', content: 'Reference', created_at: '2026-12-02T10:00:03Z' },
      { role: 'tool', content: { private: 'private tool output' } },
    ] },
    { id: 'chatbot-two', name: 'Second chat', messages: [{ role: 'user', content: 'Second question' }] },
  ] };
  const content = JSON.stringify(document);
  assert.deepEqual(getConversationImportChoices({ content, format: 'json' }), [
    { id: 'chatbot-one', title: 'ChatbotUI transcript', source_format: 'chatbotui_v1_json' },
    { id: 'chatbot-two', title: 'Second chat', source_format: 'chatbotui_v1_json' },
  ]);
  assert.throws(() => importConversation({ content, format: 'json', createId: createIds() }), { code: 'CONVERSATION_IMPORT_SELECTION_REQUIRED' });
  const imported = importConversation({ content, format: 'json', conversationId: 'chatbot-one', createId: createIds() });
  assert.equal(imported.session_title, 'ChatbotUI transcript');
  assert.deepEqual(imported.conversation.entries.map(({ kind, body }) => ({ kind, body })), [
    { kind: 'user_query', body: 'Question' },
    { kind: 'assistant_report', body: 'Answer' },
    { kind: 'imported_context', body: 'Reference' },
  ]);
  assert.equal(imported.conversation.entries[1].timestamp, '2026-12-02T10:00:02.000Z');
  assert.equal(imported.conversation.import_metadata.source_conversation_id, 'chatbot-one');
  assert.equal(imported.conversation.import_metadata.source_message_count, 4);
  assert.equal(imported.conversation.import_metadata.skipped_empty_or_unsupported_messages, 1);
  assert.equal(JSON.stringify(imported.conversation).includes('private tool output'), false);
  assert.equal(JSON.stringify(imported.conversation).includes('local-model'), false);
});

test('ChatbotUI v1 JSONは不正version、duplicate ID、message role/content型不一致を拒否する', () => {
  const item = { id: 'one', name: 'One', messages: [{ role: 'user', content: 'hello' }] };
  assert.throws(() => getConversationImportChoices({ content: JSON.stringify({ version: 3, history: [item] }), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => getConversationImportChoices({ content: JSON.stringify({ version: 4, history: [item, { ...item }] }), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => getConversationImportChoices({ content: JSON.stringify({ version: 4, history: [{ ...item, messages: [{ role: 'user', content: 4 }] }] }), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
});

test('LibreChat JSONは最後の終端枝だけを選びmodel・attachment・他branchを除外する', () => {
  const root = { messageId: 'root-user', parentMessageId: '00000000-0000-0000-0000-000000000000',
    role: 'user', isCreatedByUser: true, text: 'Question', createdAt: '2026-12-03T10:00:00Z',
    attachments: [{ type: 'file', file_id: 'private' }] };
  const answer = { messageId: 'answer', parentMessageId: 'root-user', role: 'assistant',
    isCreatedByUser: false, text: 'Answer', createdAt: '2026-12-03T10:00:01Z', model: 'private-model' };
  const alternate = { messageId: 'other', parentMessageId: 'root-user', role: 'assistant',
    isCreatedByUser: false, text: 'Alternate answer', createdAt: '2026-12-03T10:00:02Z' };
  const content = JSON.stringify({ conversationId: 'libre-one', title: 'LibreChat tree', recursive: false,
    messages: [root, answer, alternate], options: { endpoint: 'private-endpoint' } });
  assert.deepEqual(getConversationImportChoices({ content, format: 'json' }), [
    { id: 'libre-one', title: 'LibreChat tree', source_format: 'librechat_json' },
  ]);
  const imported = importConversation({ content, format: 'json', createId: createIds() });
  assert.equal(imported.session_title, 'LibreChat tree');
  assert.deepEqual(imported.conversation.entries.map((entry) => entry.body), ['Question', 'Alternate answer']);
  assert.equal(imported.conversation.import_metadata.source_conversation_id, 'libre-one');
  assert.equal(imported.conversation.import_metadata.source_message_count, 3);
  assert.equal(imported.conversation.import_metadata.omitted_branch_count, 1);
  const serialized = JSON.stringify(imported.conversation);
  for (const excluded of ['private-model', 'private-endpoint', 'file_id', 'Answer']) assert.equal(serialized.includes(excluded), false);
});

test('LibreChat recursive messagesTreeをflattenし最後のleaf lineageを選び、親・循環不整合を拒否する', () => {
  const root = { messageId: 'tree-user', role: 'user', text: 'Tree question', children: [
    { messageId: 'branch-a', role: 'assistant', text: 'First answer', children: [] },
    { messageId: 'branch-b', role: 'assistant', text: 'Tree answer', createdAt: '2026-12-03T10:00:03Z', children: [] },
  ] };
  const content = JSON.stringify({ conversationId: 'libre-tree', title: 'Recursive tree', recursive: true, messagesTree: [root] });
  const imported = importConversation({ content, format: 'json', conversationId: 'libre-tree', createId: createIds() });
  assert.deepEqual(imported.conversation.entries.map((entry) => entry.body), ['Tree question', 'Tree answer']);
  assert.equal(imported.conversation.import_metadata.omitted_branch_count, 1);
  const missingParent = { conversationId: 'broken', title: 'broken', recursive: false, messages: [
    { messageId: 'a', parentMessageId: 'missing', role: 'user', text: 'x' },
  ] };
  assert.throws(() => getConversationImportChoices({ content: JSON.stringify(missingParent), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  const cyclic = { conversationId: 'cycle', title: 'cycle', recursive: false, messages: [
    { messageId: 'a', parentMessageId: 'b', role: 'user', text: 'x' },
    { messageId: 'b', parentMessageId: 'a', role: 'assistant', text: 'y' },
  ] };
  assert.throws(() => importConversation({ content: JSON.stringify(cyclic), format: 'json', createId: createIds() }), { code: 'CONVERSATION_IMPORT_INVALID' });
});

test('Open WebUI標準・legacy exportはcurrentId枝を復元しタグとpin/archiveだけをSession metadataへ移す', () => {
  const messages = {
    'user-root': { id: 'user-root', parentId: null, childrenIds: ['assistant-first'], role: 'user', content: 'First question', timestamp: 1796292000,
      files: [{ id: 'private-file' }] },
    'assistant-first': { id: 'assistant-first', parentId: 'user-root', childrenIds: ['user-current', 'assistant-alternate'], role: 'assistant', content: 'First answer', model: 'private-model', timestamp: 1796292001 },
    'assistant-alternate': { id: 'assistant-alternate', parentId: 'assistant-first', childrenIds: [], role: 'assistant', content: 'Inactive branch', timestamp: 1796292002 },
    'user-current': { id: 'user-current', parentId: 'assistant-first', childrenIds: ['assistant-current'], role: 'user', content: 'Follow-up', context: 'private-context', timestamp: 1796292003 },
    'assistant-current': { id: 'assistant-current', parentId: 'user-current', childrenIds: [], role: 'assistant', content: 'Current answer', model: 'private-model', timestamp: 1796292004 },
  };
  const payload = JSON.stringify([
    { chat: { title: 'Open WebUI export', models: ['private-model'], history: { currentId: 'assistant-current', messages }, options: { secret: 'private-option' } },
      meta: { tags: ['private-tag', 'review_needed', 'PRIVATE-TAG'] }, pinned: true, archived: true, folder_id: 'private-folder' },
    { title: 'Open WebUI legacy', history: { currentId: 'legacy-user', messages: {
      'legacy-user': { id: 'legacy-user', parentId: null, childrenIds: [], role: 'user', content: 'Legacy message' },
    } } },
  ]);
  const choices = getConversationImportChoices({ content: payload, format: 'json' });
  const repeatedChoices = getConversationImportChoices({ content: payload, format: 'json' });
  assert.equal(choices.length, 2);
  assert.equal(choices[0].source_format, 'openwebui_export_json');
  assert.equal(choices[0].title, 'Open WebUI export');
  assert.equal(choices[1].title, 'Open WebUI legacy');
  assert.equal(choices[0].id, repeatedChoices[0].id);
  const imported = importConversation({ content: payload, format: 'json', conversationId: choices[0].id, createId: createIds() });
  assert.deepEqual(imported.conversation.entries.map((entry) => entry.body), ['First question', 'First answer', 'Follow-up', 'Current answer']);
  assert.equal(imported.conversation.entries[1].timestamp, '2026-12-03T10:00:01.000Z');
  assert.deepEqual(imported.session_metadata, { tags: ['private-tag', 'review_needed'], pinned: true, archived: true });
  assert.equal(imported.conversation.import_metadata.omitted_branch_count, 1);
  assert.equal(imported.conversation.import_metadata.selected_current_id, 'assistant-current');
  const serialized = JSON.stringify(imported.conversation);
  for (const excluded of ['Inactive branch', 'private-model', 'private-file', 'private-context', 'private-option', 'private-tag', 'private-folder']) {
    assert.equal(serialized.includes(excluded), false);
  }
  const legacy = importConversation({ content: payload, format: 'json', conversationId: choices[1].id, createId: createIds() });
  assert.deepEqual(legacy.conversation.entries.map((entry) => entry.body), ['Legacy message']);
  assert.deepEqual(legacy.session_metadata, { tags: [], pinned: false, archived: false });
});

test('Open WebUIの安定ID生成はhashText portを要求しSHA-256結果を維持する', () => {
  const content = JSON.stringify({ title: 'Open WebUI', history: { currentId: 'm', messages: {
    m: { id: 'm', parentId: null, childrenIds: [], role: 'user', content: 'text' },
  } } });
  assert.throws(() => getChoices({ content, format: 'json' }), /hashText/);
  assert.equal(getConversationImportChoices({ content, format: 'json' })[0].id,
    `openwebui-00000-${hashUtf8Sha256(JSON.stringify(JSON.parse(content))).slice(0, 16).toUpperCase()}`);
});

test('Open WebUIタグとpinned・archived型を厳格に検証し、不整合message mapを拒否する', () => {
  const valid = { title: 'Open WebUI', history: { currentId: 'm', messages: {
    m: { id: 'm', parentId: null, childrenIds: [], role: 'user', content: 'text' },
  } } };
  const wrap = (record) => JSON.stringify(record);
  assert.throws(() => getConversationImportChoices({ content: wrap({ ...valid, meta: { tags: ['bad,tag'] } }), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => getConversationImportChoices({ content: wrap({ ...valid, meta: { tags: ['bad\ttag'] } }), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => getConversationImportChoices({ content: wrap({ ...valid, pinned: 'true' }), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => getConversationImportChoices({ content: wrap({ ...valid, archived: 1 }), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => getConversationImportChoices({ content: wrap({ ...valid, meta: { tags: Array.from({ length: 17 }, (_, index) => `tag-${index}`) } }), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => getConversationImportChoices({ content: wrap({ ...valid, meta: { tags: Array(65).fill('tag') } }), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  const inconsistent = structuredClone(valid);
  inconsistent.history.messages.m.childrenIds = ['missing'];
  assert.throws(() => getConversationImportChoices({ content: wrap(inconsistent), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  const cyclic = structuredClone(valid);
  cyclic.history.messages.m.parentId = 'm';
  cyclic.history.messages.m.childrenIds = ['m'];
  assert.throws(() => getConversationImportChoices({ content: wrap(cyclic), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
});

test('Open WebUI export配列に別形式または未対応レコードが混在したら拒否する', () => {
  const openWebUi = { title: 'Open WebUI', history: { currentId: 'm', messages: {
    m: { id: 'm', parentId: null, childrenIds: [], role: 'user', content: 'text' },
  } } };
  const claude = { uuid: 'claude-one', name: 'Claude', chat_messages: [{ sender: 'human', text: 'hello' }] };
  assert.throws(() => getConversationImportChoices({ content: JSON.stringify([openWebUi, claude]), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.throws(() => getConversationImportChoices({ content: JSON.stringify([openWebUi, { unrelated: true }]), format: 'json' }), { code: 'CONVERSATION_IMPORT_INVALID' });
});
