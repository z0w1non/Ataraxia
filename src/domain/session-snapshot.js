const sha256Pattern = /^[a-f0-9]{64}$/;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const candidateIdPattern = /^[a-f0-9]{32}$/;
const maximumWorkspaceFiles = 10_000;
const maximumWorkspaceBytes = 536_870_912;
const maximumManifestBytes = 4_194_304;

export function matchesSessionTurnSnapshotReference(snapshot, manifestName, snapshotRevision) {
  return snapshot?.manifest_name === manifestName
    && snapshot.manifest?.snapshot_revision === snapshotRevision
    && typeof manifestName === 'string' && Number.isSafeInteger(snapshotRevision) && snapshotRevision > 0;
}

function invalid(message, code = 'SESSION_SNAPSHOT_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

function cloneJson(value, label, fallback) {
  if (value === undefined || value === null) return fallback;
  let serialized;
  try { serialized = JSON.stringify(value); } catch { throw invalid(`${label} must be JSON serializable.`); }
  if (typeof serialized !== 'string') throw invalid(`${label} must be JSON serializable.`);
  return JSON.parse(serialized);
}

function hashQuery(value, hashText) {
  if (typeof hashText !== 'function') throw invalid('Session snapshot requires a SHA-256 port.');
  const digest = hashText(value);
  if (typeof digest !== 'string' || !sha256Pattern.test(digest)) {
    throw invalid('Session snapshot SHA-256 port returned an invalid digest.');
  }
  return digest;
}

function requiredHash(value, label, optional = false) {
  if (optional && (value === null || value === undefined || value === '')) return null;
  if (typeof value !== 'string' || !sha256Pattern.test(value)) throw invalid(`${label} must be a lowercase SHA-256 digest.`);
  return value;
}

function normalizedComponents(value, label) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw invalid(`${label} must be an array.`);
  return cloneJson(value, label, []);
}

function validateWorkspaceFiles(value) {
  if (!Array.isArray(value)) throw invalid('Snapshot workspace files must be an array.');
  if (value.length > maximumWorkspaceFiles) throw new RangeError('Session snapshot exceeds the file limit.');
  const seen = new Set();
  let totalBytes = 0;
  const files = value.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw invalid('Snapshot workspace entry is invalid.');
    const relativePath = entry.relative_path;
    if (typeof relativePath !== 'string' || !relativePath || relativePath.includes('\\')
        || relativePath.startsWith('/') || /^[A-Za-z]:/.test(relativePath)
        || /[\u0000-\u001f\u007f]/.test(relativePath)
        || relativePath.split('/').some((segment) => !segment || segment === '.' || segment === '..')) {
      throw invalid('Snapshot workspace path is unsafe.', 'UNSAFE_SNAPSHOT_PATH');
    }
    const portableKey = relativePath.normalize('NFC').toLocaleLowerCase('en-US');
    if (seen.has(portableKey)) throw invalid('Snapshot workspace paths must be unique across case-insensitive filesystems.', 'SNAPSHOT_PATH_DUPLICATE');
    seen.add(portableKey);
    const sha256 = requiredHash(entry.sha256, 'Snapshot workspace hash');
    if (!Number.isSafeInteger(entry.byte_length) || entry.byte_length < 0) throw invalid('Snapshot workspace byte length is invalid.');
    totalBytes += entry.byte_length;
    if (!Number.isSafeInteger(totalBytes) || totalBytes > maximumWorkspaceBytes) throw new RangeError('Session snapshot exceeds the size limit.');
    return { path: relativePath, sha256, byte_length: entry.byte_length };
  });
  files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  return files;
}

function checkpointName(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 64 || value !== value.trim()
      || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(value) || /[. ]$/.test(value)) {
    throw invalid('Checkpoint name must be 1 to 64 letters, digits, spaces, dots, underscores, or hyphens and cannot end with a space or dot.');
  }
  return value;
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function createSessionTurnSnapshotManifest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw invalid('Snapshot input is invalid.');
  const {
    sessionId, stage, queryBody, queryEntryIndex, snapshotRevision, capturedAt,
    taskSha256, stateSha256, conversationSha256, sessionMetadata, projectMetadata,
    generationMetadata, responseCandidateId = '', responseText = '', roleText = '',
    workspaceFiles, checkpointName: requestedCheckpointName = '', hashText,
  } = input;
  if (typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) throw invalid('Session ID is invalid.');
  if (!['base', 'completed', 'checkpoint'].includes(stage)) throw invalid('Snapshot stage is invalid.');
  if (typeof queryBody !== 'string') throw invalid('Snapshot request must be a string.');
  if (!Number.isSafeInteger(queryEntryIndex) || queryEntryIndex < 0) throw invalid('Snapshot request entry index is invalid.');
  if (!Number.isSafeInteger(snapshotRevision) || snapshotRevision < 1) throw invalid('Snapshot revision must be positive.');
  const captureDate = capturedAt instanceof Date ? capturedAt : new Date(capturedAt);
  if (!Number.isFinite(captureDate.getTime())) throw invalid('Snapshot capture time is invalid.');
  const taskHash = requiredHash(taskSha256, 'Snapshot task hash');
  const stateHash = requiredHash(stateSha256, 'Snapshot state hash', true);
  const conversationHash = requiredHash(conversationSha256, 'Snapshot conversation hash', true);
  if (stage === 'completed' && !stateHash) throw invalid('A completed snapshot requires a state blob reference.');
  if (stage === 'checkpoint' && !conversationHash) throw invalid('A checkpoint requires a conversation blob reference.');
  if (stage !== 'checkpoint' && conversationHash) throw invalid('Only checkpoints may reference a conversation blob.');
  const name = stage === 'checkpoint' ? checkpointName(requestedCheckpointName) : '';
  if (stage !== 'checkpoint' && requestedCheckpointName) throw invalid('Only checkpoints may have a checkpoint name.');
  if (stage === 'completed' && (typeof responseCandidateId !== 'string' || !candidateIdPattern.test(responseCandidateId)
      || typeof responseText !== 'string' || !responseText.trim())) {
    throw invalid('A completed snapshot requires a response candidate and non-empty Reporter answer.');
  }
  if (stage !== 'completed' && (responseCandidateId || responseText || roleText)) {
    throw invalid('Only completed snapshots may contain response candidate data.');
  }
  if (typeof responseText !== 'string' || typeof roleText !== 'string') throw invalid('Snapshot response text must be a string.');

  const session = cloneJson(sessionMetadata, 'Session metadata', {});
  const project = cloneJson(projectMetadata, 'Project metadata', {});
  const generation = cloneJson(generationMetadata, 'Generation metadata', null);
  if (generation !== null && (!generation || typeof generation !== 'object' || Array.isArray(generation))) {
    throw invalid('Generation metadata must be an object or null.');
  }
  if (generation && Object.hasOwn(generation, 'elapsed_ms')
      && (!Number.isSafeInteger(generation.elapsed_ms) || generation.elapsed_ms < 0 || generation.elapsed_ms > 604_800_000)) {
    throw invalid('Generation metadata elapsed_ms is outside the supported range.');
  }
  if (!session || typeof session !== 'object' || Array.isArray(session)
      || !project || typeof project !== 'object' || Array.isArray(project)) throw invalid('Snapshot metadata must be JSON objects.');
  const projectPrompt = Object.hasOwn(session, 'project_common_prompt_snapshot')
    ? session.project_common_prompt_snapshot : (project.common_prompt ?? '');
  const projectComponents = Object.hasOwn(session, 'project_prompt_components_snapshot')
    ? session.project_prompt_components_snapshot : (project.prompt_components ?? []);
  const knowledgeHash = session.knowledge_evidence_query_sha256 ?? null;
  if (knowledgeHash !== null) requiredHash(knowledgeHash, 'Knowledge evidence query hash');
  const manifest = {
    schema_version: 1,
    artifact_type: 'session_turn_snapshot',
    snapshot_stage: stage,
    session_id: sessionId,
    query_entry_index: queryEntryIndex,
    snapshot_revision: snapshotRevision,
    query_sha256: hashQuery(queryBody, hashText),
    captured_at: captureDate.toISOString(),
    task_sha256: taskHash,
    state_sha256: stateHash,
    conversation_sha256: conversationHash,
    checkpoint_name: name,
    project_common_prompt: projectPrompt,
    session_common_prompt: session.common_prompt ?? '',
    project_prompt_components: normalizedComponents(projectComponents, 'Project prompt components'),
    session_prompt_components: normalizedComponents(session.prompt_components, 'Session prompt components'),
    ...(Object.hasOwn(session, 'rag_settings') ? { session_rag_settings: cloneJson(session.rag_settings, 'Session RAG settings', null) } : {}),
    ...(Object.hasOwn(session, 'roleplay_selection') ? { roleplay_selection: cloneJson(session.roleplay_selection, 'Roleplay selection', null) } : {}),
    active_agent_profile_id: session.active_agent_profile_id ?? null,
    agent_profile_snapshot: cloneJson(session.agent_profile_snapshot, 'Session agent profile', null),
    active_parameter_preset_id: session.active_parameter_preset_id ?? null,
    parameter_preset_snapshot: cloneJson(session.parameter_preset_snapshot, 'Session parameter preset', null),
    project_agent_profile_id: project.default_agent_profile_id ?? null,
    project_agent_profile_snapshot: cloneJson(project.default_agent_profile_snapshot, 'Project agent profile', null),
    generation_metadata: generation,
    response_candidate_id: stage === 'completed' ? responseCandidateId : '',
    response_text: stage === 'completed' ? responseText : '',
    role_text: stage === 'completed' ? roleText : '',
    knowledge_evidence_query_sha256: knowledgeHash,
    knowledge_evidence_snapshot: cloneJson(session.knowledge_evidence_snapshot, 'Knowledge evidence snapshot', []),
    workspace_files: validateWorkspaceFiles(workspaceFiles),
  };
  const serialized = JSON.stringify(manifest);
  if (new TextEncoder().encode(serialized).byteLength > maximumManifestBytes) throw new RangeError('Session snapshot manifest exceeds 4 MiB.');
  return manifest;
}

export function validateSessionTurnSnapshotManifest(manifest, queryBody, { hashText, allowHistoricalQuery = false } = {}) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw invalid('Snapshot manifest is invalid.');
  let expected;
  try {
    expected = createSessionTurnSnapshotManifest({
      sessionId: manifest.session_id,
      stage: manifest.snapshot_stage,
      queryBody,
      queryEntryIndex: manifest.query_entry_index,
      snapshotRevision: manifest.snapshot_revision,
      capturedAt: manifest.captured_at,
      taskSha256: manifest.task_sha256,
      stateSha256: manifest.state_sha256,
      conversationSha256: manifest.conversation_sha256,
      checkpointName: manifest.checkpoint_name,
      sessionMetadata: {
        common_prompt: manifest.session_common_prompt,
        project_common_prompt_snapshot: manifest.project_common_prompt,
        prompt_components: manifest.session_prompt_components,
        ...(Object.hasOwn(manifest, 'session_rag_settings') ? { rag_settings: manifest.session_rag_settings } : {}),
        ...(Object.hasOwn(manifest, 'roleplay_selection') ? { roleplay_selection: manifest.roleplay_selection } : {}),
        project_prompt_components_snapshot: manifest.project_prompt_components,
        active_agent_profile_id: manifest.active_agent_profile_id,
        agent_profile_snapshot: manifest.agent_profile_snapshot,
        active_parameter_preset_id: manifest.active_parameter_preset_id,
        parameter_preset_snapshot: manifest.parameter_preset_snapshot,
        knowledge_evidence_query_sha256: manifest.knowledge_evidence_query_sha256,
        knowledge_evidence_snapshot: manifest.knowledge_evidence_snapshot,
      },
      projectMetadata: {
        common_prompt: manifest.project_common_prompt,
        prompt_components: manifest.project_prompt_components,
        default_agent_profile_id: manifest.project_agent_profile_id,
        default_agent_profile_snapshot: manifest.project_agent_profile_snapshot,
      },
      generationMetadata: manifest.generation_metadata,
      hashText,
      responseCandidateId: manifest.response_candidate_id,
      responseText: manifest.response_text,
      roleText: manifest.role_text,
      workspaceFiles: Array.isArray(manifest.workspace_files)
        ? manifest.workspace_files.map((file) => ({
          relative_path: file?.path, sha256: file?.sha256, byte_length: file?.byte_length,
        })) : manifest.workspace_files,
    });
  } catch (error) {
    throw invalid(`Snapshot manifest failed contract validation: ${error.message}`, 'SNAPSHOT_MANIFEST_INVALID');
  }
  if (allowHistoricalQuery) expected.query_sha256 = requiredHash(manifest.query_sha256, 'Snapshot request hash');
  if (stableJson(manifest) !== stableJson(expected)) throw invalid('Snapshot manifest contains inconsistent fields.', 'SNAPSHOT_MANIFEST_INVALID');
  return expected;
}
