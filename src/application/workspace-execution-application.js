import { getTaskApprovedCommandIds, resolveAllowedCommand, resolveAllowlistedCommand } from '../domain/command-policy.js';
import { addWorkspaceReferenceContext, findWorkspaceReferenceChunks, findWorkspaceReferenceChunksHybrid, getWorkspaceReferenceLimits } from '../domain/workspace-reference-retrieval.js';
import { identifyWorkspaceReferences } from '../domain/workspace-reference-citations.js';
import { addKnowledgeEvidenceToRoleInput } from '../domain/knowledge-notes.js';
import { addConversationReferenceContext } from '../domain/conversation-reference-index.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';
import { getVerificationCriteria, checkVerificationEvidence } from '../domain/verification-criteria.js';
import { normalizeArtifactVerifierSummary } from '../domain/artifact-verifier-summary.js';
import { getCurrentWorkspaceChanges, normalizeWorkspaceEvidencePath as normalizedPath } from '../domain/workspace-change-evidence.js';
import { createWorkspaceChangeReview } from '../domain/workspace-change-review.js';
import { assertRequiredArtifactChanges, assertRequiredArtifactContract, getRequiredArtifactContract,
  createRequiredArtifactEvidence, normalizeRequiredArtifactChanges, mentionsExactArtifactPath, checkArtifactQuoteEvidence } from '../domain/workspace-artifact-contract.js';

const internalRoleIds = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter']);

function committedFileOperations(plan, filesChanged) {
  const changed = new Set(filesChanged.map(normalizedPath));
  return plan.flatMap((item) => {
    if (!changed.has(normalizedPath(item.relativePath))) return [];
    if (item.beforeExists === false && item.afterExists === true) return [{ path: item.relativePath, action: 'create' }];
    if (item.beforeExists === true && item.afterExists === true) return [{ path: item.relativePath, action: 'modify' }];
    if (item.beforeExists === true && item.afterExists === false) return [{ path: item.relativePath, action: 'delete' }];
    throw Object.assign(new TypeError('Committed workspace plan has ambiguous file existence state.'), {
      code: 'WORKSPACE_OPERATION_EVIDENCE_INVALID',
    });
  });
}

export function createWorkspaceExecutionApplication({ resolveWorkspace, workspaceChanges, paths, workspaceSettings = {}, commandSettings = {}, processRunner, testCommandRegex, agentPermissions,
  hashText, getEmbeddingProfile = async () => null, embedWorkspaceTexts, getKnowledgeEvidence, getConversationEvidence,
  workspaceMediaFilePort, referenceIndex, monotonicNow,
  getReferenceSettings = async () => null,
  onUnsupportedReferenceExtensions = () => {}, onReferenceExtractionFailures = () => {}, onReferenceEmbeddingFallback = () => {} } = {}) {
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
  if (getConversationEvidence !== undefined && typeof getConversationEvidence !== 'function') {
    throw new TypeError('Conversation evidence port must be a function.');
  }
  if (referenceIndex !== undefined && typeof referenceIndex?.getChunks !== 'function') {
    throw new TypeError('Workspace reference index port is invalid.');
  }
  if (typeof getReferenceSettings !== 'function') throw new TypeError('Workspace reference settings port is invalid.');
  const referenceResultCache = new Map();
  if (agentPermissions !== undefined && (typeof agentPermissions?.run !== 'function'
      || typeof agentPermissions?.readablePaths !== 'function')) throw new TypeError('Invalid agent permission port.');
  const permissionContext = ({ projectName, sessionId, workflowRunId, permissionRequestId }) => ({
    project: projectName, session: sessionId, requestId: permissionRequestId ?? workflowRunId,
  });
  function permissionRequest(context, operation, target) {
    return { ...context, operation, target };
  }
  async function withPermissions(context, operations, execute, signal) {
    if (!agentPermissions || operations.length === 0) return execute(signal);
    // 全件の確認が揃うまで単発承認を消費しない。実行直前の run でも再検証する。
    if (agentPermissions.preflight) {
      for (const operation of operations) await agentPermissions.preflight(permissionRequest(context, operation.operation, operation.target));
    }
    const runNext = (index, currentSignal) => {
      if (index === operations.length) return execute(currentSignal);
      const operation = operations[index];
      return agentPermissions.run(permissionRequest(context, operation.operation, operation.target),
        nextSignal => runNext(index + 1, nextSignal), { signal: currentSignal });
    };
    return runNext(0, signal);
  }
  function readOptions(context) {
    return agentPermissions ? { filterReadablePaths: (pathsToRead) =>
      agentPermissions.readablePaths(permissionRequest(context, 'file.read', { path: '.' }), pathsToRead) } : {};
  }
  const filePermission = (operation, path) => ({ operation: 'file.' + operation, target: { path } });

  async function resolve(input) {
    return resolveWorkspace({ projectName: input.projectName, sessionId: input.sessionId, task: structuredClone(input.task) });
  }

  async function prepareRoleMedia({ projectName, sessionId, workflowRunId, permissionRequestId, task, paths: selectedPaths } = {}) {
    if (!Array.isArray(selectedPaths) || selectedPaths.length === 0) return [];
    if (typeof workspaceMediaFilePort?.readSelected !== 'function') {
      throw Object.assign(new Error('Workspace media reader is unavailable.'), { code: 'WORKSPACE_MEDIA_READER_UNAVAILABLE' });
    }
    const workspaceRoot = await resolve({ projectName, sessionId, task });
    return withPermissions(permissionContext({ projectName, sessionId, workflowRunId, permissionRequestId }),
      selectedPaths.map((path) => filePermission('read', path)), () => workspaceMediaFilePort.readSelected({ workspaceRoot, paths: selectedPaths,
      maxFileBytes: workspaceSettings.max_media_bytes ?? 10_485_760,
      maxTotalBytes: workspaceSettings.max_total_media_bytes ?? 20_971_520 }));
  }

  async function prepareLegacyRoleMedia({ projectName, sessionId, workflowRunId, permissionRequestId, task } = {}) {
    if (typeof workspaceMediaFilePort?.discoverLegacy !== 'function') {
      throw Object.assign(new Error('Legacy workspace media discovery is unavailable.'), { code: 'WORKSPACE_MEDIA_READER_UNAVAILABLE' });
    }
    const workspaceRoot = await resolve({ projectName, sessionId, task });
    const context = permissionContext({ projectName, sessionId, workflowRunId, permissionRequestId });
    return withPermissions(context, [filePermission('search', '.')], () => workspaceMediaFilePort.discoverLegacy({ workspaceRoot, ...readOptions(context),
      maxFileBytes: workspaceSettings.max_media_bytes ?? 10_485_760,
      maxTotalBytes: workspaceSettings.max_total_media_bytes ?? 20_971_520,
      mediaExtensions: workspaceSettings.media_extensions,
      ignoredDirectories: workspaceSettings.ignored_directories ?? ['.git', '.svn'] }));
  }

  function getAllowedCommands(task) {
    const approvedIds = new Set(getTaskApprovedCommandIds(commandSettings, task, hashText));
    return structuredClone((commandSettings.allowed_commands ?? []).filter((rule) => approvedIds.has(rule.id)));
  }

  async function prepareRoleInput({ projectName, sessionId, workflowRunId, permissionRequestId, task, stage, input, referenceAttachments, onReferenceTiming, signal } = {}) {
    const workspaceRoot = await resolve({ projectName, sessionId, task });
    const context = permissionContext({ projectName, sessionId, workflowRunId, permissionRequestId });
    const workspaceFiles = await withPermissions(context, [filePermission('search', '.')], () => workspaceChanges.readWorkspaceFiles(workspaceRoot, {
      ...readOptions(context),
      maxFileBytes: workspaceSettings.max_file_bytes ?? 8192,
      maxTotalBytes: workspaceSettings.max_total_bytes ?? 16_384,
      ignoredDirectories: workspaceSettings.ignored_directories ?? ['.git', '.svn'],
    }), signal);
    let roleInput = { ...structuredClone(input), workspace_root: '.', workspace_files: workspaceFiles };
    const roleId = stage?.role;
    const query = typeof input?.goal === 'string' ? input.goal
      : typeof input?.request === 'string' ? input.request : typeof task?.goal === 'string' ? task.goal : '';
    if (roleId && !internalRoleIds.has(roleId)) {
      const clock = () => {
        try { const value = monotonicNow?.(); return Number.isFinite(value) ? value : null; }
        catch { return null; }
      };
      const start = onReferenceTiming ? clock() : null;
      let status = 'failed';
      try {
      const referenceSettings = { ...workspaceSettings, ...(await getReferenceSettings(projectName, sessionId) ?? {}) };
      const limits = getWorkspaceReferenceLimits(referenceSettings);
      const references = [];
      const attachedPaths = [];
      if (referenceAttachments !== undefined && referenceAttachments !== null) {
        if (typeof workspaceChanges.readExplicitWorkspaceAttachments !== 'function') {
          throw new TypeError('Explicit workspace attachments require a validating filesystem adapter.');
        }
        if (typeof paths?.pathsEqual !== 'function') {
          throw new TypeError('Explicit workspace attachments require an OS path identity adapter.');
        }
        const selected = await withPermissions(context, referenceAttachments.paths.map((path) => filePermission('read', path)),
          () => workspaceChanges.readExplicitWorkspaceAttachments(workspaceRoot, {
          paths: referenceAttachments.paths,
          expectedSourceHashes: referenceAttachments.expectedSourceHashes,
          maxFileBytes: limits.maximumFileBytes,
          maxTotalBytes: limits.maximumTotalBytes,
          maxContextBytes: limits.maximumContextBytes,
        }), signal);
        for (const reference of selected) {
          attachedPaths.push(reference.path);
          references.push(reference);
        }
      }

      if (referenceSettings.reference_enabled !== false && query.trim()
          && typeof workspaceChanges.readWorkspaceReferenceFiles === 'function' && typeof hashText === 'function') {
        const referenceSources = await withPermissions(context, [filePermission('search', '.')], () => workspaceChanges.readWorkspaceReferenceFiles(workspaceRoot, {
          ...readOptions(context),
          maxFileBytes: limits.maximumFileBytes,
          maxTotalBytes: limits.maximumTotalBytes,
          maxFiles: limits.maximumFiles,
          ignoredDirectories: workspaceSettings.ignored_directories ?? ['.git', '.svn'],
          snapshotFiles: workspaceFiles,
        }), signal);
        if (referenceSources.unsupported_extensions.length) {
          onUnsupportedReferenceExtensions({ projectName, sessionId, extensions: [...referenceSources.unsupported_extensions] });
        }
        if (referenceSources.extraction_failures?.length) {
          onReferenceExtractionFailures({ projectName, sessionId, extensions: [...referenceSources.extraction_failures] });
        }
        const files = referenceSources.files.filter((file) => !attachedPaths.some((attachedPath) => paths.pathsEqual(attachedPath, file.path)));
        const indexedChunks = referenceIndex ? await referenceIndex.getChunks({ projectName, sessionId,
          workspaceId: hashText(workspaceRoot), files, maximumChunkCharacters: limits.maximumChunkCharacters }) : undefined;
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
          let embeddingUnavailable = false;
          if (!retrieved) {
            if (limits.semanticRequired && (!usesEmbeddings || typeof embedWorkspaceTexts !== 'function')) {
              embeddingUnavailable = true;
              retrieved = [];
            } else if (usesEmbeddings) {
              if (typeof embedWorkspaceTexts !== 'function') throw new TypeError('Configured local embedding search has no embedding transport.');
              try {
                retrieved = await findWorkspaceReferenceChunksHybrid(files, query, {
                  maximumResults: limits.maximumResults, maximumBytes: availableContextBytes,
                  maximumChunkCharacters: limits.maximumChunkCharacters,
                  maximumEmbeddingChunks: limits.maximumEmbeddingChunks,
                  minimumSimilarity: limits.minimumSimilarity, hashText, indexedChunks,
                  semanticRequired: limits.semanticRequired,
                  embed: (texts) => embedWorkspaceTexts(embeddingProfile, texts),
                });
              } catch (error) {
                if (error?.code !== 'WORKSPACE_EMBEDDING_UNAVAILABLE') throw error;
                embeddingUnavailable = true;
                if (limits.semanticRequired) retrieved = [];
                else retrieved = findWorkspaceReferenceChunks(files, query, { maximumResults: limits.maximumResults,
                  maximumBytes: availableContextBytes, maximumChunkCharacters: limits.maximumChunkCharacters, hashText, indexedChunks });
              }
            } else {
              retrieved = findWorkspaceReferenceChunks(files, query, {
                maximumResults: limits.maximumResults, maximumBytes: availableContextBytes,
                maximumChunkCharacters: limits.maximumChunkCharacters, hashText, indexedChunks,
              });
            }
            if (!embeddingUnavailable) {
              referenceResultCache.set(cacheKey, retrieved);
              if (referenceResultCache.size > 64) referenceResultCache.delete(referenceResultCache.keys().next().value);
            }
          }
          references.push(...retrieved);
          if (embeddingUnavailable) {
            onReferenceEmbeddingFallback({ projectName, sessionId, ...(limits.semanticRequired ? { semanticRequired: true } : {}) });
            const notice = limits.semanticRequired ? '埋め込み検索を利用できないため、参考資料の自動検索結果は使用しません。'
              : '埋め込み検索を利用できないため、参考資料はキーワード検索で取得しました。';
            roleInput.context = roleInput.context?.trim() ? `${roleInput.context}\n\n${notice}` : notice;
          }
        }
      }
      if (references.length) {
        const identified = identifyWorkspaceReferences(references, hashText);
        roleInput = addWorkspaceReferenceContext(roleInput, identified);
        roleInput.workspace_reference_evidence = identified.map(({ reference_id, path, line_start, line_end,
          source_sha256, content_sha256, source_pages, source_members }) => ({ reference_id, path, line_start, line_end,
          source_sha256, content_sha256, ...(source_pages?.length ? { source_pages } : {}),
          ...(source_members?.length ? { source_members } : {}) }));
      }
      if (referenceSettings.reference_enabled !== false && query.trim() && getKnowledgeEvidence) {
        const evidence = await getKnowledgeEvidence({ projectName, sessionId, request: query });
        roleInput = addKnowledgeEvidenceToRoleInput(roleInput, evidence, {
          maximumContextBytes: limits.maximumContextBytes
            - utf8ByteLength(roleInput.context ?? ''),
        });
      }
      if (referenceSettings.reference_enabled !== false && query.trim() && getConversationEvidence) {
        try {
          const evidence = await getConversationEvidence({ projectName, sessionId, query });
          roleInput = addConversationReferenceContext(roleInput, evidence, limits.maximumContextBytes);
        } catch {
          // 会話索引の障害で保存済み会話やワークフローを失敗させない。
          onReferenceEmbeddingFallback({ projectName, sessionId });
        }
      }
      status = 'passed';
      } finally {
        if (typeof onReferenceTiming === 'function') {
          const end = clock();
          try { onReferenceTiming({ status: signal?.aborted ? 'cancelled' : status,
            elapsed_ms: start === null || end === null || end < start ? null : Math.round(end - start) }); }
          catch { /* 診断失敗は参考資料取得に影響させない。 */ }
        }
      }
    }
    return roleInput;
  }

  async function validateStageResult({ projectName, sessionId, workflowRunId, permissionRequestId, task, result } = {}) {
    const normalizedResult = normalizeRequiredArtifactChanges(task, result);
    if (!Array.isArray(normalizedResult?.file_changes) || !Array.isArray(normalizedResult?.commands)) {
      throw Object.assign(new TypeError('Executor output must contain file_changes and commands arrays.'), { code: 'EXECUTOR_OUTPUT_INVALID' });
    }
    if (normalizedResult.commands.length > 64) throw Object.assign(new RangeError('An Executor stage may run at most 64 commands.'), { code: 'COMMAND_BATCH_LIMIT' });
    assertRequiredArtifactChanges(task, normalizedResult.file_changes);
    const resolvedCommands = [];
    let approvalRequired;
    for (const command of normalizedResult.commands) {
      try {
        resolvedCommands.push(await resolveAllowedCommand(commandSettings, task, structuredClone(command), testCommandRegex, hashText));
      } catch (error) {
        if (error?.code === 'COMMAND_NOT_APPROVED') {
          try {
            const candidate = await resolveAllowlistedCommand(commandSettings, structuredClone(command), testCommandRegex);
            error.commandApprovalRequired = candidate.id;
            resolvedCommands.push(candidate);
            approvalRequired ??= error;
            continue;
          } catch { /* 未検証の引数は承認候補として表示しない。 */ }
        }
        throw error;
      }
    }
    const workspaceRoot = await resolve({ projectName, sessionId, task });
    const context = permissionContext({ projectName, sessionId, workflowRunId, permissionRequestId });
    const reads = normalizedResult.file_changes.filter((change) => ['modify', 'delete'].includes(change.action))
      .map((change) => filePermission('read', change.path));
    const plan = await withPermissions(context, reads, () => workspaceChanges.prepareChanges(workspaceRoot, structuredClone(normalizedResult.file_changes)));
    const artifactContract = getRequiredArtifactContract(task);
    if (artifactContract.headings.length > 0 || artifactContract.maxLines > 0 || artifactContract.bulletLabels.length > 0
        || artifactContract.bulletCount > 0 || artifactContract.bulletsPerHeading > 0
        || artifactContract.paths.length > 0) {
      const decoder = new TextDecoder('utf-8', { fatal: true });
      const artifacts = plan.filter((item) => item.afterExists).map((item) => {
        if (!(item.afterBytes instanceof Uint8Array)) {
          throw Object.assign(new TypeError('Validated workspace plan is missing proposed text bytes.'), {
            code: 'ARTIFACT_CONTENT_UNAVAILABLE',
          });
        }
        try { return { path: item.relativePath, content: decoder.decode(item.afterBytes) }; }
        catch {
          throw Object.assign(new TypeError('Explicit artifact headings require valid UTF-8 text content.'), {
            code: 'ARTIFACT_CONTENT_INVALID',
          });
        }
      });
      assertRequiredArtifactContract(task, artifacts);
    }
    const changeReview = createWorkspaceChangeReview(plan, resolvedCommands);
    if (approvalRequired) {
      approvalRequired.changeReview = changeReview;
      throw approvalRequired;
    }
    return Object.freeze({ workspaceRoot, plan, commands: structuredClone(result.commands), normalizedResult, changeReview,
      ...(agentPermissions ? { permissionContext: context } : {}) });
  }

  async function validateVerifierResult({ projectName, sessionId, workflowRunId, permissionRequestId, task, state, result, language = 'Japanese' } = {}) {
    if (!result || typeof result !== 'object' || Array.isArray(result) || result.verified !== true)
      return normalizeArtifactVerifierSummary(result, task, language);
    const criteria = getVerificationCriteria(state?.history, task);
    const missingEvidence = checkVerificationEvidence(criteria, Array.isArray(result.evidence) ? result.evidence : []);
    if (missingEvidence.length) return normalizeArtifactVerifierSummary({ ...structuredClone(result), verified: false,
      findings: [...(Array.isArray(result.findings) ? result.findings : []),
        `Criterion evidence is missing, duplicated, or unknown: ${missingEvidence.join(', ')}.`] }, task, language);
    const contract = getRequiredArtifactContract(task);
    if (!result.evidence?.some((entry) => typeof entry === 'string' && entry.includes('[[artifact-quote]]'))
        && !contract.paths.length && !contract.headings.length && !contract.maxLines
        && !contract.bulletLabels.length && !contract.bulletCount && !contract.bulletsPerHeading) return result;
    const findings = Array.isArray(result.findings) ? [...result.findings] : [];
    const evidence = Array.isArray(result.evidence) ? [...result.evidence] : [];
    let artifacts = [];
    try {
      for (const path of contract.paths) {
        if (!evidence.some((item) => mentionsExactArtifactPath(item, path))) {
          throw Object.assign(new Error(`Verifier evidence does not identify explicitly requested artifact: ${path}.`), {
            code: 'ARTIFACT_EVIDENCE_PATH_MISSING',
          });
        }
      }
      const { operations, changed: changedPaths } = getCurrentWorkspaceChanges(state?.history);
      const deletedPaths = [];
      for (const expected of contract.pathActions) {
        const actual = operations.find((operation) => operation && normalizedPath(operation.path) === normalizedPath(expected.path));
        if (actual?.action !== expected.action) {
          throw Object.assign(new Error(`Required file operation was not independently confirmed: ${expected.action} ${expected.path}.`), {
            code: 'ARTIFACT_OPERATION_UNCONFIRMED',
          });
        }
        if (actual.action === 'delete') deletedPaths.push(expected.path);
      }
      const workspaceRoot = await resolve({ projectName, sessionId, task });
      if (contract.pathActions.length) {
        if (typeof workspaceChanges.inspectWorkspacePaths !== 'function') {
          throw Object.assign(new Error('Workspace path inspection is unavailable.'), { code: 'ARTIFACT_OPERATION_UNCONFIRMED' });
        }
        const inspected = await workspaceChanges.inspectWorkspacePaths(workspaceRoot, contract.pathActions.map(({ path }) => path));
        for (const [index, expected] of contract.pathActions.entries()) {
          const actual = inspected.find((item) => normalizedPath(item.path) === normalizedPath(expected.path));
          if (!actual || actual.exists !== (expected.action !== 'delete')) {
            throw Object.assign(new Error(`Required file state was not confirmed: ${expected.path}.`), { code: 'ARTIFACT_OPERATION_UNCONFIRMED' });
          }
          evidence.push(`[artifact-operation-${index + 1}] ${expected.path}: committed ${expected.action} operation confirmed from the validated workspace plan.`);
        }
      }
      const context = permissionContext({ projectName, sessionId, workflowRunId, permissionRequestId });
      const workspaceFiles = await withPermissions(context, [filePermission('search', '.')], () => workspaceChanges.readWorkspaceFiles(workspaceRoot, {
        ...readOptions(context),
        maxFileBytes: 1_048_576, maxTotalBytes: 4_194_304,
        ignoredDirectories: workspaceSettings.ignored_directories ?? ['.git', '.svn'],
      }));
      if (checkArtifactQuoteEvidence(evidence, workspaceFiles.filter((file) => file.content_available)).length) {
        throw Object.assign(new Error('Verifier artifact quote does not match the current workspace file.'), {
          code: 'ARTIFACT_QUOTE_MISMATCH',
        });
      }
      artifacts = workspaceFiles.filter((file) => file.content_available && typeof file.content === 'string'
        && (contract.paths.length === 0
          ? (changedPaths.size === 0 || changedPaths.has(file.path.toLocaleLowerCase('en-US')))
          : contract.paths.some((path) => path.replaceAll('\\', '/').toLocaleLowerCase('en-US') === file.path.toLocaleLowerCase('en-US'))))
        .map((file) => ({ path: file.path, content: file.content }));
      assertRequiredArtifactContract(task, artifacts, { excludedPaths: deletedPaths });
      evidence.push(...createRequiredArtifactEvidence(task, artifacts, { excludedPaths: deletedPaths })
        .map(({ criterionId, evidence: item }) => `[${criterionId}] ${item}`));
      return normalizeArtifactVerifierSummary({ ...structuredClone(result), evidence }, task, language);
    } catch (error) {
      // 引用不一致はロールの再試行へ返し、偽の引用を確定しない。
      if (error?.code === 'ARTIFACT_QUOTE_MISMATCH') throw error;
      findings.push(typeof error?.message === 'string' ? error.message : 'Local artifact verification could not be completed.');
      return normalizeArtifactVerifierSummary({ ...structuredClone(result), verified: false, findings, evidence }, task, language);
    }
  }

  async function commitStageResult({ validation, task, signal } = {}) {
    if (signal !== undefined && !(signal instanceof AbortSignal)) throw new TypeError('Workspace signal must be an AbortSignal.');
    signal?.throwIfAborted();
    if (!validation || typeof validation.workspaceRoot !== 'string' || !Array.isArray(validation.plan)) {
      throw new TypeError('Workspace stage commit requires a validated change plan.');
    }
    if (!Array.isArray(validation.commands)) throw new TypeError('Validated command batch is missing.');
    const resolvedCommands = [];
    for (const command of validation.commands) resolvedCommands.push(await resolveAllowedCommand(commandSettings, task,
      structuredClone(command), testCommandRegex, hashText));
    signal?.throwIfAborted();
    const context = validation.permissionContext;
    if (agentPermissions && !context) throw Object.assign(new Error('Missing permission context.'), { code: 'AGENT_PERMISSION_DENIED' });
    const writes = validation.plan.map((item) => filePermission(!item.beforeExists ? 'create' : item.afterExists ? 'edit' : 'delete', item.relativePath));
    const processPermissions = resolvedCommands.flatMap((command) => [
      { operation: 'command.run', target: { commandId: command.id, arguments: command.arguments } },
      { operation: 'process.start', target: { id: command.id, owner: 'workspace' } },
    ]);
    return withPermissions(context, [...writes, ...processPermissions], async (authorizedSignal) => {
      authorizedSignal?.throwIfAborted();
      const retainJournal = resolvedCommands.length > 0 || Boolean(agentPermissions && validation.plan.length);
      const committed = await workspaceChanges.commitChanges(validation.workspaceRoot, validation.plan, { retainJournal });
      const commandsRun = [];
      try {
        for (const command of resolvedCommands) {
          authorizedSignal?.throwIfAborted();
          const result = authorizedSignal ? await processRunner.run(command, validation.workspaceRoot, { signal: authorizedSignal })
            : await processRunner.run(command, validation.workspaceRoot);
          authorizedSignal?.throwIfAborted();
          if (!result || result.timed_out !== false || result.exit_code !== 0) {
            throw Object.assign(new Error('An approved command did not complete successfully.'), { code: 'PROCESS_EXIT_UNSUCCESSFUL' });
          }
          commandsRun.push(result);
        }
        authorizedSignal?.throwIfAborted();
        if (retainJournal) await workspaceChanges.finalizeChanges(validation.workspaceRoot);
      } catch (error) {
        if (retainJournal && error?.code !== 'PROCESS_TERMINATION_UNCONFIRMED') {
          try { await workspaceChanges.recoverChanges(validation.workspaceRoot); }
          catch (rollbackError) { throw new AggregateError([error, rollbackError], 'Command execution failed and workspace recovery remains pending.'); }
        }
        throw error;
      }
      return { files_changed: structuredClone(committed.files_changed),
        file_operations: committedFileOperations(validation.plan, committed.files_changed), commands_run: commandsRun };
    }, signal);
  }

  return Object.freeze({ prepareRoleInput, prepareRoleMedia, prepareLegacyRoleMedia, getAllowedCommands, validateStageResult,
    validateVerifierResult, commitStageResult });
}
