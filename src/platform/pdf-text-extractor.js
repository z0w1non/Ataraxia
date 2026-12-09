import { createHash } from 'node:crypto';

const header = new TextEncoder().encode('%PDF-');
const pdfError = (code, message) => Object.assign(new TypeError(message), { code });

function validateSource(bytes, maximumExpandedBytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 8 || bytes.byteLength > 4_194_304) {
    throw pdfError('PDF_SOURCE_LIMIT', 'PDF source must be between 8 bytes and 4 MiB.');
  }
  if (!Number.isSafeInteger(maximumExpandedBytes) || maximumExpandedBytes < 1024 || maximumExpandedBytes > 16_777_216) {
    throw pdfError('PDF_TEXT_LIMIT', 'PDF extracted text limit must be between 1 KiB and 16 MiB.');
  }
  for (let index = 0; index < header.length; index += 1) {
    if (bytes[index] !== header[index]) throw pdfError('PDF_HEADER_INVALID', 'Selected document does not have a valid PDF header.');
  }
}

function extractPageText(textContent) {
  if (!textContent || !Array.isArray(textContent.items)) throw pdfError('PDF_PAGE_INVALID', 'PDF parser returned invalid page text.');
  let text = '';
  for (const item of textContent.items) {
    if (!item || typeof item.str !== 'string') continue;
    text += item.str;
    text += item.hasEOL ? '\n' : ' ';
  }
  return text.replace(/[\t \u00a0]+/gu, ' ').replace(/ *\n */gu, '\n').trim();
}

export function createPdfTextExtractor({ getDocument } = {}) {
  if (getDocument !== undefined && typeof getDocument !== 'function') throw new TypeError('PDF text extractor requires a PDF document loader.');
  return async function extractPdfText(bytes, { maximumExpandedBytes } = {}) {
    validateSource(bytes, maximumExpandedBytes);
    const loader = getDocument ?? (await import('pdfjs-dist/legacy/build/pdf.mjs')).getDocument;
    const loadingTask = loader({
      data: Uint8Array.from(bytes),
      disableFontFace: true,
      isEvalSupported: false,
      useSystemFonts: false,
      maxImageSize: 0,
      stopAtErrors: true,
      verbosity: 0,
    });
    let document;
    try {
      document = await loadingTask.promise;
      if (!Number.isSafeInteger(document?.numPages) || document.numPages < 1 || document.numPages > 512) {
        throw pdfError('PDF_PAGE_COUNT_INVALID', 'PDF page count is outside the supported range of 1 to 512.');
      }
      const sections = [];
      const sourcePages = [];
      let totalBytes = 0;
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const text = extractPageText(await page.getTextContent({ includeMarkedContent: false }));
        if (!text) continue;
        const section = `## PDFページ ${pageNumber}\n${text}`;
        totalBytes += new TextEncoder().encode(section).byteLength + (sections.length ? 2 : 0);
        if (totalBytes > maximumExpandedBytes) {
          throw pdfError('PDF_TEXT_LIMIT', 'Extracted PDF text exceeds its configured byte limit.');
        }
        sections.push(section);
        sourcePages.push(pageNumber);
      }
      if (!sections.length) throw pdfError('PDF_TEXT_EMPTY', 'PDF has no extractable text; scanned PDFs and OCR are not supported.');
      const content = sections.join('\n\n');
      return {
        content,
        content_sha256: createHash('sha256').update(content, 'utf8').digest('hex'),
        source_pages: sourcePages,
      };
    } catch (error) {
      if (typeof error?.code === 'string' && error.code.startsWith('PDF_')) throw error;
      throw pdfError('PDF_PARSE_FAILED', 'PDF is malformed, encrypted, or unsupported.');
    } finally {
      try { await document?.destroy?.(); }
      finally { await loadingTask.destroy?.(); }
    }
  };
}
