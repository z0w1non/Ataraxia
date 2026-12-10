import { buildKnowledgeNoteScanText, findKnowledgeNotes, validateKnowledgeNoteCatalog } from '../domain/knowledge-notes.js';

function invalid(message) { return Object.assign(new TypeError(message), { code: 'KNOWLEDGE_EVIDENCE_INVALID' }); }
const utf8Bytes = (value) => new TextEncoder().encode(value).byteLength;

function validateStoredEvidence(value) {
  if (!Array.isArray(value) || value.length > 8) throw invalid('Stored knowledge evidence has an invalid shape.');
  const seen = new Set();
  let bytes = 0;
  const evidence = value.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)
        || ['id', 'title', 'content', 'source'].some((key) => typeof entry[key] !== 'string')
        || !Array.isArray(entry.matched_keywords) || entry.matched_keywords.length < 1 || entry.matched_keywords.length > 32
        || !Number.isSafeInteger(entry.activation_depth ?? 0) || (entry.activation_depth ?? 0) < 0 || (entry.activation_depth ?? 0) > 3
        || !Array.isArray(entry.triggered_by_note_ids ?? []) || (entry.triggered_by_note_ids ?? []).length > 64) {
      throw invalid('Stored knowledge evidence has an invalid shape.');
    }
    if (seen.has(entry.id.toLocaleLowerCase('en-US'))) throw invalid('Stored knowledge evidence contains duplicate IDs.');
    seen.add(entry.id.toLocaleLowerCase('en-US'));
    for (const keyword of entry.matched_keywords) if (typeof keyword !== 'string' || !keyword.trim() || keyword.length > 128) {
      throw invalid('Stored knowledge evidence has invalid match reasons.');
    }
    const normalized = { id: entry.id, title: entry.title, content: entry.content, source: entry.source,
      matched_keywords: [...entry.matched_keywords], activation_depth: entry.activation_depth ?? 0,
      triggered_by_note_ids: [...(entry.triggered_by_note_ids ?? [])] };
    bytes += utf8Bytes(JSON.stringify(normalized));
    if (bytes > 32_768) throw invalid('Stored knowledge evidence exceeds 32 KiB.');
    return normalized;
  });
  return evidence;
}

export function createKnowledgeNoteRetrievalApplication({ getCatalog, getConversation, getSessionMetadata,
  saveEvidence, hashText, testRegex } = {}) {
  if (typeof getCatalog !== 'function' || typeof getConversation !== 'function'
      || typeof getSessionMetadata !== 'function' || typeof saveEvidence !== 'function'
      || typeof hashText !== 'function' || (testRegex !== undefined && typeof testRegex !== 'function')) {
    throw new TypeError('Knowledge note retrieval requires catalog, conversation, session metadata, persistence, and hash ports.');
  }

  async function getEvidenceForRole({ projectName, sessionId, request } = {}) {
    if (typeof projectName !== 'string' || !projectName.trim() || typeof sessionId !== 'string' || !sessionId.trim()
        || typeof request !== 'string' || !request.trim() || request.length > 1_048_576) {
      throw Object.assign(new TypeError('Knowledge note retrieval requires a project, session, and bounded request.'), { code: 'KNOWLEDGE_QUERY_INVALID' });
    }
    const [rawCatalog, conversation, metadata] = await Promise.all([
      getCatalog(projectName), getConversation(projectName, sessionId), getSessionMetadata(projectName, sessionId),
    ]);
    const catalog = validateKnowledgeNoteCatalog(rawCatalog);
    const defaultScan = buildKnowledgeNoteScanText(catalog, conversation, request, { replaceLatest: true });
    const noteScans = catalog.notes.filter((note) => note.scan_depth !== null).map((note) => ({
      id: note.id, scan_depth: note.scan_depth,
      query: buildKnowledgeNoteScanText(catalog, conversation, request, { replaceLatest: true, scanDepth: note.scan_depth }),
    }));
    const noteQueries = Object.fromEntries(noteScans.map(({ id, query }) => [id, query]));
    const triggerContext = JSON.stringify({ default_scan: defaultScan, note_scans: noteScans,
      catalog_sha256: hashText(JSON.stringify(catalog)) });
    const queryHash = hashText(`${request}\0${triggerContext}`);
    if (metadata?.knowledge_evidence_query_sha256 === queryHash) {
      try { return validateStoredEvidence(metadata.knowledge_evidence_snapshot); }
      catch { /* Invalid cached evidence is recomputed from the current catalog and conversation. */ }
    }
    const evidence = validateStoredEvidence(findKnowledgeNotes(catalog, defaultScan, { noteQueries, testRegex }));
    await saveEvidence(projectName, sessionId, { knowledge_evidence_query_sha256: queryHash,
      knowledge_evidence_snapshot: structuredClone(evidence) });
    return evidence;
  }

  return Object.freeze({ getEvidenceForRole });
}
