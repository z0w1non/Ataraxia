import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { utf8ByteLength } from '../../src/domain/utf8-byte-length.js';

const byteLengthModules = [
  'agent-profile.js', 'conversation-import.js', 'mcp-oauth-token.js', 'mcp-server.js', 'personal-memory.js',
  'prompt-components.js', 'prompt-inspection.js', 'prompt-macros.js', 'prompt-versions.js',
  'response-refinement-templates.js',
];
const binaryModules = ['knowledge-note-import.js', 'media-attachments.js'];

test('UTF-8 byte length uses Web Encoding semantics for ASCII, multibyte, and malformed surrogate text', () => {
  assert.equal(utf8ByteLength('ascii'), 5);
  assert.equal(utf8ByteLength('日本語'), 9);
  assert.equal(utf8ByteLength('🙂'), 4);
  assert.equal(utf8ByteLength('\uD800'), 3);
  assert.throws(() => utf8ByteLength(null), /string/);
});

test('Domain text-size rules do not depend on Node Buffer', async () => {
  for (const file of byteLengthModules) {
    const source = await readFile(new URL(`../../src/domain/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\bBuffer\b/u, `${file} must use the shared Web UTF-8 byte counter`);
    assert.match(source, /utf8ByteLength\(/u, `${file} must enforce its byte limit with the shared UTF-8 counter`);
  }
  const knowledgeSource = await readFile(new URL('../../src/domain/knowledge-note-import.js', import.meta.url), 'utf8');
  assert.doesNotMatch(knowledgeSource, /Buffer\.byteLength/u, 'knowledge-note-import.js must use the shared Web UTF-8 byte counter');
  assert.match(knowledgeSource, /utf8ByteLength\(/u);
  for (const file of binaryModules) {
    const source = await readFile(new URL(`../../src/domain/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\bBuffer\b/u, `${file} must use Web binary APIs`);
  }
});
