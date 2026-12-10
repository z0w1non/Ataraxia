const MAXIMUM_ITEMS = 100;
const MAXIMUM_REQUEST_LENGTH = 100_000;

function invalid(code, message) { return Object.assign(new TypeError(message), { code }); }
function snapshot(item) { return structuredClone(item); }

function normalizeSessionKey(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 512) {
    throw invalid('QUEUED_REQUEST_INVALID', 'A queued request requires a bounded session identity.');
  }
  return value.trim().toLowerCase();
}

function safeRelativePath(value) {
  if (typeof value !== 'string' || !value.trim() || /^[a-zA-Z]:[\\/]/u.test(value) || value.startsWith('\\\\') || value.startsWith('/')
      || value.includes(':') || value.split(/[\\/]/u).some((part) => part === '' || part === '.' || part === '..')) return false;
  return true;
}

function normalizeAttachments({ mediaPaths = [], referencePaths = [], referenceHashes = {} } = {}) {
  if (!Array.isArray(mediaPaths) || !Array.isArray(referencePaths) || mediaPaths.length > 32 || referencePaths.length > 64
      || [...mediaPaths, ...referencePaths].some((item) => !safeRelativePath(item))) {
    throw invalid('QUEUED_REQUEST_ATTACHMENT_INVALID', 'Queued attachment paths must be safe workspace-relative paths within their count limits.');
  }
  if (!referenceHashes || typeof referenceHashes !== 'object' || Array.isArray(referenceHashes)) {
    throw invalid('QUEUED_REQUEST_ATTACHMENT_INVALID', 'Queued reference hashes must be an object.');
  }
  const hashEntries = Object.entries(referenceHashes);
  if (hashEntries.some(([key, value]) => !safeRelativePath(key) || typeof value !== 'string' || !/^[a-f\d]{64}$/iu.test(value))) {
    throw invalid('QUEUED_REQUEST_ATTACHMENT_INVALID', 'Queued reference hashes must map safe relative paths to SHA-256 values.');
  }
  const hashByPath = new Map(hashEntries.map(([key, value]) => [key.toLowerCase(), value.toLowerCase()]));
  const referenceKeys = referencePaths.map((item) => item.toLowerCase());
  if (hashByPath.size !== hashEntries.length || new Set(referenceKeys).size !== referenceKeys.length
      || referenceKeys.some((key) => !hashByPath.has(key)) || hashByPath.size !== referenceKeys.length) {
    throw invalid('QUEUED_REQUEST_ATTACHMENT_INVALID', 'Every queued reference must have exactly one matching SHA-256 snapshot.');
  }
  return { mediaPaths: [...mediaPaths], referencePaths: [...referencePaths],
    referenceHashes: Object.fromEntries(referencePaths.map((item) => [item, hashByPath.get(item.toLowerCase())])) };
}

export function createRequestQueue({ newId, now, maximumItems = MAXIMUM_ITEMS,
  maximumRequestLength = MAXIMUM_REQUEST_LENGTH } = {}) {
  if (typeof newId !== 'function' || typeof now !== 'function' || !Number.isSafeInteger(maximumItems) || maximumItems < 1
      || !Number.isSafeInteger(maximumRequestLength) || maximumRequestLength < 1) {
    throw new TypeError('Request queue requires valid ID, clock, and capacity providers.');
  }
  return { items: [], nextOrder: 0, newId, now, maximumItems, maximumRequestLength };
}

export function addQueuedRequest(queue, { sessionKey, request, mediaPaths, referencePaths, referenceHashes } = {}) {
  if (!queue || !Array.isArray(queue.items) || typeof request !== 'string') throw invalid('QUEUED_REQUEST_INVALID', 'Request queue or request text is invalid.');
  const cleanRequest = request.trim();
  if (!cleanRequest || cleanRequest.length > queue.maximumRequestLength) throw invalid('QUEUED_REQUEST_INVALID', 'Queued request text is empty or exceeds the supported length.');
  if (queue.items.length >= queue.maximumItems) throw invalid('QUEUED_REQUEST_FULL', 'The request queue is full.');
  const resolvedSessionKey = normalizeSessionKey(sessionKey);
  const attachments = normalizeAttachments({ mediaPaths, referencePaths, referenceHashes });
  const id = queue.newId();
  if (typeof id !== 'string' || !id.trim() || queue.items.some((item) => item.id === id)) throw invalid('QUEUED_REQUEST_ID_INVALID', 'Queued request identifier is empty or already exists.');
  const timestamp = queue.now();
  if (!(timestamp instanceof Date) || !Number.isFinite(timestamp.valueOf())) throw invalid('QUEUED_REQUEST_CLOCK_INVALID', 'Queued request clock must return a valid Date.');
  const item = { id, sessionKey: resolvedSessionKey, request: cleanRequest, ...attachments,
    enqueuedAt: timestamp.toISOString(), order: ++queue.nextOrder };
  queue.items.push(item);
  return snapshot(item);
}

export function listQueuedRequests(queue, sessionKey) {
  if (!queue || !Array.isArray(queue.items)) throw new TypeError('Request queue is invalid.');
  const session = normalizeSessionKey(sessionKey);
  return queue.items.filter((item) => item.sessionKey === session)
    .sort((left, right) => left.order - right.order).map(snapshot);
}

export function getRequestQueueActionState(queue, sessionPath, { workflowRunning, draft } = {}) {
  const items = listQueuedRequests(queue, sessionPath);
  const hasDraft = typeof draft === 'string' && Boolean(draft.trim());
  if (workflowRunning === true) return { mode: 'enqueue', visible: true, enabled: hasDraft && items.length < queue.maximumItems,
    pendingCount: items.length, nextItem: null };
  const nextItem = items[0] ?? null;
  return { mode: nextItem ? 'send_next' : 'none', visible: Boolean(nextItem), enabled: Boolean(nextItem) && !hasDraft,
    pendingCount: items.length, nextItem };
}

export function resolveQueuedRequestDispatch(queue, { succeeded, pendingProjectDialog = false, draft = '', completedSessionKey,
  selectedSessionKey } = {}) {
  let reason = 'dispatch';
  if (succeeded !== true) reason = 'workflow_failed';
  else if (pendingProjectDialog) reason = 'project_dialog_pending';
  else if (typeof draft === 'string' && draft.trim()) reason = 'draft_present';
  else if (!completedSessionKey || !selectedSessionKey) reason = 'session_unavailable';
  else {
    try {
      if (normalizeSessionKey(completedSessionKey) !== normalizeSessionKey(selectedSessionKey)) reason = 'session_changed';
    } catch { reason = 'session_invalid'; }
  }
  if (reason !== 'dispatch') return { shouldDispatch: false, reason, item: null };
  const item = listQueuedRequests(queue, completedSessionKey)[0] ?? null;
  return item ? { shouldDispatch: true, reason, item } : { shouldDispatch: false, reason: 'queue_empty', item: null };
}

export function updateQueuedRequest(queue, id, request) {
  if (typeof request !== 'string' || !request.trim() || request.trim().length > queue.maximumRequestLength) {
    throw invalid('QUEUED_REQUEST_INVALID', 'Queued request text is empty or exceeds the supported length.');
  }
  const item = queue.items.find((entry) => entry.id === id);
  if (!item) throw invalid('QUEUED_REQUEST_NOT_FOUND', 'Queued request was not found.');
  item.request = request.trim();
  return snapshot(item);
}

export function removeQueuedRequest(queue, id) {
  if (!queue || typeof id !== 'string' || !id) throw invalid('QUEUED_REQUEST_INVALID', 'Queued request identifier is required.');
  const index = queue.items.findIndex((entry) => entry.id === id);
  if (index < 0) throw invalid('QUEUED_REQUEST_NOT_FOUND', 'Queued request was not found.');
  return snapshot(queue.items.splice(index, 1)[0]);
}
