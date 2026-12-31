import test from 'node:test';
import assert from 'node:assert/strict';
import { selectConversationMedia, connectConversationGeneratedMedia } from '../../src/electron/conversation-generated-media.js';

test('生成メディアはプロジェクトとセッションの両方が一致するものだけを新しい順に選ぶ', () => {
  const originSession = { project: 'p', session: 'session-a' };
  const result = selectConversationMedia(originSession, {
    images: [{ id: 'i', originSession, created: '1' }, { id: 'other', originSession: { ...originSession, project: 'q' } }],
    videos: [{ id: 'v', originSession, created: '3' }],
    audio: [{ id: 'a', metadata: { kind: 'music', originSession }, created: '2' }, { id: 'unowned', metadata: {} }],
  });
  assert.deepEqual(result.map(({ type, id }) => [type, id]), [['video', 'v'], ['music', 'a'], ['image', 'i']]);
  assert.deepEqual(selectConversationMedia(null, { images: [{ id: 'i', originSession }] }), []);
});

test('読み込み中のセッション切替は古い媒体を表示せず新しい一覧を取得する', async () => {
  class Element {
    children = []; events = new Map(); hidden = false; textContent = '';
    addEventListener(name, fn) { this.events.set(name, fn); }
    removeEventListener(name) { this.events.delete(name); }
    replaceChildren(...items) { this.children = items; }
    insertBefore(item, before) { const old = this.children.indexOf(item); if (old >= 0) this.children.splice(old, 1);
      const index = this.children.indexOf(before); this.children.splice(index < 0 ? this.children.length : index, 0, item); }
    append(...items) { this.children.push(...items); }
    setAttribute() {}
    querySelector() { return null; }
    remove() {}
  }
  const nodes = Array.from({ length: 4 }, () => new Element());
  const document = new Element();
  document.querySelector = selector => nodes[['#conversation-generated-media', '#conversation-generated-media-items',
    '#conversation-generated-media-more', '#conversation-generated-media-status'].indexOf(selector)];
  document.createElement = () => new Element();
  let context = { project: 'p', session: 'session-a' }, resolve;
  let reads = 0;
  const images = { list: async (...args) => ({ records: await (async () => ++reads === 1 ? new Promise(done => { resolve = done; })
    : [{ id: 'new', originSession: { project: 'p', session: 'session-b' } }])(...args), nextOffset: null }) };
  const empty = { list: async (...args) => ({ records: await (async () => [])(...args), nextOffset: null }) };
  const dispose = connectConversationGeneratedMedia({ document, getContext: () => context, images, videos: empty, audio: empty, format: String });
  context = { project: 'p', session: 'session-b' };
  document.events.get('gui-background-context-changed')();
  resolve([{ id: 'old', originSession: { project: 'p', session: 'session-a' } }]);
  await new Promise(done => setImmediate(done));
  assert.equal(reads, 2);
  assert.equal(nodes[0].hidden, false);
  assert.equal(nodes[1].children.length, 1);
  assert.equal(nodes[1].children[0].children[0].textContent.includes('new'), true);
  dispose();
});
