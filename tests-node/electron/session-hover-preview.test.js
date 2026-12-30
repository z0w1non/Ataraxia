import test from 'node:test';
import assert from 'node:assert/strict';
import { connectSessionHoverPreview } from '../../src/electron/session-hover-preview.js';
import { createTooltipOwnership } from '../../src/electron/tooltip-layer.js';

function node({ dataset = {}, rect = { right: 100, top: 20, bottom: 50 } } = {}) {
  const listeners = new Map();
  return {
    dataset, hidden: true, textContent: '', style: {}, ownerDocument: null,
    addEventListener(name, handler) { listeners.set(name, handler); },
    removeEventListener(name) { listeners.delete(name); },
    setAttribute() {}, removeAttribute() {},
    getBoundingClientRect() { return rect; },
    contains(target) { return target === this; },
    matches(selector) { return selector.startsWith('[data-session-preview') && this.dataset.sessionPreview === 'true'; },
    closest(selector) { return this.matches(selector) ? this : null; },
    dispatch(name, event = {}) { listeners.get(name)?.({ target: this, relatedTarget: null, ...event }); },
  };
}

function fixture(loadConversation) {
  const document = { createElement: () => ({ textContent: '', className: '' }), body: { append() {} },
    documentElement: { clientWidth: 800, clientHeight: 600 } };
  const root = node(); root.ownerDocument = document; root.querySelector = () => null;
  const tooltip = node(); tooltip.ownerDocument = document;
  const controller = connectSessionHoverPreview({ root, tooltip, loadConversation,
    labels: { loading: 'Loading', empty: 'No conversation', unavailable: 'Unavailable', request: 'Request', response: 'Response' },
    setTimer: (callback) => { callback(); return 1; }, clearTimer() {}, viewport: () => ({ width: 800, height: 600 }) });
  return { root, tooltip, controller };
}

test('狭い表示ではプレビューを画面内に収める', () => {
  const { root, tooltip, controller } = fixture(async () => ({ schema_version: 1, artifact_type: 'conversation', entries: [] }));
  tooltip.offsetWidth = 320;
  tooltip.offsetHeight = 120;
  const button = node({ dataset: { sessionPreview: 'true', sessionId: 'a', projectName: 'Project' },
    rect: { right: 700, top: 550, bottom: 580 } });
  root.dispatch('pointerover', { target: button });
  assert.equal(tooltip.style.left, '472px');
  assert.equal(tooltip.style.top, '472px');
  controller.dispose();
});

test('ホバーとフォーカスのプレビューに省略前のセッション名を表示する', async () => {
  const { root, tooltip, controller } = fixture(async () => ({ schema_version: 1, artifact_type: 'conversation', entries: [] }));
  const button = node({ dataset: { sessionPreview: 'true', sessionId: 'a', projectName: 'Project',
    sessionTitle: '長い名前'.repeat(30) } });
  root.dispatch('focusin', { target: button });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(tooltip.textContent, button.dataset.sessionTitle + '\nNo conversation');
  controller.dispose();
});

test('tooltipを表示してから会話を遅延読込し、応答本文を安全なtextとして描画する', async () => {
  let calls = 0;
  const { root, tooltip, controller } = fixture(async () => { calls += 1; return { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: 'da8967eb-d924-4bd3-8d2e-ef9822f5177e', kind: 'user_query', body: 'question', response_candidates: [{ id: 'answer-id', response_text: 'answer' }], active_candidate_id: 'answer-id' },
  ] }; });
  assert.equal(calls, 0);
  const button = node({ dataset: { sessionPreview: 'true', sessionId: 'session-a', projectName: 'Project' } });
  root.dispatch('pointerover', { target: button });
  root.dispatch('pointerover', { target: button });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  assert.equal(tooltip.hidden, false);
  assert.equal(tooltip.dataset.state, 'ready');
  assert.match(tooltip.textContent, /question/u);
  assert.match(tooltip.textContent, /answer/u);
  controller.dispose();
});

test('遅れて返った別行の応答は表示せず、離脱でtooltipを閉じる', async () => {
  let resolve;
  let calls = 0;
  const { root, tooltip, controller } = fixture(() => { calls += 1; return new Promise((done) => { resolve = done; }); });
  const button = node({ dataset: { sessionPreview: 'true', sessionId: 'session-a', projectName: 'Project' } });
  root.dispatch('pointerover', { target: button });
  root.dispatch('pointerout', { target: button });
  resolve({ schema_version: 1, artifact_type: 'conversation', entries: [] });
  await new Promise((done) => setImmediate(done));
  assert.equal(calls, 1);
  assert.equal(tooltip.hidden, true);
  assert.equal(tooltip.textContent, '');
  controller.dispose();
});

test('読込失敗はローカライズ案内として表示し会話本文をログに残さない', async () => {
  const { root, tooltip, controller } = fixture(async () => { throw new Error('private body'); });
  const button = node({ dataset: { sessionPreview: 'true', sessionId: 'session-a', projectName: 'Project' } });
  root.dispatch('pointerover', { target: button });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(tooltip.textContent, 'Unavailable');
  assert.equal(tooltip.textContent.includes('private body'), false);
  controller.dispose();
});

test('読込後に高さが増えたプレビューは画面内へ再配置する', async () => {
  const { root, tooltip, controller } = fixture(async () => ({ schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: 'daa8a8af-b2cb-43e0-8992-c31819892ac9', kind: 'user_query', body: '長い質問', response_candidates: [{ id: 'a', response_text: '回答' }], active_candidate_id: 'a' },
  ] }));
  Object.defineProperty(tooltip, 'offsetHeight', { get: () => tooltip.dataset.state === 'ready' ? 220 : 30 });
  const button = node({ dataset: { sessionPreview: 'true', sessionId: 'a', projectName: 'Project' },
    rect: { right: 100, top: 550, bottom: 580 } });
  root.dispatch('pointerover', { target: button });
  await new Promise((done) => setImmediate(done));
  assert.equal(tooltip.dataset.state, 'ready');
  assert.equal(tooltip.style.top, '372px');
  controller.dispose();
});

test('共有所有権は新しい表示の前に古いツールチップを閉じ、古い非同期応答を無効にする', async () => {
  const ownership = createTooltipOwnership();
  const root = node(), tooltip = node();
  let complete;
  const controller = connectSessionHoverPreview({ root, tooltip, ownership,
    loadConversation: () => new Promise((resolve) => { complete = resolve; }),
    setTimer: (callback) => { callback(); return 1; }, clearTimer() {}, viewport: () => ({ width: 800, height: 600 }) });
  const target = node({ dataset: { sessionPreview: 'true', sessionId: 'a', projectName: 'Project' } });
  root.dispatch('pointerover', { target });
  assert.equal(tooltip.hidden, false);
  let helpClosed = false;
  ownership.claim('help', () => { helpClosed = true; });
  assert.equal(tooltip.hidden, true);
  complete({ schema_version: 1, artifact_type: 'conversation', entries: [] });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(tooltip.textContent, '');
  controller.dispose();
  assert.equal(helpClosed, false);
});

test('キーボード等によるクリックでもセッションプレビューを閉じる', () => {
  const { root, tooltip, controller } = fixture(async () => ({ schema_version: 1, artifact_type: 'conversation', entries: [] }));
  const target = node({ dataset: { sessionPreview: 'true', sessionId: 'a', projectName: 'Project' } });
  root.dispatch('pointerover', { target });
  assert.equal(tooltip.hidden, false);
  root.dispatch('click', { target });
  assert.equal(tooltip.hidden, true);
  controller.dispose();
});
