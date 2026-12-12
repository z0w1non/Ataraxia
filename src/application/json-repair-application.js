import { createJsonRepairProposal } from '../domain/json-repair.js';

const defaultMaximumBytes = 4_194_304;
const safeKinds = new Set(['object', 'conversation', 'session', 'project', 'config',
  'kobold_settings', 'model_parameter_presets', 'task', 'state', 'agent_profiles',
  'personal_memories', 'harness']);

function digest(hashBytes, bytes) {
  const value = hashBytes(bytes);
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/u.test(value)) throw new TypeError('JSON repair SHA-256 port returned an invalid digest.');
  return value;
}

function failure(message, code) { return Object.assign(new Error(message), { code }); }

export function createJsonRepairApplication({ fileSystem, requestApproval, seedFor, validateDocument,
  createId, now, hashBytes, maximumBytes = defaultMaximumBytes } = {}) {
  if (typeof fileSystem?.inspectPath !== 'function' || typeof fileSystem?.readBytes !== 'function'
      || typeof fileSystem?.writeBytesExclusive !== 'function'
      || typeof fileSystem?.replaceFileAtomically !== 'function' || typeof fileSystem?.removeFile !== 'function'
      || typeof requestApproval !== 'function' || typeof seedFor !== 'function'
      || typeof validateDocument !== 'function' || typeof createId !== 'function'
      || typeof now !== 'function'
      || !Number.isSafeInteger(maximumBytes) || maximumBytes < 1) {
    throw new TypeError('JSON repair application requires file, approval, schema, ID, and clock ports.');
  }
  if (typeof hashBytes !== 'function') throw new TypeError('JSON repair application requires a SHA-256 port.');

  async function repairFile(filePath, { kind, problemCode, maximumBytes: requestedMaximumBytes = maximumBytes } = {}) {
    if (typeof filePath !== 'string' || !filePath || !safeKinds.has(kind)) {
      throw failure('This JSON file type cannot be safely repaired automatically.', 'JSON_REPAIR_UNSAFE_KIND');
    }
    if (!Number.isSafeInteger(requestedMaximumBytes) || requestedMaximumBytes < 1 || requestedMaximumBytes > maximumBytes) {
      throw new RangeError('JSON repair size limit is invalid.');
    }
    const info = await fileSystem.inspectPath(filePath);
    if (!info?.isFile || info.isSymbolicLink) throw failure('JSON repair refuses links and non-file paths.', 'JSON_REPAIR_UNSAFE_FILE');
    if (info.size > requestedMaximumBytes) throw new RangeError('JSON file exceeds its repair size limit.');
    const originalBytes = await fileSystem.readBytes(filePath, requestedMaximumBytes);
    const instant = now();
    const date = instant instanceof Date ? instant : new Date(instant);
    if (!Number.isFinite(date.getTime())) throw new TypeError('JSON repair clock returned an invalid time.');
    const id = String(createId()).replaceAll('-', '').toLowerCase();
    if (!/^[a-f0-9]{32}$/u.test(id)) throw new TypeError('JSON repair ID provider must return a 128-bit hexadecimal ID.');
    const stamp = date.toISOString().replace(/[-:]/gu, '').replace(/\.\d{3}/u, '');
    const backupPath = `${filePath}.corrupt.${stamp}.${id}.bak`;
    const proposal = createJsonRepairProposal({ path: filePath, originalBytes, hashBytes, maximumBytes: requestedMaximumBytes,
      backupPath, kind, seed: seedFor(kind, filePath), validate: (value) => validateDocument(kind, value, filePath) });
    proposal.problem = problemCode === 'JSON_UTF8_INVALID' ? 'invalid_utf8' : 'invalid_json';
    if (!proposal.repairable) return { applied: false, reason: 'unrepairable', proposal, backup_path: '' };
    if (await requestApproval(structuredClone(proposal)) !== true) {
      return { applied: false, reason: 'declined', proposal, backup_path: '' };
    }
    const currentBytes = await fileSystem.readBytes(filePath, requestedMaximumBytes);
    if (digest(hashBytes, currentBytes) !== proposal.original_hash) {
      throw failure('JSON file changed while repair approval was pending; reload before repairing.', 'JSON_REPAIR_SOURCE_CHANGED');
    }

    const temporaryPath = `${filePath}.repair.${id}.tmp`;
    let temporaryCreated = false;
    try {
      await fileSystem.writeBytesExclusive(backupPath, currentBytes);
      const backupBytes = await fileSystem.readBytes(backupPath, requestedMaximumBytes);
      if (digest(hashBytes, backupBytes) !== proposal.original_hash) throw failure('JSON repair backup verification failed.', 'JSON_REPAIR_BACKUP_INVALID');
      const candidateBytes = new TextEncoder().encode(proposal.json);
      await fileSystem.writeBytesExclusive(temporaryPath, candidateBytes);
      temporaryCreated = true;
      const stagedBytes = await fileSystem.readBytes(temporaryPath, requestedMaximumBytes);
      const stagedText = new TextDecoder('utf-8', { fatal: true }).decode(stagedBytes).replace(/^\uFEFF/u, '');
      const stagedValue = JSON.parse(stagedText);
      validateDocument(kind, stagedValue, filePath);
      const finalBytes = await fileSystem.readBytes(filePath, requestedMaximumBytes);
      if (digest(hashBytes, finalBytes) !== proposal.original_hash) {
        throw failure('JSON file changed during repair staging; the original was preserved.', 'JSON_REPAIR_SOURCE_CHANGED');
      }
      await fileSystem.replaceFileAtomically(temporaryPath, filePath);
      temporaryCreated = false;
      return { applied: true, reason: '', proposal, backup_path: backupPath };
    } finally {
      if (temporaryCreated) {
        try { await fileSystem.removeFile(temporaryPath); } catch { /* Keep the primary failure. */ }
      }
    }
  }

  return Object.freeze({ repairFile });
}
