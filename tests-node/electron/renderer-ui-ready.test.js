import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForRendererUiReady, markRendererUiReady } from '../../src/electron/renderer-ui-ready.js';

test('画面準備は初期化通知を待ち、通知済みなら直ちに完了する', async () => {
  const target = new EventTarget();
  const waiting = waitForRendererUiReady({ target, timeoutMs: 1000 });
  markRendererUiReady(target);
  await waiting;
  await waitForRendererUiReady({ target, timeoutMs: 1000 });
});

test('画面初期化が完了しない場合は期限で失敗する', async () => {
  await assert.rejects(waitForRendererUiReady({ target: new EventTarget(), timeoutMs: 5 }), /期限/u);
});
