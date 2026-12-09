import test from 'node:test';
import assert from 'node:assert/strict';
import { createPdfTextExtractor } from '../../src/platform/pdf-text-extractor.js';
import { makeSyntheticPdf } from '../fixtures/synthetic-pdf.js';

test('extracts ordered PDF page text with page provenance and content hash', async () => {
  const extract = createPdfTextExtractor();
  const result = await extract(makeSyntheticPdf(['checkpoint recovery', 'verified restoration']), { maximumExpandedBytes: 16_384 });
  assert.deepEqual(result.source_pages, [1, 2]);
  assert.match(result.content, /## PDFページ 1\ncheckpoint recovery/u);
  assert.match(result.content, /## PDFページ 2\nverified restoration/u);
  assert.match(result.content_sha256, /^[a-f0-9]{64}$/u);
});

test('rejects invalid headers, scanned PDFs without extractable text, and invalid extraction limits', async () => {
  const extract = createPdfTextExtractor();
  await assert.rejects(extract(Buffer.from('not a PDF document'), { maximumExpandedBytes: 16_384 }), /PDF header/i);
  await assert.rejects(extract(makeSyntheticPdf(['']), { maximumExpandedBytes: 16_384 }), /no extractable text/i);
  await assert.rejects(extract(makeSyntheticPdf(['text']), { maximumExpandedBytes: 512 }), /limit/i);
  let loaderCalled = false;
  const rejectLargeSource = createPdfTextExtractor({ getDocument() { loaderCalled = true; throw new Error('must not parse oversized source'); } });
  await assert.rejects(rejectLargeSource(Buffer.alloc(4_194_305, 0x25), { maximumExpandedBytes: 1024 }), { code: 'PDF_SOURCE_LIMIT' });
  assert.equal(loaderCalled, false);
});

test('rejects invalid page collections and expansion overflow before returning partial text', async () => {
  let destroyed = false;
  const extract = createPdfTextExtractor({ getDocument: () => ({
    promise: Promise.resolve({ numPages: 513, async destroy() { destroyed = true; }, async getPage() { throw new Error('must not read'); } }),
    async destroy() { destroyed = true; },
  }) });
  await assert.rejects(extract(Buffer.from('%PDF-1.4 synthetic'), { maximumExpandedBytes: 1024 }), /page count/i);
  assert.equal(destroyed, true);

  const overBudget = createPdfTextExtractor({ getDocument: () => ({
    promise: Promise.resolve({ numPages: 1,
      async getPage() { return { async getTextContent() { return { items: [{ str: 'x'.repeat(2048), hasEOL: false }] }; } }; },
      async destroy() { destroyed = true; },
    }),
    async destroy() { destroyed = true; },
  }) });
  await assert.rejects(overBudget(Buffer.from('%PDF-1.4 synthetic'), { maximumExpandedBytes: 1024 }), /exceeds its configured byte limit/i);
  assert.equal(destroyed, true);
});
