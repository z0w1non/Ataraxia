const sha256Pattern = /^[a-f0-9]{64}$/u;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;
const candidateIdPattern = /^[a-f0-9]{32}$/u;
const defaultMaximumBytes = 1_048_576;
const previewableExtensions = new Set([
  '.bat', '.c', '.cc', '.cmd', '.config', '.cs', '.css', '.csv', '.go', '.h', '.hpp', '.html', '.ini', '.java',
  '.js', '.json', '.jsonl', '.jsx', '.log', '.md', '.mjs', '.ps1', '.psd1', '.psm1', '.py', '.rst', '.rs',
  '.sh', '.sql', '.svg', '.toml', '.ts', '.tsx', '.txt', '.xml', '.xaml', '.yaml', '.yml',
]);

function invalid(message, code = 'WORKSPACE_ARTIFACT_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

function safeRelativePath(value) {
  return typeof value === 'string' && value.length > 0 && !value.includes('\\') && !value.includes(':')
    && !value.startsWith('/') && !/[\u0000-\u001f\u007f]/u.test(value)
    && !value.endsWith('/') && value.split('/').every((segment) => segment && segment !== '.' && segment !== '..');
}

function fileKey(value) { return value.normalize('NFC').toLowerCase(); }

function validateSnapshot(snapshot, stage, pathApi) {
  const manifest = snapshot?.manifest;
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)
      || manifest.snapshot_stage !== stage || typeof manifest.session_id !== 'string'
      || !sessionIdPattern.test(manifest.session_id) || !Number.isSafeInteger(manifest.query_entry_index)
      || manifest.query_entry_index < 0 || typeof manifest.query_sha256 !== 'string'
      || !sha256Pattern.test(manifest.query_sha256) || !Array.isArray(manifest.workspace_files)
      || !Array.isArray(snapshot.workspace_files)) {
    throw invalid(`A valid ${stage} snapshot is required.`, 'WORKSPACE_ARTIFACT_SNAPSHOT_INVALID');
  }
  const manifestFiles = new Map();
  for (const file of manifest.workspace_files) {
    if (!file || typeof file !== 'object' || Array.isArray(file) || !safeRelativePath(file.path)
        || typeof file.sha256 !== 'string' || !sha256Pattern.test(file.sha256)
        || !Number.isSafeInteger(file.byte_length) || file.byte_length < 0) {
      throw invalid('Snapshot manifest contains an unsafe path or invalid file metadata.');
    }
    const key = fileKey(file.path);
    if (manifestFiles.has(key)) throw invalid('Snapshot manifest contains duplicate case-insensitive paths.');
    manifestFiles.set(key, { path: file.path, sha256: file.sha256, byte_length: file.byte_length });
  }
  const sources = new Map();
  for (const file of snapshot.workspace_files) {
    if (!file || typeof file !== 'object' || Array.isArray(file) || !safeRelativePath(file.relative_path)
        || typeof file.sha256 !== 'string' || !sha256Pattern.test(file.sha256)
        || !Number.isSafeInteger(file.byte_length) || file.byte_length < 0
        || typeof file.source_path !== 'string' || !file.source_path) {
      throw invalid('Snapshot contains an invalid workspace file source.');
    }
    const key = fileKey(file.relative_path);
    const manifestFile = manifestFiles.get(key);
    const sourceName = pathApi.basename(file.source_path);
    if (!manifestFile || manifestFile.path !== file.relative_path || manifestFile.sha256 !== file.sha256
        || manifestFile.byte_length !== file.byte_length || sourceName !== `${file.sha256}.blob`) {
      throw invalid('Snapshot workspace file source does not match its manifest.');
    }
    if (sources.has(key)) throw invalid('Snapshot contains duplicate workspace file sources.');
    sources.set(key, { relative_path: file.relative_path, sha256: file.sha256,
      byte_length: file.byte_length, source_path: file.source_path });
  }
  if (sources.size !== manifestFiles.size) throw invalid('Snapshot is missing a verified workspace file source.');
  return { manifest, files: manifestFiles, sources };
}

export function buildWorkspaceArtifactPreviewItems(baseSnapshot, completedSnapshot, { maximumBytes = defaultMaximumBytes, pathApi } = {}) {
  if (typeof pathApi?.basename !== 'function') throw new TypeError('Workspace artifact preview requires a platform path adapter.');
  if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 0 || maximumBytes > defaultMaximumBytes) {
    throw new RangeError('Workspace artifact preview byte limit is invalid.');
  }
  const base = validateSnapshot(baseSnapshot, 'base', pathApi);
  const completed = validateSnapshot(completedSnapshot, 'completed', pathApi);
  if (base.manifest.session_id !== completed.manifest.session_id
      || base.manifest.query_entry_index !== completed.manifest.query_entry_index
      || base.manifest.query_sha256 !== completed.manifest.query_sha256) {
    throw invalid('Base and completed snapshots must match the same request.', 'WORKSPACE_ARTIFACT_SNAPSHOT_MISMATCH');
  }
  if (typeof completed.manifest.response_candidate_id !== 'string'
      || !candidateIdPattern.test(completed.manifest.response_candidate_id)) {
    throw invalid('A completed snapshot must identify its response candidate.', 'WORKSPACE_ARTIFACT_CANDIDATE_INVALID');
  }
  const items = [];
  for (const [key, file] of completed.files) {
    const previous = base.files.get(key);
    if (previous && previous.sha256 === file.sha256 && previous.byte_length === file.byte_length) continue;
    const basename = file.path.slice(file.path.lastIndexOf('/') + 1);
    const dot = basename.lastIndexOf('.');
    const suffix = dot > 0 ? basename.slice(dot).toLowerCase() : '';
    const supported = previewableExtensions.has(suffix);
    const withinLimit = file.byte_length <= maximumBytes;
    items.push({ relative_path: file.path, sha256: file.sha256, byte_length: file.byte_length,
      previewable: supported && withinLimit,
      unavailable_reason: !supported ? 'unsupported_format' : !withinLimit ? 'too_large' : '' });
  }
  return items.sort((left, right) => {
    const leftKey = fileKey(left.relative_path); const rightKey = fileKey(right.relative_path);
    return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
  });
}

export function decodeWorkspaceArtifactPreviewContent(artifact, bytes, hashBytes) {
  if (!artifact || artifact.previewable !== true || !sha256Pattern.test(artifact.sha256 ?? '')
      || !Number.isSafeInteger(artifact.byte_length) || artifact.byte_length < 0
      || artifact.byte_length > defaultMaximumBytes || !(bytes instanceof Uint8Array)) {
    throw invalid('Workspace artifact is not eligible for read-only preview.', 'WORKSPACE_ARTIFACT_NOT_PREVIEWABLE');
  }
  if (typeof hashBytes !== 'function') throw new TypeError('Workspace artifact preview requires a SHA-256 byte port.');
  if (bytes.byteLength !== artifact.byte_length) throw invalid('Workspace artifact bytes do not match the verified length.');
  if (hashBytes(bytes) !== artifact.sha256) {
    throw invalid('Workspace artifact bytes do not match the verified hash.');
  }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw invalid('Workspace artifact is not valid UTF-8 text.'); }
  if (text.startsWith('\uFEFF')) text = text.slice(1);
  if ([...text].some((character) => /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(character))) {
    throw invalid('Workspace artifact contains binary control characters.');
  }
  return text;
}
