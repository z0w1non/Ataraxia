import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createSessionSnapshotManagementApplication } from '../../src/application/session-snapshot-management.js';
import { createConversationReferenceBackground, observeConversationReferenceChanges, observeReferenceIndexLifetime } from '../../src/application/conversation-reference-background.js';

const hashText = (text) => createHash('sha256').update(text).digest('hex');
const key = (projectName, sessionId) => JSON.stringify([projectName, sessionId]);
const identity = { projectName: 'p', sessionId: 'session-a' };

test('検索時に埋め込み次元の変更を検出すると旧索引を使わず再構築する', async () => {
  let dimension = 2;
  const { app, indexes } = fixture({
    getSettings: async () => ({ reference_semantic_required: true }),
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (texts) => texts.map(() => Array(dimension).fill(1)),
  });
  app.schedule(identity); await app.whenIdle();
  dimension = 3;
  assert.deepEqual(await app.getEvidence({ ...identity, query: 'database' }), []);
  await app.whenIdle();
  assert.equal(indexes.get(key('p', 'session-a')).chunks[0].vector.length, 3);
  assert.ok((await app.getEvidence({ ...identity, query: 'database' })).length);
  await app.dispose();
});

test('同じプロファイルで埋め込み次元が変わった場合は既存チャンクも再計算する', async () => {
  let dimension = 2;
  const calls = [];
  const { app, conversations, indexes } = fixture({
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (texts) => { calls.push([...texts]); return texts.map(() => Array(dimension).fill(1)); },
  });
  app.schedule(identity); await app.whenIdle();
  dimension = 3;
  conversations.get(key('p', 'session-a')).entries.push({ kind: 'assistant_report', entry_id: 'b', body: 'beta database' });
  app.schedule(identity); await app.whenIdle();
  assert.equal(app.getStatus(identity).state, 'complete');
  assert.deepEqual(indexes.get(key('p', 'session-a')).chunks.map((chunk) => chunk.vector.length), [3, 3]);
  assert.deepEqual(calls.at(-1), ['alpha database', 'beta database']);
  await app.dispose();
});

test('次元の異なる保存済みベクトルは検索せず全件を再計算する', async () => {
  const calls = [];
  const { app, conversations, indexes } = fixture({
    getSettings: async () => ({ reference_semantic_required: true }),
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (texts) => { calls.push([...texts]); return texts.map(() => [1, 0]); },
  });
  conversations.get(key('p', 'session-a')).entries.push({ kind: 'assistant_report', entry_id: 'b', body: 'beta database' });
  app.schedule(identity);
  await app.whenIdle();
  indexes.get(key('p', 'session-a')).chunks[1].vector = [1, 0, 0];
  calls.length = 0;
  assert.deepEqual(await app.getEvidence({ ...identity, query: 'database' }), []);
  await app.whenIdle();
  assert.equal(calls[0].length, 2);
  assert.deepEqual(indexes.get(key('p', 'session-a')).chunks.map((chunk) => chunk.vector.length), [2, 2]);
  assert.ok((await app.getEvidence({ ...identity, query: 'database' })).length);
  await app.dispose();
});

test('一致する索引の読み取り中に会話が変わった場合も再計算する', async () => {
  const conversation = { entries: [{ kind: 'user_query', entry_id: 'a', body: 'old database' }] };
  let saved = null;
  let changeOnRead = false;
  const app = createConversationReferenceBackground({ hashText,
    getConversation: async () => structuredClone(conversation), getSettings: async () => ({}),
    store: { read: async () => {
      if (changeOnRead) { changeOnRead = false; conversation.entries[0].body = 'new database'; }
      return structuredClone(saved);
    }, write: async (id, value) => { saved = structuredClone(value); } },
  });
  app.schedule(identity); await app.whenIdle();
  changeOnRead = true;
  app.schedule(identity); await app.whenIdle();
  assert.equal(saved.chunks[0].text, 'new database');
  await app.dispose();
});

test('意味検索必須時はプロファイル未設定を通知し語彙結果を返さない', async () => {
  const events = [];
  const { app } = fixture({ getSettings: async () => ({ reference_semantic_required: true }),
    getEmbeddingProfile: async () => null, onStatus: (event) => events.push(event) });
  assert.deepEqual(await app.getEvidence({ ...identity, query: 'database' }), []);
  assert.deepEqual(events, [{ ...identity, state: 'semantic_unavailable', reason: 'profile_missing' }]);
  await app.dispose();
});

test('意味検索必須時は索引未完成の語彙フォールバックを拒否し完成後も閾値を適用する', async () => {
  const { app } = fixture({ getSettings: async () => ({ reference_semantic_required: true, reference_min_similarity: 0.8 }),
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (texts) => texts.map((text) => text === 'database' ? [0, 1] : [1, 0]) });
  assert.deepEqual(await app.getEvidence({ ...identity, query: 'database' }), []);
  await app.whenIdle();
  assert.deepEqual(await app.getEvidence({ ...identity, query: 'database' }), []);
  await app.dispose();
});

test('索引照合中に意味検索必須へ変更された場合も語彙結果を返さない', async () => {
  let reads = 0;
  const { app } = fixture({ getSettings: async () => ({ reference_semantic_required: ++reads > 1 }) });
  assert.deepEqual(await app.getEvidence({ ...identity, query: 'database' }), []);
  await app.dispose();
});

test('零ベクトルは意味検索の根拠として受け付けない', async () => {
  const { app } = fixture({ getSettings: async () => ({ reference_semantic_required: true, reference_min_similarity: 0 }),
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (texts) => texts.map(() => [0, 0]) });
  app.schedule(identity);
  await app.whenIdle();
  assert.equal(app.getStatus(identity).state, 'failed');
  assert.deepEqual(await app.getEvidence({ ...identity, query: 'database' }), []);
  await app.dispose();
});

test('未索引の初回検索は現行会話から即時に根拠を返す', async () => {
  const { app } = fixture();
  const evidence = await app.getEvidence({ ...identity, query: 'database' });
  assert.equal(evidence[0]?.text, 'alpha database');
  await app.dispose();
});

test('古い索引がある初回検索は現行会話を使う', async () => {
  const { app, conversations } = fixture();
  app.schedule(identity);
  await app.whenIdle();
  conversations.get(key('p', 'session-a')).entries[0].body = 'updated database';
  const evidence = await app.getEvidence({ ...identity, query: 'updated' });
  assert.equal(evidence[0]?.text, 'updated database');
  await app.dispose();
});

test('完了通知直後に古い索引を読み取っても現行会話を返す', async () => {
  let saved = null;
  let stale = null;
  let oldIndex = null;
  let search;
  let app;
  let refresh = false;
  const conversation = { entries: [{ kind: 'user_query', entry_id: 'a', body: 'old database' }] };
  app = createConversationReferenceBackground({
    hashText, getConversation: async () => structuredClone(conversation), getSettings: async () => ({}),
    store: { read: async () => {
      if (stale) { const value = stale; stale = null; return value; }
      return structuredClone(saved);
    }, write: async (id, value) => { saved = structuredClone(value); } },
    onStatus: ({ state }) => {
      if (state === 'complete' && refresh) {
        refresh = false;
        stale = oldIndex;
        search = app.getEvidence({ ...identity, query: 'updated' });
      }
    },
  });
  app.schedule(identity); await app.whenIdle();
  oldIndex = structuredClone(saved);
  conversation.entries[0].body = 'updated database';
  refresh = true;
  app.schedule(identity);
  await app.whenIdle();
  assert.equal((await search)[0]?.text, 'updated database');
  await app.dispose();
});

test('初回検索は埋め込み完了を待たず、取消後も背景処理を再開しない', async () => {
  let started;
  const began = new Promise((resolve) => { started = resolve; });
  const { app } = fixture({
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (texts, profile, { signal } = {}) => {
      started();
      await new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
  });
  const search = app.getEvidence({ ...identity, query: 'database' });
  await began;
  assert.equal((await search)[0]?.text, 'alpha database');
  await app.stop(identity);
  assert.equal(app.getStatus(identity).state, 'cancelled');
  await app.dispose();
});

test('復帰点の復元後に会話索引が復元内容へ更新される', async () => {
  const { app, conversations, indexes } = fixture();
  app.schedule(identity);
  await app.whenIdle();
  const snapshots = createSessionSnapshotManagementApplication({
    resolveSessionPath: () => '/synthetic/session', acquireSessionExecutionLock: async () => async () => {},
    snapshotStore: {
      listCheckpoints: async () => [{ checkpoint_name: 'before', query_entry_index: 0 }],
      saveTurnSnapshot: async () => {}, deleteCheckpoint: async () => {}, getStorageUsage: async () => {}, cleanupOrphanBlobs: async () => {},
      restoreTurnSnapshot: async () => { conversations.get(key('p', 'session-a')).entries[0].body = 'restored content'; },
    },
    onRestored: (target) => app.schedule(target),
  });
  await snapshots.restore({ ...identity, checkpointName: 'before' });
  await app.whenIdle();
  assert.equal(indexes.size, 1);
  assert.equal((await app.getEvidence({ ...identity, query: 'restored' }))[0].text, 'restored content');
  await app.dispose();
});

test('Electronの復帰点管理は会話索引の更新ポートへ接続される', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const composition = main.slice(main.indexOf('const sessionSnapshotManagementApplication ='),
    main.indexOf('const workspaceArtifactPreviewApplication ='));
  assert.match(composition, /onRestored:\s*\(identity\)\s*=>\s*conversationReferenceBackground\?\.schedule\(identity\)/u);
});

test('Electronのモデル設定は埋め込みプロファイル変更後に会話索引を更新する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const composition = main.slice(main.indexOf('const modelSettingsApplication ='),
    main.indexOf('const messageTokenCountApplication ='));
  assert.match(composition, /onEmbeddingProfileChanged:\s*\(\)\s*=>\s*conversationReferenceBackground\?\.refreshAll\(\)/u);
});
function fixture(overrides = {}) {
  const conversations = new Map([[key('p', 'session-a'), { entries: [
    { kind: 'user_query', entry_id: 'a', body: 'alpha database' },
  ] }]]);
  const indexes = new Map();
  const events = [];
  const app = createConversationReferenceBackground({ hashText,
    getConversation: async (p, s) => structuredClone(conversations.get(key(p, s))),
    getSettings: async () => ({ reference_enabled: true, reference_max_results: 6 }),
    store: { read: async ({ projectName, sessionId }) => structuredClone(indexes.get(key(projectName, sessionId)) ?? null),
      write: async ({ projectName, sessionId }, value) => indexes.set(key(projectName, sessionId), structuredClone(value)) },
    onStatus: (event) => events.push(event), ...overrides });
  return { app, conversations, indexes, events };
}

test('会話索引は送信を待たせず差分を計算し、変更前の結果を返さない', async () => {
  const { app, conversations, indexes } = fixture();
  app.schedule(identity);
  await app.whenIdle();
  assert.equal(indexes.size, 1);
  assert.equal((await app.getEvidence({ ...identity, query: 'database' }))[0].text, 'alpha database');
  conversations.get(key('p', 'session-a')).entries[0].body = 'beta replacement';
  assert.deepEqual(await app.getEvidence({ ...identity, query: 'database' }), []);
  await app.whenIdle();
  assert.equal((await app.getEvidence({ ...identity, query: 'replacement' }))[0].text, 'beta replacement');
  assert.deepEqual(await app.getEvidence({ projectName: 'other', sessionId: 'session-a', query: 'replacement' }), []);
  await app.dispose();
});

test('会話索引は無効設定を守り、失敗後も再試行できる', async () => {
  let enabled = false;
  let fail = true;
  const { app, indexes, events } = fixture({
    getSettings: async () => ({ reference_enabled: enabled }),
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local', host: '127.0.0.1', port: 5001 }),
    embed: async () => { if (fail) throw new Error('offline'); return [[1, 0]]; },
  });
  app.schedule(identity); await app.whenIdle();
  assert.equal(indexes.size, 0);
  enabled = true;
  app.schedule(identity); await app.whenIdle();
  assert.ok(events.some(({ state }) => state === 'failed'));
  fail = false;
  app.schedule(identity); await app.whenIdle();
  assert.equal(indexes.size, 1);
  enabled = false;
  assert.deepEqual(await app.getEvidence({ ...identity, query: 'database' }), []);
  await app.dispose();
});

test('更新と取消は進行中の古い埋め込みを保存しない', async () => {
  let started;
  const began = new Promise((resolve) => { started = resolve; });
  const { app, indexes, conversations } = fixture({
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (_texts, _profile, { signal }) => {
      started();
      await new Promise((resolve, reject) => {
        if (signal.aborted) reject(signal.reason);
        else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      return [];
    },
  });
  app.schedule(identity);
  await began;
  conversations.get(key('p', 'session-a')).entries = [];
  app.cancel(identity);
  await app.whenIdle();
  assert.equal(indexes.size, 0);
  await app.dispose();
});

test('最終プロファイル照合中の取消は索引を書き込まず再予約もしない', async () => {
  let profiles = 0, entered, release;
  const checking = new Promise((resolve) => { entered = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  const { app, indexes, events } = fixture({
    hashText: (text) => {
      if (text.startsWith('["profile-host"') && ++profiles === 2) {
        entered();
        return gate.then(() => hashText(text));
      }
      return hashText(text);
    },
    getEmbeddingProfile: async () => ({ host: 'profile-host', embedding_model_id: 'local' }),
    embed: async (texts) => texts.map(() => [1, 0]),
  });
  app.schedule(identity);
  await checking;
  app.cancel(identity);
  release();
  await app.whenIdle();
  assert.equal(indexes.size, 0);
  assert.equal(events.at(-1).state, 'cancelled');
  await app.dispose();
});

test('保存成功後だけ索引更新を通知し、読込時は再開を要求する', async () => {
  const calls = [];
  const store = observeConversationReferenceChanges({
    getConversation: async () => ({ entries: [] }),
    addRequest: async () => 'saved',
    setUserQuery: async () => { throw new Error('write failed'); },
  }, () => ({ ensure: (id) => calls.push(['ensure', id]), schedule: (id) => calls.push(['schedule', id]) }));
  assert.deepEqual(await store.getConversation('p', 'session-a'), { entries: [] });
  assert.equal(await store.addRequest('p', 'session-a'), 'saved');
  await assert.rejects(store.setUserQuery('p', 'session-a'));
  assert.deepEqual(calls, [['ensure', identity], ['schedule', identity]]);
});

test('削除とプロジェクト名変更は索引処理の停止を待つ', async () => {
  const calls = [];
  const store = observeReferenceIndexLifetime({
    deleteSession: async () => calls.push('delete-session'),
    deleteProject: async () => calls.push('delete-project'),
    renameProject: async () => calls.push('rename-project'),
  }, () => ({ stop: async () => calls.push('stop'), stopProject: async () => calls.push('stop-project') }));
  await store.deleteSession('p', 'session-a');
  await store.deleteProject('p');
  await store.renameProject('p', 'q');
  assert.deepEqual(calls, ['stop', 'delete-session', 'stop-project', 'delete-project', 'stop-project', 'rename-project']);
});

test('名前変更中の読込通知は停止済みの索引を再開しない', async () => {
  const { app } = fixture();
  let enter;
  let release;
  const entered = new Promise((resolve) => { enter = resolve; });
  const hold = new Promise((resolve) => { release = resolve; });
  const store = observeReferenceIndexLifetime({ renameProject: async () => { enter(); await hold; throw new Error('rename failed'); } }, () => app);
  const changes = observeConversationReferenceChanges({ getConversation: async () => ({ entries: [] }) }, () => app);
  const rename = store.renameProject('p', 'q');
  await entered;
  await assert.rejects(changes.getConversation('p', 'session-a'), { code: 'PROJECT_BUSY' });
  assert.equal(app.getStatus(identity), null);
  release();
  await assert.rejects(rename, /rename failed/u);
  await changes.getConversation('p', 'session-a');
  await app.whenIdle();
  assert.equal(app.getStatus(identity)?.state, 'complete');
  await app.dispose();
});

test('セッション削除中の読込通知は索引を再開しない', async () => {
  const { app } = fixture();
  let enter, release;
  const entered = new Promise((resolve) => { enter = resolve; });
  const hold = new Promise((resolve) => { release = resolve; });
  const store = observeReferenceIndexLifetime({ deleteSession: async () => { enter(); await hold; } }, () => app);
  const changes = observeConversationReferenceChanges({ getConversation: async () => ({ entries: [] }) }, () => app);
  const deletion = store.deleteSession('p', 'session-a');
  await entered;
  await assert.rejects(changes.getConversation('p', 'session-a'), { code: 'PROJECT_BUSY' });
  assert.equal(app.getStatus(identity)?.state, 'cancelled');
  release(); await deletion;
  await app.dispose();
});

test('削除は進行中の会話読込を待ち削除中の新規読込を拒否する', async () => {
  const { app } = fixture();
  let releaseRead, beginRead, beginDelete, releaseDelete;
  const started = new Promise((resolve) => { beginRead = resolve; });
  const reading = new Promise((resolve) => { releaseRead = resolve; });
  const deleting = new Promise((resolve) => { beginDelete = resolve; });
  const hold = new Promise((resolve) => { releaseDelete = resolve; });
  const changes = observeConversationReferenceChanges({ getConversation: async () => { beginRead(); await reading; return {}; } }, () => app);
  const store = observeReferenceIndexLifetime({ deleteSession: async () => { beginDelete(); await hold; } }, () => app);
  const read = changes.getConversation('p', 'session-a');
  await started;
  const deletion = store.deleteSession('p', 'session-a');
  releaseRead(); await read; await deleting;
  await assert.rejects(changes.getConversation('p', 'session-a'), { code: 'PROJECT_BUSY' });
  releaseDelete(); await deletion; await app.dispose();
});

test('再起動時は永続索引を再利用し、変更した本文だけを再計算する', async () => {
  const batches = [];
  const { app, conversations, indexes } = fixture({
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local', host: '127.0.0.1', port: 5001 }),
    embed: async (texts) => { batches.push(texts); return texts.map(() => [1, 0]); },
  });
  app.schedule(identity); await app.whenIdle();
  assert.deepEqual(batches, [['alpha database']]);
  app.schedule(identity); await app.whenIdle();
  assert.equal(batches.length, 1);
  conversations.get(key('p', 'session-a')).entries.push({ kind: 'assistant_report', entry_id: 'b', body: 'new answer' });
  app.schedule(identity); await app.whenIdle();
  assert.deepEqual(batches[1], ['new answer']);
  assert.equal(indexes.get(key('p', 'session-a')).chunks.length, 2);
  await app.dispose();
});

test('検索中に会話が変更された場合は取得済みの古い根拠も破棄する', async () => {
  let release;
  let started;
  const began = new Promise((resolve) => { started = resolve; });
  const { app, conversations } = fixture({
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (texts) => {
      if (texts[0] === 'database') {
        started();
        await new Promise((resolve) => { release = resolve; });
      }
      return texts.map(() => [1, 0]);
    },
  });
  app.schedule(identity); await app.whenIdle();
  const search = app.getEvidence({ ...identity, query: 'database' });
  await began;
  conversations.get(key('p', 'session-a')).entries[0].body = 'changed';
  release();
  assert.deepEqual(await search, []);
  await app.whenIdle();
  assert.equal((await app.getEvidence({ ...identity, query: 'changed details' }))[0]?.text, 'changed');
  await app.dispose();
});

test('埋め込み待機中に検索上限が変わった場合は最新設定を適用する', async () => {
  let maximum = 6;
  const { app, conversations } = fixture({
    getSettings: async () => ({ reference_enabled: true, reference_max_results: maximum }),
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (texts) => {
      if (texts[0] === 'database') maximum = 1;
      return texts.map(() => [1, 0]);
    },
  });
  conversations.get(key('p', 'session-a')).entries.push({
    kind: 'assistant_report', entry_id: 'b', body: 'database details',
  });
  app.schedule(identity); await app.whenIdle();
  assert.equal((await app.getEvidence({ ...identity, query: 'database' })).length, 1);
  await app.dispose();
});

test('計算中に原文が変わった場合は最新版を再計算する', async () => {
  let release;
  let started;
  const began = new Promise((resolve) => { started = resolve; });
  const { app, conversations, indexes } = fixture({
    getEmbeddingProfile: async () => ({ embedding_model_id: 'local' }),
    embed: async (texts) => {
      if (texts[0] === 'alpha database') {
        started(); await new Promise((resolve) => { release = resolve; });
      }
      return texts.map(() => [1, 0]);
    },
  });
  app.schedule(identity); await began;
  conversations.get(key('p', 'session-a')).entries[0].body = 'updated database';
  release(); await app.whenIdle();
  assert.equal(indexes.get(key('p', 'session-a')).chunks[0].text, 'updated database');
  assert.equal(app.getStatus(identity).state, 'complete');
  await app.dispose();
});

test('埋め込みプロファイル変更は進行中の旧計算を中断して最新版を再計算する', async () => {
  let profile = 'old';
  let started;
  const began = new Promise((resolve) => { started = resolve; });
  const { app, indexes } = fixture({
    getEmbeddingProfile: async () => ({ embedding_model_id: profile }),
    embed: async (texts, current, { signal } = {}) => {
      if (current.embedding_model_id === 'old') {
        started();
        await new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      }
      return texts.map(() => [1, 0]);
    },
  });
  app.schedule(identity);
  await began;
  profile = 'new';
  app.refreshAll();
  await app.whenIdle();
  assert.equal(indexes.size, 1);
  assert.equal(app.getStatus(identity).state, 'complete');
  await app.dispose();
});

test('全索引の再計算は取消済みセッションを復活させない', async () => {
  const { app, indexes } = fixture();
  app.schedule(identity);
  await app.whenIdle();
  await app.stop(identity);
  indexes.clear();
  app.refreshAll();
  await app.whenIdle();
  assert.equal(indexes.size, 0);
  await app.dispose();
});

test('索引の保存準備中に停止した場合は遅延した書込みを確定しない', async () => {
  let release;
  let started;
  const began = new Promise((resolve) => { started = resolve; });
  let writes = 0;
  const { app } = fixture({ store: {
    read: async () => null,
    write: async (_identity, _index, { signal } = {}) => {
      started();
      await new Promise((resolve) => { release = resolve; });
      signal?.throwIfAborted();
      writes += 1;
    },
  } });
  app.schedule(identity);
  await began;
  const stopped = app.stop(identity);
  release();
  await stopped;
  assert.equal(writes, 0);
  assert.equal(app.getStatus(identity).state, 'cancelled');
  await app.dispose();
});

