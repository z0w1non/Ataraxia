import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectStreamingJson } from '../../src/domain/streaming-json.js';

const schema = { type: 'object', required: ['response_text'], additionalProperties: false,
  properties: { response_text: { type: 'string', minLength: 1 } } };

test('unfinished JSON previews decoded text without committing it', () => {
  assert.equal(inspectStreamingJson('{"response_text":"a\\n\\u65e5', schema).preview, 'a\n日');
  assert.equal(inspectStreamingJson('{"response_text":"a\\u65', schema).preview, 'a');
  assert.equal(inspectStreamingJson('{"response_text":"a"}', schema).complete, true);
});

test('irreversible syntax and schema violations fail before the stream ends', () => {
  for (const input of ['[', '{"other":', '{"response_text":42', '{"response_text":"\\q', '{}', '{"response_text":"x",}']) {
    assert.throws(() => inspectStreamingJson(input, schema), { code: 'STREAM_JSON_INVALID' }, input);
  }
});
