import test from 'node:test';
import assert from 'node:assert/strict';
import { createEpubTextExtractor } from '../../src/platform/epub-text-extractor.js';
import { makeSyntheticEpub, makeSyntheticZip } from '../fixtures/synthetic-epub.js';

test('extracts XHTML reading order and safe nested text with source member provenance', async () => {
  const epub = makeSyntheticEpub({ chapters: {
    'OPS/first.xhtml': '<h1>Recovery</h1><p>Verify the <em>journal</em> &amp; restore files.</p>',
    'OPS/second.xhtml': '<h2>Restart</h2><p>Confirm the saved state.</p>',
  } });
  const result = await createEpubTextExtractor()(epub, { maximumExpandedBytes: 16_384 });
  assert.deepEqual(result.source_members, ['OPS/first.xhtml', 'OPS/second.xhtml']);
  assert.match(result.content, /## OPS\/first\.xhtml\nRecovery\nVerify the journal & restore files\./u);
  assert.ok(result.content.indexOf('OPS/first.xhtml') < result.content.indexOf('OPS/second.xhtml'));
  assert.match(result.content_sha256, /^[a-f0-9]{64}$/u);
});

test('rejects external entity declarations, unsafe archive paths, duplicate entries, and broken reading order', async () => {
  const extract = createEpubTextExtractor();
  const withDtd = makeSyntheticEpub({ chapters: {
    'OPS/chapter.xhtml': '<!DOCTYPE html [<!ENTITY x SYSTEM "file:///secret">]><p>&x;</p>',
  } });
  await assert.rejects(extract(withDtd, { maximumExpandedBytes: 16_384 }), /DTD|entity|external/i);

  const invalidReadingOrder = makeSyntheticEpub({ invalidSpineReference: true });
  await assert.rejects(extract(invalidReadingOrder, { maximumExpandedBytes: 16_384 }), { code: 'EPUB_SPINE_INVALID' });
  const unsafeArchive = makeSyntheticZip([['../escape.txt', 'x'], ['META-INF/container.xml', '<container/>']]);
  await assert.rejects(extract(unsafeArchive, { maximumExpandedBytes: 16_384 }), { code: 'EPUB_PATH_INVALID' });
  const duplicateArchive = makeSyntheticZip([['duplicate.xml', 'first'], ['duplicate.xml', 'second']]);
  await assert.rejects(extract(duplicateArchive, { maximumExpandedBytes: 16_384 }), /malformed|duplicate/i);
});

test('enforces compressed-source and expanded-byte limits before returning partial content', async () => {
  const extract = createEpubTextExtractor();
  await assert.rejects(extract(Buffer.from('not zip'), { maximumExpandedBytes: 1024 }), /EPUB ZIP/i);
  await assert.rejects(extract(makeSyntheticEpub(), { maximumExpandedBytes: 512 }), /expanded|limit/i);
  await assert.rejects(extract(Buffer.alloc(4_194_305), { maximumExpandedBytes: 16_384 }), /EPUB source/i);
});
