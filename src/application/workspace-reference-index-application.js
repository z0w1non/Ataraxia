import { buildWorkspaceReferenceChunks, getWorkspaceReferenceTerms, isSafeWorkspaceReferencePath } from '../domain/workspace-reference-retrieval.js';

const version = 1;
const sha256 = /^[a-f0-9]{64}$/u;
const projectId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;

function restoreChunks(entry, file, maximumChunkCharacters, hashText) {
  if (!Array.isArray(entry?.chunks) || entry.chunks.length > 65_536
      || entry.checksum !== hashText(JSON.stringify(entry.chunks))) return null;
  const lines = file.content.split(/\r?\n/u);
  const restored = [];
  for (const chunk of entry.chunks) {
    if (!chunk || !Number.isSafeInteger(chunk.line_start) || !Number.isSafeInteger(chunk.line_end)
        || chunk.line_start < 1 || chunk.line_end < chunk.line_start || chunk.line_end > lines.length
        || typeof chunk.content !== 'string' || !chunk.content.length || chunk.content.length > maximumChunkCharacters
        || !lines.slice(chunk.line_start - 1, chunk.line_end).join('\n').includes(chunk.content)
        || chunk.content_sha256 !== hashText(chunk.content)
        || (chunk.source_pages !== undefined && (!Array.isArray(chunk.source_pages)
          || chunk.source_pages.some((page) => !file.source_pages?.includes(page))))
        || (chunk.source_members !== undefined && (!Array.isArray(chunk.source_members)
          || chunk.source_members.some((member) => !file.source_members?.includes(member))))) return null;
    restored.push({ path: file.path, line_start: chunk.line_start, line_end: chunk.line_end,
      source_sha256: file.sha256, content_sha256: chunk.content_sha256, content: chunk.content,
      already_in_workspace_snapshot: file.already_in_workspace_snapshot === true,
      ...(chunk.source_pages ? { source_pages: [...chunk.source_pages] } : {}),
      ...(chunk.source_members ? { source_members: [...chunk.source_members] } : {}),
      terms: getWorkspaceReferenceTerms(`${file.path}\n${chunk.content}`) });
  }
  return restored;
}

function storedChunk(chunk) {
  return { line_start: chunk.line_start, line_end: chunk.line_end, content_sha256: chunk.content_sha256,
    content: chunk.content, ...(chunk.source_pages ? { source_pages: chunk.source_pages } : {}),
    ...(chunk.source_members ? { source_members: chunk.source_members } : {}) };
}

function eligibleFiles(files) {
  const seen = new Set();
  return files.filter((file) => {
    if (!file || file.content_available !== true || !isSafeWorkspaceReferencePath(file.path)
        || !sha256.test(file.sha256 ?? '') || typeof file.content !== 'string' || file.content.includes('\0')) return false;
    const key = file.path.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function createWorkspaceReferenceIndexApplication({ store, hashText, onBuild = () => {} } = {}) {
  if (typeof store?.read !== 'function' || typeof store?.write !== 'function' || typeof hashText !== 'function') {
    throw new TypeError('Workspace reference indexing requires storage and hashing ports.');
  }
  const pending = new Map();
  const signatureOf = (file) => hashText(JSON.stringify([file.sha256, hashText(file.content),
    file.source_pages ?? null, file.source_members ?? null]));
  async function update({ projectName, sessionId, workspaceId, files, maximumChunkCharacters }, force, signal) {
    signal?.throwIfAborted();
    const key = { projectName, sessionId };
    const previous = await store.read(key);
    signal?.throwIfAborted();
    const compatible = previous?.version === version && previous.workspace_id === workspaceId
      && previous.maximum_chunk_characters === maximumChunkCharacters && Array.isArray(previous.files);
    const oldFiles = new Map(compatible ? previous.files.map((entry) => [entry?.path, entry]) : []);
    const entries = [];
    const chunks = [];
    for (const file of eligibleFiles(files)) {
      const signature = signatureOf(file);
      const cached = oldFiles.get(file.path);
      let restored = !force && cached?.signature === signature ? restoreChunks(cached, file, maximumChunkCharacters, hashText) : null;
      if (!restored) {
        onBuild(file.path);
        restored = buildWorkspaceReferenceChunks([file], maximumChunkCharacters, hashText);
      }
      const stored = restored.map(storedChunk);
      entries.push({ path: file.path, signature, chunks: stored, checksum: hashText(JSON.stringify(stored)) });
      chunks.push(...restored);
    }
    const next = { version, workspace_id: workspaceId, maximum_chunk_characters: maximumChunkCharacters, files: entries };
    signal?.throwIfAborted();
    if (force || !compatible || JSON.stringify(previous) !== JSON.stringify(next)) await store.write(key, next, { signal });
    signal?.throwIfAborted();
    return chunks;
  }
  function validate(request) {
    const { projectName, sessionId, workspaceId, files, maximumChunkCharacters } = request;
    if (typeof projectName !== 'string' || !projectId.test(projectName)
        || typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)
        || typeof workspaceId !== 'string' || !sha256.test(workspaceId)
        || !Array.isArray(files) || files.length > 4096 || !Number.isSafeInteger(maximumChunkCharacters)
        || maximumChunkCharacters < 128 || maximumChunkCharacters > 8192) {
      throw new TypeError('Workspace reference index identity or limits are invalid.');
    }
  }
  async function enqueue(request = {}, force = false, signal) {
    validate(request);
    const { projectName, sessionId } = request;
    const key = JSON.stringify([projectName.toLowerCase(), sessionId]);
    const prior = pending.get(key) ?? Promise.resolve();
    const current = prior.catch(() => {}).then(() => update(request, force, signal));
    pending.set(key, current);
    try { return await current; }
    finally { if (pending.get(key) === current) pending.delete(key); }
  }
  async function getStatus(request = {}) {
    validate(request);
    const { projectName, sessionId, workspaceId, files, maximumChunkCharacters } = request;
    const previous = await store.read({ projectName, sessionId });
    if (!previous) return { state: 'missing', files: 0, chunks: 0 };
    const eligible = eligibleFiles(files);
    const valid = previous.version === version && previous.workspace_id === workspaceId
      && previous.maximum_chunk_characters === maximumChunkCharacters && Array.isArray(previous.files)
      && previous.files.length === eligible.length && eligible.every((file, i) => {
        const entry = previous.files[i];
        return entry?.path === file.path && entry.signature === signatureOf(file)
          && restoreChunks(entry, file, maximumChunkCharacters, hashText) !== null;
      });
    return { state: valid ? 'ready' : 'stale', files: valid ? eligible.length : 0,
      chunks: valid ? previous.files.reduce((sum, file) => sum + file.chunks.length, 0) : 0 };
  }
  return Object.freeze({ getChunks: (request, { signal } = {}) => enqueue(request, false, signal),
    rebuild: (request, { signal } = {}) => enqueue(request, true, signal), getStatus });
}
