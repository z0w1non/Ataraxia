import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackgroundTagApplication } from '../../src/application/background-tag-application.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const id = 'a'.repeat(64);
function fixture() {
  let data = { version: 1, autoTag: false, tags: {} }, calls = 0, result = '["海","青"]';
  let config = { api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
    protocol: 'openai-chat-completions', input_media_types: ['image'], model_id: 'vision' };
  const app = createBackgroundTagApplication({ store: { read: async () => structuredClone(data),
    update: async fn => { data = fn(structuredClone(data)); return structuredClone(data); } },
    getFolders: () => [], listMedia: async () => [{ id }], getConfig: () => config,
    sendCompletion: async () => { calls++; return { choices: [{ finish_reason: 'stop', message: { content: result } }] }; } });
  return { app, calls: () => calls, data: () => data, config: value => { config = value; }, result: value => { result = value; } };
}

test('再生成は保存せず、手動変更と競合した保存を拒否する', async () => {
  const f = fixture();
  await f.app.saveTags({ id, expected: [], tags: ['手動'] });
  assert.deepEqual(await f.app.proposeTags({ id, frame: png }), ['海', '青']);
  f.result('["森"]');
  assert.deepEqual(await f.app.proposeTags({ id, frame: png }), ['森']);
  assert.deepEqual(f.data().tags[id], ['手動']);
  await assert.rejects(f.app.saveTags({ id, expected: [], tags: ['森'] }));
  await f.app.saveTags({ id, expected: ['手動'], tags: [] });
  assert.equal(f.data().tags[id], undefined);
  assert.equal(f.calls(), 2);
});

test('外部接続・未登録メディア・不正応答を拒否し手動タグを保持する', async () => {
  const f = fixture();
  await f.app.saveTags({ id, expected: [], tags: ['手動'] });
  f.config({ api_server: 'http://example.com', protocol: 'openai-chat-completions', input_media_types: ['image'],
    generate_path: '/v1/chat/completions', model_id: 'vision' });
  await assert.rejects(f.app.proposeTags({ id, frame: png }));
  assert.equal(f.calls(), 0);
  await assert.rejects(f.app.saveTags({ id: 'b'.repeat(64), expected: [], tags: ['森'] }));
  assert.deepEqual(f.data().tags[id], ['手動']);
  assert.equal(await f.app.chooseTagged({ answer: '該当なし', current: id }), id);
});
