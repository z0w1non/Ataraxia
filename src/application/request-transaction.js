import { validateConversation } from '../domain/conversation-model.js';

const slots = ['task', 'metadata', 'conversation'];
const maximumJournalBytes = 64 * 1024 * 1024;
const invalid = () => Object.assign(new Error('Request transaction journal is invalid.'), { code: 'REQUEST_TRANSACTION_INVALID' });
const pending = (cause) => Object.assign(new Error('Request transaction requires recovery.', { cause }), {
  code: 'REQUEST_TRANSACTION_RECOVERY_REQUIRED',
});
const conflict = () => Object.assign(new Error('Request transaction conflicts with a later change.'), {
  code: 'REQUEST_TRANSACTION_CONFLICT',
});
const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function validatePaths(sessionId, paths) {
  if (typeof sessionId !== 'string' || !/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(sessionId)
      || !paths || [...slots, 'journal'].some((slot) => typeof paths[slot] !== 'string' || !paths[slot])
      || new Set([...slots, 'journal'].map((slot) => paths[slot])).size !== 4) throw invalid();
}

function validateValue(slot, value, sessionId) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  if (slot === 'task' && (value.name !== sessionId || typeof value.goal !== 'string')) throw invalid();
  if (slot === 'metadata' && (value.artifact_type !== 'session' || value.id !== sessionId)) throw invalid();
  if (slot === 'conversation') {
    try { validateConversation(value); } catch { throw invalid(); }
  }
}

function validateJournal(journal, sessionId) {
  if (journal?.schema_version !== 1 || journal.kind !== 'request-transaction' || journal.session_id !== sessionId
      || !Array.isArray(journal.entries) || journal.entries.length !== slots.length) throw invalid();
  for (const [index, entry] of journal.entries.entries()) {
    if (entry?.slot !== slots[index] || typeof entry.existed !== 'boolean'
        || (!entry.existed && (entry.slot !== 'conversation' || entry.before !== null))) throw invalid();
    if (entry.existed) validateValue(entry.slot, entry.before, sessionId);
    validateValue(entry.slot, entry.after, sessionId);
    if (entry.slot === 'metadata' && entry.before.task_file !== entry.after.task_file) throw invalid();
  }
  if (new TextEncoder().encode(JSON.stringify(journal)).byteLength > maximumJournalBytes) throw invalid();
}

export function createRequestTransaction({ fileSystem }) {
  if (['inspectPath', 'readUtf8Text', 'writeJsonAtomically', 'deleteFile'].some((key) => typeof fileSystem?.[key] !== 'function')) {
    throw new TypeError('Request transaction requires filesystem ports.');
  }
  async function inspectJournal(path) {
    const info = await fileSystem.inspectPath(path);
    if (info && (!info.isFile || info.isSymbolicLink || (Number.isFinite(info.size) && info.size > maximumJournalBytes))) throw invalid();
    return info;
  }
  async function readValue(path) {
    const text = await fileSystem.readUtf8Text(path, maximumJournalBytes);
    try { return JSON.parse(text.replace(/^\uFEFF/u, '')); }
    catch { throw invalid(); }
  }
  async function checkCurrent(entries, paths) {
    for (const entry of entries) {
      const info = await fileSystem.inspectPath(paths[entry.slot]);
      if (info && (!info.isFile || info.isSymbolicLink || info.size > maximumJournalBytes)) throw conflict();
      const current = info ? await readValue(paths[entry.slot]) : null;
      if (!(entry.existed && info && equal(current, entry.before))
          && !(info && equal(current, entry.after)) && !(!entry.existed && !info)) throw conflict();
    }
  }
  async function restore(entries, paths) {
    const errors = [];
    for (const entry of [...entries].reverse()) {
      try {
        if (entry.existed) await fileSystem.writeJsonAtomically(paths[entry.slot], entry.before);
        else if (await fileSystem.inspectPath(paths[entry.slot])) await fileSystem.deleteFile(paths[entry.slot]);
      } catch (error) { errors.push(error); }
    }
    return errors;
  }
  async function recover({ sessionId, paths }) {
    validatePaths(sessionId, paths);
    if (!await inspectJournal(paths.journal)) return { recovered: false };
    const journal = await readValue(paths.journal);
    validateJournal(journal, sessionId);
    await checkCurrent(journal.entries, paths);
    const errors = await restore(journal.entries, paths);
    if (errors.length) throw pending(new AggregateError(errors, 'Request transaction restoration failed.'));
    try { await fileSystem.deleteFile(paths.journal); } catch (error) { throw pending(error); }
    return { recovered: true };
  }
  async function commit({ sessionId, paths, updates }) {
    validatePaths(sessionId, paths);
    if (await inspectJournal(paths.journal)) throw pending();
    const entries = [];
    for (const slot of slots) {
      validateValue(slot, updates?.[slot], sessionId);
      const info = await fileSystem.inspectPath(paths[slot]);
      if (info && (!info.isFile || info.isSymbolicLink)) throw invalid();
      if (!info && slot !== 'conversation') throw invalid();
      const before = info ? await readValue(paths[slot]) : null;
      entries.push({ slot, existed: Boolean(info), before, after: structuredClone(updates[slot]) });
    }
    const journal = { schema_version: 1, kind: 'request-transaction', session_id: sessionId, entries };
    validateJournal(journal, sessionId);
    try { await fileSystem.writeJsonAtomically(paths.journal, journal); }
    catch (error) { if (await inspectJournal(paths.journal)) throw pending(error); throw error; }
    const attempted = [];
    try {
      for (const entry of entries) {
        attempted.push(entry);
        await fileSystem.writeJsonAtomically(paths[entry.slot], updates[entry.slot]);
      }
      await fileSystem.deleteFile(paths.journal);
    } catch (error) {
      let journalError;
      try { if (!await inspectJournal(paths.journal)) await fileSystem.writeJsonAtomically(paths.journal, journal); }
      catch (failure) { journalError = failure; }
      let errors;
      try { await checkCurrent(attempted, paths); errors = await restore(attempted, paths); }
      catch (failure) { errors = [failure]; }
      if (!errors.length && !journalError) {
        try { await fileSystem.deleteFile(paths.journal); } catch (failure) { errors.push(failure); }
      }
      if (errors.length || journalError) throw pending(new AggregateError([error, ...errors, ...(journalError ? [journalError] : [])]));
      throw error;
    }
  }
  return Object.freeze({ commit, recover });
}
