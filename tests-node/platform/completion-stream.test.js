import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompletionHttpAdapter } from '../../src/platform/completion-http-adapter.js';

const config = { api_server: 'http://localhost:5001', generate_path: '/v1/chat/completions' };
test('SSE chunks are decoded across byte boundaries and return a normal completion', async () => {
  const data = 'data: {"choices":[{"delta":{"content":"日"},"finish_reason":null}]}\n\n'
    + 'data: {"choices":[{"delta":{"content":"本"},"finish_reason":"stop"}]}\n\n'
    + 'data: [DONE]\n\n';
  const bytes = new TextEncoder().encode(data);
  const fetchImpl = async (_url, options) => {
    assert.equal(JSON.parse(options.body).stream, true);
    return new Response(new ReadableStream({ start(c) { for (const byte of bytes) c.enqueue(Uint8Array.of(byte)); c.close(); } }),
      { headers: { 'content-type': 'text/event-stream' } });
  };
  const seen = [];
  const response = await createCompletionHttpAdapter({ fetchImpl })(config, { stream: true }, { onText: text => seen.push(text) });
  assert.deepEqual(seen, ['日', '日本']);
  assert.equal(response.choices[0].message.content, '日本');
  assert.equal(response.choices[0].finish_reason, 'stop');
});

test('a rejected partial response cancels the stream immediately', async () => {
  let cancelled = false;
  const fetchImpl = async () => new Response(new ReadableStream({
    start(c) { c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"bad"}}]}\n\n')); },
    cancel() { cancelled = true; },
  }), { headers: { 'content-type': 'text/event-stream' } });
  await assert.rejects(createCompletionHttpAdapter({ fetchImpl })(config, { stream: true },
    { onText() { throw Object.assign(new Error('invalid'), { code: 'STREAM_JSON_INVALID' }); } }), { code: 'STREAM_JSON_INVALID' });
  assert.equal(cancelled, true);
});
