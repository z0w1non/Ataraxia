import { createHash } from 'node:crypto';
import { convertOpenWebUiKnowledgeTextFiles, convertOpenWebUiKnowledgeZipBytes, convertOpenWebUiKnowledgePdfBytes,
  convertSillyTavernJsonToKnowledgeNotes, convertSillyTavernCharacterCardPngToKnowledgeNotes } from '../domain/knowledge-note-import.js';
import { validateKnowledgeNoteCatalog } from '../domain/knowledge-notes.js';

function invalid(message, code = 'KNOWLEDGE_IMPORT_INVALID') { return Object.assign(new TypeError(message), { code }); }
function fingerprint(catalog) { return createHash('sha256').update(JSON.stringify(catalog), 'utf8').digest('hex'); }

export function createKnowledgeNoteImportApplication({ getCatalog, saveCatalog, readSourceFiles, extractPdfText } = {}) {
  if (typeof getCatalog !== 'function' || typeof saveCatalog !== 'function' || typeof readSourceFiles !== 'function') {
    throw new TypeError('Knowledge note import ports are incomplete.');
  }

  async function prepareImport({ projectName } = {}) {
    if (typeof projectName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(projectName)) {
      throw invalid('Knowledge note import requires a valid project.', 'PROJECT_NAME_INVALID');
    }
    const [currentValue, files] = await Promise.all([getCatalog(projectName), readSourceFiles(projectName)]);
    if (files === null) return { status: 'cancelled' };
    const current = validateKnowledgeNoteCatalog(currentValue);
    let converted;
    if (Array.isArray(files)) converted = convertOpenWebUiKnowledgeTextFiles(files);
    else if (files && typeof files === 'object' && files.archiveBytes instanceof Uint8Array) {
      converted = convertOpenWebUiKnowledgeZipBytes(files.archiveBytes);
    } else if (files && typeof files === 'object' && typeof files.worldInfoJsonText === 'string') {
      converted = convertSillyTavernJsonToKnowledgeNotes(files.worldInfoJsonText, files.worldInfoName);
    } else if (files && typeof files === 'object' && files.cardPngBytes instanceof Uint8Array) {
      converted = convertSillyTavernCharacterCardPngToKnowledgeNotes(files.cardPngBytes);
    } else if (files && typeof files === 'object' && files.pdfBytes instanceof Uint8Array) {
      if (typeof extractPdfText !== 'function') throw invalid('Knowledge PDF import requires a PDF text extraction port.', 'KNOWLEDGE_IMPORT_PDF_READER_REQUIRED');
      const extracted = await extractPdfText(files.pdfBytes, { maximumExpandedBytes: 16_384 });
      converted = convertOpenWebUiKnowledgePdfBytes(files.pdfBytes, files.pdfName, extracted);
    } else throw invalid('Knowledge note source selection is invalid.', 'KNOWLEDGE_IMPORT_INVALID');
    const ids = new Set(current.notes.map((note) => note.id.toLocaleLowerCase('en-US')));
    for (const note of converted.notes) {
      if (ids.has(note.id.toLocaleLowerCase('en-US'))) throw invalid('Knowledge note is already imported.', 'KNOWLEDGE_NOTE_DUPLICATE_ID');
      ids.add(note.id.toLocaleLowerCase('en-US'));
    }
    const candidate = validateKnowledgeNoteCatalog({ ...current, notes: [...current.notes, ...converted.notes] });
    return { status: 'preview', source_format: converted.source_format, ignored_entries: [...(converted.ignored_entries ?? [])], catalog: candidate,
      imported_notes: converted.notes, ...(converted.source_pages ? { source_pages: [...converted.source_pages] } : {}), fingerprint: fingerprint(current) };
  }

  async function prepareEdit({ projectName } = {}) {
    if (typeof projectName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(projectName)) {
      throw invalid('Knowledge note editing requires a valid project.', 'PROJECT_NAME_INVALID');
    }
    const catalog = validateKnowledgeNoteCatalog(await getCatalog(projectName));
    return { status: 'edit', catalog, fingerprint: fingerprint(catalog) };
  }

  async function saveReviewed({ projectName, fingerprint: expected, catalog } = {}) {
    const current = validateKnowledgeNoteCatalog(await getCatalog(projectName));
    if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/u.test(expected) || fingerprint(current) !== expected) {
      throw invalid('Knowledge note catalog changed after review.', 'KNOWLEDGE_CATALOG_STALE');
    }
    const reviewed = validateKnowledgeNoteCatalog(catalog);
    const oldIds = new Set(current.notes.map((note) => note.id.toLocaleLowerCase('en-US')));
    const newIds = new Set(reviewed.notes.map((note) => note.id.toLocaleLowerCase('en-US')));
    if ([...oldIds].some((id) => !newIds.has(id))) throw invalid('Review cannot remove existing knowledge notes.', 'KNOWLEDGE_IMPORT_EXISTING_REMOVED');
    const saved = validateKnowledgeNoteCatalog(await saveCatalog(projectName, reviewed));
    return { status: 'saved', added_count: saved.notes.length - current.notes.length, catalog: saved };
  }

  return Object.freeze({ prepareImport, prepareEdit, saveReviewed, async importWithReview({ projectName, review } = {}) {
    if (typeof review !== 'function') throw invalid('Knowledge note review port is required.');
    const preview = await prepareImport({ projectName });
    if (preview.status !== 'preview') return preview;
    const reviewed = await review(structuredClone(preview));
    if (reviewed === null || reviewed === undefined) return { status: 'cancelled' };
    return saveReviewed({ projectName, fingerprint: preview.fingerprint, catalog: reviewed });
  } });
}
