import { validateWorkflowRecoveryEvidence } from './workflow-recovery-evidence.js';
import { assertNotGoalReplay } from './goal-conversation-contract.js';

const entryKindPattern = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const branchIdPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const turnStatuses = new Set(['running', 'completed', 'failed', 'stopped', 'interrupted']);
const recoveryReasons = new Set(['execution', 'validation', 'permission', 'termination', 'preparation', 'cancelled']);
const requestControlCharacters = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;
const maxElapsedMs = 604_800_000;
const maxGenerationMetadataText = 512;
const modelProtocols = new Set(['koboldcpp', 'openai-chat-completions']);

function isBoundedMetadataText(value, maximum = maxGenerationMetadataText, allowEmpty = false) {
  return typeof value === 'string' && value.length <= maximum && (allowEmpty || Boolean(value.trim()));
}

function validateGenerationMetadata(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw Object.assign(new TypeError('Conversation generation metadata is invalid.'), { code: 'CONVERSATION_INVALID' });
  }
  if (Object.hasOwn(value, 'elapsed_ms')
      && (!Number.isSafeInteger(value.elapsed_ms) || value.elapsed_ms < 0 || value.elapsed_ms > maxElapsedMs)) {
    throw Object.assign(new TypeError('Conversation generation metadata elapsed_ms is invalid.'), { code: 'CONVERSATION_INVALID' });
  }
  const invalid = () => Object.assign(new TypeError('Conversation generation metadata is invalid.'), { code: 'CONVERSATION_INVALID' });
  if (value.operation === 'response_refinement'
      && (!modelProtocols.has(value.protocol) || !isBoundedMetadataText(value.model_id, maxGenerationMetadataText, true)
        || !Number.isSafeInteger(value.elapsed_ms) || value.elapsed_ms < 0 || value.elapsed_ms > maxElapsedMs
        || typeof value.source_candidate_id !== 'string' || !/^[a-f0-9]{32}$/u.test(value.source_candidate_id))) {
    throw invalid();
  }
  if (value.operation === 'model_comparison'
      && (!isBoundedMetadataText(value.profile_id, 128) || !isBoundedMetadataText(value.profile_name, 256)
        || !modelProtocols.has(value.protocol) || !isBoundedMetadataText(value.model_id, maxGenerationMetadataText, true)
        || !Number.isSafeInteger(value.elapsed_ms) || value.elapsed_ms < 0 || value.elapsed_ms > maxElapsedMs
        || typeof value.prompt_sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(value.prompt_sha256)
        || typeof value.source_candidate_id !== 'string' || !/^[a-f0-9]{32}$/u.test(value.source_candidate_id))) {
    throw invalid();
  }
}

function isTimestamp(value) {
  return typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value));
}

function validateEntryId(value, label) {
  if (typeof value !== 'string' || !uuidPattern.test(value)) {
    throw new TypeError(`${label} must be a lowercase UUID in D format.`);
  }
  return value;
}

export function validateConversation(conversation) {
  if (conversation === null || typeof conversation !== 'object' || Array.isArray(conversation)
      || conversation.artifact_type !== 'conversation' || !Array.isArray(conversation.entries)) {
    throw Object.assign(new TypeError('Invalid conversation file.'), { code: 'CONVERSATION_INVALID' });
  }
  if (conversation.schema_version !== undefined && conversation.schema_version !== 1) {
    throw Object.assign(new TypeError('Conversation schema version is unsupported.'), { code: 'CONVERSATION_INVALID' });
  }

  const seenEntryIds = new Set();
  for (const entry of conversation.entries) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)
        || typeof entry.kind !== 'string' || !entryKindPattern.test(entry.kind)
        || typeof entry.body !== 'string' || !isTimestamp(entry.timestamp)) {
      throw Object.assign(new TypeError('Conversation entry is malformed.'), { code: 'CONVERSATION_INVALID' });
    }
    if (Object.hasOwn(entry, 'included_in_context') && typeof entry.included_in_context !== 'boolean') {
      throw Object.assign(new TypeError('Conversation context visibility must be boolean.'), { code: 'CONVERSATION_INVALID' });
    }
    if (entry.metadata && (Object.hasOwn(entry.metadata, 'request_origin') || Object.hasOwn(entry.metadata, 'goal_revision'))
        && (entry.kind !== 'user_query' || entry.metadata.request_origin !== 'goal'
          || !Number.isSafeInteger(entry.metadata.goal_revision) || entry.metadata.goal_revision < 0)) {
      throw Object.assign(new TypeError('Conversation request origin is invalid.'), { code: 'CONVERSATION_INVALID' });
    }
    if (Object.hasOwn(entry, 'recovery_reason') && (entry.kind !== 'user_query'
        || !['failed', 'stopped', 'interrupted'].includes(entry.turn_status) || !recoveryReasons.has(entry.recovery_reason))) {
      throw new TypeError('Conversation recovery reason is invalid.');
    }
    if (Object.hasOwn(entry, 'recovery_evidence') && (entry.kind !== 'user_query'
        || !['failed', 'stopped', 'interrupted'].includes(entry.turn_status)
        || !validateWorkflowRecoveryEvidence(entry.recovery_evidence))) {
      throw new TypeError('Conversation recovery evidence is invalid.');
    }
    if (Object.hasOwn(entry, 'parent_entry_id')) {
      validateEntryId(entry.parent_entry_id, 'Conversation parent entry ID');
      if (!seenEntryIds.has(entry.parent_entry_id)) {
        throw Object.assign(new TypeError('Conversation parent must reference an earlier entry.'), { code: 'CONVERSATION_INVALID' });
      }
    }
    if (Object.hasOwn(entry, 'entry_id')) {
      validateEntryId(entry.entry_id, 'Conversation entry ID');
      if (seenEntryIds.has(entry.entry_id)) {
        throw Object.assign(new TypeError('Conversation contains duplicate entry IDs.'), { code: 'CONVERSATION_INVALID' });
      }
      seenEntryIds.add(entry.entry_id);
    }
    if (Object.hasOwn(entry, 'response_candidates')) {
      if (!Array.isArray(entry.response_candidates)) {
        throw Object.assign(new TypeError('Conversation response candidates must be an array.'), { code: 'CONVERSATION_INVALID' });
      }
      const candidateIds = new Set();
      for (const candidate of entry.response_candidates) {
        if (candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)
            || typeof candidate.id !== 'string' || !candidate.id.trim()
            || /[\u0000-\u001F\u007F]/u.test(candidate.id) || candidateIds.has(candidate.id)) {
          throw Object.assign(new TypeError('Conversation response candidate ID is invalid or duplicated.'), { code: 'CONVERSATION_INVALID' });
        }
        candidateIds.add(candidate.id);
        if (Object.hasOwn(candidate, 'generation_metadata')) validateGenerationMetadata(candidate.generation_metadata);
        if (Object.hasOwn(candidate, 'is_favorite') && typeof candidate.is_favorite !== 'boolean') {
          throw Object.assign(new TypeError('Conversation response favorite flag must be boolean.'), { code: 'CONVERSATION_INVALID' });
        }
      }
      if (entry.active_candidate_id !== undefined && entry.active_candidate_id !== null
          && entry.active_candidate_id !== '' && !candidateIds.has(entry.active_candidate_id)) {
        throw Object.assign(new TypeError('Conversation active candidate must reference an existing candidate.'), { code: 'CONVERSATION_INVALID' });
      }
    }
  }

  if (Object.hasOwn(conversation, 'branch_id')
      && (typeof conversation.branch_id !== 'string' || !branchIdPattern.test(conversation.branch_id))) {
    throw Object.assign(new TypeError('Conversation branch identifier is invalid.'), { code: 'CONVERSATION_INVALID' });
  }
  const branchFields = ['parent_branch_id', 'fork_entry_index', 'fork_entry_id'];
  if (branchFields.some((field) => Object.hasOwn(conversation, field))) {
    const fork = conversation.entries[conversation.fork_entry_index];
    if (typeof conversation.branch_id !== 'string' || typeof conversation.parent_branch_id !== 'string'
        || !branchIdPattern.test(conversation.branch_id) || !branchIdPattern.test(conversation.parent_branch_id)
        || conversation.branch_id === conversation.parent_branch_id
        || !Number.isSafeInteger(conversation.fork_entry_index) || conversation.fork_entry_index < 0
        || fork?.kind !== 'user_query' || !conversation.fork_entry_id || fork.entry_id !== conversation.fork_entry_id
        || !isTimestamp(conversation.created_at)) {
      throw Object.assign(new TypeError('Conversation branch or fork entry is invalid.'), { code: 'CONVERSATION_INVALID' });
    }
  }

  const normalized = structuredClone(conversation);
  normalized.schema_version ??= 1;
  return normalized;
}

export function createConversationBranch(conversation, entryIndex, branchId, timestamp, { createId } = {}) {
  const validated = validateConversation(conversation);
  if (!Number.isSafeInteger(entryIndex) || entryIndex < 0 || entryIndex >= validated.entries.length) {
    throw new RangeError('Conversation branch index is outside the conversation.');
  }
  if (validated.entries[entryIndex].kind !== 'user_query') {
    throw new TypeError('Conversation branches must fork from a user query.');
  }
  if (typeof branchId !== 'string' || !branchIdPattern.test(branchId)) {
    throw new TypeError('Conversation branch identifier is invalid.');
  }
  if (!isTimestamp(timestamp)) throw new TypeError('Conversation branch timestamp is invalid.');

  const branch = structuredClone(validated);
  const reservedIds = new Set(branch.entries.map((entry) => entry.entry_id).filter((id) => typeof id === 'string'));
  for (let index = 0; index <= entryIndex; index += 1) {
    const entry = branch.entries[index];
    if (typeof entry.entry_id === 'string') continue;
    if (typeof createId !== 'function') throw new TypeError('A per-call ID provider is required for legacy branch entries.');
    const generatedId = validateEntryId(createId(), 'Conversation branch entry ID');
    if (reservedIds.has(generatedId)) throw new TypeError('Conversation branch ID provider returned a duplicate ID.');
    entry.entry_id = generatedId;
    reservedIds.add(generatedId);
  }
  branch.entries = branch.entries.slice(0, entryIndex + 1);
  const parentBranchId = typeof branch.branch_id === 'string' && branch.branch_id.trim()
    ? branch.branch_id : 'main';
  if (!branchIdPattern.test(parentBranchId)) throw new TypeError('Parent conversation branch identifier is invalid.');
  branch.branch_id = branchId;
  branch.parent_branch_id = parentBranchId;
  branch.fork_entry_index = entryIndex;
  branch.fork_entry_id = branch.entries[entryIndex].entry_id;
  branch.created_at = new Date(timestamp).toISOString();
  return validateConversation(branch);
}

function validateRequest(body, timestamp) {
  if (typeof body !== 'string') {
    throw new TypeError('Request must be a string.');
  }
  if (requestControlCharacters.test(body)) {
    throw new TypeError('Request contains unsupported control characters.');
  }
  if (!isTimestamp(timestamp)) {
    throw new TypeError('Request timestamp is invalid.');
  }
}

export function createRequestConversation(conversation, body, timestamp, {
  replaceLatest = false,
  replaceCandidateId,
  preserveLegacyAnswer = false,
  createId,
  attachments,
  referenceAttachments,
  referenceAttachmentHashes,
} = {}) {
  validateRequest(body, timestamp);
  const updated = conversation === null || conversation === undefined
    ? { schema_version: 1, artifact_type: 'conversation', entries: [] }
    : validateConversation(conversation);
  const entries = updated.entries;
  const reservedIds = new Set(entries.map((entry) => entry.entry_id).filter((id) => typeof id === 'string'));
  for (const entry of entries) {
    if (typeof entry.entry_id === 'string') continue;
    if (typeof createId !== 'function') throw new TypeError('A per-call entry ID provider is required for legacy entries.');
    const entryId = validateEntryId(createId(), 'New conversation entry ID');
    if (reservedIds.has(entryId)) throw new TypeError('Conversation entry ID provider returned a duplicate ID.');
    entry.entry_id = entryId;
    reservedIds.add(entryId);
  }
  let latestQueryIndex = -1;
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    if (entries[index].kind === 'user_query') {
      latestQueryIndex = index;
      break;
    }
  }

  if (replaceLatest && latestQueryIndex >= 0) {
    assertNotGoalReplay(entries[latestQueryIndex]);
    const priorAnswer = entries.slice(latestQueryIndex + 1).findLast(entry => entry.kind === 'assistant_report');
    entries.length = latestQueryIndex + 1;
    entries[latestQueryIndex] = {
      ...entries[latestQueryIndex],
      body,
      timestamp,
      turn_status: 'running',
    };
    if (replaceCandidateId !== undefined) {
      const request = entries[latestQueryIndex];
      if (request.active_candidate_id !== replaceCandidateId
          || !request.response_candidates?.some((candidate) => candidate.id === replaceCandidateId)) {
        throw new TypeError('The response candidate to replace is no longer selected.');
      }
      // 再生成中も既存の候補を保持し、成功した回答を末尾へ追加する。
    }
    if (preserveLegacyAnswer && priorAnswer && !entries[latestQueryIndex].response_candidates?.length) {
      const request = entries[latestQueryIndex];
      if (priorAnswer.response_candidates?.length) {
        request.response_candidates = structuredClone(priorAnswer.response_candidates);
        request.active_candidate_id = request.response_candidates.find(candidate => candidate.id === priorAnswer.active_candidate_id)?.id
          ?? request.response_candidates.find(candidate => candidate.response_text === priorAnswer.body)?.id
          ?? request.response_candidates[0].id;
      } else {
        if (typeof createId !== 'function') throw new TypeError('A candidate ID provider is required.');
        const id = String(createId()).replaceAll('-', '').toLowerCase();
        if (!/^[a-f0-9]{32}$/u.test(id)) throw new TypeError('Response candidate ID provider must return a 128-bit hexadecimal ID.');
        request.response_candidates = [{ id, response_text: priorAnswer.body, created_at: priorAnswer.timestamp }];
        request.active_candidate_id = id;
      }
    }
  } else {
    if (typeof createId !== 'function') throw new TypeError('A per-call entry ID provider is required.');
    const entryId = validateEntryId(createId(), 'New conversation entry ID');
    if (reservedIds.has(entryId)) {
      throw new TypeError('Conversation entry ID provider returned a duplicate ID.');
    }
    const entry = {
      entry_id: entryId,
      kind: 'user_query',
      body,
      timestamp,
      turn_status: 'running',
    };
    if (entries.length > 0 && typeof entries.at(-1).entry_id === 'string') {
      entry.parent_entry_id = entries.at(-1).entry_id;
    }
    if (attachments !== undefined) entry.attachments = [...attachments];
    if (referenceAttachments !== undefined) entry.reference_attachments = [...referenceAttachments];
    if (referenceAttachmentHashes !== undefined) entry.reference_attachment_hashes = structuredClone(referenceAttachmentHashes);
    entries.push(entry);
  }
  return updated;
}

export function setConversationTurnStatus(conversation, entryIndex, status, { expectedStatus = '', recoveryReason, recoveryEvidence } = {}) {
  const updated = validateConversation(conversation);
  if (!Number.isInteger(entryIndex) || entryIndex < 0 || entryIndex >= updated.entries.length
      || updated.entries[entryIndex].kind !== 'user_query') {
    throw new RangeError('Selected conversation entry is not a user query.');
  }
  if (!turnStatuses.has(status)) throw new TypeError('Conversation turn status is invalid.');
  if (recoveryReason !== undefined && (!['failed', 'stopped', 'interrupted'].includes(status) || !recoveryReasons.has(recoveryReason))) {
    throw new TypeError('Conversation recovery reason is invalid.');
  }
  if (recoveryEvidence !== undefined && (!['failed', 'stopped', 'interrupted'].includes(status)
      || !validateWorkflowRecoveryEvidence(recoveryEvidence))) throw new TypeError('Conversation recovery evidence is invalid.');
  const currentStatus = updated.entries[entryIndex].turn_status ?? '';
  if (expectedStatus && currentStatus !== expectedStatus) {
    throw new Error(`Conversation turn status changed from the expected '${expectedStatus}'.`);
  }
  updated.entries[entryIndex].turn_status = status;
  delete updated.entries[entryIndex].recovery_reason;
  delete updated.entries[entryIndex].recovery_evidence;
  if (recoveryReason !== undefined) updated.entries[entryIndex].recovery_reason = recoveryReason;
  if (recoveryEvidence !== undefined) updated.entries[entryIndex].recovery_evidence = structuredClone(recoveryEvidence);
  return updated;
}

export function setConversationRequestStatus(conversation, requestId, status, options = {}) {
  const updated = validateConversation(conversation);
  const index = updated.entries.findIndex((entry) => entry.entry_id === requestId && entry.kind === 'user_query');
  if (index < 0) throw new RangeError('Selected conversation request does not exist.');
  return setConversationTurnStatus(updated, index, status, options);
}

export function setConversationEntryVisibility(conversation, entryIndex, expectedKind, expectedBody, includedInContext) {
  const updated = validateConversation(conversation);
  if (!Number.isSafeInteger(entryIndex) || entryIndex < 0 || entryIndex >= updated.entries.length
      || !['user_query', 'assistant_report'].includes(expectedKind)
      || typeof expectedBody !== 'string' || typeof includedInContext !== 'boolean') {
    throw new TypeError('Conversation visibility update is invalid.');
  }
  const entry = updated.entries[entryIndex];
  if (entry.kind !== expectedKind || entry.body !== expectedBody) {
    throw Object.assign(new Error('Conversation entry no longer matches the requested visibility change.'), {
      code: 'CONVERSATION_ENTRY_CHANGED',
    });
  }
  entry.included_in_context = includedInContext;
  return updated;
}

export function setConversationUserQuery(conversation, entryIndex, expectedBody, body) {
  const updated = validateConversation(conversation);
  if (!Number.isSafeInteger(entryIndex) || entryIndex < 0 || entryIndex >= updated.entries.length
      || typeof expectedBody !== 'string') {
    throw new TypeError('Conversation user query update is invalid.');
  }
  const entry = updated.entries[entryIndex];
  if (entry.kind !== 'user_query') throw new TypeError('Selected conversation entry is not a user query.');
  assertNotGoalReplay(entry);
  if (entry.body !== expectedBody) {
    throw Object.assign(new Error('Conversation entry no longer matches the requested edit.'), {
      code: 'CONVERSATION_ENTRY_CHANGED',
    });
  }
  if (typeof body !== 'string' || !body.trim()) throw new TypeError('Edited request must not be empty.');
  validateRequest(body, entry.timestamp);
  entry.body = body;
  return updated;
}

export function setConversationAnswer(conversation, entryIndex, expectedBody, body, expectedCandidateId, expectedAnswerId) {
  const updated = validateConversation(conversation);
  if (!Number.isSafeInteger(entryIndex) || entryIndex < 0 || typeof expectedBody !== 'string'
      || typeof body !== 'string' || !body.trim() || body.length > 32768 || requestControlCharacters.test(body)) {
    throw new TypeError('Conversation answer edit is invalid.');
  }
  const answer = updated.entries[entryIndex];
  if (expectedAnswerId !== undefined && answer?.entry_id !== expectedAnswerId) {
    throw Object.assign(new Error('Conversation answer has changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  }
  if (answer?.kind !== 'assistant_report' || answer.body !== expectedBody) {
    throw Object.assign(new Error('Conversation answer has changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  }
  const request = updated.entries.find((entry) => entry.kind === 'user_query' && entry.entry_id === answer.parent_entry_id);
  const candidate = request?.response_candidates?.find((item) => item.id === request.active_candidate_id);
  if (expectedCandidateId !== undefined && (!candidate || candidate.id !== expectedCandidateId)) {
    throw Object.assign(new Error('Selected response candidate has changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  }
  if (candidate && candidate.response_text !== expectedBody) {
    throw Object.assign(new Error('Selected response candidate has changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  }
  answer.body = body;
  if (candidate) {
    candidate.response_text = body;
    // 継続後の本文に古い復帰点を関連付けない。
    if (expectedCandidateId !== undefined) {
      delete candidate.manifest;
      delete candidate.snapshot_revision;
    }
  }
  return updated;
}

export function deleteConversationEntry(conversation, entryIndex, expectedKind, expectedBody) {
  const updated = validateConversation(conversation);
  if (!Number.isSafeInteger(entryIndex) || entryIndex < 0 || !['user_query', 'assistant_report'].includes(expectedKind)
      || typeof expectedBody !== 'string') throw new TypeError('Conversation deletion is invalid.');
  const entry = updated.entries[entryIndex];
  if (entry?.kind !== expectedKind || entry.body !== expectedBody) {
    throw Object.assign(new Error('Conversation entry has changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  }
  if (Number.isSafeInteger(updated.fork_entry_index) && entryIndex <= updated.fork_entry_index) {
    throw Object.assign(new Error('The branch origin cannot be deleted.'), { code: 'CONVERSATION_BRANCH_ORIGIN' });
  }
  if (entry.kind === 'assistant_report' && entry.parent_entry_id) {
    const request = updated.entries.find((item) => item.kind === 'user_query' && item.entry_id === entry.parent_entry_id);
    if (request) {
      delete request.response_candidates;
      delete request.active_candidate_id;
      request.turn_status = 'interrupted';
    }
  }
  updated.entries.splice(entryIndex);
  return updated;
}

// 選択を切り替えた後、直前に表示されていた候補だけを除去する。
export function deleteInactiveConversationCandidate(conversation, entryIndex, expectedBody, removedId) {
  const updated = validateConversation(conversation);
  const answer = updated.entries[entryIndex];
  const lastMessage = updated.entries.findLastIndex(entry => ['user_query', 'assistant_report'].includes(entry.kind));
  if (!Number.isSafeInteger(entryIndex) || entryIndex !== lastMessage || answer?.kind !== 'assistant_report'
      || typeof removedId !== 'string' || !removedId || typeof expectedBody !== 'string') {
    throw Object.assign(new Error('The last response has changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  }
  if (Number.isSafeInteger(updated.fork_entry_index) && entryIndex <= updated.fork_entry_index) {
    throw Object.assign(new Error('The branch origin cannot be deleted.'), { code: 'CONVERSATION_BRANCH_ORIGIN' });
  }
  const owner = answer.imported === true && Array.isArray(answer.response_candidates) ? answer
    : updated.entries.find(entry => entry.kind === 'user_query' && entry.entry_id === answer.parent_entry_id);
  const candidates = owner?.response_candidates;
  const removed = candidates?.find(candidate => candidate.id === removedId);
  const selected = candidates?.find(candidate => candidate.id === owner.active_candidate_id);
  if (!removed || !selected || removed.id === selected.id || removed.response_text !== expectedBody
      || answer.body !== selected.response_text) {
    throw Object.assign(new Error('The response candidate has changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  }
  owner.response_candidates = candidates.filter(candidate => candidate.id !== removedId);
  return updated;
}

export function setConversationCandidateFavorite(conversation, requestId, candidateId, isFavorite) {
  const updated = validateConversation(conversation);
  if (typeof requestId !== 'string' || typeof candidateId !== 'string' || !candidateId.trim()
      || typeof isFavorite !== 'boolean') {
    throw new TypeError('Response candidate favorite update is invalid.');
  }
  const request = updated.entries.find((entry) => entry.entry_id === requestId && entry.kind === 'user_query');
  if (!request) throw new RangeError('Response candidate request does not exist.');
  const candidate = request.response_candidates?.find((entry) => entry.id === candidateId);
  if (!candidate) throw new RangeError('Response candidate does not exist.');
  if (isFavorite) candidate.is_favorite = true;
  else delete candidate.is_favorite;
  return updated;
}

export function selectImportedConversationCandidate(conversation, entryIndex, entryId, expectedBody, candidateId) {
  const updated = validateConversation(conversation);
  if (!Number.isSafeInteger(entryIndex) || entryIndex < 0 || typeof entryId !== 'string'
      || typeof expectedBody !== 'string' || typeof candidateId !== 'string' || !candidateId.trim()) {
    throw new TypeError('Imported response candidate selection is invalid.');
  }
  const entry = updated.entries[entryIndex];
  if (entry?.kind !== 'assistant_report' || entry.imported !== true || entry.entry_id !== entryId
      || entry.body !== expectedBody) {
    throw Object.assign(new Error('Imported response entry has changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  }
  const candidate = entry.response_candidates?.find((item) => item.id === candidateId);
  if (!candidate || typeof candidate.response_text !== 'string' || !candidate.response_text.trim()) {
    throw new RangeError('Imported response candidate does not exist or has no text.');
  }
  entry.body = candidate.response_text;
  entry.active_candidate_id = candidateId;
  return updated;
}

export function findConversationAnswerForRequest(entries, requestIndex) {
  const request = entries[requestIndex];
  if (request?.kind !== 'user_query') return undefined;
  const nextRequest = entries.findIndex((entry, index) => index > requestIndex && entry.kind === 'user_query');
  return entries.slice(requestIndex + 1, nextRequest < 0 ? undefined : nextRequest)
    .findLast((entry) => entry.kind === 'assistant_report'
      && (entry.parent_entry_id === request.entry_id || entry.parent_entry_id === undefined));
}

export function selectUncapturedConversationCandidate(conversation, entryIndex, requestId, candidateId) {
  const updated = validateConversation(conversation);
  const request = updated.entries[entryIndex];
  if (entryIndex !== updated.entries.findLastIndex(entry => entry.kind === 'user_query')
      || request?.kind !== 'user_query' || request.entry_id !== requestId || request.turn_status !== 'completed') {
    throw new Error('Response candidate request is stale.');
  }
  const candidate = request.response_candidates?.find(item => item.id === candidateId);
  const answer = findConversationAnswerForRequest(updated.entries, entryIndex);
  if (!candidate || candidate.manifest || typeof candidate.response_text !== 'string' || !candidate.response_text.trim() || !answer) {
    throw new Error('Uncaptured response candidate is invalid.');
  }
  request.active_candidate_id = candidateId;
  answer.body = candidate.response_text;
  return updated;
}

export function setConversationCandidateSnapshot(conversation, requestId, candidateId, manifestName, snapshotRevision) {
  const updated = validateConversation(conversation);
  if (typeof requestId !== 'string' || typeof candidateId !== 'string' || !candidateId.trim()
      || typeof manifestName !== 'string' || !/^snapshot-completed-\d{8}-[a-f0-9]{32}\.json$/.test(manifestName)
      || !Number.isSafeInteger(snapshotRevision) || snapshotRevision < 1) {
    throw new TypeError('Response candidate snapshot reference is invalid.');
  }
  const request = updated.entries.find((entry) => entry.entry_id === requestId && entry.kind === 'user_query');
  if (!request) throw new RangeError('Response candidate request does not exist.');
  const candidate = request.response_candidates?.find((entry) => entry.id === candidateId);
  if (!candidate) throw new RangeError('Response candidate does not exist.');
  candidate.manifest = manifestName;
  candidate.snapshot_revision = snapshotRevision;
  return updated;
}

export function appendAssistantReport(conversation, requestId, responseText, workflowResult, timestamp, createId, generationMetadata) {
  const updated = validateConversation(conversation);
  const requestIndex = updated.entries.findIndex((entry) => entry.entry_id === requestId && entry.kind === 'user_query');
  if (requestIndex < 0) throw new RangeError('Assistant report request does not exist.');
  if (typeof responseText !== 'string' || !responseText.trim()) throw new TypeError('Assistant report must contain readable text.');
  if (!isTimestamp(timestamp) || typeof createId !== 'function') throw new TypeError('Assistant report requires a timestamp and ID provider.');
  if (workflowResult === null || typeof workflowResult !== 'object' || Array.isArray(workflowResult)) {
    throw new TypeError('Assistant report workflow result must be an object.');
  }
  if (generationMetadata !== undefined) validateGenerationMetadata(generationMetadata);
  const entryId = validateEntryId(createId(), 'Assistant report entry ID');
  if (updated.entries.some((entry) => entry.entry_id === entryId)) throw new TypeError('Entry ID provider returned a duplicate ID.');
  const candidateId = String(createId()).replaceAll('-', '').toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(candidateId)) throw new TypeError('Response candidate ID provider must return a 128-bit hexadecimal ID.');
  const request = updated.entries[requestIndex];
  updated.entries.push({
    entry_id: entryId,
    parent_entry_id: requestId,
    kind: 'assistant_report',
    body: responseText,
    timestamp,
    workflow_result: structuredClone(workflowResult),
  });
  const candidates = Array.isArray(request.response_candidates) ? request.response_candidates : [];
  request.response_candidates = [...candidates, {
    id: candidateId,
    response_text: responseText,
    created_at: timestamp,
    ...(generationMetadata === undefined ? {} : { generation_metadata: structuredClone(generationMetadata) }),
  }];
  request.active_candidate_id = candidateId;
  request.turn_status = 'completed';
  delete request.recovery_reason;
  delete request.recovery_evidence;
  return updated;
}

export function appendRefinedCandidate(conversation, requestId, sourceCandidateId, responseText,
  generationMetadata, timestamp, createId) {
  const updated = validateConversation(conversation);
  if (typeof requestId !== 'string' || typeof sourceCandidateId !== 'string' || !sourceCandidateId.trim()) {
    throw new TypeError('Response refinement source identifiers are invalid.');
  }
  if (typeof responseText !== 'string' || !responseText.trim() || responseText.length > 60_000
      || requestControlCharacters.test(responseText)) throw new TypeError('Refined response text is invalid.');
  if (!isTimestamp(timestamp) || typeof createId !== 'function') {
    throw new TypeError('Refined response requires a timestamp and ID provider.');
  }
  if (generationMetadata === null || typeof generationMetadata !== 'object' || Array.isArray(generationMetadata)
      || generationMetadata.operation !== 'response_refinement' || generationMetadata.source_candidate_id !== sourceCandidateId) {
    throw new TypeError('Refined response generation metadata is invalid.');
  }
  validateGenerationMetadata(generationMetadata);
  const requestIndex = updated.entries.findIndex((entry) => entry.entry_id === requestId && entry.kind === 'user_query');
  if (requestIndex < 0) throw new RangeError('Response refinement request does not exist.');
  const latestRequestIndex = updated.entries.findLastIndex((entry) => entry.kind === 'user_query');
  const request = updated.entries[requestIndex];
  if (requestIndex !== latestRequestIndex || request.turn_status !== 'completed'
      || request.active_candidate_id !== sourceCandidateId) {
    throw new Error('Response refinement source changed before the candidate was saved.');
  }
  const sourceMatches = request.response_candidates?.filter((candidate) => candidate.id === sourceCandidateId) ?? [];
  if (sourceMatches.length !== 1) throw new RangeError('Response refinement source candidate does not exist.');
  const candidateId = String(createId()).replaceAll('-', '').toLowerCase();
  if (!/^[a-f0-9]{32}$/u.test(candidateId)) throw new TypeError('Response candidate ID provider must return a 128-bit hexadecimal ID.');
  if (request.response_candidates.some((candidate) => candidate.id === candidateId)) {
    throw new TypeError('Response candidate ID provider returned a duplicate ID.');
  }
  request.response_candidates.push({
    id: candidateId,
    response_text: responseText,
    created_at: timestamp,
    generation_metadata: structuredClone(generationMetadata),
  });
  request.active_candidate_id = candidateId;
  const answer = updated.entries.findLast(entry => entry.kind === 'assistant_report' && entry.parent_entry_id === requestId);
  if (answer) answer.body = responseText;
  return updated;
}

export function appendComparedCandidate(conversation, requestId, sourceCandidateId, responseText,
  generationMetadata, timestamp, createId, candidateIdOverride = '', snapshotReference = null) {
  const updated = validateConversation(conversation);
  if (typeof requestId !== 'string' || typeof sourceCandidateId !== 'string' || !sourceCandidateId.trim()) {
    throw new TypeError('Model comparison source identifiers are invalid.');
  }
  if (typeof responseText !== 'string' || !responseText.trim() || responseText.length > 60_000
      || requestControlCharacters.test(responseText)) throw new TypeError('Compared response text is invalid.');
  if (!isTimestamp(timestamp) || typeof createId !== 'function') {
    throw new TypeError('Compared response requires a timestamp and ID provider.');
  }
  validateGenerationMetadata(generationMetadata);
  if (generationMetadata.operation !== 'model_comparison' || generationMetadata.source_candidate_id !== sourceCandidateId) {
    throw new TypeError('Model comparison generation metadata is invalid.');
  }
  const requestIndex = updated.entries.findIndex((entry) => entry.entry_id === requestId && entry.kind === 'user_query');
  if (requestIndex < 0) throw new RangeError('Model comparison request does not exist.');
  const latestRequestIndex = updated.entries.findLastIndex((entry) => entry.kind === 'user_query');
  const request = updated.entries[requestIndex];
  if (requestIndex !== latestRequestIndex || request.turn_status !== 'completed'
      || request.active_candidate_id !== sourceCandidateId) {
    throw new Error('Model comparison source changed before the candidate was saved.');
  }
  const sourceMatches = request.response_candidates?.filter((candidate) => candidate.id === sourceCandidateId) ?? [];
  if (sourceMatches.length !== 1) throw new RangeError('Model comparison source candidate does not exist.');
  const candidateId = candidateIdOverride
    ? String(candidateIdOverride).replaceAll('-', '').toLowerCase()
    : String(createId()).replaceAll('-', '').toLowerCase();
  if (!/^[a-f0-9]{32}$/u.test(candidateId)) throw new TypeError('Response candidate ID provider must return a 128-bit hexadecimal ID.');
  if (request.response_candidates.some((candidate) => candidate.id === candidateId)) {
    throw new TypeError('Response candidate ID provider returned a duplicate ID.');
  }
  const candidate = { id: candidateId, response_text: responseText, created_at: timestamp,
    generation_metadata: structuredClone(generationMetadata) };
  if (snapshotReference !== null) {
    if (!snapshotReference || typeof snapshotReference !== 'object'
        || !/^snapshot-completed-\d{8}-[a-f0-9]{32}\.json$/u.test(snapshotReference.manifest ?? '')
        || !Number.isSafeInteger(snapshotReference.snapshot_revision) || snapshotReference.snapshot_revision < 1) {
      throw new TypeError('Model comparison snapshot reference is invalid.');
    }
    candidate.manifest = snapshotReference.manifest;
    candidate.snapshot_revision = snapshotReference.snapshot_revision;
  }
  request.response_candidates.push(candidate);
  return updated;
}
