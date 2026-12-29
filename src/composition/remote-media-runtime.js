import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { createRemoteMediaExecution, validateRemoteMediaJournalState } from '../application/remote-media-execution.js';
import { createRemoteMediaHttpPort } from '../platform/remote-media-http-port.js';
import { createRemoteMediaJournal } from '../platform/remote-media-journal.js';

// 接続先は依頼ごとに明示し、送信前の確認を必須にする。
export function createRemoteMediaRuntime({ directory, authorize, fetchImpl, saveArtifact } = {}) {
  if (!path.isAbsolute(directory ?? '') || typeof authorize !== 'function') throw new TypeError('Remote media ports are required.');
  const journal = createRemoteMediaJournal({ root: path.join(directory, 'remote-media-journal') });
  function service(origin) {
    return createRemoteMediaExecution({ authorize, journal, createId: randomUUID,
      fingerprintText: value => createHash('sha256').update(value).digest('hex'),
      transport: createRemoteMediaHttpPort({ allowedOrigins: [origin], ...(fetchImpl ? { fetchImpl } : {}) }) });
  }
  return Object.freeze({
    async list(after = null) {
      const page = await journal.list(after);
      const records = page.records.map(record => {
        const { id, origin, maxCostMinor, currency } = validateRemoteMediaJournalState(record);
        return { id, origin, maxCostMinor, currency };
      });
      return { records, next: page.next };
    },
    async start(request, options) {
      const result = await service(request?.origin).start(request, options);
      return { id: result.handle.id, origin: result.handle.origin, receipt: result.receipt, uncertain: result.uncertain === true };
    },
    async inspect({ id, origin }, { cancel = false, signal } = {}) {
      const execution = service(origin), handle = await execution.resume(id);
      // 接続先の検証後、送信時と同じ origin 表現で照合する。
      origin = new URL(origin).origin;
      if (handle.origin !== origin) throw new Error('Remote media origin does not match.');
      if (await authorize({ origin, id, operation: cancel ? 'cancel' : 'lookup' }, { signal }) !== true) return null;
      signal?.throwIfAborted();
      return cancel ? execution.cancel(handle, { signal }) : execution.reconcile(handle, { signal });
    },
    async receive({ id, origin }, { signal } = {}) {
      if (typeof saveArtifact !== 'function') throw new Error('Remote artifact storage is unavailable.');
      const execution = service(origin), handle = await execution.resume(id);
      origin = new URL(origin).origin;
      if (handle.origin !== origin) throw new Error('Remote media origin does not match.');
      const result = await execution.receive(handle, { signal });
      if (!result) return null;
      const record = await saveArtifact(result.artifact, result.bytes, { signal });
      return { kind: result.artifact.kind, id: record.id, sha256: record.sha256 };
    }
  });
}
