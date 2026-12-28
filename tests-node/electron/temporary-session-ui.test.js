import test from 'node:test';
import assert from 'node:assert/strict';
import { connectTemporarySessionView } from '../../src/electron/temporary-session-ui.js';

test('一時会話画面は共通入力を使い、停止と破棄で通常画面へ戻る', async () => {
  const element = () => ({ value: '', listeners: new Map(), addEventListener(name, fn) { this.listeners.set(name, fn); },
    removeEventListener(name) { this.listeners.delete(name); }, focus() {} });
  const [form, input, submit, stop, closeButton, regenerateButton] = Array.from({ length: 6 }, element);
  const events = [], rendered = [];
  const api = { open: async () => ({ id: 'temp', messages: { schema_version: 1, messages: [] } }),
    turn: async (_id, request, regenerate) => { events.push([request, regenerate]); return {
      status: 'complete', messages: { schema_version: 1, messages: [{ role: 'user', content: request }, { role: 'assistant', content: 'ok' }] } }; },
    close: async id => events.push(['close', id]), stop: async () => {} };
  const view = connectTemporarySessionView({ api, form, input, submit, stop, closeButton, regenerateButton,
    enter: () => events.push(['enter']), render: state => rendered.push(state), leave: () => events.push(['leave']), notify() {} });
  await view.open(); input.value = 'hello';
  form.listeners.get('submit')({ preventDefault() {}, stopImmediatePropagation() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(rendered.at(-1).length, 2);
  regenerateButton.listeners.get('click')(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events.slice(1, 3), [['hello', false], ['', true]]);
  await view.close(); assert.equal(view.active, false);
  assert.deepEqual(events.slice(-2), [['close', 'temp'], ['leave']]); view.dispose();
});

test('一時セッションは実行記録がある場合だけワークフロー詳細を表示する', async () => {
  const element = () => ({ value: '', listeners: new Map(), addEventListener(name, fn) { this.listeners.set(name, fn); },
    removeEventListener(name) { this.listeners.delete(name); }, focus() {} });
  const [form, input, submit, stop, closeButton, regenerateButton, detailsElement] = Array.from({ length: 7 }, element);
  let stages = [], enabled = true;
  const api = { open: async () => ({ id: 'temp', messages: { messages: [] } }),
    turn: async () => ({ status: 'complete', messages: { messages: [] } }),
    details: async () => ({ stages }), close: async () => {}, stop: async () => {} };
  const view = connectTemporarySessionView({ api, form, input, submit, stop, closeButton, regenerateButton, detailsElement,
    showWorkflowDetails: () => enabled, enter() {}, render() {}, leave() {}, notify() {} });
  const turn = async () => {
    input.value = 'request';
    form.listeners.get('submit')({ preventDefault() {}, stopImmediatePropagation() {} });
    await new Promise(resolve => setImmediate(resolve));
  };
  await view.open();
  assert.equal(detailsElement.hidden, true);
  assert.equal(regenerateButton.hidden, true);
  await turn();
  assert.equal(detailsElement.hidden, true);
  stages = [{ role: 'researcher', status: 'complete' }];
  await turn();
  assert.equal(detailsElement.hidden, false);
  enabled = false;
  await turn();
  assert.equal(detailsElement.hidden, true);
  await view.close();
  await view.open();
  assert.equal(detailsElement.hidden, true);
  view.dispose();
});
