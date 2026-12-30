import test from 'node:test';
import assert from 'node:assert/strict';
import { exportConversation, normalizeConversationExportFilename } from '../../src/domain/conversation-export.js';

const conversation = {
  schema_version: 1,
  artifact_type: 'conversation',
  entries: [
    { entry_id: '00000000-0000-4000-8000-000000000000', kind: 'imported_context', body: '参照情報', timestamp: '2026-12-05T23:59:00.000Z', included_in_context: false },
    { entry_id: '00000000-0000-4000-8000-000000000001', kind: 'user_query', body: '質問, 1', timestamp: '2026-12-06T00:00:00.000Z', turn_status: 'completed', parent_entry_id: '00000000-0000-4000-8000-000000000000', response_candidates: [
      { id: 'candidate-old', response_text: '古い回答', created_at: '2026-12-06T00:01:00.000Z', generation_metadata: { model: 'old' } },
      { id: 'candidate-active', response_text: '選択中の回答', created_at: '2026-12-06T00:02:00.000Z', generation_metadata: { model: 'local-model', duration_ms: 20 } },
    ], active_candidate_id: 'candidate-active' },
    { entry_id: '00000000-0000-4000-8000-000000000002', kind: 'assistant_report', body: '最終回答', timestamp: '2026-12-06T00:02:01.000Z', parent_entry_id: '00000000-0000-4000-8000-000000000001' },
  ],
  branch_id: 'main',
};

const session = { id: 'session-20261206-abcd', title: 'Export fixture', project_name: 'Ataraxia' };
const state = { history: [{ phase: 'Core', role: 'core', status: 'complete', result: { role_text: '計画結果', response_text: 'ロール出力' } }] };

test('JSONは会話、候補、状態内ロール結果を保持し、入力を変更しない', () => {
  const before = structuredClone(conversation);
  const output = JSON.parse(exportConversation({ session, conversation, state, format: 'json' }));
  assert.equal(output.artifact_type, 'ataraxia_conversation_export');
  assert.deepEqual(output.session, { id: session.id, title: session.title, created_at: '', updated_at: '' });
  assert.deepEqual(output.conversation, conversation);
  assert.deepEqual(output.state, state);
  assert.deepEqual(conversation, before);
});

test('JSONとJSONLで全生成メタデータを同一の値として保持する', () => {
  const source = 'a'.repeat(32);
  const metadata = [
    { operation: 'response_refinement', protocol: 'koboldcpp', model_id: 'local-model', elapsed_ms: 12,
      source_candidate_id: source },
    { operation: 'model_comparison', profile_id: 'local-b', profile_name: 'Local B',
      protocol: 'openai-chat-completions', model_id: 'compare-model', elapsed_ms: 34,
      prompt_sha256: 'c'.repeat(64), source_candidate_id: source },
  ];
  const document = { schema_version: 1, artifact_type: 'conversation', entries: [{ entry_id: '235af32e-d1c8-444c-80f6-d6b14eb8bb6a', kind: 'user_query', body: 'request',
    timestamp: '2026-12-06T00:00:00Z', response_candidates: [
      { id: source, response_text: 'source answer' },
      { id: 'b'.repeat(32), response_text: 'refined answer', generation_metadata: metadata[0] },
      { id: 'd'.repeat(32), response_text: 'compared answer', generation_metadata: metadata[1] },
    ], active_candidate_id: 'b'.repeat(32) }] };
  const json = JSON.parse(exportConversation({ session, conversation: document, state, format: 'json' }));
  assert.deepEqual(json.conversation.entries[0].response_candidates.slice(1).map((item) => item.generation_metadata), metadata);
  const jsonl = exportConversation({ session, conversation: document, state, format: 'jsonl' }).trimEnd().split('\n').map(JSON.parse);
  assert.deepEqual(jsonl.find((item) => item.record_type === 'user_query').response_candidates.slice(1)
    .map((item) => item.generation_metadata), metadata);
});

test('Ataraxia JSONLはsession、entry、candidate、roleを1行1レコードで出す', () => {
  const lines = exportConversation({ session, conversation, state, format: 'jsonl' }).trimEnd().split('\n').map(JSON.parse);
  assert.equal(lines[0].record_type, 'session');
  assert.equal(lines.filter((line) => ['user_query', 'assistant_report', 'imported_context'].includes(line.record_type)).length, 3);
  assert.equal(lines.find((line) => line.record_type === 'user_query').parent_entry_id, conversation.entries[1].parent_entry_id);
  assert.deepEqual(lines.find((line) => line.record_type === 'user_query').response_candidates[1].generation_metadata,
    { model: 'local-model', duration_ms: 20 });
  assert.equal(lines.find((line) => line.record_type === 'role_result').result.role_text, '計画結果');
});

test('学習用JSONLは完了依頼とactive candidateのuser/assistant対のみを出す', () => {
  const lines = exportConversation({ session, conversation, state, format: 'training_jsonl' }).trimEnd().split('\n').map(JSON.parse);
  assert.deepEqual(lines, [{ messages: [
    { role: 'user', content: '質問, 1' },
    { role: 'assistant', content: '選択中の回答' },
  ] }]);
});

test('学習用JSONLは未完了turnと未回答依頼を出力しない', () => {
  const incomplete = structuredClone(conversation);
  incomplete.entries[1].turn_status = 'running';
  incomplete.entries[1].active_candidate_id = '';
  incomplete.entries[1].response_candidates = [];
  assert.equal(exportConversation({ session, conversation: incomplete, state, format: 'training_jsonl' }), '');
});

test('テキストとMarkdownは依頼、選択中候補、role resultを含み、非表示contextを除く', () => {
  for (const format of ['text', 'markdown']) {
    const output = exportConversation({ session, conversation, state, format });
    assert.match(output, /質問, 1/u);
    assert.match(output, /選択中の回答/u);
    assert.match(output, /計画結果/u);
    if (format === 'text') assert.doesNotMatch(output, /参照情報/u);
    else assert.match(output, /参照情報/u);
    assert.doesNotMatch(output, /古い回答/u);
  }
});

test('CSVは候補とrole resultを含み、カンマ・改行・引用符を安全にescapeする', () => {
  const output = exportConversation({ session, conversation, state, format: 'csv' });
  assert.match(output, /"session_id","session_title","record_type","record_id","entry_index","parent_entry_id","role","candidate_id","selected"/u);
  assert.match(output, /"質問, 1"/u);
  assert.match(output, /candidate-old/u);
  assert.match(output, /candidate-active/u);
  assert.match(output, /計画結果/u);
  assert.match(output, /ロール出力/u);
  assert.doesNotMatch(output, /"""/u);
});

test('CSVは表計算式として実行される本文をテキスト化する', () => {
  const unsafe = structuredClone(conversation);
  unsafe.entries[1].body = '=HYPERLINK("https://example.invalid")';
  const output = exportConversation({ session, conversation: unsafe, state, format: 'csv' });
  assert.match(output, /"'=HYPERLINK\(""https:\/\/example\.invalid""\)"/u);
});

test('空のCSVでも列見出しだけを出し、空会話の行を捏造しない', () => {
  const output = exportConversation({ session, conversation: { schema_version: 1, artifact_type: 'conversation', entries: [] },
    state: null, format: 'csv' });
  assert.match(output, /^"session_id","session_title","record_type"/u);
  assert.equal(output.split('\n').length, 1);
});

test('Markdownのセッション識別情報は改行による見出し・行注入を防ぐ', () => {
  const output = exportConversation({ session: { id: 'session-source\n偽装行', title: '# Unsafe\nTitle' },
    conversation: { schema_version: 1, artifact_type: 'conversation', entries: [] }, state: null, format: 'markdown' });
  assert.ok(output.startsWith('# \\# Unsafe Title\n\n_Session ID: `session-source 偽装行`_\n\n## 会話\n'));
  assert.equal(output.split('\n').filter((line) => line.startsWith('#')).length, 2);
});

test('未知形式、無効会話、active candidate不在を拒否する', () => {
  assert.throws(() => exportConversation({ session, conversation, state, format: 'xml' }), { code: 'CONVERSATION_EXPORT_FORMAT_INVALID' });
  assert.throws(() => exportConversation({ session, conversation: { entries: [] }, state, format: 'json' }), { code: 'CONVERSATION_INVALID' });
  const invalid = structuredClone(conversation);
  invalid.entries[1].active_candidate_id = 'missing';
  assert.throws(() => exportConversation({ session, conversation: invalid, state, format: 'training_jsonl' }), { code: 'CONVERSATION_INVALID' });
});

test('export filenameに拡張子を補い、拡張子不一致やpath成分を拒否する', () => {
  assert.equal(normalizeConversationExportFilename('report', 'json'), 'report.json');
  assert.equal(normalizeConversationExportFilename('report.JSON', 'json'), 'report.JSON');
  assert.equal(normalizeConversationExportFilename('training', 'training_jsonl'), 'training.jsonl');
  assert.throws(() => normalizeConversationExportFilename('report.csv', 'json'), { code: 'CONVERSATION_EXPORT_EXTENSION_INVALID' });
  for (const name of ['../report', '..\\report', 'C:\\report', '.', '..', 'report.', 'report ']) {
    assert.throws(() => normalizeConversationExportFilename(name, 'json'), { code: 'CONVERSATION_EXPORT_FILENAME_INVALID' });
  }
  for (const name of ['CON', 'NUL.txt', 'COM1.json']) {
    assert.throws(() => normalizeConversationExportFilename(name, 'json'), { code: 'CONVERSATION_EXPORT_FILENAME_INVALID' });
  }
});
