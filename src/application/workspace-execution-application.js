import { getTaskApprovedCommandIds, resolveAllowedCommand } from '../domain/command-policy.js';
import { addWorkspaceReferenceContext, findWorkspaceReferenceChunks, findWorkspaceReferenceChunksWithEmbeddings, getWorkspaceReferenceLimits } from '../domain/workspace-reference-retrieval.js';
import { addKnowledgeEvidenceToRoleInput } from '../domain/knowledge-notes.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

const internalRoleIds = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter']);

export function createWorkspaceExecutionApplication({ resolveWorkspace, workspaceChanges, paths, workspaceSettings = {}, commandSettings = {}, processRunner, testCommandRegex,
  hashText, getEmbeddingProfile = async () => null, embedWorkspaceTexts, getKnowledgeEvidence,
  onUnsupportedReferenceExtensions = () => {}, onReferenceExtractionFailures = () => {} } = {}) {
  if (typeof resolveWorkspace !== 'function'
      || typeof workspaceChanges?.readWorkspaceFiles !== 'function'
      || typeof workspaceChanges?.prepareChanges !== 'function'
      || typeof workspaceChanges?.commitChanges !== 'function'
      || typeof processRunner?.run !== 'function' || typeof testCommandRegex !== 'function') {
    throw new TypeError('Workspace execution application requires workspace resolver and change ports.');
  }
  if (typeof workspaceChanges.readWorkspaceReferenceFiles === 'function' && typeof hashText !== 'function') {
    throw new TypeError('Workspace reference retrieval requires a SHA-256 port.');
  }
  if (typeof getEmbeddingProfile !== 'function' || (embedWorkspaceTexts !== undefined && typeof embedWorkspaceTexts !== 'function')) {
    throw new TypeError('Workspace embedding ports are invalid.');
  }
  if (getKnowledgeEvidence !== undefined && typeof getKnowledgeEvidence !== 'function') {
    throw new TypeError('Knowledge evidence port must be a function.');
  }
  const referenceResultCache = new Map();

  async function resolve(input) {
    return resolveWorkspace({ projectName: input.projectName, sessionId: input.sessionId, task: structuredClone(input.task) });
  }

  async function recoverPendingChanges(input) {
    if (typeof workspaceChanges.recoverChanges !== 'function') {
      throw new TypeError('Workspace recovery is unavailable in this adapter.');
    }
    const workspaceRoot = await resolve(input);
    return workspaceChanges.recoverChanges(workspaceRoot);
  }

  function getAllowedCommands(task) {
    const approvedIds = new Set(getTaskApprovedCommandIds(commandSettings, task, hashText));
    return structuredClone((commandSettings.allowed_commands ?? []).filter((rule) => approvedIds.has(rule.id)));
  }

  async function prepareRoleInput({ projectName, sessionId, task, stage, input, referenceAttachments } = {}) {
    const workspaceRoot = await resolve({ projectName, sessionId, task });
    const workspaceFiles = await workspaceChanges.readWorkspaceFiles(workspaceRoot, {
      maxFileBytes: workspaceSettings.max_file_bytes ?? 8192,
      maxTotalBytes: workspaceSettings.max_total_bytes ?? 16_384,
      ignoredDirectories: workspaceSettings.ignored_directories ?? ['.git', '.svn'],
    });
    let roleInput = { ...structuredClone(input), workspace_root: '.', workspace_files: workspaceFiles };
    const roleId = stage?.role;
    const query = typeof input?.goal === 'string' ? input.goal
      : typeof input?.request === 'string' ? input.request : typeof task?.goal === 'string' ? task.goal : '';
    if (roleId && !internalRoleIds.has(roleId)) {
      const limits = getWorkspaceReferenceLimits(workspaceSettings);
      const references = [];
      const attachedPaths = [];
      if (referenceAttachments !== undefined && referenceAttachments !== null) {
        if (typeof workspaceChanges.readExplicitWorkspaceAttachments !== 'function') {
          throw new TypeError('Explicit workspace attachments require a validating filesystem adapter.');
        }
        if (typeof paths?.pathsEqual !== 'function') {
          throw new TypeError('Explicit workspace attachments require an OS path identity adapter.');
        }
        const selected = await workspaceChanges.readExplicitWorkspaceAttachments(workspaceRoot, {
          paths: referenceAttachments.paths,
          expectedSourceHashes: referenceAttachments.expectedSourceHashes,
          maxFileBytes: limits.maximumFileBytes,
          maxTotalBytes: limits.maximumTotalBytes,
          maxContextBytes: limits.maximumContextBytes,
        });
        for (const reference of selected) {
          attachedPaths.push(reference.path);
          references.push(reference);
        }
      }

      if (query.trim() && typeof workspaceChanges.readWorkspaceReferenceFiles === 'function' && typeof hashText === 'function') {
        const referenceSources = await workspaceChanges.readWorkspaceReferenceFiles(workspaceRoot, {
          maxFileBytes: limits.maximumFileBytes,
          maxTotalBytes: limits.maximumTotalBytes,
          maxFiles: limits.maximumFiles,
          ignoredDirectories: workspaceSettings.ignored_directories ?? ['.git', '.svn'],
          snapshotFiles: workspaceFiles,
        });
        if (referenceSources.unsupported_extensions.length) {
          onUnsupportedReferenceExtensions({ projectName, sessionId, extensions: [...referenceSources.unsupported_extensions] });
        }
        if (referenceSources.extraction_failures?.length) {
          onReferenceExtractionFailures({ projectName, sessionId, extensions: [...referenceSources.extraction_failures] });
        }
        const files = referenceSources.files.filter((file) => !attachedPaths.some((attachedPath) => paths.pathsEqual(attachedPath, file.path)));
        const availableContextBytes = limits.maximumContextBytes - references.reduce((sum, reference) =>
          sum + utf8ByteLength(JSON.stringify(reference)), 0);
        if (availableContextBytes > 0) {
          const embeddingProfile = await getEmbeddingProfile();
          const usesEmbeddings = Boolean(embeddingProfile && typeof embeddingProfile.embedding_model_id === 'string'
            && embeddingProfile.embedding_model_id);
          const signatureInput = JSON.stringify({ files: files.map((file) => ({ path: file.path,
            sha256: file.sha256, already_in_workspace_snapshot: file.already_in_workspace_snapshot,
            source_pages: file.source_pages, source_members: file.source_members })),
          retrieval: usesEmbeddings ? { host: embeddingProfile.host, port: embeddingProfile.port,
            embedding_model_id: embeddingProfile.embedding_model_id, embedding_path: embeddingProfile.embedding_path } : 'bm25',
          limits, availableContextBytes });
          const cacheKey = hashText(`${hashText(signatureInput)}\n${hashText(query)}`);
          let retrieved = referenceResultCache.get(cacheKey);
          if (!retrieved) {
            if (usesEmbeddings) {
              if (typeof embedWorkspaceTexts !== 'function') throw new TypeError('Configured local embedding search has no embedding transport.');
              retrieved = await findWorkspaceReferenceChunksWithEmbeddings(files, query, {
                maximumResults: limits.maximumResults, maximumBytes: availableContextBytes,
                maximumChunkCharacters: limits.maximumChunkCharacters,
                maximumEmbeddingChunks: limits.maximumEmbeddingChunks,
                minimumSimilarity: limits.minimumSimilarity, hashText,
                embed: (texts) => embedWorkspaceTexts(embeddingProfile, texts),
              });
            } else {
              retrieved = findWorkspaceReferenceChunks(files, query, {
                maximumResults: limits.maximumResults, maximumBytes: availableContextBytes,
                maximumChunkCharacters: limits.maximumChunkCharacters, hashText,
              });
            }
            referenceResultCache.set(cacheKey, retrieved);
            if (referenceResultCache.size > 64) referenceResultCache.delete(referenceResultCache.keys().next().value);
          }
          references.push(...retrieved);
        }
      }
      if (references.length) roleInput = addWorkspaceReferenceContext(roleInput, references);
      if (query.trim() && getKnowledgeEvidence) {
        const evidence = await getKnowledgeEvidence({ projectName, sessionId, request: query });
        roleInput = addKnowledgeEvidenceToRoleInput(roleInput, evidence, {
          maximumContextBytes: getWorkspaceReferenceLimits(workspaceSettings).maximumContextBytes
            - utf8ByteLength(roleInput.context ?? ''),
        });
      }
    }
    return roleInput;
  }

  async function validateStageResult({ projectName, sessionId, task, result } = {}) {
    if (!Array.isArray(result?.file_changes) || !Array.isArray(result?.commands)) {
      throw Object.assign(new TypeError('Executor output must contain file_changes and commands arrays.'), { code: 'EXECUTOR_OUTPUT_INVALID' });
    }
    if (result.commands.length > 64) throw Object.assign(new RangeError('An Executor stage may run at most 64 commands.'), { code: 'COMMAND_BATCH_LIMIT' });
    const resolvedCommands = [];
    for (const command of result.commands) resolvedCommands.push(await resolveAllowedCommand(commandSettings, task,
      structuredClone(command), testCommandRegex, hashText));
    const workspaceRoot = await resolve({ projectName, sessionId, task });
    const plan = await workspaceChanges.prepareChanges(workspaceRoot, structuredClone(result.file_changes));
    return Object.freeze({ workspaceRoot, plan, commands: structuredClone(result.commands) });
  }

  async function commitStageResult({ validation, task } = {}) {
    if (!validation || typeof validation.workspaceRoot !== 'string' || !Array.isArray(validation.plan)) {
      throw new TypeError('Workspace stage commit requires a validated change plan.');
    }
    if (!Array.isArray(validation.commands)) throw new TypeError('Validated command batch is missing.');
    const resolvedCommands = [];
    for (const command of validation.commands) resolvedCommands.push(await resolveAllowedCommand(commandSettings, task,
      structuredClone(command), testCommandRegex, hashText));
    const committed = await workspaceChanges.commitChanges(validation.workspaceRoot, validation.plan, {
      retainJournal: resolvedCommands.length > 0,
    });
    const commandsRun = [];
    try {
      for (const command of resolvedCommands) {
        const result = await processRunner.run(command, validation.workspaceRoot);
        if (!result || result.timed_out !== false || result.exit_code !== 0) {
          throw Object.assign(new Error('An approved command did not complete successfully.'), {
            code: 'PROCESS_EXIT_UNSUCCESSFUL',
          });
        }
        commandsRun.push(result);
      }
      if (resolvedCommands.length > 0) await workspaceChanges.finalizeChanges(validation.workspaceRoot);
    } catch (error) {
      if (resolvedCommands.length > 0) {
        try { await workspaceChanges.recoverChanges(validation.workspaceRoot); }
        catch (rollbackError) { throw new AggregateError([error, rollbackError], 'Command execution failed and workspace recovery remains pending.'); }
      }
      throw error;
    }
    return { files_changed: structuredClone(committed.files_changed), commands_run: commandsRun };
  }

  return Object.freeze({ prepareRoleInput, getAllowedCommands, validateStageResult, commitStageResult, recoverPendingChanges });
}
